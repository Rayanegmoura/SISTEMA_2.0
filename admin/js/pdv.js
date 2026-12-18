let produtosData = [];
let categoriasData = [];
let carrinho = [];
let formaPagamentoSelecionada = null;
let pagamentosVenda = [];
let modoPagamentoMistoAtivo = false;
let formaMistaSelecionada = 'dinheiro';
let subtotalCarrinho = 0;
let descontoAplicado = 0;
let clienteSelecionado = null; // {id, nome, telefone}
let clientesData = [];
let mostrandoFormCliente = false;
let cartFocusMode = false;
let categoriaSelecionada = 'TODAS';

const CATEGORIAS_PADRAO_PDV = [
    { id: 'CRO', nome: 'Cropped' },
    { id: 'BOD', nome: 'Body' },
    { id: 'CAL', nome: 'Calça' },
    { id: 'VEM', nome: 'Vestido Midi' },
    { id: 'VEL', nome: 'Vestido Longo' },
    { id: 'VEC', nome: 'Vestido Curto' },
    { id: 'SHO', nome: 'Short' },
    { id: 'SHS', nome: 'Short Saia' },
    { id: 'SAI', nome: 'Saia' },
    { id: 'CON', nome: 'Conjunto' },
    { id: 'MAC', nome: 'Macacão' },
    { id: 'BLU', nome: 'Blusa' },
    { id: 'CAR', nome: 'Cardigan' },
    { id: 'SUT', nome: 'Sutiã' }
];

// Inicialização
document.addEventListener('DOMContentLoaded', async function () {
    await Promise.all([
        carregarProdutos(),
        carregarClientes(),
        carregarFormasPagamento()
    ]);
    configurarBusca();
    atualizarResumoDiario();

    const inputBusca = document.getElementById('input-busca');
    if (inputBusca) inputBusca.focus();

    document.addEventListener('click', function (e) {
        const tagsIgnorar = ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'];
        if (!tagsIgnorar.includes(e.target.tagName) && !e.target.closest('#tecladinho-desconto-focus')) {
            setTimeout(() => {
                if (!cartFocusMode && inputBusca && document.activeElement?.tagName !== 'INPUT') {
                    inputBusca.focus();
                }
            }, 500);
        }
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'F2') {
            e.preventDefault();
            if (cartFocusMode) {
                document.getElementById('input-busca-focus')?.focus();
            } else if (inputBusca) {
                inputBusca.focus();
            }
        } else if (e.key === 'F5') {
            e.preventDefault();
            finalizarVenda();
        } else if (e.key === 'Escape' && cartFocusMode) {
            desativarModoFocoCarrinho();
        }
    });
});

// ==================================================================
// BARRA DE CATEGORIAS RÁPIDAS NA GRADE DE PRODUTOS (produtos.json)
// ==================================================================

function formatarNomeCategoria(nome) {
    const limpo = String(nome || '').trim();
    if (!limpo) return '';
    return limpo
        .toLowerCase()
        .replace(/\b\w/g, c => c.toUpperCase());
}

function obterMapaCategorias() {
    const mapa = new Map();

    CATEGORIAS_PADRAO_PDV.forEach(c => {
        mapa.set(String(c.id).toUpperCase(), c.nome);
    });

    (categoriasData || []).forEach(c => {
        const id = String(c.id || c.sigla || '').trim().toUpperCase();
        if (id) {
            mapa.set(id, formatarNomeCategoria(c.nome) || id);
        }
    });

    return mapa;
}

function obterSiglaCategoriaProduto(produto) {
    if (!produto || typeof produto !== 'object') return '';
    const direto = String(
        produto.categoria_id ||
        produto.categoria ||
        produto.categoria_nome ||
        produto.nome_categoria ||
        (Array.isArray(produto.categorias) ? produto.categorias[0] : '') ||
        ''
    ).trim().toUpperCase();

    if (direto) return direto;

    const sku = String(produto.sku || '').trim().toUpperCase();
    const matchPrefixo = sku.match(/^[A-Z]{2,4}/);
    return matchPrefixo ? matchPrefixo[0] : '';
}

function obterCategoriaProduto(produto) {
    const sigla = obterSiglaCategoriaProduto(produto);
    if (!sigla) return '';
    const mapa = obterMapaCategorias();
    return mapa.get(sigla) || formatarNomeCategoria(sigla);
}

function selecionarCategoria(categoria) {
    categoriaSelecionada = categoria || 'TODAS';
    renderizarBarraCategorias(produtosData);

    const inputBusca = document.getElementById('input-busca');
    const termo = (inputBusca?.value || '').toLowerCase().trim();
    const alvo = categoriaSelecionada.toUpperCase();

    const filtrados = produtosData.filter(p => {
        const siglaProd = obterSiglaCategoriaProduto(p).toUpperCase();
        const nomeCatProd = obterCategoriaProduto(p).toUpperCase();
        const bateCategoria =
            alvo === 'TODAS' ||
            siglaProd === alvo ||
            nomeCatProd === alvo ||
            (termo === '' && (p.nome || '').toLowerCase().includes(categoriaSelecionada.toLowerCase()));

        if (!bateCategoria) return false;
        if (!termo) return true;

        const nomeMatch = (p.nome || '').toLowerCase().includes(termo);
        const skuBaseMatch = (p.sku || '').toLowerCase().includes(termo);
        const skuVariacaoMatch = p.variacoes?.some(v => (v.sku_variacao || '').toLowerCase().includes(termo));
        return nomeMatch || skuBaseMatch || skuVariacaoMatch;
    });

    renderizarGradeProdutos(filtrados, { pularBarraCategorias: true });
}

function renderizarBarraCategorias(lista) {
    const grid = document.querySelector('.products-grid');
    if (!grid || !grid.parentElement) return;

    if (!document.getElementById('estilo-barra-categorias-pdv')) {
        const styleCat = document.createElement('style');
        styleCat.id = 'estilo-barra-categorias-pdv';
        styleCat.textContent = `
            #wrap-categorias-pdv {
                display: flex;
                align-items: center;
                gap: 6px;
                margin-bottom: 12px;
                padding: 6px;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 12px;
                box-shadow: 0 2px 4px rgba(0, 0, 0, 0.03);
            }
            #barra-categorias-pdv {
                display: flex;
                align-items: center;
                gap: 5px;
                flex: 1;
                min-width: 0;
                flex-wrap: nowrap;
                overflow-x: auto;
                overflow-y: hidden;
                scrollbar-width: none;
                -ms-overflow-style: none;
                padding-bottom: 0;
            }
            #barra-categorias-pdv::-webkit-scrollbar {
                display: none;
            }
            .cat-pdv-btn {
                height: 32px;
                padding: 0 10px;
                border-radius: 8px;
                border: 1px solid #e2e8f0;
                background: #f8fafc;
                color: #334155;
                font-size: 11px;
                font-weight: 800;
                letter-spacing: 0.03em;
                text-transform: uppercase;
                cursor: pointer;
                white-space: nowrap;
                flex-shrink: 0;
                transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
            }
            .cat-pdv-btn:hover {
                background: #f1f5f9;
                border-color: #cbd5e1;
                color: #0f172a;
            }
            .cat-pdv-btn.ativa {
                background: #0f172a;
                border-color: #0f172a;
                color: #ffffff;
            }
            .cat-nav-pdv {
                width: 30px;
                height: 32px;
                border-radius: 8px;
                border: 1px solid #e2e8f0;
                background: #f8fafc;
                color: #0f172a;
                font-size: 13px;
                font-weight: 800;
                cursor: pointer;
                flex-shrink: 0;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            .cat-nav-pdv:hover {
                background: #e2e8f0;
            }
        `;
        document.head.appendChild(styleCat);
    }

    let wrap = document.getElementById('wrap-categorias-pdv');
    let barra = document.getElementById('barra-categorias-pdv');

    if (!wrap) {
        wrap = document.createElement('div');
        wrap.id = 'wrap-categorias-pdv';

        const btnPrev = document.createElement('button');
        btnPrev.type = 'button';
        btnPrev.className = 'cat-nav-pdv';
        btnPrev.title = 'Categorias anteriores';
        btnPrev.innerHTML = '<i class="bi bi-chevron-left"></i>';
        btnPrev.onclick = () => {
            barra?.scrollBy({ left: -260, behavior: 'smooth' });
        };

        barra = document.createElement('div');
        barra.id = 'barra-categorias-pdv';

        const btnNext = document.createElement('button');
        btnNext.type = 'button';
        btnNext.className = 'cat-nav-pdv';
        btnNext.title = 'Mais categorias';
        btnNext.innerHTML = '<i class="bi bi-chevron-right"></i>';
        btnNext.onclick = () => {
            barra?.scrollBy({ left: 260, behavior: 'smooth' });
        };

        wrap.appendChild(btnPrev);
        wrap.appendChild(barra);
        wrap.appendChild(btnNext);
        grid.parentElement.insertBefore(wrap, grid);
    }

    const mapa = obterMapaCategorias();
    const siglasPresentes = new Set();

    (lista || []).forEach(p => {
        const sigla = obterSiglaCategoriaProduto(p);
        if (sigla) siglasPresentes.add(sigla);
    });

    const opcoes = [...siglasPresentes]
        .map(sigla => ({
            id: sigla,
            nome: (mapa.get(sigla) || formatarNomeCategoria(sigla)).toUpperCase()
        }))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

    const todasOpcoes = [{ id: 'TODAS', nome: 'TODAS' }, ...opcoes];

    barra.innerHTML = todasOpcoes.map(cat => {
        const ativa = categoriaSelecionada.toUpperCase() === cat.id.toUpperCase();
        const idEscapado = String(cat.id).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

        return `
            <button type="button"
                class="cat-pdv-btn ${ativa ? 'ativa' : ''}"
                onclick="selecionarCategoria('${idEscapado}')">
                ${cat.nome}
            </button>
        `;
    }).join('');
}

window.selecionarCategoria = selecionarCategoria;

let _preaquecimentoTimer = null;
function preaquecerImagensEmLotes(lista) {
    if (_preaquecimentoTimer) clearTimeout(_preaquecimentoTimer);

    const urls = [...new Set(
        (lista || [])
            .map(p => p?.imagem_principal ? `http://localhost:3000/${p.imagem_principal}` : '')
            .filter(Boolean)
    )];

    if (!urls.length) return;

    let indice = 0;
    const tamanhoLote = 12;

    const processarLote = () => {
        const lote = urls.slice(indice, indice + tamanhoLote);
        indice += tamanhoLote;

        lote.forEach(src => {
            const img = new Image();
            img.decoding = 'async';
            img.src = src;
            if (typeof img.decode === 'function') {
                img.decode().catch(() => {});
            }
        });

        if (indice < urls.length) {
            _preaquecimentoTimer = setTimeout(processarLote, 180);
        }
    };

    _preaquecimentoTimer = setTimeout(processarLote, 350);
}

async function carregarProdutos() {
    try {
        const response = await fetch('http://localhost:3000/produtos');
        const dados = await response.json();
        produtosData = dados.produtos || [];
        categoriasData = Array.isArray(dados.categorias) ? dados.categorias : [];
        renderizarBarraCategorias(produtosData);
        renderizarGradeProdutos(produtosData, { pularBarraCategorias: true });
        preaquecerImagensEmLotes(produtosData);
    } catch (err) {
        console.error("Erro ao carregar produtos:", err);
    }
}

function renderizarGradeProdutos(lista, opcoes = {}) {
    const grid = document.querySelector('.products-grid');
    if (!grid) return;

    if (!opcoes.pularBarraCategorias) {
        renderizarBarraCategorias(produtosData);
    }

    const temEstoque = (p) => (p.variacoes || []).reduce((acc, v) => acc + (parseInt(v.estoque) || 0), 0) > 0;

    const listaOrdenada = [...(lista || [])].reverse().sort((a, b) => {
        const estoqueA = temEstoque(a);
        const estoqueB = temEstoque(b);
        const pausadoA = a.status_produto === 'status_pausado';
        const pausadoB = b.status_produto === 'status_pausado';

        if (estoqueA && !estoqueB) return -1;
        if (!estoqueA && estoqueB) return 1;
        if (!pausadoA && pausadoB) return -1;
        if (pausadoA && !pausadoB) return 1;

        return 0;
    });

    grid.innerHTML = listaOrdenada.map(p => {
        const esgotado = !temEstoque(p);
        const pausado = p.status_produto === 'status_pausado';

        const estiloCard = esgotado
            ? 'position: relative; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; filter: grayscale(1); opacity: 0.45; cursor: not-allowed; display: flex; flex-direction: column; contain: layout style;'
            : 'position: relative; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 2px 4px rgba(0,0,0,0.03); cursor: pointer; display: flex; flex-direction: column; contain: layout style;';

        const temPromo = p.preco_promocional && parseFloat(p.preco_promocional) > 0;
        const precoHTML = temPromo ? `
            <div style="display: flex; flex-direction: column; gap: 0px;">
                <span style="font-size: 11px; color: #94a3b8; text-decoration: line-through;">
                    R$ ${parseFloat(p.preco || 0).toFixed(2).replace('.', ',')}
                </span>
                <span style="font-size: 16px; color: #ef4444; font-weight: 800;">
                    R$ ${parseFloat(p.preco_promocional).toFixed(2).replace('.', ',')}
                </span>
            </div>
        ` : `
            <span style="font-size: 15px; color: #10b981; font-weight: 700;">
                R$ ${parseFloat(p.preco || 0).toFixed(2).replace('.', ',')}
            </span>
        `;

        let badge = '';
        if (esgotado) {
            badge = '<span style="position: absolute; top: 10px; right: 10px; background: #475569; color: white; font-size: 10px; padding: 4px 8px; border-radius: 6px; font-weight: bold; z-index: 20; letter-spacing: 0.5px;">ESGOTADO</span>';
        } else if (pausado) {
            badge = '<span style="position: absolute; top: 10px; right: 10px; background: #f59e0b; color: white; font-size: 10px; padding: 4px 8px; border-radius: 6px; font-weight: bold; z-index: 20; letter-spacing: 0.5px;">PAUSADO</span>';
        }

        const idEscapado = String(p.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

        return `
        <div class="product-card" onclick="${esgotado ? '' : `abrirVariacoes('${idEscapado}')`}" style="${estiloCard}">
            ${badge}
            <div class="product-img" style="position: relative; width: 100%; height: 180px; background: #f8fafc; overflow: hidden; display: flex; align-items: center; justify-content: center;">
                <span style="position: absolute; top: 10px; left: 10px; background: rgba(15, 23, 42, 0.82); color: #ffffff; font-size: 10px; padding: 3px 8px; border-radius: 6px; font-weight: 600; letter-spacing: 0.5px; z-index: 10;">
                    ${p.sku || 'N/A'}
                </span>
                <img src="http://localhost:3000/${p.imagem_principal || 'admin/img/sem-foto.jpg'}" alt="${p.nome}" decoding="async" style="width: 100%; height: 100%; object-fit: cover; display: block;">
            </div>
            <div class="product-info" style="display: flex; flex-direction: column; padding: 12px 14px; text-align: left; background: #ffffff;">
                <strong class="product-name" style="font-size: 13px; line-height: 1.4; color: #1e293b; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; text-overflow: ellipsis; font-weight: 600;">
                    ${p.nome}
                </strong>
                ${precoHTML}
            </div>
        </div>
    `;
    }).join('');
}

// ==================================================================
// MODAL DE VARIAÇÕES - DESIGN DEFINITIVO
// ==================================================================

let produtoModalAtual = null;
let corSelecionadaDuasColunas = null;
let tamanhoSelecionadoDuasColunas = null;

function formatarPrecoVariacao(produto) {
    const temPromo = produto && produto.preco_promocional && parseFloat(produto.preco_promocional) > 0;
    const valor = temPromo ? parseFloat(produto.preco_promocional) : parseFloat(produto?.preco || 0);
    return valor.toFixed(2).replace('.', ',');
}

function obterCorBolha(corNome) {
    const corLower = String(corNome || '').toLowerCase();
    if (corLower.includes('preto') || corLower.includes('black')) return '#0f172a';
    if (corLower.includes('branco') || corLower.includes('white')) return '#f8fafc';
    if (corLower.includes('vermelho') || corLower.includes('red')) return '#ef4444';
    if (corLower.includes('azul claro') || corLower.includes('sky')) return '#38bdf8';
    if (corLower.includes('azul') || corLower.includes('blue')) return '#2563eb';
    if (corLower.includes('verde limão') || corLower.includes('lima') || corLower.includes('lime')) return '#84cc16';
    if (corLower.includes('verde claro') || corLower.includes('menta')) return '#4ade80';
    if (corLower.includes('verde') || corLower.includes('green')) return '#059669';
    if (corLower.includes('amarelo') || corLower.includes('manteiga') || corLower.includes('yellow')) return '#eab308';
    if (corLower.includes('rosa') || corLower.includes('pink')) return '#ec4899';
    if (corLower.includes('cinza') || corLower.includes('gray')) return '#64748b';
    if (corLower.includes('nude') || corLower.includes('bege')) return '#e7d3b8';
    if (corLower.includes('caramelo') || corLower.includes('marrom') || corLower.includes('brown')) return '#92400e';
    if (corLower.includes('salmão') || corLower.includes('coral')) return '#fb7185';
    return '#94a3b8';
}

function eTamanhoUnico(variacoes) {
    const tamanhos = [...new Set((variacoes || []).map(v => String(v.tamanho || '').trim().toUpperCase()).filter(Boolean))];
    return tamanhos.length === 1 && (tamanhos[0] === 'ÚNICO' || tamanhos[0] === 'UNICO' || tamanhos[0] === 'U');
}

function atualizarResumoEstoqueModal(produto) {
    const estoqueDisplay = document.getElementById('estoque-display');
    if (!estoqueDisplay || !produto) return;

    const variacoes = Array.isArray(produto.variacoes) ? produto.variacoes : [];
    const totalGeralUnidades = variacoes.reduce((acc, v) => acc + (parseInt(v.estoque, 10) || 0), 0);

    const variacaoAtiva = variacoes.find(
        v => v.cor === corSelecionadaDuasColunas &&
             String(v.tamanho || '').toUpperCase() === String(tamanhoSelecionadoDuasColunas || '').toUpperCase()
    );
    const estAtivo = variacaoAtiva ? (parseInt(variacaoAtiva.estoque, 10) || 0) : 0;

    let linhaPrincipal = corSelecionadaDuasColunas || '-';
    if (tamanhoSelecionadoDuasColunas) {
        linhaPrincipal += ' · ' + tamanhoSelecionadoDuasColunas + (variacaoAtiva ? ' (' + estAtivo + ' un.)' : '');
    } else if (!eTamanhoUnico(variacoes)) {
        linhaPrincipal += ' · Escolha o tamanho';
    }

    estoqueDisplay.innerHTML =
        '<strong style="color:#34d399; font-size:14px; font-weight:900; display:block;">' +
        linhaPrincipal +
        '</strong>' +
        '<span style="color:#cbd5e1; font-size:11px; font-weight:600;">' +
        totalGeralUnidades + ' un. no total do produto</span>';
}

function renderizarDuasColunasModal(produto, precoFormatado) {
    const coresArea = document.getElementById('cores-tabs-area');
    const tamanhosArea = document.getElementById('tamanhos-grid-area');
    const variacoes = Array.isArray(produto.variacoes) ? produto.variacoes : [];

    const coresUnicas = [...new Set(variacoes.map(v => v.cor).filter(Boolean))];
    const ordem = ['PP', 'P', 'M', 'G', 'GG', 'G1', 'G2', 'G3', 'GGG', 'ÚNICO', 'UNICO'];
    const tamanhosUnicos = [...new Set(variacoes.map(v => v.tamanho).filter(Boolean))].sort(function (a, b) {
        const ta = String(a).toUpperCase().trim();
        const tb = String(b).toUpperCase().trim();
        const ia = ordem.indexOf(ta);
        const ib = ordem.indexOf(tb);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return ta.localeCompare(tb);
    });

    const ehUnico = eTamanhoUnico(variacoes);

    if (coresArea) {
        if (ehUnico) {
            const tamLabel = tamanhosUnicos[0] || 'ÚNICO';
            coresArea.style.display = 'flex';
            coresArea.style.flexDirection = 'column';
            coresArea.style.gap = '10px';
            coresArea.style.maxHeight = 'none';
            coresArea.style.overflowY = 'visible';
            coresArea.style.padding = '4px 0';

            coresArea.innerHTML =
                '<div style="background:#0f172a; color:#ffffff; border-radius:14px; padding:16px; display:flex; flex-direction:column; justify-content:center; gap:4px;">' +
                '<span style="font-size:10px; font-weight:800; letter-spacing:0.08em; text-transform:uppercase; color:#94a3b8;">Tamanho</span>' +
                '<strong style="font-size:22px; font-weight:900; color:#34d399;">' + tamLabel + '</strong>' +
                '<span style="font-size:11px; color:#cbd5e1;">Clique na cor para adicionar</span>' +
                '</div>';
        } else {
            coresArea.style.display = 'grid';
            coresArea.style.gridTemplateColumns = 'repeat(auto-fill, minmax(132px, 1fr))';
            coresArea.style.gap = '6px';
            coresArea.style.maxHeight = 'none';
            coresArea.style.overflowY = 'visible';
            coresArea.style.padding = '4px 0';

            coresArea.innerHTML =
                '<div style="grid-column:1/-1; font-size:11px; font-weight:800; text-transform:uppercase; color:#64748b; padding:0 2px;">1. Selecione a cor (' + coresUnicas.length + ')</div>' +
                coresUnicas.map(function (cor) {
                    const ativo = cor === corSelecionadaDuasColunas;
                    const qtdCor = variacoes
                        .filter(v => v.cor === cor)
                        .reduce((acc, v) => acc + (parseInt(v.estoque, 10) || 0), 0);
                    const corColor = obterCorBolha(cor);
                    const corJs = String(cor).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

                    return (
                        '<button type="button" class="cor-tab ' + (ativo ? 'active' : '') + '" ' +
                        'onclick="selecionarCorColuna(\'' + corJs + '\')" ' +
                        'style="width:100%; display:flex; align-items:center; justify-content:space-between; gap:6px; padding:7px 9px; border-radius:10px; cursor:pointer; font-size:11px; font-weight:700; text-align:left; font-variant-numeric:tabular-nums; ' +
                        'background:' + (ativo ? '#0f172a' : '#ffffff') + '; border:1.5px solid ' + (ativo ? '#0f172a' : '#cbd5e1') + '; color:' + (ativo ? '#ffffff' : '#1e293b') + ';">' +
                        '<span style="display:flex; align-items:center; gap:6px; min-width:0;">' +
                        '<span style="width:9px; height:9px; border-radius:50%; flex-shrink:0; border:1px solid rgba(15,23,42,0.22); background:' + corColor + ';"></span>' +
                        '<span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + cor + '</span>' +
                        '</span>' +
                        '<span style="font-size:10px; font-weight:800; padding:2px 6px; border-radius:999px; flex-shrink:0; ' +
                        'background:' + (ativo ? 'rgba(255,255,255,0.16)' : '#f1f5f9') + '; color:' + (ativo ? '#ffffff' : (qtdCor > 0 ? '#0f172a' : '#94a3b8')) + ';">' +
                        qtdCor + ' un.</span>' +
                        '</button>'
                    );
                }).join('');
        }
    }

    if (tamanhosArea) {
        tamanhosArea.style.display = 'grid';
        tamanhosArea.style.gridTemplateColumns = 'repeat(auto-fill, minmax(118px, 1fr))';
        tamanhosArea.style.gap = '10px';
        tamanhosArea.style.maxHeight = 'none';
        tamanhosArea.style.overflowY = 'visible';
        tamanhosArea.style.padding = '4px 0';

        if (ehUnico) {
            tamanhosArea.innerHTML = coresUnicas.map(function (cor) {
                const vCor = variacoes.find(v => v.cor === cor);
                const estoque = vCor ? (parseInt(vCor.estoque, 10) || 0) : 0;
                const temEstoque = estoque > 0;
                const corColor = obterCorBolha(cor);
                const skuJs = String(vCor?.sku_variacao || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                const idJs = String(produto.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

                const badgeBg = !temEstoque ? '#fee2e2' : (estoque <= 3 ? '#fef3c7' : '#ecfdf5');
                const badgeColor = !temEstoque ? '#b91c1c' : (estoque <= 3 ? '#92400e' : '#047857');
                const badgeTexto = !temEstoque ? 'ESGOTADO' : estoque + ' un.';

                return (
                    '<button type="button" class="tamanho-card" ' + (temEstoque ? 'onclick="adicionarAoCarrinho(\'' + idJs + '\', \'' + skuJs + '\')"' : 'disabled') + ' ' +
                    'style="background:' + (temEstoque ? '#ffffff' : '#f8fafc') + '; border:1.5px solid ' + (temEstoque ? '#cbd5e1' : '#e2e8f0') + '; border-radius:12px; padding:12px 10px; text-align:center; cursor:' + (temEstoque ? 'pointer' : 'not-allowed') + '; opacity:' + (temEstoque ? '1' : '0.45') + '; display:flex; flex-direction:column; align-items:center; justify-content:space-between; gap:5px; min-height:112px; font-variant-numeric:tabular-nums;">' +
                    '<span style="display:flex; align-items:center; gap:6px; font-size:13px; font-weight:800; color:#0f172a;">' +
                    '<span style="width:10px; height:10px; border-radius:50%; border:1px solid rgba(15,23,42,0.22); background:' + corColor + ';"></span>' +
                    '<span>' + cor + '</span>' +
                    '</span>' +
                    '<span style="font-size:9px; font-family:monospace; color:#475569; background:#f1f5f9; padding:2px 6px; border-radius:4px;">' + (vCor?.sku_variacao || '') + '</span>' +
                    '<span style="font-size:13px; font-weight:800; color:#059669;">R$ ' + precoFormatado + '</span>' +
                    '<span style="font-size:10px; font-weight:800; padding:3px 8px; border-radius:999px; background:' + badgeBg + '; color:' + badgeColor + ';">' + badgeTexto + '</span>' +
                    '</button>'
                );
            }).join('');
        } else {
            tamanhosArea.innerHTML =
                '<div style="grid-column:1/-1; font-size:11px; font-weight:800; text-transform:uppercase; color:#64748b; padding:0 2px;">2. Clique no tamanho para adicionar (' + (corSelecionadaDuasColunas || '-') + ')</div>' +
                tamanhosUnicos.map(function (tam) {
                    const vExata = variacoes.find(
                        v => v.cor === corSelecionadaDuasColunas &&
                             String(v.tamanho || '').toUpperCase() === String(tam).toUpperCase()
                    );
                    const estExato = vExata ? (parseInt(vExata.estoque, 10) || 0) : 0;

                    const temEstoque = estExato > 0;
                    const skuAlvo = temEstoque ? vExata.sku_variacao : '';

                    const badgeBg = !temEstoque ? '#fee2e2' : (estExato <= 3 ? '#fef3c7' : '#ecfdf5');
                    const badgeColor = !temEstoque ? '#b91c1c' : (estExato <= 3 ? '#92400e' : '#047857');
                    const badgeTexto = !temEstoque ? 'SEM ESTOQUE' : estExato + ' un.';

                    const tamJs = String(tam).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                    const skuJs = String(skuAlvo || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
                    const idJs = String(produto.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

                    return (
                        '<button type="button" class="tamanho-card" ' + (temEstoque ? 'onclick="selecionarTamanhoColuna(\'' + tamJs + '\', \'' + idJs + '\', \'' + skuJs + '\')"' : 'disabled') + ' ' +
                        'style="background:' + (temEstoque ? '#ffffff' : '#f8fafc') + '; border:1.5px solid ' + (temEstoque ? '#cbd5e1' : '#e2e8f0') + '; border-radius:12px; padding:12px 10px; text-align:center; cursor:' + (temEstoque ? 'pointer' : 'not-allowed') + '; opacity:' + (temEstoque ? '1' : '0.45') + '; display:flex; flex-direction:column; align-items:center; justify-content:space-between; gap:5px; min-height:112px; font-variant-numeric:tabular-nums;">' +
                        '<span style="font-size:17px; font-weight:800; color:#0f172a;">' + tam + '</span>' +
                        '<span style="font-size:9px; font-family:monospace; color:#475569; background:#f1f5f9; padding:2px 6px; border-radius:4px;">' + (vExata?.sku_variacao || '-') + '</span>' +
                        '<span style="font-size:13px; font-weight:800; color:#059669;">R$ ' + precoFormatado + '</span>' +
                        '<span style="font-size:10px; font-weight:800; padding:3px 8px; border-radius:999px; background:' + badgeBg + '; color:' + badgeColor + ';">' + badgeTexto + '</span>' +
                        '</button>'
                    );
                }).join('');
        }
    }

    atualizarResumoEstoqueModal(produto);
}

function selecionarCorColuna(cor) {
    if (!produtoModalAtual) return;
    corSelecionadaDuasColunas = cor;
    tamanhoSelecionadoDuasColunas = null;
    renderizarDuasColunasModal(produtoModalAtual, formatarPrecoVariacao(produtoModalAtual));
}

function selecionarTamanhoColuna(tamanho, produtoId, skuAlvo) {
    if (!produtoModalAtual) return;
    tamanhoSelecionadoDuasColunas = tamanho;

    if (skuAlvo) {
        adicionarAoCarrinho(produtoId, skuAlvo);
    }
}

function abrirVariacoes(produtoId) {
    const produto = produtosData.find(p => String(p.id) === String(produtoId));
    if (!produto) return;

    produtoModalAtual = produto;

    const modal = document.getElementById('modal-variacoes');
    const titulo = document.getElementById('modal-titulo');
    const precoDisplay = document.getElementById('preco-display');

    const precoFormatado = formatarPrecoVariacao(produto);
    const variacoes = Array.isArray(produto.variacoes) ? produto.variacoes : [];
    const coresUnicas = [...new Set(variacoes.map(v => v.cor).filter(Boolean))];

    corSelecionadaDuasColunas = coresUnicas[0] || null;
    tamanhoSelecionadoDuasColunas = null;

    if (titulo) titulo.innerText = produto.nome;
    if (precoDisplay) precoDisplay.innerText = 'R$ ' + precoFormatado;

    renderizarDuasColunasModal(produto, precoFormatado);

    if (modal) {
        modal.style.background = 'rgba(15, 23, 42, 0.58)';
        modal.style.display = 'flex';
    }
}

function gerarTamanhos(variacoesDaCor, precoFormatado) {
    if (!produtoModalAtual) return '';
    renderizarDuasColunasModal(produtoModalAtual, precoFormatado);
    return document.getElementById('tamanhos-grid-area')?.innerHTML || '';
}

function trocarCor(cor) {
    selecionarCorColuna(cor);
}

function fecharModal() {
    const modal = document.getElementById('modal-variacoes');
    if (modal) modal.style.display = 'none';
    produtoModalAtual = null;
    corSelecionadaDuasColunas = null;
    tamanhoSelecionadoDuasColunas = null;
}

function atualizarCarrinho() {
    const container = document.getElementById('cart-items');
    const badge = document.querySelector('.badge-cart');

    if (!container || !badge) return;

    subtotalCarrinho = carrinho.reduce((acc, item) => acc + (item.preco * item.quantidade), 0);

    const totalItens = carrinho.reduce((acc, item) => acc + item.quantidade, 0);
    badge.innerText = `${totalItens} ${totalItens === 1 ? 'Item' : 'Itens'}`;

    if (carrinho.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:20px; color:#94a3b8;">Carrinho vazio</div>';
    } else {
        container.innerHTML = carrinho.map((item, index) => {
            const valorItem = item.preco * item.quantidade;
            return `
                <div class="cart-item" style="display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid #f1f5f9;">
                    <div style="flex: 1;">
                        <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                            <strong style="font-size: 14px; color: #1e293b;">${item.nome}</strong>
                            <span style="background: #f1f5f9; color: #64748b; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-family: monospace;">
                                ${item.sku_variacao || 'N/A'}
                            </span>
                        </div>
                        <small style="color: #64748b;">${item.variacaoInfo} (x${item.quantidade})</small>
                    </div>
                    <div style="text-align: right; min-width: 80px;">
                        <strong style="display: block; font-size: 14px; color: #1e293b;">R$ ${valorItem.toFixed(2).replace('.', ',')}</strong>
                        <button onclick="removerItem(${index})" style="background: none; border: none; color: #ef4444; cursor: pointer; padding: 4px; font-size: 16px;">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }

    calcularTotalComDesconto();
    calcularTroco();
}

function calcularTotalComDesconto() {
    const inputDesconto = document.getElementById('input-desconto');
    if (!inputDesconto) return;

    descontoAplicado = Math.max(0, parseFloat(inputDesconto.value) || 0);
    const totalComDesconto = Math.max(0, subtotalCarrinho - descontoAplicado);

    const subtotalFormatado = `R$ ${subtotalCarrinho.toFixed(2).replace('.', ',')}`;
    const descontoFormatado = `R$ ${descontoAplicado.toFixed(2).replace('.', ',')}`;
    const totalFormatado = `R$ ${totalComDesconto.toFixed(2).replace('.', ',')}`;

    const subtotalEl = document.getElementById('subtotal-valor');
    const descontoEl = document.getElementById('desconto-valor');
    const totalEl = document.getElementById('total-valor');

    if (subtotalEl) subtotalEl.innerText = subtotalFormatado;
    if (descontoEl) descontoEl.innerText = `- ${descontoFormatado}`;
    if (totalEl) totalEl.innerText = totalFormatado;
}

function carregarFormasPagamento() {
    fetch('http://localhost:3000/config-pdv')
        .then(res => res.json())
        .then(dados => {
            const container = document.getElementById('pagamento-options');
            if (!container || !dados.formaPagamento) return;

            const icones = {
                "dinheiro": "bi-cash-stack",
                "pix": "bi-qr-code",
                "cartao_credito": "bi-credit-card",
                "cartao_debito": "bi-credit-card-2-front"
            };

            container.innerHTML = dados.formaPagamento.map((forma, index) => {
                const iconeClasse = icones[forma.id] || "bi-wallet2";
                return `
                    <div class="pay-option ${index === 0 ? 'active' : ''}" 
                         data-tipo="${forma.id}" 
                         onclick="selecionarPagamento('${forma.id}')">
                        <i class="bi ${iconeClasse}"></i> ${forma.nome}
                    </div>
                `;
            }).join('');

            if (dados.formaPagamento.length > 0) {
                formaPagamentoSelecionada = dados.formaPagamento[0].id;
            }
        })
        .catch(err => console.error("Erro formas pagamento:", err));
}

function togglePaymentMenu() {
    const dropdown = document.getElementById('payment-dropdown');
    const seta = document.getElementById('seta-pagamento');

    if (dropdown.style.display === 'none' || dropdown.style.display === '') {
        dropdown.style.display = 'block';
        if (seta) seta.style.transform = 'rotate(180deg)';
    } else {
        dropdown.style.display = 'none';
        if (seta) seta.style.transform = 'rotate(0deg)';
    }
}

document.addEventListener('click', function (e) {
    const dropdown = document.getElementById('payment-dropdown');
    const btnPayment = document.querySelector('.payment-selected');

    if (dropdown && dropdown.style.display === 'block') {
        if (!dropdown.contains(e.target) && !btnPayment?.contains(e.target)) {
            dropdown.style.display = 'none';
            const seta = document.getElementById('seta-pagamento');
            if (seta) seta.style.transform = 'rotate(0deg)';
        }
    }
});

function selecionarPagamento(tipo) {
    formaPagamentoSelecionada = tipo;

    document.querySelectorAll('.payment-option').forEach(opt => {
        opt.classList.remove('active');
        opt.style.background = 'transparent';
    });

    const botaoClicado = document.querySelector(`.payment-option[data-tipo="${tipo}"]`);
    if (botaoClicado) {
        botaoClicado.style.background = '#f0fdf4';
    }

    const nomeEl = document.getElementById('nome-forma-pagamento');
    if (nomeEl) nomeEl.innerText = botaoClicado ? botaoClicado.innerText.trim() : tipo;

    const dropdown = document.getElementById('payment-dropdown');
    if (dropdown) dropdown.style.display = 'none';
    const seta = document.getElementById('seta-pagamento');
    if (seta) seta.style.transform = 'rotate(0deg)';

    const areasTroco = document.getElementsByClassName('troco-area');
    const areaTroco = areasTroco.length > 0 ? areasTroco[0] : document.getElementById('area-troco');

    if (areaTroco) {
        if (tipo === 'dinheiro') {
            areaTroco.style.display = 'block';
            setTimeout(() => {
                const inputRecebido = document.getElementById('valor-recebido');
                if (inputRecebido) inputRecebido.focus();
            }, 100);
        } else {
            areaTroco.style.display = 'none';
            const input = document.getElementById('valor-recebido');
            if (input) input.value = '';
            const labelTroco = document.getElementById('valor-troco');
            if (labelTroco) labelTroco.innerText = 'R$ 0,00';
        }
    }
}

function calcularTroco() {
    const totalEl = document.getElementById('total-valor');
    const trocoEl = document.getElementById('valor-troco');
    const recebidoEl = document.getElementById('valor-recebido');

    if (!totalEl || !trocoEl || !recebidoEl) return;

    const total = parseFloat(totalEl.innerText.replace('R$ ', '').replace(',', '.')) || 0;
    const recebido = parseFloat(recebidoEl.value) || 0;
    const troco = recebido - total;

    trocoEl.innerText = `R$ ${Math.max(0, troco).toFixed(2).replace('.', ',')}`;
}

async function carregarClientes() {
    try {
        const response = await fetch('http://localhost:3000/clientes');
        clientesData = await response.json();
        configurarBuscaCliente();
    } catch (err) {
        console.error("Erro ao carregar clientes:", err);
    }
}

function configurarBuscaCliente() {
    const inputBusca = document.getElementById('input-busca-cliente');
    const containerResultados = document.getElementById('cliente-results');

    if (!inputBusca || !containerResultados) return;

    inputBusca.addEventListener('input', function () {
        const termo = inputBusca.value.trim().toLowerCase();

        if (termo.length === 0) {
            containerResultados.style.display = 'none';
            containerResultados.innerHTML = '';
            return;
        }

        const listaClientes = clientesData.clientes || [];

        const filtrados = listaClientes.filter(c =>
            (c.nome && c.nome.toLowerCase().includes(termo)) ||
            (c.telefone && c.telefone.includes(termo))
        );

        if (filtrados.length === 0) {
            containerResultados.innerHTML = `<div class="cliente-item" style="color: var(--text-sub); cursor: default;">Nenhum cliente encontrado</div>`;
        } else {
            containerResultados.innerHTML = filtrados.map(c => `
                <div class="cliente-item" onclick="selecionarClientePorId('${c.id}')">
                    <i class="bi bi-person-fill"></i> 
                    <strong>${c.nome}</strong> ${c.telefone ? `<span style="color: var(--text-sub); font-size:11px;">(${c.telefone})</span>` : ''}
                </div>
            `).join('');
        }

        containerResultados.style.display = 'block';
    });

    document.addEventListener('click', function (e) {
        if (!inputBusca.contains(e.target) && !containerResultados.contains(e.target)) {
            containerResultados.style.display = 'none';
        }
    });
}

function selecionarClientePorId(id) {
    const listaClientes = clientesData.clientes || [];
    const cliente = listaClientes.find(c => c.id === id);

    if (cliente) {
        clienteSelecionado = { id: cliente.id, nome: cliente.nome, telefone: cliente.telefone };

        const inputBusca = document.getElementById('input-busca-cliente');
        const botaoLimpar = document.getElementById('limpar-busca-cliente');

        inputBusca.value = cliente.nome;
        inputBusca.disabled = true;
        inputBusca.style.backgroundColor = "#f0fdf4";
        inputBusca.style.fontWeight = "600";

        if (botaoLimpar) botaoLimpar.style.display = 'block';

        atualizarInfoCliente();
    }

    document.getElementById('cliente-results').style.display = 'none';
}

function resetarSelecaoCliente() {
    clienteSelecionado = null;

    const inputBusca = document.getElementById('input-busca-cliente');
    const botaoLimpar = document.getElementById('limpar-busca-cliente');

    inputBusca.value = '';
    inputBusca.disabled = false;
    inputBusca.style.backgroundColor = "transparent";
    inputBusca.style.fontWeight = "normal";

    if (botaoLimpar) botaoLimpar.style.display = 'none';

    atualizarInfoCliente();
    inputBusca.focus();
}

function atualizarInfoCliente() {
    const infoEl = document.getElementById('cliente-info');
    if (!infoEl) return;

    if (clienteSelecionado) {
        infoEl.innerHTML = `👤 Selecionado: ${clienteSelecionado.nome}${clienteSelecionado.telefone ? ` (${clienteSelecionado.telefone})` : ''}`;
        infoEl.style.color = 'var(--success)';
    } else {
        infoEl.innerHTML = 'Cliente avulso - sem cadastro';
        infoEl.style.color = '#71717a';
    }
}

function toggleClienteForm() {
    const form = document.getElementById('form-novo-cliente');
    const existente = document.getElementById('cliente-existente');
    const btn = document.getElementById('btn-novo-cliente');

    if (mostrandoFormCliente) {
        form.style.display = 'none';
        existente.style.display = 'block';
        btn.innerHTML = '<i class="bi bi-plus-circle"></i>';
        mostrandoFormCliente = false;
    } else {
        form.style.display = 'block';
        existente.style.display = 'none';
        btn.innerHTML = '<i class="bi bi-x-circle"></i>';
        document.getElementById('cliente-nome').focus();
        mostrandoFormCliente = true;
    }
}

document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'cliente-telefone') {
        let input = e.target;
        let valor = input.value.replace(/\D/g, "");

        if (valor.length > 11) {
            valor = valor.substring(0, 11);
        }

        if (valor.length > 6) {
            input.value = `(${valor.substring(0, 2)}) ${valor.substring(2, 7)}-${valor.substring(7)}`;
        } else if (valor.length > 2) {
            input.value = `(${valor.substring(0, 2)}) ${valor.substring(2)}`;
        } else if (valor.length > 0) {
            input.value = `(${valor})`;
        } else {
            input.value = "";
        }
    }
});

async function salvarNovoCliente() {
    const nome = document.getElementById('cliente-nome').value.trim();
    const telefone = document.getElementById('cliente-telefone').value.trim();

    if (!nome) {
        alert("Nome do cliente é obrigatório!");
        document.getElementById('cliente-nome').focus();
        return;
    }

    try {
        const novoCliente = {
            nome: nome,
            telefone: telefone,
            email: "",
            endereco: "",
            dataNascimento: "",
            vip: 0,
            totalComprado: 0,
            ultimaCompra: new Date().toISOString().split('T')[0],
            statusId: 1
        };

        const response = await fetch('http://localhost:3000/adicionar-cliente', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(novoCliente)
        });

        const result = await response.json();
        if (result.sucesso) {
            clienteSelecionado = { id: result.cliente.id, nome: result.cliente.nome, telefone: result.cliente.telefone };
            alert(`✅ Cliente "${nome}" cadastrado com sucesso!`);

            await carregarClientes();
            toggleClienteForm();
            limparFormCliente();
            atualizarInfoCliente();
        }
    } catch (err) {
        alert("Erro ao salvar cliente!");
        console.error(err);
    }
}

function cancelarNovoCliente() {
    toggleClienteForm();
    limparFormCliente();
}

function limparFormCliente() {
    document.getElementById('cliente-nome').value = '';
    document.getElementById('cliente-telefone').value = '';
}

function mostrarNotificacao(mensagem, tipo = 'sucesso', detalhes = null) {
    const notifExistente = document.getElementById('notificacao-pdv');
    if (notifExistente) notifExistente.remove();

    const temas = {
        sucesso: {
            bg: 'rgba(15, 23, 42, 0.96)',
            texto: '#ffffff',
            destaque: '#34d399',
            borda: '#10b981',
            pillBg: 'rgba(255, 255, 255, 0.08)',
            icone: '<i class="bi bi-check-lg"></i>'
        },
        erro: {
            bg: 'rgba(15, 23, 42, 0.96)',
            texto: '#ffffff',
            destaque: '#f87171',
            borda: '#ef4444',
            pillBg: 'rgba(239, 68, 68, 0.14)',
            icone: '<i class="bi bi-x-lg"></i>'
        },
        aviso: {
            bg: 'rgba(15, 23, 42, 0.96)',
            texto: '#ffffff',
            destaque: '#fbbf24',
            borda: '#f59e0b',
            pillBg: 'rgba(245, 158, 11, 0.14)',
            icone: '<i class="bi bi-exclamation-triangle"></i>'
        },
        info: {
            bg: 'rgba(15, 23, 42, 0.96)',
            texto: '#ffffff',
            destaque: '#60a5fa',
            borda: '#3b82f6',
            pillBg: 'rgba(59, 130, 246, 0.14)',
            icone: '<i class="bi bi-info-lg"></i>'
        }
    };

    const t = temas[tipo] || temas.sucesso;

    const notif = document.createElement('div');
    notif.id = 'notificacao-pdv';
    notif.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: min(410px, calc(100vw - 32px));
        background: ${t.bg};
        color: ${t.texto};
        padding: 24px 26px;
        border-radius: 22px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-top: 5px solid ${t.borda};
        font-family: inherit;
        font-variant-numeric: tabular-nums;
        box-shadow: 0 30px 75px rgba(15, 23, 42, 0.45);
        z-index: 10050;
        text-align: center;
        overflow: hidden;
        animation: notifAparecer 0.25s cubic-bezier(0.16, 1, 0.3, 1);
    `;

    const idBadge = detalhes?.vendaId && detalhes.vendaId !== 'N/A'
        ? `<span style="font-size:11px; font-family:monospace; color:#94a3b8; font-weight:700;">#${String(detalhes.vendaId).slice(-6).toUpperCase()}</span>`
        : '';

    const valorHtml = detalhes?.total !== undefined
        ? `<div style="font-size:34px; font-weight:900; color:#ffffff; line-height:1.1; margin:10px 0 14px;">R$ ${Number(detalhes.total || 0).toFixed(2).replace('.', ',')}</div>`
        : `<div style="font-size:17px; font-weight:700; margin:12px 0 4px; white-space:pre-line;">${mensagem}</div>`;

    const pills = [];
    if (detalhes?.cliente) pills.push(`<span style="background:${t.pillBg}; padding:5px 11px; border-radius:999px; font-size:12px; color:#e2e8f0; font-weight:600;"><i class="bi bi-person"></i> ${detalhes.cliente}</span>`);
    if (detalhes?.pagamento) pills.push(`<span style="background:${t.pillBg}; padding:5px 11px; border-radius:999px; font-size:12px; color:#e2e8f0; font-weight:600;"><i class="bi bi-wallet2"></i> ${String(detalhes.pagamento).replace(/_/g, ' ').toUpperCase()}</span>`);

    notif.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:6px;">
            <span style="display:inline-flex; align-items:center; gap:8px; font-size:12px; font-weight:800; letter-spacing:0.05em; text-transform:uppercase; color:${t.destaque};">
                <span style="width:32px; height:32px; border-radius:10px; background:${t.pillBg}; display:inline-flex; align-items:center; justify-content:center; font-size:16px;">${t.icone}</span>
                ${detalhes?.total !== undefined ? mensagem : ''}
            </span>
            ${idBadge}
        </div>
        ${valorHtml}
        ${pills.length ? `<div style="display:flex; justify-content:center; flex-wrap:wrap; gap:8px; margin-top:8px;">${pills.join('')}</div>` : ''}
        <div style="position:absolute; left:0; bottom:0; height:4px; width:100%; background:${t.borda}; transform-origin:left; animation:barraNotifPDV 2.4s linear forwards;"></div>
    `;

    document.body.appendChild(notif);

    setTimeout(() => {
        notif.style.opacity = '0';
        notif.style.transform = 'translate(-50%, -50%) scale(0.95)';
        notif.style.transition = 'all 0.25s ease';
        setTimeout(() => notif.remove(), 260);
    }, 2400);
}

const style = document.createElement('style');
style.textContent = `
    @keyframes notifAparecer {
        from { transform: translate(-50%, -50%) scale(0.9); opacity: 0; }
        to { transform: translate(-50%, -50%) scale(1); opacity: 1; }
    }
    @keyframes barraNotifPDV {
        from { transform: scaleX(1); }
        to { transform: scaleX(0); }
    }
`;
document.head.appendChild(style);

function removerItem(index) {
    if (carrinho[index]) {
        carrinho.splice(index, 1);
        atualizarCarrinho();
    }
}

function configurarBusca() {
    const inputBusca = document.getElementById('input-busca');
    if (!inputBusca) return;

    inputBusca.addEventListener('input', function (e) {
        const termo = e.target.value.toLowerCase().trim();
        const alvo = categoriaSelecionada.toUpperCase();

        const filtrados = produtosData.filter(p => {
            const siglaProd = obterSiglaCategoriaProduto(p).toUpperCase();
            const nomeCatProd = obterCategoriaProduto(p).toUpperCase();
            const bateCategoria =
                alvo === 'TODAS' ||
                siglaProd === alvo ||
                nomeCatProd === alvo;
            if (!bateCategoria) return false;

            const nomeMatch = (p.nome || '').toLowerCase().includes(termo);
            const skuBaseMatch = (p.sku || '').toLowerCase().includes(termo);
            const skuVariacaoMatch = p.variacoes?.some(v => (v.sku_variacao || '').toLowerCase().includes(termo));
            return nomeMatch || skuBaseMatch || skuVariacaoMatch;
        });
        renderizarGradeProdutos(filtrados, { pularBarraCategorias: true });
    });

    inputBusca.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();

            const termo = e.target.value.trim();
            if (!termo) return;

            let produtoEncontrado = null;
            let variacaoEncontrada = null;

            for (const p of produtosData) {
                const v = p.variacoes?.find(v => (v.sku_variacao || '').trim().toLowerCase() === termo.toLowerCase());
                if (v) {
                    produtoEncontrado = p;
                    variacaoEncontrada = v;
                    break;
                }
            }

            if (produtoEncontrado && variacaoEncontrada) {
                adicionarAoCarrinho(produtoEncontrado.id, variacaoEncontrada.sku_variacao);

                e.target.value = '';
                renderizarGradeProdutos(produtosData, { pularBarraCategorias: true });
                setTimeout(() => {
                    const inputAtual = cartFocusMode
                        ? document.getElementById('input-busca-focus')
                        : document.getElementById('input-busca');
                    if (inputAtual) {
                        inputAtual.value = '';
                        inputAtual.focus();
                    }
                }, 50);
            }
        }
    });
}

// ============================================================
// MODO FOCO DO CARRINHO — VALOR GIGANTE + CARD VERDE ATIVO
// ============================================================

function obterTextoClienteFoco() {
    if (clienteSelecionado && clienteSelecionado.nome) {
        return clienteSelecionado.nome;
    }
    return 'Cliente avulso';
}

function sincronizarBadgeClienteFoco() {
    const badge = document.getElementById('cliente-badge-topo-foco');
    if (!badge) return;

    const temCliente = Boolean(clienteSelecionado && clienteSelecionado.nome);
    badge.innerHTML = `<i class="bi ${temCliente ? 'bi-person-check-fill' : 'bi-person'}"></i> ${obterTextoClienteFoco()}`;
    badge.style.background = temCliente ? '#ecfdf5' : '#f1f5f9';
    badge.style.color = temCliente ? '#047857' : '#475569';
    badge.style.borderColor = temCliente ? '#a7f3d0' : '#e2e8f0';
}

function atualizarVisibilidadeBarraMistoFocus() {
    const btnMisto = document.getElementById('btn-abrir-pagamento-misto-focus');
    const cardsGrid = document.getElementById('cards-pagamento-focus');
    if (!btnMisto || !cardsGrid) return;

    const temCardSelecionado = Boolean(cardsGrid.querySelector('.foco-pay-card.selecionado'));
    btnMisto.style.display = (!modoPagamentoMistoAtivo && !temCardSelecionado) ? 'flex' : 'none';
}

function mostrarTodasFormasPagamentoFocus() {
    modoPagamentoMistoAtivo = false;
    formaPagamentoSelecionada = null;

    document.querySelectorAll('#cards-pagamento-focus .foco-pay-card').forEach(card => {
        card.classList.remove('selecionado');
        card.classList.remove('oculto');
        card.style.removeProperty('display');
        card.style.removeProperty('grid-column');
        card.style.removeProperty('background');
        card.style.removeProperty('border-color');
        card.style.removeProperty('color');
        card.style.removeProperty('box-shadow');
        card.querySelectorAll('.foco-pay-tag-ativo, .badge-card-selecionado').forEach(tag => tag.remove());
    });

    const btnTrocar = document.getElementById('btn-trocar-pagamento-focus');
    if (btnTrocar) btnTrocar.style.display = 'none';

    const areaTroco = document.getElementById('area-troco-focus');
    if (areaTroco) areaTroco.style.display = 'none';

    const barraNotas = document.getElementById('barra-notas-troco-focus');
    if (barraNotas) barraNotas.style.display = 'none';

    const inputRecebido = document.getElementById('valor-recebido-focus');
    if (inputRecebido) inputRecebido.value = '';

    const labelTroco = document.getElementById('valor-troco-focus');
    if (labelTroco) labelTroco.innerText = 'R$ 0,00';

    atualizarVisibilidadeBarraMistoFocus();
    renderizarPainelPagamentoMistoFocus();
}

function selecionarPagamentoFocus(tipo) {
    if (!tipo) {
        mostrarTodasFormasPagamentoFocus();
        return;
    }

    modoPagamentoMistoAtivo = false;
    pagamentosVenda = [];
    formaPagamentoSelecionada = tipo;

    const cards = document.querySelectorAll('#cards-pagamento-focus .foco-pay-card');
    cards.forEach(card => {
        const ehSelecionado = card.getAttribute('data-tipo') === tipo;
        card.querySelectorAll('.foco-pay-tag-ativo, .badge-card-selecionado').forEach(tag => tag.remove());

        if (ehSelecionado) {
            card.classList.remove('oculto');
            card.classList.add('selecionado');

            const tag = document.createElement('span');
            tag.className = 'foco-pay-tag-ativo';
            tag.textContent = '✓ SELECIONADO';
            card.appendChild(tag);
        } else {
            card.classList.remove('selecionado');
            card.classList.add('oculto');
        }
    });

    const btnTrocar = document.getElementById('btn-trocar-pagamento-focus');
    if (btnTrocar) btnTrocar.style.display = 'inline-flex';

    const areaTroco = document.getElementById('area-troco-focus');
    if (areaTroco) {
        if (tipo === 'dinheiro') {
            areaTroco.style.display = 'block';
            setTimeout(() => {
                document.getElementById('valor-recebido-focus')?.focus();
            }, 80);
        } else {
            areaTroco.style.display = 'none';
            const input = document.getElementById('valor-recebido-focus');
            if (input) input.value = '';
            const labelTroco = document.getElementById('valor-troco-focus');
            if (labelTroco) labelTroco.innerText = 'R$ 0,00';
        }
    }

    atualizarVisibilidadeBarraMistoFocus();
    renderizarPainelPagamentoMistoFocus();
}

function abrirModoPagamentoMistoFocus() {
    if (obterTotalLiquidoAtual() <= 0) {
        mostrarNotificacao('Adicione itens ao carrinho antes de usar pagamento misto.', 'aviso');
        return;
    }

    modoPagamentoMistoAtivo = true;
    formaPagamentoSelecionada = null;

    document.querySelectorAll('#cards-pagamento-focus .foco-pay-card').forEach(card => {
        card.classList.remove('selecionado');
        card.classList.add('oculto');
        card.style.setProperty('display', 'none', 'important');
        card.querySelectorAll('.foco-pay-tag-ativo, .badge-card-selecionado').forEach(el => el.remove());
    });

    const btnTrocar = document.getElementById('btn-trocar-pagamento-focus');
    if (btnTrocar) btnTrocar.style.display = 'none';

    const areaTroco = document.getElementById('area-troco-focus');
    if (areaTroco) areaTroco.style.display = 'none';

    const barraNotas = document.getElementById('barra-notas-troco-focus');
    if (barraNotas) barraNotas.style.display = 'none';

    atualizarVisibilidadeBarraMistoFocus();
    renderizarPainelPagamentoMistoFocus();

    setTimeout(() => {
        const inputMisto = document.getElementById('misto-valor-focus');
        const falta = Math.max(0, Number((obterTotalLiquidoAtual() - pagamentosVenda.reduce((a, p) => a + (parseFloat(p.valor) || 0), 0)).toFixed(2)));
        if (inputMisto && !inputMisto.value && falta > 0) {
            inputMisto.value = falta.toFixed(2);
        }
        inputMisto?.focus();
    }, 60);
}

function voltarDoPagamentoMistoFocus() {
    pagamentosVenda = [];
    modoPagamentoMistoAtivo = false;
    mostrarTodasFormasPagamentoFocus();
}

// ============================================================
// TECLADINHO DO DESCONTO NO MODO FOCO (5, 10, 20, Limpar, OK)
// ============================================================

function alternarTecladinhoDescontoFocus(forcarEstado = null) {
    const painel = document.getElementById('tecladinho-desconto-focus');
    if (!painel) return;

    const deveAbrir = forcarEstado !== null ? Boolean(forcarEstado) : painel.style.display === 'none';
    painel.style.display = deveAbrir ? 'block' : 'none';
}

function aplicarTeclaDescontoFocus(tecla) {
    const inputFocus = document.getElementById('input-desconto-focus');
    if (!inputFocus) return;

    let atual = String(inputFocus.value || '');

    if (tecla === 'LIMPAR') {
        atual = '';
    } else if (typeof tecla === 'string' && tecla.startsWith('+')) {
        const soma = parseFloat(tecla.replace('+', '').replace(',', '.')) || 0;
        const valorAtual = parseFloat(atual.replace(',', '.')) || 0;
        const novo = Number((valorAtual + soma).toFixed(2));
        atual = novo > 0 ? String(novo) : '';
    }

    inputFocus.value = atual;
    calcularTotalComDescontoFocus();
    if (formaPagamentoSelecionada === 'dinheiro' && typeof window.calcularTrocoFocus === 'function') {
        window.calcularTrocoFocus();
    }
}

function configurarTecladinhoDescontoFocus() {
    const blocoDesconto = document.getElementById('bloco-desconto-focus');
    const inputFocus = document.getElementById('input-desconto-focus');
    const painel = document.getElementById('tecladinho-desconto-focus');
    if (!blocoDesconto || !inputFocus || !painel) return;

    if (!blocoDesconto.dataset.boundTeclado) {
        blocoDesconto.addEventListener('click', function (e) {
            if (e.target.closest('#tecladinho-desconto-focus')) return;
            alternarTecladinhoDescontoFocus(true);
        });
        blocoDesconto.dataset.boundTeclado = '1';
    }

    if (!inputFocus.dataset.boundFocusTeclado) {
        inputFocus.addEventListener('focus', function () {
            alternarTecladinhoDescontoFocus(true);
        });
        inputFocus.dataset.boundFocusTeclado = '1';
    }
}

window.alternarTecladinhoDescontoFocus = alternarTecladinhoDescontoFocus;
window.aplicarTeclaDescontoFocus = aplicarTeclaDescontoFocus;

function ativarModoFocoCarrinho() {
    if (cartFocusMode) return;
    cartFocusMode = true;

    if (!document.getElementById('estilo-modo-foco-pdv')) {
        const styleFoco = document.createElement('style');
        styleFoco.id = 'estilo-modo-foco-pdv';
        styleFoco.textContent = `
            #cart-focus-overlay,
            #cart-focus-overlay * {
                box-sizing: border-box;
            }
            #cart-focus-overlay {
                display: none;
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.56);
                z-index: 9990;
            }
            #cart-focus-overlay.ativo {
                display: block;
            }
            #cart-container-focus {
                display: none;
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                width: min(1240px, 96vw) !important;
                max-width: 96vw !important;
                min-height: min(720px, 88vh);
                max-height: 94vh;
                overflow-y: auto;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-radius: 20px;
                padding: 24px 28px 28px;
                box-shadow: 0 30px 70px rgba(15, 23, 42, 0.34);
                z-index: 9995;
                font-family: inherit;
                font-variant-numeric: tabular-nums;
            }
            #cart-container-focus.ativo {
                display: block;
            }
            .foco-topbar {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 16px;
                padding-bottom: 18px;
                margin-bottom: 22px;
                border-bottom: 1px solid #e2e8f0;
                flex-wrap: wrap;
            }
            .foco-topbar-esquerda {
                display: flex;
                align-items: center;
                gap: 12px;
                flex-wrap: wrap;
            }
            .foco-cliente-pill {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 6px 13px;
                border-radius: 999px;
                font-size: 12px;
                font-weight: 700;
                border: 1px solid #e2e8f0;
                background: #f1f5f9;
                color: #475569;
            }
            .foco-valor-pagar-card {
                background: #0f172a;
                color: #ffffff;
                border-radius: 16px;
                padding: 18px 20px;
                margin-bottom: 14px;
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 14px;
                flex-wrap: wrap;
            }
            .foco-valor-pagar-label {
                display: block;
                font-size: 12px;
                font-weight: 800;
                letter-spacing: 0.08em;
                text-transform: uppercase;
                color: #94a3b8;
                margin-bottom: 3px;
            }
            #total-valor-focus {
                font-size: 42px !important;
                font-weight: 900 !important;
                color: #34d399 !important;
                line-height: 1 !important;
                white-space: nowrap;
            }
            .foco-grid {
                display: grid;
                grid-template-columns: minmax(0, 1.38fr) minmax(350px, 0.92fr);
                gap: 26px;
                align-items: start;
                width: 100%;
            }
            .foco-col {
                min-width: 0;
                width: 100%;
            }
            .foco-pay-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 10px;
                min-height: 22px;
            }
            .foco-pay-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 11px;
                margin-bottom: 10px;
            }
            .foco-pay-card {
                display: flex;
                align-items: center;
                gap: 11px;
                padding: 15px 16px;
                background: #ffffff !important;
                border: 2px solid #cbd5e1 !important;
                border-radius: 12px;
                cursor: pointer;
                font-size: 14px;
                font-weight: 700;
                color: #1e293b !important;
                transition: all 0.15s ease;
                text-align: left;
                width: 100%;
            }
            .foco-pay-card:hover {
                border-color: #64748b !important;
                background: #f8fafc !important;
            }
            .foco-pay-card.selecionado {
                grid-column: 1 / -1 !important;
                background: #059669 !important;
                border-color: #047857 !important;
                color: #ffffff !important;
                box-shadow: 0 8px 20px rgba(5, 150, 105, 0.32) !important;
            }
            .foco-pay-card.selecionado i {
                color: #ffffff !important;
            }
            .foco-pay-tag-ativo {
                margin-left: auto;
                font-size: 11px;
                font-weight: 800;
                padding: 4px 10px;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.22);
                color: #ffffff;
            }
            .foco-pay-card.oculto {
                display: none !important;
            }
            .foco-pay-card i {
                font-size: 18px;
                flex-shrink: 0;
            }
            .foco-misto-barra-btn {
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                padding: 12px 15px;
                margin-bottom: 16px;
                background: #f8fafc;
                border: 1.5px dashed #94a3b8;
                border-radius: 12px;
                color: #0f172a;
                font-size: 13px;
                font-weight: 800;
                cursor: pointer;
                transition: all 0.15s ease;
            }
            .foco-misto-barra-btn:hover {
                background: #ecfdf5;
                border-color: #059669;
                color: #047857;
            }
            .misto-painel-novo {
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                border-radius: 14px;
                padding: 14px;
                margin-bottom: 16px;
                box-shadow: 0 4px 14px rgba(15, 23, 42, 0.05);
            }
            .misto-pills-grid {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 6px;
                margin-bottom: 10px;
            }
            .misto-pill-btn {
                padding: 9px 6px;
                border-radius: 9px;
                border: 1.5px solid #cbd5e1;
                background: #f8fafc;
                color: #1e293b;
                font-size: 11.5px;
                font-weight: 800;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 5px;
            }
            .misto-pill-btn.ativo {
                background: #0f172a;
                border-color: #0f172a;
                color: #ffffff;
            }
            .misto-notas-grid {
                display: grid;
                grid-template-columns: repeat(6, 1fr);
                gap: 5px;
                margin-bottom: 10px;
            }
            .misto-nota-btn {
                padding: 7px 3px;
                border-radius: 8px;
                border: 1px solid #cbd5e1;
                background: #f8fafc;
                color: #0f172a;
                font-size: 12px;
                font-weight: 800;
                cursor: pointer;
            }
            .misto-nota-btn:hover {
                background: #e2e8f0;
            }
            .tecladinho-desconto-box {
                display: none;
                margin-top: 10px;
                padding-top: 10px;
                border-top: 1px dashed #cbd5e1;
            }
            .tecladinho-atalhos {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 6px;
                margin-bottom: 6px;
            }
            .tecladinho-acoes-finais {
                display: grid;
                grid-template-columns: repeat(2, 1fr);
                gap: 6px;
            }
            .tecladinho-btn {
                padding: 9px 6px;
                border-radius: 8px;
                border: 1px solid #cbd5e1;
                background: #f8fafc;
                color: #0f172a;
                font-weight: 800;
                font-size: 13px;
                cursor: pointer;
            }
            .tecladinho-btn:hover {
                background: #e2e8f0;
            }
            @media (max-width: 900px) {
                #cart-container-focus {
                    width: 96vw !important;
                    min-height: auto;
                    padding: 18px;
                }
                .foco-grid {
                    grid-template-columns: minmax(0, 1fr);
                }
                #total-valor-focus {
                    font-size: 32px !important;
                }
                .misto-pills-grid {
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                }
            }
        `;
        document.head.appendChild(styleFoco);
    }

    let overlay = document.getElementById('cart-focus-overlay');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'cart-focus-overlay';
        overlay.className = 'cart-focus-overlay';
        overlay.onclick = desativarModoFocoCarrinho;
        document.body.appendChild(overlay);
    }

    let containerFocus = document.getElementById('cart-container-focus');
    if (!containerFocus) {
        containerFocus = document.createElement('div');
        containerFocus.id = 'cart-container-focus';
        containerFocus.className = 'cart-container-focus';

        containerFocus.innerHTML = `
            <div class="foco-topbar">
                <div class="foco-topbar-esquerda">
                    <div style="display: flex; align-items: center; gap: 10px;">
                        <span style="width: 36px; height: 36px; border-radius: 10px; background: #ecfdf5; color: #059669; display: inline-flex; align-items: center; justify-content: center; font-size: 17px;">
                            <i class="bi bi-cart-check-fill"></i>
                        </span>
                        <h3 style="margin: 0; font-size: 19px; font-weight: 800; color: #0f172a;">Nova Venda</h3>
                    </div>
                    <span id="cliente-badge-topo-foco" class="foco-cliente-pill">
                        <i class="bi bi-person"></i> ${obterTextoClienteFoco()}
                    </span>
                </div>

                <button type="button" onclick="desativarModoFocoCarrinho()" title="Minimizar (Esc)"
                    style="background: #f8fafc; color: #334155; border: 1px solid #cbd5e1; border-radius: 10px; padding: 9px 13px; cursor: pointer; font-size: 14px;">
                    <i class="bi bi-chevron-down"></i>
                </button>
            </div>

            <div class="foco-grid">
                <!-- ESQUERDA: LEITURA DE SKU + ITENS -->
                <div class="foco-col">
                    <div style="display: flex; align-items: center; gap: 10px; background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 10px 14px; margin-bottom: 16px;">
                        <i class="bi bi-upc-scan" style="font-size: 19px; color: #0f172a; flex-shrink: 0;"></i>
                        <input type="text" id="input-busca-focus" placeholder="Bipar código ou digitar SKU (Enter)..."
                            style="flex: 1; min-width: 0; border: none; background: transparent; font-size: 14px; color: #0f172a; outline: none;">
                        <button type="button" onclick="document.getElementById('input-busca-focus')?.focus()"
                            style="background: #e2e8f0; color: #1e293b; border: none; border-radius: 7px; padding: 6px 10px; cursor: pointer; flex-shrink: 0;">
                            <i class="bi bi-keyboard"></i>
                        </button>
                    </div>

                    <div id="cart-items-focus" style="min-height: 460px; max-height: 520px; overflow-y: auto; border: 1px solid #e2e8f0; border-radius: 14px; padding: 6px 16px; background: #ffffff;"></div>
                </div>

                <!-- DIREITA: VALOR A PAGAR + DESCONTO + RESUMO + PAGAMENTO + FINALIZAR -->
                <div class="foco-col" style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 16px; padding: 20px;">
                    <div class="foco-valor-pagar-card">
                        <div>
                            <span class="foco-valor-pagar-label">Valor a ser pago</span>
                            <small style="color: #cbd5e1; font-size: 12px;">Total líquido do pedido</small>
                        </div>
                        <span id="total-valor-focus">R$ 0,00</span>
                    </div>

                    <div id="bloco-desconto-focus" style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 11px; padding: 11px 14px; margin-bottom: 14px; cursor: pointer;">
                        <div style="display: flex; gap: 10px; align-items: center;">
                            <label for="input-desconto-focus" style="font-size: 13px; font-weight: 700; color: #334155; white-space: nowrap; cursor: pointer;">
                                <i class="bi bi-tag-fill" style="color: #64748b;"></i> Desconto
                            </label>
                            <input type="number" id="input-desconto-focus" placeholder="0,00"
                                style="flex: 1; min-width: 0; padding: 7px 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; text-align: right; font-weight: 700; color: #0f172a;"
                                oninput="calcularTotalComDescontoFocus()" step="0.01" min="0">
                            <span style="font-size: 12px; font-weight: 700; color: #64748b;">R$</span>
                            <button type="button" onclick="event.stopPropagation(); alternarTecladinhoDescontoFocus();" title="Abrir/fechar desconto rápido"
                                style="background: #f1f5f9; color: #0f172a; border: 1px solid #cbd5e1; border-radius: 7px; padding: 6px 9px; cursor: pointer; font-size: 12px; font-weight: 700;">
                                <i class="bi bi-tag"></i>
                            </button>
                        </div>

                        <div id="tecladinho-desconto-focus" class="tecladinho-desconto-box" onclick="event.stopPropagation()">
                            <div class="tecladinho-atalhos">
                                <button type="button" class="tecladinho-btn" style="background:#ecfdf5; border-color:#a7f3d0; color:#047857;" onclick="aplicarTeclaDescontoFocus('+5')">5</button>
                                <button type="button" class="tecladinho-btn" style="background:#ecfdf5; border-color:#a7f3d0; color:#047857;" onclick="aplicarTeclaDescontoFocus('+10')">10</button>
                                <button type="button" class="tecladinho-btn" style="background:#ecfdf5; border-color:#a7f3d0; color:#047857;" onclick="aplicarTeclaDescontoFocus('+20')">20</button>
                            </div>
                            <div class="tecladinho-acoes-finais">
                                <button type="button" class="tecladinho-btn" style="background:#fef2f2; border-color:#fecaca; color:#dc2626;" onclick="aplicarTeclaDescontoFocus('LIMPAR')">Limpar</button>
                                <button type="button" class="tecladinho-btn" style="background:#0f172a; border-color:#0f172a; color:#ffffff;" onclick="alternarTecladinhoDescontoFocus(false)">OK</button>
                            </div>
                        </div>
                    </div>

                    <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 11px; padding: 12px 15px; margin-bottom: 16px;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 13px; color: #64748b;">
                            <span>Subtotal</span>
                            <strong id="subtotal-valor-focus" style="color: #0f172a;">R$ 0,00</strong>
                        </div>
                        <div style="display: flex; justify-content: space-between; font-size: 13px; color: #ef4444;">
                            <span>Desconto</span>
                            <strong id="desconto-valor-focus">- R$ 0,00</strong>
                        </div>
                    </div>

                    <div class="foco-pay-header">
                        <span style="font-size: 11px; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; color: #64748b;">
                            Forma de Pagamento
                        </span>
                        <button type="button" id="btn-trocar-pagamento-focus" onclick="mostrarTodasFormasPagamentoFocus()"
                            style="display: none; align-items: center; gap: 4px; background: #ffffff; color: #334155; border: 1px solid #cbd5e1; border-radius: 7px; padding: 3px 9px; font-size: 11px; font-weight: 700; cursor: pointer;">
                            <i class="bi bi-arrow-repeat"></i> Trocar
                        </button>
                    </div>

                    <div class="foco-pay-grid" id="cards-pagamento-focus">
                        <button type="button" class="foco-pay-card" data-tipo="pix">
                            <i class="bi bi-qr-code"></i>
                            <span>PIX</span>
                        </button>
                        <button type="button" class="foco-pay-card" data-tipo="cartao_credito">
                            <i class="bi bi-credit-card"></i>
                            <span>Crédito</span>
                        </button>
                        <button type="button" class="foco-pay-card" data-tipo="cartao_debito">
                            <i class="bi bi-credit-card-2-front"></i>
                            <span>Débito</span>
                        </button>
                        <button type="button" class="foco-pay-card" data-tipo="dinheiro">
                            <i class="bi bi-cash-stack"></i>
                            <span>Dinheiro</span>
                        </button>
                    </div>

                    <button type="button" id="btn-abrir-pagamento-misto-focus" class="foco-misto-barra-btn" onclick="abrirModoPagamentoMistoFocus()">
                        <span style="display: inline-flex; align-items: center; gap: 8px;">
                            <i class="bi bi-plus-circle-fill" style="color: #059669; font-size: 15px;"></i>
                            Pagamento misto
                        </span>
                        <span style="font-size: 11px; color: #64748b; font-weight: 700;">2 ou 3 formas</span>
                    </button>

                    <div id="area-troco-focus" style="display: none; margin-bottom: 16px; background: #ffffff; padding: 13px 15px; border-radius: 11px; border: 1px solid #cbd5e1;">
                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; margin-bottom: 8px;">
                            <span style="font-size: 12px; font-weight: 700; color: #334155;">Valor Recebido:</span>
                            <input type="number" id="valor-recebido-focus" placeholder="0,00"
                                style="width: 120px; padding: 7px 10px; border-radius: 8px; border: 1px solid #cbd5e1; text-align: right; font-weight: 700;"
                                oninput="calcularTrocoFocus()">
                        </div>
                        <div style="display: flex; justify-content: space-between; align-items: center; color: #059669;">
                            <span style="font-size: 12px; font-weight: 700;">Troco:</span>
                            <strong id="valor-troco-focus" style="font-size: 16px;">R$ 0,00</strong>
                        </div>
                    </div>

                    <button type="button" onclick="finalizarVenda()"
                        style="width: 100%; padding: 15px 16px; border: none; border-radius: 12px; background: #059669; color: #ffffff; font-size: 14px; font-weight: 800; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 8px; box-shadow: 0 6px 16px rgba(5, 150, 105, 0.25);">
                        <i class="bi bi-check-circle-fill"></i> FINALIZAR (F5)
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(containerFocus);

        const gridPag = document.getElementById('cards-pagamento-focus');
        if (gridPag) {
            gridPag.addEventListener('click', function (e) {
                const card = e.target.closest('.foco-pay-card');
                if (!card) return;
                e.preventDefault();
                e.stopPropagation();
                const tipo = card.getAttribute('data-tipo');
                selecionarPagamentoFocus(tipo);
            });
        }
    }

    configurarBuscaFocus();
    configurarTecladinhoDescontoFocus();
    alternarTecladinhoDescontoFocus(false);
    sincronizarBadgeClienteFoco();
    atualizarCarrinhoFocus();

    if (modoPagamentoMistoAtivo || pagamentosVenda.length > 0) {
        abrirModoPagamentoMistoFocus();
    } else if (formaPagamentoSelecionada) {
        selecionarPagamentoFocus(formaPagamentoSelecionada);
    } else {
        mostrarTodasFormasPagamentoFocus();
    }

    overlay.classList.add('ativo');
    containerFocus.classList.add('ativo');

    setTimeout(() => {
        const inputFoco = document.getElementById('input-busca-focus');
        if (inputFoco) {
            inputFoco.value = '';
            inputFoco.focus();
        }
    }, 150);
}

function desativarModoFocoCarrinho() {
    if (!cartFocusMode) return;
    cartFocusMode = false;

    alternarTecladinhoDescontoFocus(false);
    const overlay = document.getElementById('cart-focus-overlay');
    const containerFocus = document.getElementById('cart-container-focus');

    if (overlay) overlay.classList.remove('ativo');
    if (containerFocus) containerFocus.classList.remove('ativo');
}

window.selecionarPagamentoFocus = selecionarPagamentoFocus;
window.mostrarTodasFormasPagamentoFocus = mostrarTodasFormasPagamentoFocus;
window.abrirModoPagamentoMistoFocus = abrirModoPagamentoMistoFocus;
window.voltarDoPagamentoMistoFocus = voltarDoPagamentoMistoFocus;

// ============================================================
// CONTROLE FINAL DOS CARDS DE PAGAMENTO NO MODO FOCO
// ============================================================

(function () {
    const NOTAS_TROCO = [5, 10, 20, 50, 100];

    function obterTotalFoco() {
        const totalFocusEl = document.getElementById('total-valor-focus');
        if (totalFocusEl && totalFocusEl.innerText) {
            return parseFloat(totalFocusEl.innerText.replace(/[^\d,.-]/g, '').replace(',', '.')) || 0;
        }
        return Math.max(0, (Number(subtotalCarrinho) || 0) - (Number(descontoAplicado) || 0));
    }

    function calcularTrocoFocus() {
        const inputRecebido = document.getElementById('valor-recebido-focus');
        const trocoEl = document.getElementById('valor-troco-focus');
        if (!inputRecebido || !trocoEl) return;

        const recebido = parseFloat(inputRecebido.value) || 0;
        const total = obterTotalFoco();
        const troco = Math.max(0, recebido - total);

        trocoEl.innerText = `R$ ${troco.toFixed(2).replace('.', ',')}`;
    }

    function limparValorRecebidoFocus() {
        const inputRecebido = document.getElementById('valor-recebido-focus');
        if (inputRecebido) {
            inputRecebido.value = '';
        }
        calcularTrocoFocus();
    }

    function somarNotaTrocoFocus(valorNota) {
        const inputRecebido = document.getElementById('valor-recebido-focus');
        if (!inputRecebido) return;

        const atual = parseFloat(inputRecebido.value) || 0;
        const novoValor = Number((atual + Number(valorNota || 0)).toFixed(2));
        inputRecebido.value = novoValor > 0 ? String(novoValor) : '';
        calcularTrocoFocus();
    }

    function preencherValorExatoFocus() {
        const inputRecebido = document.getElementById('valor-recebido-focus');
        if (!inputRecebido) return;

        const total = Number(obterTotalFoco().toFixed(2));
        inputRecebido.value = total > 0 ? total.toFixed(2) : '';
        calcularTrocoFocus();
    }

    function montarBotoesTrocoFocus() {
        const areaTroco = document.getElementById('area-troco-focus');
        const inputRecebido = document.getElementById('valor-recebido-focus');
        if (!areaTroco || !inputRecebido) return;

        let btnLimpar = document.getElementById('btn-limpar-troco-focus');
        if (!btnLimpar) {
            btnLimpar = document.createElement('button');
            btnLimpar.type = 'button';
            btnLimpar.id = 'btn-limpar-troco-focus';
            btnLimpar.title = 'Apagar valor recebido';
            btnLimpar.textContent = '×';
            btnLimpar.style.cssText =
                'width:34px; height:34px; border-radius:8px; border:1px solid #fecaca; background:#fef2f2; color:#dc2626; font-weight:900; font-size:17px; cursor:pointer; display:inline-flex; align-items:center; justify-content:center; flex-shrink:0;';
            btnLimpar.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                limparValorRecebidoFocus();
            });
            inputRecebido.insertAdjacentElement('afterend', btnLimpar);
        }

        let barraNotas = document.getElementById('barra-notas-troco-focus');
        if (!barraNotas) {
            barraNotas = document.createElement('div');
            barraNotas.id = 'barra-notas-troco-focus';
            barraNotas.style.cssText =
                'display:grid; grid-template-columns:repeat(6, 1fr); gap:6px; margin-bottom:10px;';

            NOTAS_TROCO.forEach((nota) => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.textContent = String(nota);
                btn.style.cssText =
                    'padding:9px 4px; border-radius:8px; border:1px solid #cbd5e1; background:#f8fafc; color:#0f172a; font-weight:800; font-size:13px; cursor:pointer;';

                btn.addEventListener('click', function (e) {
                    e.preventDefault();
                    e.stopPropagation();
                    somarNotaTrocoFocus(nota);
                });

                barraNotas.appendChild(btn);
            });

            const btnExato = document.createElement('button');
            btnExato.type = 'button';
            btnExato.id = 'btn-valor-exato-focus';
            btnExato.title = 'Preencher com o valor total da venda';
            btnExato.textContent = 'Exato';
            btnExato.style.cssText =
                'padding:9px 4px; border-radius:8px; border:1px solid #a7f3d0; background:#ecfdf5; color:#047857; font-weight:800; font-size:12px; cursor:pointer;';

            btnExato.addEventListener('click', function (e) {
                e.preventDefault();
                e.stopPropagation();
                preencherValorExatoFocus();
            });

            barraNotas.appendChild(btnExato);

            const linhaRecebido = inputRecebido.closest('div')?.parentElement;
            if (linhaRecebido && areaTroco.contains(linhaRecebido)) {
                linhaRecebido.insertAdjacentElement('afterend', barraNotas);
            } else {
                areaTroco.appendChild(barraNotas);
            }
        }

        if (!inputRecebido.dataset.listenerTrocoFocus) {
            inputRecebido.addEventListener('input', calcularTrocoFocus);
            inputRecebido.dataset.listenerTrocoFocus = '1';
        }
    }

    function ocultarAreaTrocoFocus() {
        const areaTroco = document.getElementById('area-troco-focus');
        const barraNotas = document.getElementById('barra-notas-troco-focus');
        if (barraNotas) barraNotas.style.display = 'none';
        if (areaTroco) areaTroco.style.display = 'none';
        limparValorRecebidoFocus();
    }

    function aplicarEstadoCardFoco(tipo) {
        const cards = document.querySelectorAll('#cards-pagamento-focus .foco-pay-card');
        if (!cards.length) return;

        modoPagamentoMistoAtivo = false;
        pagamentosVenda = [];
        renderizarPainelPagamentoMistoFocus();

        const areaTroco = document.getElementById('area-troco-focus');
        const btnTrocar = document.getElementById('btn-trocar-pagamento-focus');

        if (!tipo || formaPagamentoSelecionada === tipo) {
            formaPagamentoSelecionada = null;
            cards.forEach(card => {
                card.classList.remove('selecionado', 'oculto');
                card.style.setProperty('display', 'flex', 'important');
                card.style.setProperty('grid-column', 'auto', 'important');
                card.style.setProperty('background', '#ffffff', 'important');
                card.style.setProperty('border-color', '#cbd5e1', 'important');
                card.style.setProperty('color', '#1e293b', 'important');
                card.style.setProperty('box-shadow', 'none', 'important');
                card.querySelectorAll('.badge-card-selecionado, .foco-pay-tag-ativo').forEach(el => el.remove());
            });

            if (btnTrocar) btnTrocar.style.display = 'none';
            ocultarAreaTrocoFocus();
            atualizarVisibilidadeBarraMistoFocus();
            return;
        }

        formaPagamentoSelecionada = tipo;

        cards.forEach(card => {
            const ehEscolhido = card.getAttribute('data-tipo') === tipo;
            card.querySelectorAll('.badge-card-selecionado, .foco-pay-tag-ativo').forEach(el => el.remove());

            if (ehEscolhido) {
                card.classList.remove('oculto');
                card.classList.add('selecionado');
                card.style.setProperty('display', 'flex', 'important');
                card.style.setProperty('grid-column', '1 / -1', 'important');
                card.style.setProperty('background', '#059669', 'important');
                card.style.setProperty('border-color', '#047857', 'important');
                card.style.setProperty('color', '#ffffff', 'important');
                card.style.setProperty('box-shadow', '0 8px 20px rgba(5, 150, 105, 0.3)', 'important');

                const badge = document.createElement('span');
                badge.className = 'badge-card-selecionado';
                badge.textContent = '✓ Selecionado';
                badge.style.cssText = 'margin-left:auto; font-size:11px; font-weight:800; padding:4px 10px; border-radius:999px; background:rgba(255,255,255,0.22); color:#fff;';
                card.appendChild(badge);
            } else {
                card.classList.remove('selecionado');
                card.classList.add('oculto');
                card.style.setProperty('display', 'none', 'important');
                card.style.setProperty('grid-column', 'auto', 'important');
            }
        });

        if (btnTrocar) btnTrocar.style.display = 'inline-flex';
        atualizarVisibilidadeBarraMistoFocus();

        if (tipo === 'dinheiro') {
            montarBotoesTrocoFocus();
            const barraNotas = document.getElementById('barra-notas-troco-focus');
            if (barraNotas) barraNotas.style.display = 'grid';
            if (areaTroco) areaTroco.style.display = 'block';
            calcularTrocoFocus();
        } else {
            ocultarAreaTrocoFocus();
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        ocultarAreaTrocoFocus();
    });

    document.addEventListener('click', function (e) {
        const card = e.target.closest('#cards-pagamento-focus .foco-pay-card');
        if (!card) return;

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        const tipo = card.getAttribute('data-tipo');
        aplicarEstadoCardFoco(tipo);
    }, true);

    window.selecionarPagamentoFocus = aplicarEstadoCardFoco;
    window.mostrarTodasFormasPagamentoFocus = function () {
        aplicarEstadoCardFoco(null);
    };
    window.calcularTrocoFocus = calcularTrocoFocus;
})();

function reproduzirSomSucesso() {
    try {
        const context = new (window.AudioContext || window.webkitAudioContext)();
        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(880, context.currentTime);

        gain.gain.setValueAtTime(0.1, context.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, context.currentTime + 0.1);

        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start();
        oscillator.stop(context.currentTime + 0.1);
    } catch (e) {}
}

function calcularValorLiquidoVenda(v) {
    if (!v || typeof v !== 'object') return 0;

    const desconto = Math.max(0, parseFloat(v.desconto || 0));
    const brutoItens = Array.isArray(v.itens)
        ? v.itens.reduce((soma, item) => soma + ((parseFloat(item.preco) || 0) * (parseInt(item.quantidade, 10) || 1)), 0)
        : 0;
    const baseBruta = brutoItens > 0 ? brutoItens : parseFloat(v.subtotal || v.total || 0);

    let valorVenda = v.total !== undefined && v.total !== null
        ? parseFloat(v.total) || 0
        : Math.max(0, baseBruta - desconto);

    if (desconto > 0 && v.total !== undefined && v.total !== null && Math.abs((parseFloat(v.total) || 0) - baseBruta) < 0.01) {
        valorVenda = Math.max(0, baseBruta - desconto);
    }

    return Math.max(0, valorVenda);
}

async function atualizarResumoDiario() {
    try {
        const response = await fetch('http://localhost:3000/vendas-pdv');
        const vendasData = await response.json();

        const vendas = vendasData.vendas || [];

        const hojeLocal = new Date();
        const ano = hojeLocal.getFullYear();
        const mes = String(hojeLocal.getMonth() + 1).padStart(2, '0');
        const dia = String(hojeLocal.getDate()).padStart(2, '0');
        const hojeFormatado = `${ano}-${mes}-${dia}`;

        const vendasHoje = vendas.filter(v => {
            if (!v.data) return false;
            const dataLocalVenda = new Date(v.data);
            const anoV = dataLocalVenda.getFullYear();
            const mesV = String(dataLocalVenda.getMonth() + 1).padStart(2, '0');
            const diaV = String(dataLocalVenda.getDate()).padStart(2, '0');
            const dataVendaFormatada = `${anoV}-${mesV}-${diaV}`;

            return dataVendaFormatada === hojeFormatado;
        });

        const total = vendasHoje.reduce((acc, v) => acc + calcularValorLiquidoVenda(v), 0);

        const totalEl = document.getElementById('resumo-total-header');
        if (totalEl) {
            totalEl.innerText = `R$ ${total.toFixed(2).replace('.', ',')}`;
        }

    } catch (err) {
        console.error("Erro ao atualizar resumo:", err);
    }
}

let vendasCache = [];
let modalJaCarregado = false;

async function abrirModalHistorico() {
    const modal = document.getElementById('modal-historico');
    const listaVendas = document.getElementById('lista-vendas-dia');
    const filtroData = document.getElementById('filtro-data');

    if (!modal || !listaVendas) return;

    modal.style.display = 'flex';

    if (filtroData) {
        const hoje = new Date();
        const ano = hoje.getFullYear();
        const mes = String(hoje.getMonth() + 1).padStart(2, '0');
        const dia = String(hoje.getDate()).padStart(2, '0');
        filtroData.value = `${ano}-${mes}-${dia}`;
    }

    if (vendasCache.length > 0) {
        renderizarVendas();
        return;
    }

    listaVendas.innerHTML = '<p style="text-align:center; padding:40px; color:#666;">Carregando...</p>';

    try {
        const resVendas = await fetch('http://localhost:3000/vendas-pdv');
        const vendasData = await resVendas.json();

        vendasCache = vendasData.vendas || [];
        modalJaCarregado = true;

        renderizarVendas();
    } catch (err) {
        console.error("Erro ao carregar histórico:", err);
        modalJaCarregado = false;
        listaVendas.innerHTML = '<p style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar vendas. Tente novamente.</p>';
    }
}

function dataLocalISO(dataVal) {
    const d = new Date(dataVal);
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
}

function extrairDetalhesTrocaVenda(v) {
    if (!v || typeof v !== 'object') return { houveTroca: false, entrou: [], saiu: [] };

    const entrou = [];
    const saiu = [];

    const adicionarLista = (lista, destino) => {
        if (!Array.isArray(lista)) return;
        lista.forEach(item => {
            if (!item) return;
            destino.push({
                nome: item.nome || 'Produto',
                variacaoInfo: item.variacaoInfo || '-',
                sku_variacao: item.sku_variacao || '',
                quantidade: parseInt(item.quantidade, 10) || 1,
                preco: parseFloat(item.preco) || 0
            });
        });
    };

    adicionarLista(v.produtosRetorno, saiu);
    adicionarLista(v.itensDevolvidos, saiu);
    adicionarLista(v.devolvidos, saiu);

    if (v.produtoRetorno && typeof v.produtoRetorno === 'object') {
        saiu.push({
            nome: v.produtoRetorno.nome || 'Produto devolvido',
            variacaoInfo: v.produtoRetorno.variacaoInfo || '-',
            sku_variacao: v.produtoRetorno.sku_variacao || '',
            quantidade: parseInt(v.produtoRetorno.quantidade, 10) || 1,
            preco: parseFloat(v.produtoRetorno.preco) || 0
        });
    }

    adicionarLista(v.produtosNovos, entrou);
    adicionarLista(v.itensNovos, entrou);
    adicionarLista(v.novosProdutos, entrou);

    if (Array.isArray(v.historicoTrocas)) {
        v.historicoTrocas.forEach(tr => {
            if (!tr) return;
            adicionarLista(tr.produtosRetorno || tr.itensDevolvidos, saiu);
            if (tr.produtoRetorno && typeof tr.produtoRetorno === 'object') {
                saiu.push({
                    nome: tr.produtoRetorno.nome || 'Produto devolvido',
                    variacaoInfo: tr.produtoRetorno.variacaoInfo || '-',
                    sku_variacao: tr.produtoRetorno.sku_variacao || '',
                    quantidade: parseInt(tr.produtoRetorno.quantidade, 10) || 1,
                    preco: parseFloat(tr.produtoRetorno.preco) || 0
                });
            }
            adicionarLista(tr.produtosNovos || tr.itensNovos, entrou);
        });
    }

    const houveTroca =
        entrou.length > 0 ||
        saiu.length > 0 ||
        Boolean(v.troca) ||
        Boolean(v.teveTroca) ||
        String(v.tipo || '').toLowerCase().includes('troca') ||
        String(v.formaPagamento || '').toLowerCase().includes('troca');

    return { houveTroca, entrou, saiu };
}

function renderizarVendas() {
    const listaVendas = document.getElementById('lista-vendas-dia');
    const filtroData = document.getElementById('filtro-data');
    if (!listaVendas) return;

    let topoResumo = document.getElementById('resumo-topo-historico');
    if (!topoResumo && listaVendas.parentElement) {
        topoResumo = document.createElement('div');
        topoResumo.id = 'resumo-topo-historico';
        topoResumo.style.flexShrink = '0';
        listaVendas.parentElement.insertBefore(topoResumo, listaVendas);
    }

    const dataSelecionada = filtroData?.value || dataLocalISO(new Date());

    const vendasFiltradas = vendasCache
        .filter(v => v.data && dataLocalISO(v.data) === dataSelecionada)
        .sort((a, b) => new Date(b.data) - new Date(a.data));

    const partes = dataSelecionada.split('-');
    const dataFormatada = `${partes[2]}/${partes[1]}/${partes[0]}`;

    if (vendasFiltradas.length === 0) {
        if (topoResumo) topoResumo.innerHTML = '';
        listaVendas.innerHTML = `
            <div style="text-align:center; padding:42px 20px; background:#ffffff; border:1px solid #e2e8f0; border-radius:14px; color:#64748b;">
                <i class="bi bi-inbox" style="font-size:40px; display:block; margin-bottom:10px; color:#94a3b8;"></i>
                <div style="font-weight:700; color:#334155;">Nenhuma venda encontrada em ${dataFormatada}</div>
                <div style="font-size:12px; margin-top:4px;">Selecione outra data no filtro acima para consultar.</div>
            </div>
        `;
        return;
    }

    let totalDia = 0;
    let totalProdutosDia = 0;

    const cardsHtml = vendasFiltradas.map(v => {
        const hora = new Date(v.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const formaLabel = v.formaPagamento || 'N/A';
        const clienteTexto = v.clienteNome
            ? `${v.clienteNome}${v.clienteTelefone ? ` (${v.clienteTelefone})` : ''}`
            : 'Cliente avulso';
        const idEscapado = String(v.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");

        let pecasDaVenda = 0;

        const itensHtml = (v.itens || []).map(item => {
            const qtd = parseInt(item.quantidade, 10) || 1;
            const totalItemVenda = (parseFloat(item.preco) || 0) * qtd;
            pecasDaVenda += qtd;

            return `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; font-size:12.5px; padding:5px 0; border-bottom:1px dashed #e2e8f0;">
                    <div>
                        <strong>${qtd}x</strong> ${item.nome}
                        <span style="color:#64748b; font-size:12px;">(${item.variacaoInfo || '-'})</span>
                        <span style="background:#f1f5f9; color:#64748b; padding:2px 6px; border-radius:4px; font-size:10px; font-family:monospace; margin-left:6px;">
                            ${item.sku_variacao || 'N/A'}
                        </span>
                    </div>
                    <div style="text-align:right; flex-shrink:0;">
                        <strong>${totalItemVenda.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
                    </div>
                </div>
            `;
        }).join('');

        const infoTroca = extrairDetalhesTrocaVenda(v);

        let blocoTrocaHtml = '';
        if (infoTroca.houveTroca) {
            const renderLinhaTroca = (item, corBadge, prefixo) => {
                const qtd = parseInt(item.quantidade, 10) || 1;
                const val = (parseFloat(item.preco) || 0) * (item.preco > 0 && qtd > 1 ? 1 : qtd);
                return `
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12px; padding:4px 0;">
                        <span>
                            <strong style="color:${corBadge};">${prefixo} ${qtd}x</strong> ${item.nome}
                            <span style="color:#64748b;">(${item.variacaoInfo || '-'})</span>
                        </span>
                        <strong style="color:#334155;">${val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
                    </div>
                `;
            };

            const entrouHtml = infoTroca.entrou.length
                ? infoTroca.entrou.map(i => renderLinhaTroca(i, '#059669', '+ Entrou:')).join('')
                : '<div style="font-size:11.5px; color:#64748b;">Nenhum item novo registrado</div>';

            const saiuHtml = infoTroca.saiu.length
                ? infoTroca.saiu.map(i => renderLinhaTroca(i, '#dc2626', '- Saiu/Devolvido:')).join('')
                : '<div style="font-size:11.5px; color:#64748b;">Nenhum item devolvido registrado</div>';

            blocoTrocaHtml = `
                <div style="margin-top:10px; background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:10px 12px;">
                    <div style="font-size:11px; font-weight:800; text-transform:uppercase; color:#92400e; margin-bottom:6px;">
                        🔄 Detalhes da Troca
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px;">
                        <div style="background:#ffffff; border:1px solid #fecaca; border-radius:8px; padding:8px 10px;">
                            <div style="font-size:11px; font-weight:800; color:#b91c1c; margin-bottom:4px;">Devolvido pela cliente</div>
                            ${saiuHtml}
                        </div>
                        <div style="background:#ffffff; border:1px solid #bbf7d0; border-radius:8px; padding:8px 10px;">
                            <div style="font-size:11px; font-weight:800; color:#047857; margin-bottom:4px;">Produto que entrou / trocado</div>
                            ${entrouHtml}
                        </div>
                    </div>
                </div>
            `;
        }

        totalProdutosDia += pecasDaVenda;

        const desconto = parseFloat(v.desconto || 0);
        const finalVenda = calcularValorLiquidoVenda(v);

        totalDia += finalVenda;

        return `
            <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:16px 18px; margin-bottom:12px; box-shadow:0 2px 6px rgba(0,0,0,0.03);">
                <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; padding-bottom:10px; border-bottom:1px solid #f1f5f9;">
                    <div>
                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                            <strong style="color:#3b82f6;">#${String(v.id || '').slice(-6).toUpperCase()}</strong>
                            <span style="font-size:12px; color:#64748b; font-weight:600;">${hora}</span>
                            <span style="font-size:12px; color:#1e293b; font-weight:700;">• 👤 ${clienteTexto}</span>
                            ${infoTroca.houveTroca ? '<span style="font-size:11px; font-weight:800; padding:2px 8px; border-radius:999px; background:#fef3c7; color:#b45309; border:1px solid #fcd34d;">🔄 TROCA</span>' : ''}
                        </div>
                        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">
                            <span style="font-size:11px; font-weight:700; padding:3px 9px; border-radius:12px; background:#dcfce7; color:#166534;">💳 ${formaLabel}</span>
                            <span style="font-size:11px; font-weight:700; padding:3px 9px; border-radius:12px; background:#f1f5f9; color:#334155;">🛍️ ${pecasDaVenda} ${pecasDaVenda === 1 ? 'produto' : 'produtos'}</span>
                            <span onclick="event.stopPropagation(); iniciarTroca('${idEscapado}');"
                                  style="font-size:11px; font-weight:800; padding:3px 9px; border-radius:12px; background:#fffbeb; color:#b45309; border:1px solid #fcd34d; cursor:pointer;">
                                🔄 Trocar
                            </span>
                        </div>
                    </div>
                    <div style="text-align:right; flex-shrink:0;">
                        ${desconto > 0 ? `<div style="font-size:12px; color:#ef4444; font-weight:600;">Desconto: - ${desconto.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</div>` : ''}
                        <div style="font-size:18px; font-weight:800; color:#10b981; margin-top:2px;">${finalVenda.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</div>
                    </div>
                </div>
                <div style="margin-top:10px; display:flex; flex-direction:column; gap:6px;">
                    ${itensHtml || '<div style="font-size:12px; color:#94a3b8;">Sem itens detalhados</div>'}
                </div>
                ${blocoTrocaHtml}
            </div>
        `;
    }).join('');

    const resumoHtml = `
        <div style="background:#0f172a; color:#ffffff; padding:14px 18px; border-radius:14px; margin-bottom:14px; display:flex; justify-content:space-between; align-items:center; gap:12px;">
            <div>
                <div style="font-size:14px; font-weight:800;">📅 ${dataFormatada}</div>
                <div style="font-size:11px; color:#cbd5e1; margin-top:3px; font-weight:600;">
                    ${vendasFiltradas.length} ${vendasFiltradas.length === 1 ? 'venda' : 'vendas'} • ${totalProdutosDia} ${totalProdutosDia === 1 ? 'produto' : 'produtos'}
                </div>
            </div>
            <div style="font-size:18px; font-weight:900; color:#34d399;">
                ${totalDia.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </div>
        </div>
    `;

    if (topoResumo) {
        topoResumo.innerHTML = resumoHtml;
        listaVendas.innerHTML = cardsHtml;
    } else {
        listaVendas.innerHTML = resumoHtml + cardsHtml;
    }
}

function filtrarVendasPorData() {
    renderizarVendas();
}

function fecharModalHistorico() {
    const modal = document.getElementById('modal-historico');
    if (modal) modal.style.display = 'none';
}

// ============================================================
// TROCA DE PRODUTOS — DESIGN FOCUS + VALE-TROCA + SENHA 1234
// ============================================================

let vendaSelecionadaParaTroca = null;
let produtoParaTrocar = null;
let produtosNovosTroca = [];
let formaPagamentoTroca = null;

(function () {
    const SENHA_GERENTE_PADRAO = '1234';
    let vendaAtualTroca = null;
    let itensRetornoSelecionados = [];
    let itensNovosSelecionados = [];
    let modalidadeTroca = 'produto';

    function fmtBRL(v) {
        return `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;
    }

    function gerarCodigoVale(vendaId) {
        const sufixo = (vendaId || 'PDV').toString().replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase() || 'PDV';
        const aleatorio = Math.floor(1000 + Math.random() * 9000);
        return `VALE-${sufixo}-${aleatorio}`;
    }

    function garantirEstilosTroca() {
        if (document.getElementById('estilo-troca-focus-er')) return;
        const style = document.createElement('style');
        style.id = 'estilo-troca-focus-er';
        style.textContent = `
            #modal-troca-overlay,
            #modal-troca-overlay * {
                box-sizing: border-box;
                font-variant-numeric: tabular-nums;
            }
            #modal-troca-overlay {
                display: none;
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.52);
                z-index: 9992;
                justify-content: center;
                align-items: center;
                padding: 16px;
            }
            #modal-troca-overlay.ativo {
                display: flex;
            }
            #modal-troca-box {
                width: min(1220px, 96vw);
                max-height: 93vh;
                overflow-y: auto;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                border-radius: 20px;
                padding: 22px 26px 26px;
                box-shadow: 0 30px 70px rgba(15, 23, 42, 0.32);
            }
            .troca-topbar {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 14px;
                padding-bottom: 16px;
                margin-bottom: 20px;
                border-bottom: 1px solid #e2e8f0;
                flex-wrap: wrap;
            }
            .troca-modo-switch {
                display: inline-flex;
                background: #e2e8f0;
                padding: 4px;
                border-radius: 11px;
                gap: 4px;
            }
            .troca-modo-btn {
                border: none;
                background: transparent;
                color: #475569;
                padding: 8px 14px;
                border-radius: 8px;
                font-size: 12px;
                font-weight: 800;
                cursor: pointer;
                transition: all 0.15s ease;
            }
            .troca-modo-btn.ativo {
                background: #0f172a;
                color: #ffffff;
                box-shadow: 0 2px 8px rgba(15, 23, 42, 0.18);
            }
            .troca-grid {
                display: grid;
                grid-template-columns: minmax(0, 1.32fr) minmax(350px, 0.98fr);
                gap: 24px;
                align-items: start;
            }
            .troca-card-item {
                display: flex;
                justify-content: space-between;
                align-items: center;
                gap: 10px;
                padding: 11px 13px;
                border: 1.5px solid #e2e8f0;
                border-radius: 12px;
                background: #ffffff;
                cursor: pointer;
                margin-bottom: 8px;
                transition: all 0.15s ease;
            }
            .troca-card-item:hover {
                border-color: #94a3b8;
            }
            .troca-card-item.selecionado-retorno {
                border-color: #ef4444;
                background: #fef2f2;
            }
            .troca-resultados-dropdown {
                display: none;
                margin-top: 8px;
                max-height: 220px;
                overflow-y: auto;
                border: 1px solid #cbd5e1;
                border-radius: 10px;
                background: #ffffff;
            }
            .troca-resultados-dropdown.ativo {
                display: block;
            }
            .troca-resumo-box {
                background: #0f172a;
                color: #ffffff;
                border-radius: 15px;
                padding: 16px 18px;
                margin-bottom: 14px;
                box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14);
            }
            .troca-resumo-linha {
                display: flex;
                justify-content: space-between;
                align-items: center;
                font-size: 13px;
                color: #cbd5e1;
                margin-bottom: 8px;
            }
            .troca-diferenca-destaque {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding-top: 10px;
                border-top: 1px solid rgba(148, 163, 184, 0.25);
                font-size: 15px;
                font-weight: 800;
            }
            #troca-diferenca-valor {
                font-size: 26px;
                font-weight: 900;
                color: #34d399;
            }
            #troca-seletor-variacao,
            #modal-voucher-vale-overlay {
                display: none;
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.68);
                z-index: 10010;
                justify-content: center;
                align-items: center;
                padding: 16px;
            }
            #troca-seletor-variacao.ativo,
            #modal-voucher-vale-overlay.ativo {
                display: flex;
            }
            .voucher-card-design {
                width: min(440px, 95vw);
                background: linear-gradient(145deg, #fffdf9 0%, #f8f5ef 100%);
                border: 2px solid #d6c7a8;
                border-radius: 22px;
                padding: 24px;
                box-shadow: 0 28px 65px rgba(15, 23, 42, 0.42);
                color: #0f172a;
            }
            .voucher-codigo-box {
                background: #0f172a;
                color: #fbbf24;
                border-radius: 14px;
                padding: 14px 16px;
                text-align: center;
                margin: 16px 0;
                border: 1px dashed rgba(251, 191, 36, 0.45);
            }
            @media (max-width: 900px) {
                .troca-grid {
                    grid-template-columns: minmax(0, 1fr);
                }
            }
        `;
        document.head.appendChild(style);
    }

    function garantirEstruturaModalTroca() {
        garantirEstilosTroca();

        if (!document.getElementById('modal-troca-overlay')) {
            const overlay = document.createElement('div');
            overlay.id = 'modal-troca-overlay';
            overlay.innerHTML = `
                <div id="modal-troca-box" onclick="event.stopPropagation()">
                    <div class="troca-topbar">
                        <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
                            <span style="width:38px; height:38px; border-radius:11px; background:#fef3c7; color:#b45309; display:inline-flex; align-items:center; justify-content:center; font-size:17px;">
                                <i class="bi bi-arrow-left-right"></i>
                            </span>
                            <div>
                                <h3 style="margin:0; font-size:19px; font-weight:800; color:#0f172a;">Trocar Produto</h3>
                                <small id="troca-subtitulo-venda" style="color:#64748b; font-size:12px; font-weight:600;"></small>
                            </div>
                        </div>

                        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                            <div class="troca-modo-switch">
                                <button type="button" id="btn-modo-produto" class="troca-modo-btn ativo">
                                    <i class="bi bi-bag-check"></i> Trocar por Produto
                                </button>
                                <button type="button" id="btn-modo-vale" class="troca-modo-btn">
                                    <i class="bi bi-ticket-perforated"></i> Gerar Vale-Troca
                                </button>
                            </div>

                            <button type="button" id="btn-fechar-troca-foco"
                                style="background:#ffffff; color:#334155; border:1px solid #cbd5e1; border-radius:10px; padding:8px 14px; cursor:pointer; font-weight:700;">
                                &times; Fechar
                            </button>
                        </div>
                    </div>

                    <div class="troca-grid">
                        <div>
                            <div style="background:#ffffff; border:1.5px solid #e2e8f0; border-radius:16px; padding:15px 17px; margin-bottom:16px; box-shadow:0 3px 10px rgba(15,23,42,0.04);">
                                <div style="font-size:12px; font-weight:800; text-transform:uppercase; color:#475569; margin-bottom:10px;">
                                    1. Clique nos itens que a cliente está devolvendo
                                </div>
                                <div id="troca-lista-retorno"></div>
                            </div>

                            <div id="troca-bloco-busca-produto" style="background:#ffffff; border:1.5px solid #e2e8f0; border-radius:16px; padding:15px 17px; box-shadow:0 3px 10px rgba(15,23,42,0.04);">
                                <div style="font-size:12px; font-weight:800; text-transform:uppercase; color:#475569; margin-bottom:10px;">
                                    2. Buscar ou bipar produto novo
                                </div>
                                <input type="text" id="troca-input-busca-novo" placeholder="Bipar SKU ou digitar nome do produto (Enter)..."
                                    autocomplete="off"
                                    style="width:100%; padding:10px 13px; border-radius:10px; border:1.5px solid #cbd5e1; background:#ffffff; font-size:13px; color:#0f172a; outline:none;">
                                <div id="troca-resultados-busca" class="troca-resultados-dropdown"></div>
                            </div>

                            <div id="troca-bloco-aviso-vale" style="display:none; background:#fffbeb; border:1.5px solid #fcd34d; border-radius:16px; padding:16px;">
                                <div style="font-size:13px; font-weight:800; color:#92400e; margin-bottom:6px;">
                                    <i class="bi bi-ticket-perforated-fill"></i> Vale-Troca para Próxima Compra
                                </div>
                                <p style="margin:0; font-size:12px; color:#78350f; line-height:1.5;">
                                    Gera um código único de crédito no valor das peças devolvidas com um cartão visual pronto para você tirar foto ou baixar em PNG e salvar no contato da cliente.
                                </p>
                            </div>
                        </div>

                        <div style="background:#ffffff; border:1.5px solid #e2e8f0; border-radius:16px; padding:18px; box-shadow:0 3px 10px rgba(15,23,42,0.04);">
                            <div id="troca-secao-novos-wrap">
                                <div style="font-size:12px; font-weight:800; text-transform:uppercase; color:#475569; margin-bottom:8px;">
                                    Produtos Novos Selecionados
                                </div>
                                <div id="troca-lista-novos-selecionados" style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; min-height:90px; max-height:210px; overflow-y:auto; margin-bottom:14px;"></div>
                            </div>

                            <div class="troca-resumo-box">
                                <div class="troca-resumo-linha">
                                    <span>Valor Retorno (Devolvido):</span>
                                    <strong id="troca-valor-retorno" style="color:#fca5a5;">R$ 0,00</strong>
                                </div>
                                <div id="troca-linha-valor-novo" class="troca-resumo-linha">
                                    <span>Valor Novo (Levado):</span>
                                    <strong id="troca-valor-novo" style="color:#ffffff;">R$ 0,00</strong>
                                </div>
                                <div class="troca-diferenca-destaque">
                                    <span id="troca-label-diferenca" style="color:#e2e8f0;">Diferença:</span>
                                    <span id="troca-diferenca-valor">R$ 0,00</span>
                                </div>
                            </div>

                            <div style="display:flex; gap:10px;">
                                <button type="button" id="btn-cancelar-troca-foco"
                                    style="flex:0.7; padding:13px; border-radius:11px; border:1px solid #cbd5e1; background:#ffffff; color:#334155; font-weight:700; cursor:pointer;">
                                    Cancelar
                                </button>
                                <button type="button" id="btn-confirmar-troca-foco" disabled
                                    style="flex:1.3; padding:13px 16px; border-radius:11px; border:none; background:#059669; color:#ffffff; font-weight:800; cursor:pointer; opacity:0.45;">
                                    Confirmar Troca
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            document.body.appendChild(overlay);

            overlay.addEventListener('click', fecharTrocaFoco);
            document.getElementById('btn-fechar-troca-foco').addEventListener('click', fecharTrocaFoco);
            document.getElementById('btn-cancelar-troca-foco').addEventListener('click', fecharTrocaFoco);
            document.getElementById('btn-confirmar-troca-foco').addEventListener('click', executarConfirmacaoTroca);

            document.getElementById('btn-modo-produto').addEventListener('click', () => alternarModalidadeTroca('produto'));
            document.getElementById('btn-modo-vale').addEventListener('click', () => alternarModalidadeTroca('vale'));

            const inputBusca = document.getElementById('troca-input-busca-novo');
            inputBusca.addEventListener('input', function (e) {
                filtrarBuscaTroca(e.target.value);
            });

            inputBusca.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const termo = e.target.value.trim();
                    if (!termo) return;

                    const lista = typeof produtosData !== 'undefined' ? produtosData : [];
                    for (const p of lista) {
                        const variacaoExata = (p.variacoes || []).find(
                            v => (v.sku_variacao || '').trim().toLowerCase() === termo.toLowerCase()
                        );
                        if (variacaoExata) {
                            if ((parseInt(variacaoExata.estoque, 10) || 0) <= 0) {
                                alert('Variação sem estoque!');
                                return;
                            }
                            adicionarItemNovoDireto(p, variacaoExata);
                            e.target.value = '';
                            filtrarBuscaTroca('');
                            return;
                        }
                    }

                    filtrarBuscaTroca(termo);
                }
            });
        }

        if (!document.getElementById('troca-seletor-variacao')) {
            const modalVar = document.createElement('div');
            modalVar.id = 'troca-seletor-variacao';
            modalVar.innerHTML = `
                <div onclick="event.stopPropagation()" style="background:#ffffff; border-radius:16px; width:min(460px, 94vw); max-height:82vh; overflow-y:auto; padding:20px; box-shadow:0 24px 60px rgba(0,0,0,0.3);">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid #e2e8f0; padding-bottom:10px;">
                        <h4 id="troca-var-titulo" style="margin:0; font-size:16px; font-weight:800; color:#0f172a;">Escolha a variação</h4>
                        <button type="button" id="troca-var-fechar" style="background:#f1f5f9; border:none; border-radius:8px; padding:5px 10px; cursor:pointer; font-weight:700;">&times;</button>
                    </div>
                    <div id="troca-var-lista"></div>
                </div>
            `;
            document.body.appendChild(modalVar);
            modalVar.addEventListener('click', fecharSeletorVariacaoTroca);
            document.getElementById('troca-var-fechar').addEventListener('click', fecharSeletorVariacaoTroca);
        }

        if (!document.getElementById('modal-voucher-vale-overlay')) {
            const modalVale = document.createElement('div');
            modalVale.id = 'modal-voucher-vale-overlay';
            modalVale.innerHTML = `
                <div class="voucher-card-design" onclick="event.stopPropagation()">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                        <span style="font-size:11px; font-weight:900; letter-spacing:0.12em; text-transform:uppercase; color:#92400e; background:#fef3c7; padding:5px 10px; border-radius:999px;">
                            ER FASHION · VALE-TROCA
                        </span>
                        <span id="voucher-data-emissao" style="font-size:11px; color:#64748b; font-weight:700;"></span>
                    </div>

                    <div style="font-size:13px; font-weight:700; color:#334155;">
                        Cliente: <strong id="voucher-cliente-nome" style="color:#0f172a;">Cliente avulso</strong>
                    </div>

                    <div class="voucher-codigo-box">
                        <div style="font-size:10px; letter-spacing:0.12em; text-transform:uppercase; color:#cbd5e1; margin-bottom:4px;">
                            Código do Vale
                        </div>
                        <div id="voucher-codigo-texto" style="font-size:22px; font-weight:900; letter-spacing:0.06em; font-family:monospace;"></div>
                        <div id="voucher-valor-texto" style="font-size:28px; font-weight:900; color:#34d399; margin-top:6px;"></div>
                    </div>

                    <div id="voucher-itens-devolvidos" style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; font-size:12px; color:#475569; margin-bottom:16px;"></div>

                    <div style="font-size:11px; color:#64748b; text-align:center; margin-bottom:14px;">
                        📸 Fotografe esta tela ou baixe a imagem para salvar no contato da cliente.
                    </div>

                    <div style="display:flex; gap:10px;">
                        <button type="button" id="btn-baixar-voucher-png"
                            style="flex:1; padding:11px 14px; border-radius:10px; border:1px solid #0f172a; background:#ffffff; color:#0f172a; font-weight:800; font-size:12px; cursor:pointer;">
                            <i class="bi bi-download"></i> Baixar Imagem
                        </button>
                        <button type="button" id="btn-fechar-voucher-vale"
                            style="flex:1; padding:11px 14px; border-radius:10px; border:none; background:#059669; color:#ffffff; font-weight:800; font-size:12px; cursor:pointer;">
                            Concluir
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(modalVale);
            document.getElementById('btn-baixar-voucher-png').addEventListener('click', baixarVoucherComoImagem);
            document.getElementById('btn-fechar-voucher-vale').addEventListener('click', fecharModalVoucherVale);
        }
    }

    function alternarModalidadeTroca(novoModo) {
        modalidadeTroca = novoModo === 'vale' ? 'vale' : 'produto';

        const btnProd = document.getElementById('btn-modo-produto');
        const btnVale = document.getElementById('btn-modo-vale');
        const blocoBusca = document.getElementById('troca-bloco-busca-produto');
        const blocoAvisoVale = document.getElementById('troca-bloco-aviso-vale');
        const secaoNovos = document.getElementById('troca-secao-novos-wrap');
        const linhaValorNovo = document.getElementById('troca-linha-valor-novo');
        const btnConfirmar = document.getElementById('btn-confirmar-troca-foco');

        if (btnProd) btnProd.classList.toggle('ativo', modalidadeTroca === 'produto');
        if (btnVale) btnVale.classList.toggle('ativo', modalidadeTroca === 'vale');

        if (modalidadeTroca === 'vale') {
            if (blocoBusca) blocoBusca.style.display = 'none';
            if (blocoAvisoVale) blocoAvisoVale.style.display = 'block';
            if (secaoNovos) secaoNovos.style.display = 'none';
            if (linhaValorNovo) linhaValorNovo.style.display = 'none';
            if (btnConfirmar) btnConfirmar.innerHTML = '<i class="bi bi-ticket-perforated-fill"></i> Gerar Vale-Troca';
        } else {
            if (blocoBusca) blocoBusca.style.display = 'block';
            if (blocoAvisoVale) blocoAvisoVale.style.display = 'none';
            if (secaoNovos) secaoNovos.style.display = 'block';
            if (linhaValorNovo) linhaValorNovo.style.display = 'flex';
            if (btnConfirmar) btnConfirmar.innerHTML = 'Confirmar Troca';
        }

        atualizarResumoTroca();
    }

    function exibirCartaoValeTroca(valeObj) {
        const overlay = document.getElementById('modal-voucher-vale-overlay');
        if (!overlay) return;

        document.getElementById('voucher-data-emissao').innerText = valeObj.dataFormatada;
        document.getElementById('voucher-cliente-nome').innerText =
            valeObj.clienteNome + (valeObj.clienteTelefone ? ` (${valeObj.clienteTelefone})` : '');
        document.getElementById('voucher-codigo-texto').innerText = valeObj.codigo;
        document.getElementById('voucher-valor-texto').innerText = fmtBRL(valeObj.valor);

        const itensTxt = valeObj.itensDevolvidos
            .map(i => `• ${i.nome} (${i.variacaoInfo}) — ${fmtBRL(i.preco)}`)
            .join('<br>');
        document.getElementById('voucher-itens-devolvidos').innerHTML =
            `<strong style="display:block; margin-bottom:4px; color:#0f172a;">Itens devolvidos (Ref. #${valeObj.vendaRef}):</strong>${itensTxt}`;

        window._ultimoValeGerado = valeObj;
        overlay.classList.add('ativo');
    }

    function baixarVoucherComoImagem() {
        const vale = window._ultimoValeGerado;
        if (!vale) return;

        const canvas = document.createElement('canvas');
        canvas.width = 800;
        canvas.height = 520;
        const ctx = canvas.getContext('2d');

        ctx.fillStyle = '#faf7f2';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = '#cbb892';
        ctx.lineWidth = 6;
        ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

        ctx.fillStyle = '#92400e';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('ER FASHION · VALE-TROCA', 56, 74);

        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(vale.dataFormatada, 540, 74);

        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText(`Cliente: ${vale.clienteNome}`, 56, 118);

        ctx.fillStyle = '#0f172a';
        ctx.fillRect(56, 146, canvas.width - 112, 165);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText('CÓDIGO DO VALE', 84, 182);

        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 34px monospace';
        ctx.fillText(vale.codigo, 84, 224);

        ctx.fillStyle = '#34d399';
        ctx.font = 'bold 38px sans-serif';
        ctx.fillText(fmtBRL(vale.valor), 84, 282);

        ctx.fillStyle = '#334155';
        ctx.font = '16px sans-serif';
        ctx.fillText(`Referente à venda #${vale.vendaRef} · Válido para próxima compra`, 56, 365);

        ctx.fillStyle = '#64748b';
        ctx.font = '14px sans-serif';
        const resumoItens = vale.itensDevolvidos.map(i => `${i.nome} (${i.variacaoInfo})`).join(', ');
        ctx.fillText(`Devolução: ${resumoItens.slice(0, 78)}`, 56, 405);

        const link = document.createElement('a');
        link.download = `${vale.codigo}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    }

    function fecharModalVoucherVale() {
        const overlay = document.getElementById('modal-voucher-vale-overlay');
        if (overlay) overlay.classList.remove('ativo');
        fecharTrocaFoco();
    }

    function fecharSeletorVariacaoTroca() {
        const el = document.getElementById('troca-seletor-variacao');
        if (el) el.classList.remove('ativo');
    }

    function fecharTrocaFoco() {
        const overlay = document.getElementById('modal-troca-overlay');
        if (overlay) overlay.classList.remove('ativo');
        fecharSeletorVariacaoTroca();
        vendaAtualTroca = null;
        vendaSelecionadaParaTroca = null;
        itensRetornoSelecionados = [];
        itensNovosSelecionados = [];
        produtoParaTrocar = null;
        produtosNovosTroca = [];
        alternarModalidadeTroca('produto');
    }

    function toggleItemRetorno(index) {
        const itensVenda = vendaAtualTroca?.itens || [];
        const item = itensVenda[index];
        if (!item) return;

        const pos = itensRetornoSelecionados.findIndex(x => x.index === index);
        if (pos >= 0) {
            itensRetornoSelecionados.splice(pos, 1);
        } else {
            const precoUnit = parseFloat(item.preco || 0);
            const qtd = parseInt(item.quantidade || 1, 10) || 1;
            itensRetornoSelecionados.push({
                index,
                produtoId: item.produtoId || null,
                sku_variacao: item.sku_variacao || '',
                variacaoInfo: item.variacaoInfo || '-',
                nome: item.nome || 'Produto',
                preco: precoUnit * qtd,
                precoUnitario: precoUnit,
                quantidade: qtd
            });
        }

        produtoParaTrocar = itensRetornoSelecionados[0] || null;
        renderizarListaRetorno();
        atualizarResumoTroca();
    }

    function renderizarListaRetorno() {
        const container = document.getElementById('troca-lista-retorno');
        if (!container) return;

        const itens = vendaAtualTroca?.itens || [];
        if (!itens.length) {
            container.innerHTML = '<div style="color:#64748b; font-size:13px; padding:10px;">Nenhum item encontrado nesta venda.</div>';
            return;
        }

        container.innerHTML = itens.map((item, idx) => {
            const selecionado = itensRetornoSelecionados.some(x => x.index === idx);
            const qtd = parseInt(item.quantidade || 1, 10) || 1;
            const totalItem = (parseFloat(item.preco || 0)) * qtd;

            return `
                <div class="troca-card-item ${selecionado ? 'selecionado-retorno' : ''}" data-idx-ret="${idx}">
                    <div>
                        <strong style="font-size:13px; color:#0f172a;">${item.nome}</strong>
                        <div style="font-size:11px; color:#64748b;">${item.variacaoInfo || '-'} (x${qtd}) ${item.sku_variacao ? `· ${item.sku_variacao}` : ''}</div>
                    </div>
                    <div style="text-align:right;">
                        <strong style="font-size:14px; color:#ef4444;">${fmtBRL(totalItem)}</strong>
                        <div style="font-size:10px; font-weight:800; color:${selecionado ? '#dc2626' : '#64748b'};">
                            ${selecionado ? '✓ DEVOLVENDO' : 'Clique p/ selecionar'}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        container.querySelectorAll('.troca-card-item').forEach(card => {
            card.addEventListener('click', function (e) {
                e.stopPropagation();
                const idx = parseInt(this.getAttribute('data-idx-ret'), 10);
                toggleItemRetorno(idx);
            });
        });
    }

    function filtrarBuscaTroca(termoBusca = '') {
        const dropdown = document.getElementById('troca-resultados-busca');
        if (!dropdown) return;

        const termo = (termoBusca || '').trim().toLowerCase();
        if (!termo) {
            dropdown.classList.remove('ativo');
            dropdown.innerHTML = '';
            return;
        }

        const lista = (typeof produtosData !== 'undefined' ? produtosData : []).filter(p => {
            const estoqueTotal = (p.variacoes || []).reduce((acc, v) => acc + (parseInt(v.estoque, 10) || 0), 0);
            if (estoqueTotal <= 0) return false;
            const matchNome = (p.nome || '').toLowerCase().includes(termo);
            const matchSku = (p.sku || '').toLowerCase().includes(termo);
            const matchVar = (p.variacoes || []).some(v => (v.sku_variacao || '').toLowerCase().includes(termo));
            return matchNome || matchSku || matchVar;
        }).slice(0, 12);

        if (!lista.length) {
            dropdown.innerHTML = '<div style="padding:10px 12px; color:#64748b; font-size:12px;">Nenhum produto encontrado.</div>';
            dropdown.classList.add('ativo');
            return;
        }

        dropdown.innerHTML = lista.map(p => {
            const temPromo = p.preco_promocional && parseFloat(p.preco_promocional) > 0;
            const preco = temPromo ? parseFloat(p.preco_promocional) : parseFloat(p.preco || 0);
            return `
                <button type="button" class="troca-busca-item" data-prod-id="${p.id}"
                    style="width:100%; display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; border:none; border-bottom:1px solid #f1f5f9; background:#ffffff; cursor:pointer; text-align:left;">
                    <div style="min-width:0;">
                        <strong style="font-size:13px; color:#0f172a; display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${p.nome}</strong>
                        <span style="font-size:11px; color:#64748b; font-family:monospace;">${p.sku || ''}</span>
                    </div>
                    <strong style="font-size:13px; color:#059669; flex-shrink:0;">${fmtBRL(preco)}</strong>
                </button>
            `;
        }).join('');

        dropdown.classList.add('ativo');

        dropdown.querySelectorAll('.troca-busca-item').forEach(btn => {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                abrirVariacoesTroca(this.getAttribute('data-prod-id'));
            });
        });
    }

    function adicionarItemNovoDireto(produto, variacao) {
        const temPromo = produto.preco_promocional && parseFloat(produto.preco_promocional) > 0;
        const preco = temPromo ? parseFloat(produto.preco_promocional) : parseFloat(produto.preco || 0);

        itensNovosSelecionados.push({
            produtoId: produto.id,
            sku_variacao: variacao.sku_variacao || '',
            variacaoInfo: `${variacao.cor || '-'} / ${variacao.tamanho || '-'}`,
            nome: produto.nome,
            preco: preco,
            quantidade: 1
        });
        produtosNovosTroca = [...itensNovosSelecionados];

        renderizarNovosSelecionados();
        atualizarResumoTroca();
    }

    function abrirVariacoesTroca(produtoId) {
        const produto = (typeof produtosData !== 'undefined' ? produtosData : []).find(p => String(p.id) === String(produtoId));
        if (!produto) return;

        const modal = document.getElementById('troca-seletor-variacao');
        const titulo = document.getElementById('troca-var-titulo');
        const lista = document.getElementById('troca-var-lista');
        if (!modal || !titulo || !lista) return;

        const temPromo = produto.preco_promocional && parseFloat(produto.preco_promocional) > 0;
        const preco = temPromo ? parseFloat(produto.preco_promocional) : parseFloat(produto.preco || 0);

        titulo.innerText = `${produto.nome} (${fmtBRL(preco)})`;

        lista.innerHTML = (produto.variacoes || []).map(v => {
            const estoque = parseInt(v.estoque, 10) || 0;
            const disp = estoque > 0;
            return `
                <button type="button" class="troca-op-var" ${disp ? '' : 'disabled'}
                    data-sku="${v.sku_variacao || ''}" data-cor="${v.cor || ''}" data-tam="${v.tamanho || ''}"
                    style="width:100%; display:flex; justify-content:space-between; align-items:center; padding:11px 13px; margin-bottom:8px; border-radius:10px; border:1px solid #cbd5e1; background:${disp ? '#ffffff' : '#f1f5f9'}; opacity:${disp ? '1' : '0.55'}; cursor:${disp ? 'pointer' : 'not-allowed'}; text-align:left;">
                    <div>
                        <strong style="color:#0f172a; font-size:13px;">${v.cor || 'Padrão'} · ${v.tamanho || 'Único'}</strong>
                        <div style="font-size:11px; color:#64748b; font-family:monospace;">${v.sku_variacao || ''}</div>
                    </div>
                    <span style="font-size:12px; font-weight:800; color:${disp ? '#059669' : '#dc2626'};">
                        ${disp ? `${estoque} un.` : 'Esgotado'}
                    </span>
                </button>
            `;
        }).join('');

        lista.querySelectorAll('.troca-op-var:not([disabled])').forEach(btn => {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                const variacaoEscolhida = {
                    sku_variacao: this.getAttribute('data-sku'),
                    cor: this.getAttribute('data-cor'),
                    tamanho: this.getAttribute('data-tam')
                };

                adicionarItemNovoDireto(produto, variacaoEscolhida);
                fecharSeletorVariacaoTroca();

                const inputBusca = document.getElementById('troca-input-busca-novo');
                if (inputBusca) {
                    inputBusca.value = '';
                    inputBusca.focus();
                }
                filtrarBuscaTroca('');
            });
        });

        modal.classList.add('ativo');
    }

    function renderizarNovosSelecionados() {
        const container = document.getElementById('troca-lista-novos-selecionados');
        if (!container) return;

        if (!itensNovosSelecionados.length) {
            container.innerHTML = '<div style="color:#94a3b8; font-size:12px; padding:12px; text-align:center;">Nenhum produto novo adicionado ainda</div>';
            return;
        }

        container.innerHTML = itensNovosSelecionados.map((item, idx) => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; background:#f0fdf4; border:1px solid #bbf7d0; border-radius:9px; margin-bottom:6px; font-size:12px;">
                <div style="min-width:0;">
                    <strong style="color:#065f46; display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${item.nome}</strong>
                    <span style="color:#047857; font-size:11px;">${item.variacaoInfo}</span>
                </div>
                <div style="display:flex; align-items:center; gap:8px; flex-shrink:0;">
                    <strong style="color:#059669;">${fmtBRL(item.preco)}</strong>
                    <button type="button" data-rem-novo="${idx}" title="Remover"
                        style="background:#fee2e2; color:#dc2626; border:none; border-radius:6px; width:24px; height:24px; cursor:pointer; font-weight:800;">
                        &times;
                    </button>
                </div>
            </div>
        `).join('');

        container.querySelectorAll('[data-rem-novo]').forEach(btn => {
            btn.addEventListener('click', function (e) {
                e.stopPropagation();
                const i = parseInt(this.getAttribute('data-rem-novo'), 10);
                itensNovosSelecionados.splice(i, 1);
                produtosNovosTroca = [...itensNovosSelecionados];
                renderizarNovosSelecionados();
                atualizarResumoTroca();
            });
        });
    }

    function atualizarResumoTroca() {
        const valorRetorno = itensRetornoSelecionados.reduce((acc, x) => acc + (parseFloat(x.preco) || 0), 0);
        const valorNovo = itensNovosSelecionados.reduce((acc, x) => acc + (parseFloat(x.preco) || 0), 0);
        const diferenca = valorNovo - valorRetorno;

        const elRet = document.getElementById('troca-valor-retorno');
        const elNov = document.getElementById('troca-valor-novo');
        const elLbl = document.getElementById('troca-label-diferenca');
        const elDif = document.getElementById('troca-diferenca-valor');
        const btnConf = document.getElementById('btn-confirmar-troca-foco');

        if (elRet) elRet.innerText = fmtBRL(valorRetorno);
        if (elNov) elNov.innerText = fmtBRL(valorNovo);

        if (modalidadeTroca === 'vale') {
            const podeGerar = itensRetornoSelecionados.length > 0;
            if (btnConf) {
                btnConf.disabled = !podeGerar;
                btnConf.style.opacity = podeGerar ? '1' : '0.45';
            }
            if (elLbl) elLbl.innerText = 'Crédito do Vale:';
            if (elDif) {
                elDif.innerText = fmtBRL(valorRetorno);
                elDif.style.color = podeGerar ? '#fbbf24' : '#94a3b8';
            }
            return;
        }

        const temItens = itensRetornoSelecionados.length > 0 && itensNovosSelecionados.length > 0;
        const valorBatido = temItens && diferenca >= -0.009;

        if (btnConf) {
            btnConf.disabled = !valorBatido;
            btnConf.style.opacity = valorBatido ? '1' : '0.45';
        }

        if (!temItens) {
            if (elLbl) elLbl.innerText = 'Diferença:';
            if (elDif) {
                elDif.innerText = fmtBRL(0);
                elDif.style.color = '#94a3b8';
            }
            return;
        }

        if (diferenca > 0.009) {
            if (elLbl) elLbl.innerText = 'Cliente Paga Diferença:';
            if (elDif) {
                elDif.innerText = fmtBRL(diferenca);
                elDif.style.color = '#fbbf24';
            }
        } else if (diferenca < -0.009) {
            if (elLbl) elLbl.innerText = 'Falta Atingir o Valor (Sem Troco):';
            if (elDif) {
                elDif.innerText = fmtBRL(Math.abs(diferenca));
                elDif.style.color = '#f87171';
            }
        } else {
            if (elLbl) elLbl.innerText = 'Valor Batido (Troca Igualada):';
            if (elDif) {
                elDif.innerText = fmtBRL(0);
                elDif.style.color = '#34d399';
            }
        }
    }

    async function executarConfirmacaoTroca() {
        if (!vendaAtualTroca) {
            alert('Venda não encontrada.');
            return;
        }
        if (!itensRetornoSelecionados.length) {
            alert('Selecione pelo menos um produto a retornar!');
            return;
        }

        window.senhaGerenteTroca = null;
        if (vendaAtualTroca.data) {
            const dias = Math.ceil(Math.abs(new Date() - new Date(vendaAtualTroca.data)) / (1000 * 60 * 60 * 24));
            if (dias > 3) {
                const senha = prompt(
                    `Compra realizada há ${dias} dias. Senha padrão: ${SENHA_GERENTE_PADRAO}`,
                    SENHA_GERENTE_PADRAO
                );
                if (senha === null) return;
                window.senhaGerenteTroca = (senha.trim() || SENHA_GERENTE_PADRAO);
            }
        }

        const valorRetorno = itensRetornoSelecionados.reduce((acc, x) => acc + (parseFloat(x.preco) || 0), 0);

        if (modalidadeTroca === 'vale') {
            const codigoVale = gerarCodigoVale(vendaAtualTroca.id);
            const agora = new Date();
            const dataFormatada =
                agora.toLocaleDateString('pt-BR') +
                ' ' +
                agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

            const valeObj = {
                codigo: codigoVale,
                valor: Number(valorRetorno.toFixed(2)),
                clienteId: vendaAtualTroca.clienteId || (typeof clienteSelecionado !== 'undefined' ? clienteSelecionado?.id : null) || null,
                clienteNome: vendaAtualTroca.clienteNome || (typeof clienteSelecionado !== 'undefined' ? clienteSelecionado?.nome : null) || 'Cliente avulso',
                clienteTelefone: vendaAtualTroca.clienteTelefone || (typeof clienteSelecionado !== 'undefined' ? clienteSelecionado?.telefone : null) || '',
                vendaRef: (vendaAtualTroca.id || '').toString().slice(-6).toUpperCase(),
                vendaOriginalId: vendaAtualTroca.id,
                dataEmissao: agora.toISOString(),
                dataFormatada,
                itensDevolvidos: [...itensRetornoSelecionados]
            };

            try {
                const rawVales = localStorage.getItem('vales_troca_erfashion');
                const listaLocal = rawVales ? JSON.parse(rawVales) : [];
                listaLocal.push(valeObj);
                localStorage.setItem('vales_troca_erfashion', JSON.stringify(listaLocal));
            } catch (_) {}

            exibirCartaoValeTroca(valeObj);
            enviarValeParaServidor(valeObj);
            return;
        }

        if (!itensNovosSelecionados.length) {
            alert('Selecione pelo menos um produto novo!');
            return;
        }

        const valorNovo = itensNovosSelecionados.reduce((acc, x) => acc + (parseFloat(x.preco) || 0), 0);
        const diferenca = Number((valorNovo - valorRetorno).toFixed(2));

        if (diferenca < -0.009) {
            alert(`Não há devolução em dinheiro. A cliente precisa levar mais ${fmtBRL(Math.abs(diferenca))} para bater o valor da troca.`);
            return;
        }

        vendaSelecionadaParaTroca = vendaAtualTroca;
        produtoParaTrocar = itensRetornoSelecionados[0];
        produtosNovosTroca = [...itensNovosSelecionados];

        if (diferenca > 0 && typeof abrirModalPagamentoTroca === 'function') {
            abrirModalPagamentoTroca(diferenca);
        } else {
            await enviarTrocaParaServidor('troca_sem_diferenca', 0);
            fecharTrocaFoco();
        }
    }

    async function enviarValeParaServidor(valeObj) {
        const payload = {
            vendaOriginalId: vendaAtualTroca?.id || valeObj.vendaOriginalId,
            produtoRetorno: {
                produtoId: itensRetornoSelecionados[0]?.produtoId || null,
                sku_variacao: itensRetornoSelecionados[0]?.sku_variacao || '',
                variacaoInfo: itensRetornoSelecionados[0]?.variacaoInfo || '-',
                preco: valeObj.valor,
                quantidade: itensRetornoSelecionados[0]?.quantidade || 1
            },
            produtosRetorno: itensRetornoSelecionados,
            produtosNovos: [],
            totalNovos: 0,
            diferencaCaixa: 0,
            valorRecebido: 0,
            troco: 0,
            formaPagamento: 'vale_troca',
            prazoUltrapassado: !!window.senhaGerenteTroca,
            senhaGerente: window.senhaGerenteTroca || null,
            tipo: 'vale_troca',
            valeTroca: valeObj
        };

        try {
            const response = await fetch('http://localhost:3000/processar-troca-pdv', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const result = await response.json();
            if (!response.ok || result.sucesso === false) {
                console.warn('Servidor retornou aviso no vale-troca:', result?.erro || response.status);
            } else if (typeof carregarProdutos === 'function') {
                await carregarProdutos();
            }
        } catch (err) {
            console.warn('Servidor indisponível no momento; vale salvo localmente:', err);
        }
    }

    async function enviarTrocaParaServidor(formaPgto, valorDiferenca) {
        const valorRetorno = itensRetornoSelecionados.reduce((acc, x) => acc + (parseFloat(x.preco) || 0), 0);
        const valorNovo = itensNovosSelecionados.reduce((acc, x) => acc + (parseFloat(x.preco) || 0), 0);

        const dadosTroca = {
            vendaOriginalId: vendaAtualTroca.id,
            produtoRetorno: {
                produtoId: produtoParaTrocar.produtoId,
                sku_variacao: produtoParaTrocar.sku_variacao,
                variacaoInfo: produtoParaTrocar.variacaoInfo,
                preco: valorRetorno,
                quantidade: produtoParaTrocar.quantidade || 1
            },
            produtosRetorno: itensRetornoSelecionados,
            produtosNovos: itensNovosSelecionados,
            totalNovos: valorNovo,
            diferencaCaixa: valorDiferenca,
            valorRecebido: valorDiferenca,
            troco: 0,
            formaPagamento: formaPgto,
            prazoUltrapassado: !!window.senhaGerenteTroca,
            senhaGerente: window.senhaGerenteTroca || null,
            tipo: valorDiferenca > 0 ? 'troca_com_diferenca' : 'troca_sem_diferenca',
            historicoCaixa: `Acréscimo de troca referente à venda ID: ${vendaAtualTroca.id}`
        };

        try {
            const response = await fetch('http://localhost:3000/processar-troca-pdv', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(dadosTroca)
            });

            const result = await response.json();

            if (result.sucesso) {
                let msgSucesso = '✅ Troca realizada com sucesso!\n🔄 Itens atualizados no estoque.';
                if (valorDiferenca > 0) {
                    msgSucesso += `\n💰 Acréscimo de ${fmtBRL(valorDiferenca)} lançado no Saldo do Dia via ${formaPgto.toUpperCase()}!`;
                }
                alert(msgSucesso);

                fecharTrocaFoco();
                if (typeof fecharModalHistorico === 'function') fecharModalHistorico();
                if (typeof carregarProdutos === 'function') await carregarProdutos();
                if (typeof atualizarResumoDiario === 'function') await atualizarResumoDiario();
                if (typeof vendasCache !== 'undefined') vendasCache = [];
            } else {
                alert('Erro ao processar troca: ' + (result.erro || 'Erro desconhecido'));
            }
        } catch (err) {
            console.error('Erro na conexão da troca:', err);
            alert('Erro de conexão com o servidor!');
        }
    }

    window.processarEnvioServidor = enviarTrocaParaServidor;

    window.iniciarTroca = function (vendaId) {
        const cache = typeof vendasCache !== 'undefined' ? vendasCache : [];
        const venda = cache.find(v => String(v.id) === String(vendaId));
        if (!venda) {
            alert('Não foi possível localizar esta venda no histórico.');
            return;
        }

        garantirEstruturaModalTroca();
        vendaAtualTroca = venda;
        vendaSelecionadaParaTroca = venda;
        itensRetornoSelecionados = [];
        itensNovosSelecionados = [];
        produtoParaTrocar = null;
        produtosNovosTroca = [];

        alternarModalidadeTroca('produto');

        const subEl = document.getElementById('troca-subtitulo-venda');
        if (subEl) {
            const cod = (venda.id || '').toString().slice(-6).toUpperCase();
            subEl.innerText = `Venda #${cod}${venda.clienteNome ? ` · ${venda.clienteNome}` : ' · Cliente avulso'}`;
        }

        const buscaInput = document.getElementById('troca-input-busca-novo');
        if (buscaInput) buscaInput.value = '';
        filtrarBuscaTroca('');

        renderizarListaRetorno();
        renderizarNovosSelecionados();
        atualizarResumoTroca();

        document.getElementById('modal-troca-overlay').classList.add('ativo');
        setTimeout(() => buscaInput?.focus(), 100);
    };

    window.fecharModalTroca = fecharTrocaFoco;
})();

async function sincronizarSistema() {
    const icone = document.getElementById('icone-sincronizar');
    if (!icone) return;

    icone.classList.add('bi-spin');
    icone.style.transition = "transform 1s linear";
    icone.style.display = "inline-block";

    if (!document.getElementById('style-spin')) {
        const style = document.createElement('style');
        style.id = 'style-spin';
        style.innerHTML = `@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } } .bi-spin { animation: spin 1s linear infinite; }`;
        document.head.appendChild(style);
    }

    try {
        const response = await fetch('http://localhost:3000/api/atualizar-sistema');

        if (!response.ok) {
            throw new Error(`Erro no servidor: ${response.status}`);
        }

        const resultado = await response.json();

        icone.classList.remove('bi-spin');

        if (resultado.sucesso) {
            if (resultado.jaAtualizado) {
                alert(`✨ Tudo pronto!\n${resultado.mensagem}`);
            } else {
                alert(`🔄 Sincronização Concluída:\n${resultado.mensagem}`);
                window.location.reload();
            }
        } else {
            throw new Error(resultado.erro || "Erro desconhecido no Git");
        }
    } catch (err) {
        icone.classList.remove('bi-spin');
        console.error("Erro ao atualizar o sistema:", err);
        alert(`❌ Falha na sincronização.\n\nDetalhes: ${err.message}\n\nCertifique-se de que o servidor Node foi reiniciado no terminal.`);
    }
}

// ============================================================
// BUSCA DE CLIENTE NO MODO FOCO
// ============================================================

function configurarBuscaClienteFocus() {
    const inputBusca = document.getElementById('input-cliente-focus');
    if (!inputBusca) return;

    if (clienteSelecionado) {
        inputBusca.value = clienteSelecionado.nome;
        inputBusca.disabled = true;
    }

    inputBusca.addEventListener('input', function () {
        const termo = this.value.toLowerCase().trim();
        const container = document.getElementById('cliente-results-focus');

        if (!container) return;

        if (termo.length === 0) {
            container.style.display = 'none';
            container.innerHTML = '';
            return;
        }

        const listaClientes = clientesData.clientes || [];
        const filtrados = listaClientes.filter(c =>
            (c.nome && c.nome.toLowerCase().includes(termo)) ||
            (c.telefone && c.telefone.includes(termo))
        );

        if (filtrados.length === 0) {
            container.innerHTML = '<div style="padding: 10px; color: var(--text-sub); font-size: 12px;">Nenhum cliente encontrado</div>';
        } else {
            container.innerHTML = filtrados.map(c => `
                <div onclick="selecionarClienteFocus('${c.id}')" 
                    style="padding: 8px 10px; cursor: pointer; border-bottom: 1px solid #f1f5f9; font-size: 13px;">
                    <i class="bi bi-person-fill"></i> 
                    <strong>${c.nome}</strong> 
                    ${c.telefone ? `<span style="color: var(--text-sub); font-size:11px;">(${c.telefone})</span>` : ''}
                </div>
            `).join('');
        }

        container.style.display = 'block';
    });

    document.addEventListener('click', function (e) {
        const container = document.getElementById('cliente-results-focus');
        const input = document.getElementById('input-cliente-focus');
        if (container && input && !input.contains(e.target) && !container.contains(e.target)) {
            container.style.display = 'none';
        }
    });
}

function selecionarClienteFocus(id) {
    const listaClientes = clientesData.clientes || [];
    const cliente = listaClientes.find(c => c.id === id);

    if (cliente) {
        clienteSelecionado = { id: cliente.id, nome: cliente.nome, telefone: cliente.telefone };

        const inputBusca = document.getElementById('input-cliente-focus');
        const container = document.getElementById('cliente-results-focus');

        inputBusca.value = cliente.nome;
        inputBusca.disabled = true;
        container.style.display = 'none';

        atualizarInfoClienteFocus();
    }
}

function limparClienteFocus() {
    clienteSelecionado = null;

    const inputBusca = document.getElementById('input-cliente-focus');
    inputBusca.value = '';
    inputBusca.disabled = false;
    inputBusca.focus();

    atualizarInfoClienteFocus();
}

function atualizarInfoClienteFocus() {
    const infoEl = document.getElementById('cliente-info-focus');
    if (!infoEl) return;

    if (clienteSelecionado) {
        infoEl.innerHTML = `👤 Cliente: ${clienteSelecionado.nome}${clienteSelecionado.telefone ? ` (${clienteSelecionado.telefone})` : ''}`;
    } else {
        infoEl.innerHTML = 'Cliente avulso - sem cadastro';
    }
}

// ============================================================
// ATUALIZAÇÃO DO CARRINHO EM MODO FOCO
// ============================================================

function atualizarCarrinhoFocus() {
    const container = document.getElementById('cart-items-focus');
    const inputDesconto = document.getElementById('input-desconto-focus');

    if (!container) return;

    subtotalCarrinho = carrinho.reduce((acc, item) => acc + (item.preco * item.quantidade), 0);
    const desconto = Math.max(0, parseFloat(inputDesconto?.value) || 0);
    descontoAplicado = desconto;
    const total = Math.max(0, subtotalCarrinho - desconto);

    container.innerHTML = carrinho.map((item, index) => {
        const valorItem = item.preco * item.quantidade;
        return `
            <div class="cart-item" style="display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid #f1f5f9;">
                <div style="flex: 1;">
                    <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                        <strong style="font-size: 14px; color: #1e293b;">${item.nome}</strong>
                        <span style="background: #f1f5f9; color: #64748b; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-family: monospace;">
                            ${item.sku_variacao || 'N/A'}
                        </span>
                    </div>
                    <small style="color: #64748b;">${item.variacaoInfo} (x${item.quantidade})</small>
                </div>
                <div style="text-align: right; min-width: 80px;">
                    <strong style="display: block; font-size: 14px; color: #1e293b;">R$ ${valorItem.toFixed(2).replace('.', ',')}</strong>
                    <button onclick="removerItem(${index}); atualizarCarrinho(); atualizarCarrinhoFocus();" style="background: none; border: none; color: #ef4444; cursor: pointer; padding: 4px; font-size: 16px;">
                        <i class="bi bi-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('') || '<div style="text-align:center; padding:20px; color:#94a3b8;">Carrinho vazio</div>';

    const subtotalEl = document.getElementById('subtotal-valor-focus');
    const descontoEl = document.getElementById('desconto-valor-focus');
    const totalEl = document.getElementById('total-valor-focus');

    if (subtotalEl) subtotalEl.innerText = `R$ ${subtotalCarrinho.toFixed(2).replace('.', ',')}`;
    if (descontoEl) descontoEl.innerText = `- R$ ${desconto.toFixed(2).replace('.', ',')}`;
    if (totalEl) totalEl.innerText = `R$ ${total.toFixed(2).replace('.', ',')}`;

    const badge = document.querySelector('.badge-cart');
    if (badge) {
        const totalItens = carrinho.reduce((acc, item) => acc + item.quantidade, 0);
        badge.innerText = `${totalItens} ${totalItens === 1 ? 'Item' : 'Itens'}`;
    }

    renderizarPainelPagamentoMistoFocus();
}

// ============================================================
// CÁLCULO DO TOTAL COM DESCONTO EM MODO FOCO
// ============================================================

function calcularTotalComDescontoFocus() {
    const inputDesconto = document.getElementById('input-desconto-focus');
    if (!inputDesconto) return;

    const desconto = Math.max(0, parseFloat(inputDesconto.value) || 0);
    const total = Math.max(0, subtotalCarrinho - desconto);

    const inputDescontoOriginal = document.getElementById('input-desconto');
    if (inputDescontoOriginal) inputDescontoOriginal.value = inputDesconto.value;
    descontoAplicado = desconto;

    const descontoEl = document.getElementById('desconto-valor-focus');
    const totalEl = document.getElementById('total-valor-focus');

    if (descontoEl) descontoEl.innerText = `- R$ ${desconto.toFixed(2).replace('.', ',')}`;
    if (totalEl) totalEl.innerText = `R$ ${total.toFixed(2).replace('.', ',')}`;

    renderizarPainelPagamentoMistoFocus();
}

// ============================================================
// BUSCA NO MODO FOCO (para digitar código)
// ============================================================

let handleBuscaFocusKeydown = null;
let handleBuscaFocusInput = null;

function configurarBuscaFocus() {
    const inputBusca = document.getElementById('input-busca-focus');
    if (!inputBusca) return;

    if (handleBuscaFocusKeydown) inputBusca.removeEventListener('keydown', handleBuscaFocusKeydown);
    if (handleBuscaFocusInput) inputBusca.removeEventListener('input', handleBuscaFocusInput);

    handleBuscaFocusKeydown = function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            const termo = inputBusca.value.toLowerCase().trim();

            if (!termo) return;

            for (const p of produtosData) {
                const v = p.variacoes?.find(v => (v.sku_variacao || '').toLowerCase() === termo);
                if (v) {
                    adicionarAoCarrinho(p.id, v.sku_variacao);
                    inputBusca.value = '';
                    inputBusca.focus();
                    return;
                }
            }

            const filtrados = produtosData.filter(p =>
                (p.nome || '').toLowerCase().includes(termo) ||
                (p.sku || '').toLowerCase().includes(termo)
            );

            if (filtrados.length === 1) {
                abrirVariacoes(filtrados[0].id);
                inputBusca.value = '';
                inputBusca.focus();
            } else if (filtrados.length > 1) {
                const p = filtrados[0];
                const v = p.variacoes?.find(v => parseInt(v.estoque || 0) > 0);
                if (v) {
                    adicionarAoCarrinho(p.id, v.sku_variacao);
                    inputBusca.value = '';
                    inputBusca.focus();
                } else {
                    alert("Produto sem estoque!");
                }
            } else {
                alert("Produto não encontrado!");
                inputBusca.value = '';
                inputBusca.focus();
            }
        }
    };

    inputBusca.addEventListener('keydown', handleBuscaFocusKeydown);
}

// ============================================================
// PAGAMENTO EM MODO FOCO
// ============================================================

function togglePaymentMenuFocus() {
    const dropdown = document.getElementById('payment-dropdown-focus');
    const seta = document.getElementById('seta-pagamento-focus');

    if (!dropdown) return;

    if (dropdown.style.display === 'none' || dropdown.style.display === '') {
        dropdown.style.display = 'block';
        if (seta) seta.style.transform = 'rotate(180deg)';
    } else {
        dropdown.style.display = 'none';
        if (seta) seta.style.transform = 'rotate(0deg)';
    }
}

function calcularTrocoFocus() {
    const totalEl = document.getElementById('total-valor-focus');
    const trocoEl = document.getElementById('valor-troco-focus');
    const recebidoEl = document.getElementById('valor-recebido-focus');

    if (!totalEl || !trocoEl || !recebidoEl) return;

    const total = parseFloat(totalEl.innerText.replace('R$ ', '').replace(',', '.')) || 0;
    const recebido = parseFloat(recebidoEl.value) || 0;
    const troco = recebido - total;

    trocoEl.innerText = `R$ ${Math.max(0, troco).toFixed(2).replace('.', ',')}`;
}

function adicionarAoCarrinho(produtoId, skuVariacao) {
    const produto = produtosData.find(p => String(p.id) === String(produtoId));
    const variacao = produto?.variacoes?.find(v => v.sku_variacao === skuVariacao);

    if (!produto || !variacao) {
        alert("Produto não encontrado!");
        return;
    }

    const precoParaCarrinho = (produto.preco_promocional && parseFloat(produto.preco_promocional) > 0)
        ? parseFloat(produto.preco_promocional)
        : parseFloat(produto.preco || 0);

    const itemExistente = carrinho.find(item => item.sku_variacao === skuVariacao);
    const estoqueDisponivel = parseInt(variacao.estoque || 0);

    if (itemExistente) {
        if (itemExistente.quantidade < estoqueDisponivel) {
            itemExistente.quantidade++;
        } else {
            alert("Limite de estoque atingido!");
            return;
        }
    } else {
        const novoItem = {
            produtoId: produto.id,
            nome: produto.nome,
            sku_variacao: skuVariacao,
            variacaoInfo: `${variacao.cor || ''} / ${variacao.tamanho || ''}`,
            preco: precoParaCarrinho,
            quantidade: 1
        };
        carrinho.unshift(novoItem);
    }

    fecharModal();
    atualizarCarrinho();
    reproduzirSomSucesso();

    if (!cartFocusMode) {
        ativarModoFocoCarrinho();
    } else {
        atualizarCarrinhoFocus();
    }
}

// ============================================================
// PAGAMENTO MISTO (NOVO DESIGN — SEM SELECT + TECLADO RÁPIDO)
// ============================================================

function obterDescontoAtualVenda() {
    const descFocus = document.getElementById('input-desconto-focus');
    const descNormal = document.getElementById('input-desconto');

    let desc = 0;
    if (cartFocusMode && descFocus && descFocus.value !== '') {
        desc = parseFloat(descFocus.value) || 0;
    } else if (descNormal && descNormal.value !== '') {
        desc = parseFloat(descNormal.value) || 0;
    } else if (descFocus && descFocus.value !== '') {
        desc = parseFloat(descFocus.value) || 0;
    } else {
        desc = parseFloat(descontoAplicado) || 0;
    }

    return Math.max(0, desc);
}

function obterTotalLiquidoAtual() {
    const subtotal = carrinho.reduce(
        (acc, item) => acc + ((parseFloat(item.preco) || 0) * (parseInt(item.quantidade, 10) || 1)),
        0
    );
    const desconto = obterDescontoAtualVenda();
    return Math.max(0, subtotal - desconto);
}

function formatarNomePagamentoCurto(tipo) {
    const nomes = {
        dinheiro: 'Dinheiro',
        pix: 'PIX',
        cartao_credito: 'Crédito',
        cartao_debito: 'Débito'
    };
    return nomes[tipo] || String(tipo || '').replace(/_/g, ' ').toUpperCase();
}

function selecionarTipoPagamentoMisto(tipo) {
    formaMistaSelecionada = tipo || 'dinheiro';
    renderizarPainelPagamentoMistoFocus();
    setTimeout(() => {
        const input = document.getElementById('misto-valor-focus');
        if (input && !input.value) {
            const totalLiquido = obterTotalLiquidoAtual();
            const pago = pagamentosVenda.reduce((acc, p) => acc + (parseFloat(p.valor) || 0), 0);
            const falta = Math.max(0, Number((totalLiquido - pago).toFixed(2)));
            if (falta > 0) input.value = falta.toFixed(2);
        }
        input?.focus();
    }, 40);
}

function somarNotaMisto(nota) {
    const input = document.getElementById('misto-valor-focus');
    if (!input) return;
    const atual = parseFloat(input.value) || 0;
    input.value = Number((atual + Number(nota || 0)).toFixed(2)).toFixed(2);
}

function preencherRestanteMisto() {
    const totalLiquido = obterTotalLiquidoAtual();
    const pago = pagamentosVenda.reduce((acc, p) => acc + (parseFloat(p.valor) || 0), 0);
    const falta = Math.max(0, Number((totalLiquido - pago).toFixed(2)));
    const input = document.getElementById('misto-valor-focus');
    if (input) {
        input.value = falta > 0 ? falta.toFixed(2) : '';
        input.focus();
    }
}

function adicionarPagamentoMisto(tipo, valorInformado) {
    const tipoFinal = tipo || formaMistaSelecionada || 'dinheiro';
    const totalLiquido = obterTotalLiquidoAtual();
    if (totalLiquido <= 0) {
        mostrarNotificacao('Adicione itens ao carrinho antes de lançar pagamento.', 'aviso');
        return;
    }

    const pagoAtual = pagamentosVenda.reduce((acc, p) => acc + (parseFloat(p.valor) || 0), 0);
    const restante = Math.max(0, Number((totalLiquido - pagoAtual).toFixed(2)));
    const valor = Number((parseFloat(valorInformado) || 0).toFixed(2));

    if (valor <= 0) {
        mostrarNotificacao('Informe um valor maior que zero.', 'aviso');
        return;
    }
    if (tipoFinal !== 'dinheiro' && valor > restante + 0.009) {
        mostrarNotificacao(
            `Valor excede o que falta pagar (${restante.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}).`,
            'aviso'
        );
        return;
    }

    pagamentosVenda.push({ tipo: tipoFinal, valor });
    formaMistaSelecionada = tipoFinal;
    renderizarPainelPagamentoMistoFocus();

    const novoRestante = Math.max(0, Number((totalLiquido - pagamentosVenda.reduce((a, p) => a + p.valor, 0)).toFixed(2)));
    const input = document.getElementById('misto-valor-focus');
    if (input) {
        input.value = novoRestante > 0 ? novoRestante.toFixed(2) : '';
    }
}

function removerPagamentoMisto(index) {
    if (index < 0 || index >= pagamentosVenda.length) return;
    pagamentosVenda.splice(index, 1);
    formaMistaSelecionada = pagamentosVenda.length
        ? pagamentosVenda[pagamentosVenda.length - 1].tipo
        : 'dinheiro';
    renderizarPainelPagamentoMistoFocus();
}

function limparPagamentosMistos() {
    pagamentosVenda = [];
    renderizarPainelPagamentoMistoFocus();
}

function renderizarPainelPagamentoMistoFocus() {
    const cardsGrid = document.getElementById('cards-pagamento-focus');
    if (!cardsGrid || !cardsGrid.parentElement) return;

    const barraBtn = document.getElementById('btn-abrir-pagamento-misto-focus');
    let box = document.getElementById('pagamento-misto-focus');
    if (!box) {
        box = document.createElement('div');
        box.id = 'pagamento-misto-focus';
        box.className = 'misto-painel-novo';
        if (barraBtn) {
            barraBtn.insertAdjacentElement('afterend', box);
        } else {
            cardsGrid.insertAdjacentElement('afterend', box);
        }
    }

    atualizarVisibilidadeBarraMistoFocus();

    if (!modoPagamentoMistoAtivo && pagamentosVenda.length === 0) {
        box.style.display = 'none';
        return;
    }

    box.style.display = 'block';

    const totalLiquido = obterTotalLiquidoAtual();
    const pago = pagamentosVenda.reduce((acc, p) => acc + (parseFloat(p.valor) || 0), 0);
    const faltaPagar = Math.max(0, Number((totalLiquido - pago).toFixed(2)));

    const pagoDinheiro = pagamentosVenda
        .filter(p => p.tipo === 'dinheiro')
        .reduce((acc, p) => acc + (parseFloat(p.valor) || 0), 0);
    const pagoOutros = pago - pagoDinheiro;
    const troco = pagoDinheiro > 0 && pago > totalLiquido && pagoOutros <= totalLiquido + 0.009
        ? Number((pago - totalLiquido).toFixed(2))
        : 0;

    const fmt = v => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    const opcoesPill = [
        { id: 'pix', label: 'PIX', icon: 'bi-qr-code' },
        { id: 'cartao_credito', label: 'Crédito', icon: 'bi-credit-card' },
        { id: 'cartao_debito', label: 'Débito', icon: 'bi-credit-card-2-front' },
        { id: 'dinheiro', label: 'Dinheiro', icon: 'bi-cash-stack' }
    ];

    const pillsHtml = opcoesPill.map(op => `
        <button type="button" class="misto-pill-btn ${formaMistaSelecionada === op.id ? 'ativo' : ''}"
            onclick="selecionarTipoPagamentoMisto('${op.id}')">
            <i class="bi ${op.icon}"></i> ${op.label}
        </button>
    `).join('');

    const tecladoNotasHtml = formaMistaSelecionada === 'dinheiro' ? `
        <div class="misto-notas-grid">
            ${[5, 10, 20, 50, 100].map(n => `
                <button type="button" class="misto-nota-btn" onclick="somarNotaMisto(${n})">${n}</button>
            `).join('')}
            <button type="button" class="misto-nota-btn" style="background:#ecfdf5; border-color:#a7f3d0; color:#047857;"
                onclick="preencherRestanteMisto()">Exato</button>
        </div>
    ` : '';

    const listaHtml = pagamentosVenda.length
        ? pagamentosVenda.map((p, idx) => `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:7px 10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; margin-bottom:6px; font-size:12px;">
                <strong style="color:#0f172a;">${formatarNomePagamentoCurto(p.tipo)}</strong>
                <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-weight:800; color:#059669;">${fmt(p.valor)}</span>
                    <button type="button" onclick="removerPagamentoMisto(${idx})" title="Remover"
                        style="border:none; background:#fee2e2; color:#dc2626; border-radius:6px; width:22px; height:22px; font-weight:800; cursor:pointer;">&times;</button>
                </div>
            </div>
        `).join('')
        : '<div style="font-size:11.5px; color:#64748b; margin-bottom:8px;">Escolha uma forma acima, informe o valor e clique em + Adicionar.</div>';

    box.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
            <span style="font-size:11px; font-weight:800; text-transform:uppercase; color:#0f172a;">Pagamento misto</span>
            <div style="display:flex; align-items:center; gap:8px;">
                <span style="font-size:12px; font-weight:900; color:${faltaPagar > 0 ? '#dc2626' : '#059669'};">
                    ${faltaPagar > 0 ? `Falta: ${fmt(faltaPagar)}` : 'Quitado'}
                </span>
                <button type="button" onclick="voltarDoPagamentoMistoFocus()"
                    style="border:1px solid #cbd5e1; background:#f8fafc; color:#334155; border-radius:7px; padding:3px 8px; font-size:11px; font-weight:700; cursor:pointer;">
                    ← Voltar
                </button>
            </div>
        </div>

        <div class="misto-pills-grid">${pillsHtml}</div>

        <div style="display:grid; grid-template-columns: 1fr auto auto; gap:6px; margin-bottom:8px;">
            <input type="number" id="misto-valor-focus" step="0.01" min="0" placeholder="${faltaPagar.toFixed(2)}"
                onkeydown="if(event.key==='Enter'){event.preventDefault();adicionarPagamentoMisto(formaMistaSelecionada,this.value);}"
                style="padding:8px 10px; border-radius:9px; border:1.5px solid #cbd5e1; font-size:13px; font-weight:800; text-align:right; color:#0f172a;">
            <button type="button" onclick="preencherRestanteMisto()"
                style="padding:8px 10px; border-radius:9px; border:1px solid #a7f3d0; background:#ecfdf5; color:#047857; font-size:11.5px; font-weight:800; cursor:pointer;">
                Restante
            </button>
            <button type="button" onclick="adicionarPagamentoMisto(formaMistaSelecionada, document.getElementById('misto-valor-focus').value)"
                style="padding:8px 12px; border-radius:9px; border:none; background:#0f172a; color:#fff; font-size:12px; font-weight:800; cursor:pointer;">
                + Adicionar
            </button>
        </div>

        ${tecladoNotasHtml}

        ${listaHtml}

        <div style="display:flex; justify-content:space-between; font-size:12px; padding-top:6px; border-top:1px dashed #e2e8f0; color:#334155;">
            <span>Pago: <strong>${fmt(pago)}</strong></span>
            <span>Troco: <strong style="color:#059669;">${fmt(troco)}</strong></span>
        </div>
    `;
}

async function finalizarVenda() {
    if (carrinho.length === 0) {
        mostrarNotificacao('Carrinho vazio!', 'aviso');
        return;
    }

    const temPagamentosMistos = Array.isArray(pagamentosVenda) && pagamentosVenda.length > 0;
    if (!temPagamentosMistos && !formaPagamentoSelecionada) {
        mostrarNotificacao(
            modoPagamentoMistoAtivo
                ? 'Adicione pelo menos uma parcela no pagamento misto!'
                : 'Por favor, selecione uma forma de pagamento!',
            'erro'
        );
        return;
    }

    const subtotalCalculado = carrinho.reduce((acc, item) => acc + ((parseFloat(item.preco) || 0) * (parseInt(item.quantidade, 10) || 1)), 0);
    subtotalCarrinho = subtotalCalculado;
    const descontoReal = obterDescontoAtualVenda();
    descontoAplicado = descontoReal;
    const totalLiquido = Math.max(0, subtotalCalculado - descontoReal);

    let recebido = 0;
    let troco = 0;
    let formaPagamentoFinal = formaPagamentoSelecionada;
    let pagamentosPayload = null;

    if (temPagamentosMistos) {
        const pago = pagamentosVenda.reduce((acc, p) => acc + (parseFloat(p.valor) || 0), 0);
        const falta = Math.max(0, Number((totalLiquido - pago).toFixed(2)));
        if (falta > 0.009) {
            mostrarNotificacao(
                `Ainda falta pagar ${falta.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`,
                'aviso'
            );
            return;
        }
        const pagoDinheiro = pagamentosVenda
            .filter(p => p.tipo === 'dinheiro')
            .reduce((acc, p) => acc + (parseFloat(p.valor) || 0), 0);
        const pagoOutros = pago - pagoDinheiro;
        if (pagoOutros > totalLiquido + 0.009) {
            mostrarNotificacao('Pagamentos digitais excedem o total líquido da venda.', 'erro');
            return;
        }
        recebido = Number(pago.toFixed(2));
        troco = pagoDinheiro > 0 ? Math.max(0, Number((pago - totalLiquido).toFixed(2))) : 0;
        formaPagamentoFinal = [...new Set(pagamentosVenda.map(p => p.tipo))].join(' + ');
        pagamentosPayload = pagamentosVenda.map(p => ({ tipo: p.tipo, valor: Number(p.valor.toFixed(2)) }));
    } else {
        const recebidoEl = cartFocusMode
            ? (document.getElementById('valor-recebido-focus') || document.getElementById('valor-recebido'))
            : (document.getElementById('valor-recebido') || document.getElementById('valor-recebido-focus'));

        recebido = recebidoEl ? parseFloat(recebidoEl.value) || 0 : 0;
        troco = formaPagamentoSelecionada === 'dinheiro' ? Math.max(0, recebido - totalLiquido) : 0;
    }

    const venda = {
        itens: carrinho,
        subtotal: subtotalCalculado,
        desconto: descontoReal,
        total: totalLiquido,
        formaPagamento: formaPagamentoFinal,
        pagamentos: pagamentosPayload,
        clienteId: clienteSelecionado?.id || null,
        clienteNome: clienteSelecionado?.nome || null,
        clienteTelefone: clienteSelecionado?.telefone || null,
        valorRecebido: recebido,
        troco: troco,
        data: new Date().toISOString()
    };

    const itensVendidos = [...carrinho];

    try {
        const response = await fetch('http://localhost:3000/finalizar-venda-pdv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(venda)
        });

        if (response.ok) {
            carrinho = [];
            atualizarCarrinho();
        }

        let result;
        try {
            result = await response.json();
        } catch (e) {
            if (response.ok) {
                concluirInterfaceSucesso(totalLiquido);
                return;
            }
            const text = await response.text();
            console.error("Resposta inválida do servidor:", text);
            throw new Error(`Servidor retornou erro ${response.status}`);
        }

        if (!response.ok) {
            if (carrinho.length === 0) {
                carrinho = itensVendidos;
                atualizarCarrinho();
            }
            console.error("Erro HTTP:", response.status, result);
            throw new Error(result.erro || result.message || `Erro HTTP: ${response.status}`);
        }

        if (result && result.sucesso === false) {
            if (carrinho.length === 0) {
                carrinho = itensVendidos;
                atualizarCarrinho();
            }
            console.error("Venda rejeitada pelo servidor:", result);
            throw new Error(result.erro || result.message || "Erro ao processar venda");
        }

        const vendaId = result.vendaId || result.id || 'N/A';
        concluirInterfaceSucesso(totalLiquido, vendaId);

    } catch (err) {
        console.error("Erro detalhado:", err);

        mostrarNotificacao(
            err.message || 'Erro de conexão, mas verifique o histórico se a venda foi computada!',
            'erro'
        );
    }
}

function concluirInterfaceSucesso(total, vendaId = 'N/A') {
    const clienteTexto = clienteSelecionado ? clienteSelecionado.nome : 'Avulso';
    const idFormatado = vendaId !== 'N/A' ? `#${String(vendaId).slice(-6).toUpperCase()}` : '';
    const valorLiquido = Math.max(0, Number(total || 0));

    mostrarNotificacao(
        `Venda ${idFormatado}\nR$ ${valorLiquido.toFixed(2).replace('.', ',')}\n${clienteTexto}`,
        'sucesso'
    );

    carrinho = [];
    clienteSelecionado = null;
    descontoAplicado = 0;
    subtotalCarrinho = 0;
    pagamentosVenda = [];
    modoPagamentoMistoAtivo = false;
    formaMistaSelecionada = 'dinheiro';

    const inputDesconto = document.getElementById('input-desconto');
    const inputRecebido = document.getElementById('valor-recebido');
    const inputDescontoFocus = document.getElementById('input-desconto-focus');
    const inputRecebidoFocus = document.getElementById('valor-recebido-focus');

    if (inputDesconto) inputDesconto.value = '';
    if (inputRecebido) inputRecebido.value = '';
    if (inputDescontoFocus) inputDescontoFocus.value = '';
    if (inputRecebidoFocus) inputRecebidoFocus.value = '';

    alternarTecladinhoDescontoFocus(false);

    formaPagamentoSelecionada = null;
    if (typeof window.mostrarTodasFormasPagamentoFocus === 'function') {
        window.mostrarTodasFormasPagamentoFocus();
    }

    const nomeEl = document.getElementById('nome-forma-pagamento');
    if (nomeEl) {
        nomeEl.innerText = 'Selecione...';
        nomeEl.style.color = '#64748b';
    }

    document.querySelectorAll('.payment-option').forEach(opt => {
        opt.removeAttribute('style');
    });

    cartFocusMode = false;
    const overlayFocus = document.getElementById('cart-focus-overlay');
    const containerFocus = document.getElementById('cart-container-focus');
    if (overlayFocus) overlayFocus.classList.remove('ativo');
    if (containerFocus) containerFocus.classList.remove('ativo');

    atualizarInfoCliente();
    atualizarCarrinho();
    atualizarCarrinhoFocus();
    carregarProdutos();
    atualizarResumoDiario();
    carregarClientes();
    vendasCache = [];
    modalJaCarregado = false;
}

async function registrarNovaCompraCliente(clienteId, valorNovaCompra) {
    try {
        const responseCliente = await fetch(`${API_URL}/clientes/${clienteId}`);
        const cliente = await responseCliente.json();

        if (!cliente || responseCliente.status !== 200) {
            console.error("Não foi possível resgatar o histórico da cliente.");
            return;
        }

        const totalAcumulado = parseFloat(cliente.totalComprado || 0) + parseFloat(valorNovaCompra);
        const qtdComprasAtualizada = parseInt(cliente.quantidade_compras || 0) + 1;

        let vipId = 0;
        if (totalAcumulado >= 8000) vipId = 5;
        else if (totalAcumulado >= 5500) vipId = 4;
        else if (totalAcumulado >= 2800) vipId = 3;
        else if (totalAcumulado >= 1200) vipId = 2;
        else if (totalAcumulado >= 320) vipId = 1;

        const pontosGanhos = Math.floor(totalAcumulado);

        const dadosProntos = {
            totalComprado: totalAcumulado,
            quantidade_compras: qtdComprasAtualizada,
            vip: vipId,
            pontos: pontosGanhos
        };

        const responseUpdate = await fetch(`${API_URL}/clientes/editar/${clienteId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dadosProntos)
        });

        const resultado = await responseUpdate.json();

        if (resultado.sucesso || responseUpdate.ok) {
            console.log("Histórico recalculado com sucesso!");
            if (typeof carregarClientes === 'function') await carregarClientes();
        } else {
            alert("Erro ao salvar os novos valores da cliente.");
        }

    } catch (error) {
        console.error("Erro crítico ao processar pontos/gastos:", error);
    }
}

window.desativarModoFocoCarrinho = desativarModoFocoCarrinho;
window.selecionarPagamentoFocus = selecionarPagamentoFocus;
window.togglePaymentMenuFocus = togglePaymentMenuFocus;
window.calcularTrocoFocus = calcularTrocoFocus;
window.atualizarCarrinhoFocus = atualizarCarrinhoFocus;
window.calcularTotalComDescontoFocus = calcularTotalComDescontoFocus;
window.selecionarTipoPagamentoMisto = selecionarTipoPagamentoMisto;
window.somarNotaMisto = somarNotaMisto;
window.preencherRestanteMisto = preencherRestanteMisto;
window.adicionarPagamentoMisto = adicionarPagamentoMisto;
window.removerPagamentoMisto = removerPagamentoMisto;
window.limparPagamentosMistos = limparPagamentosMistos;
window.renderizarPainelPagamentoMistoFocus = renderizarPainelPagamentoMistoFocus;

window.selecionarPagamento = selecionarPagamento;
window.finalizarVenda = finalizarVenda;
window.abrirModalHistorico = abrirModalHistorico;
window.fecharModalHistorico = fecharModalHistorico;
window.fecharModal = fecharModal;
window.sincronizarSistema = sincronizarSistema;
window.abrirVariacoes = abrirVariacoes;
window.trocarCor = trocarCor;
window.adicionarAoCarrinho = adicionarAoCarrinho;
window.removerItem = removerItem;
window.atualizarCarrinho = atualizarCarrinho;
window.calcularTotalComDesconto = calcularTotalComDesconto;
window.calcularTroco = calcularTroco;
window.togglePaymentMenu = togglePaymentMenu;
window.filtrarVendasPorData = filtrarVendasPorData;

window.selecionarProdutoRetorno = function (index) {
    if (typeof toggleItemRetorno === 'function') {
        toggleItemRetorno(index);
    }
};