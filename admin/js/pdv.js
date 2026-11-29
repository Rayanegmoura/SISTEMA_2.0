let produtosData = [];
let carrinho = [];
let formaPagamentoSelecionada = null;
let subtotalCarrinho = 0;
let descontoAplicado = 0;
let clienteSelecionado = null; // {id, nome, telefone}
let clientesData = [];
let mostrandoFormCliente = false;
let cartFocusMode = false;

// Inicialização
// Inicialização
document.addEventListener('DOMContentLoaded', async function () {
    await Promise.all([
        carregarProdutos(),
        carregarClientes(),
        carregarFormasPagamento()
    ]);
    configurarBusca();
    atualizarResumoDiario();

    // 1. Dá foco imediato ao campo de busca assim que o sistema abre
    const inputBusca = document.getElementById('input-busca');
    if (inputBusca) inputBusca.focus();

    // 2. Garante que se o operador clicar fora por engano, o foco volta após 3 segundos
    document.addEventListener('click', function (e) {
        // Se não clicou em nenhum botão, link ou outro input importante, devolve o foco para a busca
        const tagsIgnorar = ['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'];
        if (!tagsIgnorar.includes(e.target.tagName)) {
            setTimeout(() => {
                if (inputBusca) inputBusca.focus();
            }, 500); // Meio segundo após o clique fora, o foco retorna sozinho
        }
    });

    // Hotkeys existentes
    document.addEventListener('keydown', function (e) {
        if (e.key === 'F2') {
            e.preventDefault();
            if (inputBusca) inputBusca.focus();
        } else if (e.key === 'F5') {
            e.preventDefault();
            finalizarVenda();
        }
    });
});

// Carrega produtos
async function carregarProdutos() {
    try {
        const response = await fetch('http://localhost:3000/produtos');
        const dados = await response.json();
        produtosData = dados.produtos || [];
        renderizarGradeProdutos(produtosData);
    } catch (err) {
        console.error("Erro ao carregar produtos:", err);
    }
}

// Renderiza produtos
function renderizarGradeProdutos(lista) {
    const grid = document.querySelector('.products-grid');
    if (!grid) return;

    const temEstoque = (p) => p.variacoes.reduce((acc, v) => acc + (parseInt(v.estoque) || 0), 0) > 0;

    const listaOrdenada = [...(lista || [])].reverse().sort((a, b) => {
        const estoqueA = temEstoque(a);
        const estoqueB = temEstoque(b);
        const pausadoA = a.status_produto === 'status_pausado';
        const pausadoB = b.status_produto === 'status_pausado';

        if (estoqueA && !estoqueB) return -1;
        if (!estoqueA && estoqueB) return 1;
        if (!pausadoA && pausadoB) return -1;
        if (pausadoA && !pausadoB) return 1;

        return 0; // Mantém a nova ordem invertida para os que empatarem
    });

    grid.innerHTML = listaOrdenada.map(p => {
        const esgotado = !temEstoque(p);
        const pausado = p.status_produto === 'status_pausado';

        // Estilos do Card Moderno
        const estiloCard = esgotado
            ? 'position: relative; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; filter: grayscale(1); opacity: 0.4; cursor: not-allowed; display: flex; flex-direction: column;'
            : 'position: relative; background: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 2px 5px rgba(0,0,0,0.03); transition: all 0.25s ease; cursor: pointer; display: flex; flex-direction: column;';

        // Lógica de Preço Promocional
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

        // Badges de Status (Esgotado / Pausado)
        let badge = '';
        if (esgotado) {
            badge = '<span style="position: absolute; top: 10px; right: 10px; background: #475569; color: white; font-size: 10px; padding: 4px 8px; border-radius: 6px; font-weight: bold; z-index: 20; letter-spacing: 0.5px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">ESGOTADO</span>';
        } else if (pausado) {
            badge = '<span style="position: absolute; top: 10px; right: 10px; background: #f59e0b; color: white; font-size: 10px; padding: 4px 8px; border-radius: 6px; font-weight: bold; z-index: 20; letter-spacing: 0.5px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">PAUSADO</span>';
        }

        return `
        <div class="product-card" onclick="${esgotado ? '' : `abrirVariacoes('${p.id}')`}" style="${estiloCard}" onmouseover="if(!${esgotado}) { this.style.transform='translateY(-4px)'; this.style.boxShadow='0 12px 24px rgba(0,0,0,0.08)'; }" onmouseout="if(!${esgotado}) { this.style.transform='translateY(0)'; this.style.boxShadow='0 2px 5px rgba(0,0,0,0.03)'; }">
            ${badge}
            <div class="product-img" style="position: relative; width: 100%; height: 180px; background: #f8fafc; overflow: hidden; display: flex; align-items: center; justify-content: center;">
                <span style="position: absolute; top: 10px; left: 10px; background: rgba(15, 23, 42, 0.75); backdrop-filter: blur(4px); color: #ffffff; font-size: 10px; padding: 3px 8px; border-radius: 6px; font-weight: 600; letter-spacing: 0.5px; z-index: 10; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                    ${p.sku || 'N/A'}
                </span>
                <img src="http://localhost:3000/${p.imagem_principal || 'admin/img/sem-foto.jpg'}" alt="${p.nome}" style="width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.3s ease;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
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

// Modal variações
// ==================================================================
// MODAL DE VARIAÇÕES - DESIGN DEFINITIVO
// ==================================================================

let produtoModalAtual = null;

function abrirVariacoes(produtoId) {
    const produto = produtosData.find(p => p.id === produtoId);
    if (!produto) return;

    produtoModalAtual = produto;

    const modal = document.getElementById('modal-variacoes');
    const titulo = document.getElementById('modal-titulo');
    const coresArea = document.getElementById('cores-tabs-area');
    const tamanhosArea = document.getElementById('tamanhos-grid-area');
    const precoDisplay = document.getElementById('preco-display');
    const estoqueDisplay = document.getElementById('estoque-display');

    // Define preço
    const temPromo = produto.preco_promocional && parseFloat(produto.preco_promocional) > 0;
    const preco = temPromo ? parseFloat(produto.preco_promocional) : parseFloat(produto.preco || 0);
    const precoFormatado = preco.toFixed(2).replace('.', ',');

    // Atualiza cabeçalho
    titulo.innerText = produto.nome;
    precoDisplay.innerText = 'R$ ' + precoFormatado;

    // Agrupa por cor
    const variacoes = produto.variacoes || [];
    const coresUnicas = [...new Set(variacoes.map(v => v.cor).filter(Boolean))];

    // Gera abas de cores
    var htmlCores = '';
    coresUnicas.forEach(function (cor, index) {
        var vCor = variacoes.filter(function (v) { return v.cor === cor; });
        var comEstoque = vCor.filter(function (v) { return parseInt(v.estoque || 0) > 0; }).length;

        var corLower = cor.toLowerCase();
        var corColor = '#666666';
        if (corLower.includes('preto') || corLower.includes('black')) corColor = '#1e1e1e';
        else if (corLower.includes('branco') || corLower.includes('white')) corColor = '#f5f5f5';
        else if (corLower.includes('vermelho') || corLower.includes('red')) corColor = '#dc2626';
        else if (corLower.includes('azul') || corLower.includes('blue')) corColor = '#2563eb';
        else if (corLower.includes('verde') || corLower.includes('green')) corColor = '#16a34a';
        else if (corLower.includes('amarelo') || corLower.includes('yellow')) corColor = '#eab308';
        else if (corLower.includes('rosa') || corLower.includes('pink')) corColor = '#ec4899';
        else if (corLower.includes('cinza') || corLower.includes('gray')) corColor = '#6b7280';

        htmlCores += '<div class="cor-tab ' + (index === 0 ? 'active' : '') + '" ' +
            'onclick="trocarCor(\'' + cor.replace(/'/g, "\\'") + '\', this)" ' +
            'style="display:flex; align-items:center; gap:6px; padding:8px 14px; background:' + (index === 0 ? '#1e1e1e' : 'white') + '; border:2px solid ' + (index === 0 ? '#1e1e1e' : '#e4e4e7') + '; border-radius:18px; cursor:pointer; font-size:12px; font-weight:600; color:' + (index === 0 ? 'white' : '#1e1e1e') + '; transition:all 0.2s;">' +
            '<span style="width:11px; height:11px; border-radius:50%; border:1px solid rgba(0,0,0,0.15); background:' + corColor + ';"></span>' +
            '<span>' + cor + '</span>' +
            '<span style="font-size:10px;opacity:0.7">(' + comEstoque + ')</span>' +
            '</div>';
    });
    coresArea.innerHTML = htmlCores;

    // Gera tamanhos da primeira cor
    var primeiraCor = coresUnicas[0];
    var variacoesPrimeiraCor = variacoes.filter(function (v) { return v.cor === primeiraCor; });
    var htmlTamanhos = gerarTamanhos(variacoesPrimeiraCor, precoFormatado);
    tamanhosArea.innerHTML = htmlTamanhos;

    // Total com estoque
    var totalEstoque = variacoes.filter(function (v) { return parseInt(v.estoque || 0) > 0; }).length;
    estoqueDisplay.innerHTML = '<strong style="color:white; font-size:14px; display:block;">' + totalEstoque + '</strong>itens disponíveis';

    modal.style.display = 'flex';
}

function gerarTamanhos(variacoesDaCor, precoFormatado) {
    if (!variacoesDaCor || variacoesDaCor.length === 0) {
        return '<div style="grid-column:1/-1;text-align:center;padding:40px;color:#999;font-size:14px;">Nenhuma variação</div>';
    }

    // Ordena por tamanho
    var ordem = ['PP', 'P', 'M', 'G', 'GG', 'GGG'];
    var ordenadas = variacoesDaCor.sort(function (a, b) {
        var ia = ordem.indexOf((a.tamanho || '').toUpperCase());
        var ib = ordem.indexOf((b.tamanho || '').toUpperCase());
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return (a.tamanho || '').localeCompare(b.tamanho || '');
    });

    var html = '';
    ordenadas.forEach(function (v) {
        var estoque = parseInt(v.estoque || 0);
        var temEstoque = estoque > 0;

        var qtdClass = 'esgotado';
        var qtdText = 'ESGOTADO';
        var bgClass = '#fee2e7';
        var colorText = '#dc2626';
        if (temEstoque) {
            if (estoque <= 3) {
                qtdClass = 'ultimas';
                qtdText = estoque + ' un.';
                bgClass = '#fef3c7';
                colorText = '#92400e';
            } else {
                qtdClass = 'disponivel';
                qtdText = estoque + ' un.';
                bgClass = '#dcfce7';
                colorText = '#166534';
            }
        }

        var onclick = temEstoque ? 'onclick="adicionarAoCarrinho(\'' + produtoModalAtual.id + '\', \'' + v.sku_variacao + '\')"' : '';
        var style = temEstoque ? '' : 'style="opacity:0.4;cursor:not-allowed"';

        html += '<div class="tamanho-card" ' + onclick + ' ' + style + ' ' +
            'style="background:white; border:2px solid #e4e4e7; border-radius:12px; padding:14px 8px; text-align:center; cursor:pointer; transition:all 0.15s; display:flex; flex-direction:column; align-items:center; gap:4px; min-height:120px; justify-content:center;' + (!temEstoque ? 'opacity:0.4;cursor:not-allowed;background:#f8f8f8;' : '') + '">' +
            '<span style="font-size:18px; font-weight:800;">' + (v.tamanho || '-') + '</span>' +
            '<span style="font-size:8px; font-family:monospace; color:#71717a; background:#f1f5f9; padding:2px 5px; border-radius:3px;">' + (v.sku_variacao || '') + '</span>' +
            '<span style="font-size:14px; font-weight:700; color:#10b981;">R$ ' + precoFormatado + '</span>' +
            '<span style="font-size:10px; font-weight:600; padding:3px 6px; border-radius:5px; background:' + bgClass + '; color:' + colorText + ';">' + qtdText + '</span>' +
            '</div>';
    });
    return html;
}

function trocarCor(cor, elemento) {
    if (!produtoModalAtual) return;

    // Atualiza tab ativa -.remove .active de todas e adiciona na clicada
    var tabs = elemento.parentElement.querySelectorAll('.cor-tab');
    tabs.forEach(function (tab) {
        tab.style.background = 'white';
        tab.style.borderColor = '#e4e4e7';
        tab.style.color = '#1e1e1e';
    });
    elemento.style.background = '#1e1e1e';
    elemento.style.borderColor = '#1e1e1e';
    elemento.style.color = 'white';

    // Atualiza grid de tamanhos
    var precoFormatado = produtoModalAtual.preco_promocional && parseFloat(produtoModalAtual.preco_promocional) > 0
        ? parseFloat(produtoModalAtual.preco_promocional).toFixed(2).replace('.', ',')
        : parseFloat(produtoModalAtual.preco || 0).toFixed(2).replace('.', ',');

    var sizesArea = document.getElementById('tamanhos-grid-area');
    var variacoesDaCor = produtoModalAtual.variacoes.filter(function (v) { return v.cor === cor; });
    sizesArea.innerHTML = gerarTamanhos(variacoesDaCor, precoFormatado);
}

function fecharModal() {
    document.getElementById('modal-variacoes').style.display = 'none';
    produtoModalAtual = null;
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
        // ✅ GERA HTML NA ORDEM DO ARRAY (mais recente primeiro)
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

    descontoAplicado = parseFloat(inputDesconto.value) || 0;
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

// Fecha o menu se clicar fora
document.addEventListener('click', function (e) {
    const dropdown = document.getElementById('payment-dropdown');
    const btnPayment = document.querySelector('.payment-selected');

    if (dropdown && dropdown.style.display === 'block') {
        if (!dropdown.contains(e.target) && !btnPayment.contains(e.target)) {
            dropdown.style.display = 'none';
            const seta = document.getElementById('seta-pagamento');
            if (seta) seta.style.transform = 'rotate(0deg)';
        }
    }
});

function selecionarPagamento(tipo) {
    formaPagamentoSelecionada = tipo;

    // ✅ CORREÇÃO: Usa a classe correta que existe no seu HTML
    document.querySelectorAll('.payment-option').forEach(opt => {
        opt.classList.remove('active'); // Opcional: se quiser adicionar estilo CSS para item ativo
        opt.style.background = 'transparent';
    });

    const botaoClicado = document.querySelector(`.payment-option[data-tipo="${tipo}"]`);
    if (botaoClicado) {
        botaoClicado.style.background = '#f0fdf4'; // Verde claro para indicar seleção
    }

    // Atualiza o texto visível
    const nomeEl = document.getElementById('nome-forma-pagamento');
    const nomeFormatado = tipo.replace('_', ' ').toUpperCase(); // Ex: "cartao_credito" -> "CARTAO CREDITO"
    if (nomeEl) nomeEl.innerText = botaoClicado ? botaoClicado.innerText.trim() : tipo;

    // Fecha o dropdown após selecionar
    document.getElementById('payment-dropdown').style.display = 'none';
    document.getElementById('seta-pagamento').style.transform = 'rotate(0deg)';

    // Lógica de Troco
    // ✅ CORREÇÃO: Seleciona apenas um elemento para evitar erro de ID duplicada
    // Primeiro tenta pega o primeiro que encontrar (o que está dentro do card de pagamento)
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

// Carrega clientes da API
async function carregarClientes() {
    try {
        const response = await fetch('http://localhost:3000/clientes');
        clientesData = await response.json();
        configurarBuscaCliente(); // Ativa os listeners de busca instantânea
    } catch (err) {
        console.error("Erro ao carregar clientes:", err);
    }
}

// Configura o filtro em tempo real sem usar <select>
function configurarBuscaCliente() {
    const inputBusca = document.getElementById('input-busca-cliente');
    const containerResultados = document.getElementById('cliente-results');

    if (!inputBusca || !containerResultados) return;

    // Escuta tudo o que o operador digita no campo de cliente
    inputBusca.addEventListener('input', function () {
        const termo = inputBusca.value.trim().toLowerCase();

        if (termo.length === 0) {
            containerResultados.style.display = 'none';
            containerResultados.innerHTML = '';
            return;
        }

        const listaClientes = clientesData.clientes || [];

        // Filtra por Nome ou Telefone de forma inteligente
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
    }
    );

    // Fecha a janelinha suspensa se clicar em qualquer outro lugar do sistema
    document.addEventListener('click', function (e) {
        if (!inputBusca.contains(e.target) && !containerResultados.contains(e.target)) {
            containerResultados.style.display = 'none';
        }
    });
}

// Executado ao clicar em um cliente da lista suspensa
function selecionarClientePorId(id) {
    const listaClientes = clientesData.clientes || [];
    const cliente = listaClientes.find(c => c.id === id);

    if (cliente) {
        clienteSelecionado = { id: cliente.id, nome: cliente.nome, telefone: cliente.telefone };

        const inputBusca = document.getElementById('input-busca-cliente');
        const botaoLimpar = document.getElementById('limpar-busca-cliente');

        // Trava o nome do cliente selecionado no próprio input e estiliza
        inputBusca.value = cliente.nome;
        inputBusca.disabled = true;
        inputBusca.style.backgroundColor = "#f0fdf4"; // Fundo sutil esverdeado de sucesso
        inputBusca.style.fontWeight = "600";

        if (botaoLimpar) botaoLimpar.style.display = 'block';

        atualizarInfoCliente();
    }

    document.getElementById('cliente-results').style.display = 'none';
}

// Reseta o campo para buscar outro cliente ou deixar como avulso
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

// Atualiza o texto pequeno de status logo abaixo do campo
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

// Toggle form novo cliente
function toggleClienteForm() {
    const form = document.getElementById('form-novo-cliente');
    const existente = document.getElementById('cliente-existente');
    const btn = document.getElementById('btn-novo-cliente');

    if (mostrandoFormCliente) {
        // Esconder form
        form.style.display = 'none';
        existente.style.display = 'block';
        btn.innerHTML = '<i class="bi bi-plus-circle"></i>';
        mostrandoFormCliente = false;
    } else {
        // Mostrar form
        form.style.display = 'block';
        existente.style.display = 'none';
        btn.innerHTML = '<i class="bi bi-x-circle"></i>';
        document.getElementById('cliente-nome').focus();
        mostrandoFormCliente = true;
    }
}

// Listener para aplicar a máscara de telefone dinamicamente ao digitar
document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'cliente-telefone') {
        let input = e.target;
        let valor = input.value.replace(/\D/g, ""); // Remove tudo o que não for número

        // Limita a quantidade máxima a 11 dígitos (DDD + 9 dígitos)
        if (valor.length > 11) {
            valor = valor.substring(0, 11);
        }

        // Aplica a formatação de acordo com o tamanho digitado
        if (valor.length > 6) {
            input.value = `(${valor.substring(0, 2)}) ${valor.substring(2, 7)}-${valor.substring(7)}`;
        } else if (valor.length > 2) {
            input.value = `(${valor.substring(0, 2)}) ${valor.substring(2)}`;
        } else if (valor.length > 0) {
            input.value = `(${valor}`;
        } else {
            input.value = "";
        }
    }
});

// Salva novo cliente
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

            // Recarrega clientes e fecha form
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

// Cancela novo cliente
function cancelarNovoCliente() {
    toggleClienteForm();
    limparFormCliente();
}

// Limpa form cliente
function limparFormCliente() {
    document.getElementById('cliente-nome').value = '';
    document.getElementById('cliente-telefone').value = '';
}

// Função para mostrar notificação visual no centro da tela
function mostrarNotificacao(mensagem, tipo = 'sucesso') {
    // Remove notificação anterior se existir
    const notifExistente = document.getElementById('notificacao-pdv');
    if (notifExistente) notifExistente.remove();

    const cores = {
        sucesso: { bg: '#dcfce7', texto: '#166534', borda: '#22c55e' },
        erro: { bg: '#fef2f2', texto: '#dc2626', borda: '#ef4444' },
        aviso: { bg: '#fef3c7', texto: '#92400e', borda: '#f59e0b' },
        info: { bg: '#eff6ff', texto: '#1d4ed8', borda: '#3b82f6' }
    };

    const estilo = cores[tipo] || cores.sucesso;

    const notif = document.createElement('div');
    notif.id = 'notificacao-pdv';
    notif.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: ${estilo.bg};
        color: ${estilo.texto};
        padding: 20px 40px;
        border-radius: 12px;
        border: 2px solid ${estilo.borda};
        font-size: 18px;
        font-weight: 600;
        font-family: sans-serif;
        box-shadow: 0 10px 40px rgba(0,0,0,0.3);
        z-index: 10000;
        text-align: center;
        min-width: 300px;
        animation: notifAparecer 0.3s ease-out;
    `;

    // Ícone berdasarkan tipo
    const icones = {
        sucesso: '✅',
        erro: '❌',
        aviso: '⚠️',
        info: 'ℹ️'
    };

    notif.innerHTML = `
        <div style="font-size: 32px; margin-bottom: 10px;">${icones[tipo]}</div>
        <div>${mensagem}</div>
    `;

    document.body.appendChild(notif);

    // Remove após 2 segundos
    setTimeout(() => {
        notif.style.opacity = '0';
        notif.style.transition = 'opacity 0.3s';
        setTimeout(() => notif.remove(), 300);
    }, 2000);
}

// Animação CSS (adicione no seu CSS ou via JS)
const style = document.createElement('style');
style.textContent = `
    @keyframes notifAparecer {
        from { transform: translate(-50%, -50%) scale(0.8); opacity: 0; }
        to { transform: translate(-50%, -50%) scale(1); opacity: 1; }
    }
`;
document.head.appendChild(style);

function fecharModal() {
    document.getElementById('modal-variacoes').style.display = 'none';
}

function removerItem(index) {
    if (carrinho[index]) {
        carrinho.splice(index, 1);
        atualizarCarrinho();
    }
}

function configurarBusca() {
    const inputBusca = document.getElementById('input-busca');
    if (!inputBusca) return;

    // 1. Filtro visual na grade enquanto o operador digita manualmente
    inputBusca.addEventListener('input', function (e) {
        const termo = e.target.value.toLowerCase().trim();
        const filtrados = produtosData.filter(p => {
            const nomeMatch = p.nome.toLowerCase().includes(termo);
            const skuBaseMatch = (p.sku || '').toLowerCase().includes(termo);
            const skuVariacaoMatch = p.variacoes?.some(v => (v.sku_variacao || '').toLowerCase().includes(termo));
            return nomeMatch || skuBaseMatch || skuVariacaoMatch;
        });
        renderizarGradeProdutos(filtrados);
    });

    // 2. Lógica exata para o Leitor de Código de Barras (Gatilho no Enter)
    inputBusca.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault(); // Impede o comportamento padrão de recarregar a página

            const termo = e.target.value.trim(); // Mantém o formato original para segurança
            if (!termo) return;

            let produtoEncontrado = null;
            let variacaoEncontrada = null;

            // Busca ignorando maiúsculas/minúsculas de forma robusta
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
                renderizarGradeProdutos(produtosData);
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

function mostrarTodasFormasPagamentoFocus() {
    formaPagamentoSelecionada = null;

    document.querySelectorAll('#cards-pagamento-focus .foco-pay-card').forEach(card => {
        card.classList.remove('selecionado');
        card.classList.remove('oculto');
        const tag = card.querySelector('.foco-pay-tag-ativo');
        if (tag) tag.remove();
    });

    const btnTrocar = document.getElementById('btn-trocar-pagamento-focus');
    if (btnTrocar) btnTrocar.style.display = 'none';

    const areaTroco = document.getElementById('area-troco-focus');
    if (areaTroco) areaTroco.style.display = 'none';

    const inputRecebido = document.getElementById('valor-recebido-focus');
    if (inputRecebido) inputRecebido.value = '';

    const labelTroco = document.getElementById('valor-troco-focus');
    if (labelTroco) labelTroco.innerText = 'R$ 0,00';
}

function selecionarPagamentoFocus(tipo) {
    if (!tipo) {
        mostrarTodasFormasPagamentoFocus();
        return;
    }

    formaPagamentoSelecionada = tipo;

    const cards = document.querySelectorAll('#cards-pagamento-focus .foco-pay-card');
    cards.forEach(card => {
        const ehSelecionado = card.getAttribute('data-tipo') === tipo;
        const tagExistente = card.querySelector('.foco-pay-tag-ativo');
        if (tagExistente) tagExistente.remove();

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
}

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
                background: rgba(15, 23, 42, 0.62);
                backdrop-filter: blur(3px);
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
                margin-bottom: 16px;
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

                    <div style="display: flex; gap: 10px; align-items: center; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 11px; padding: 11px 14px; margin-bottom: 14px;">
                        <label for="input-desconto-focus" style="font-size: 13px; font-weight: 700; color: #334155; white-space: nowrap;">
                            <i class="bi bi-tag-fill" style="color: #64748b;"></i> Desconto
                        </label>
                        <input type="number" id="input-desconto-focus" placeholder="0,00"
                            style="flex: 1; min-width: 0; padding: 7px 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; text-align: right; font-weight: 700; color: #0f172a;"
                            oninput="calcularTotalComDescontoFocus()" step="0.01" min="0">
                        <span style="font-size: 12px; font-weight: 700; color: #64748b;">R$</span>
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
    sincronizarBadgeClienteFoco();
    atualizarCarrinhoFocus();

    if (formaPagamentoSelecionada) {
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

    const overlay = document.getElementById('cart-focus-overlay');
    const containerFocus = document.getElementById('cart-container-focus');

    if (overlay) overlay.classList.remove('ativo');
    if (containerFocus) containerFocus.classList.remove('ativo');
}

window.selecionarPagamentoFocus = selecionarPagamentoFocus;
window.mostrarTodasFormasPagamentoFocus = mostrarTodasFormasPagamentoFocus;

// ============================================================
// CONTROLE FINAL DOS CARDS DE PAGAMENTO NO MODO FOCO
// ============================================================

(function () {
    function aplicarEstadoCardFoco(tipo) {
        const cards = document.querySelectorAll('#cards-pagamento-focus .foco-pay-card');
        if (!cards.length) return;

        // Se clicou no mesmo tipo já selecionado, deseleciona e reabre todos
        if (!tipo || formaPagamentoSelecionada === tipo) {
            formaPagamentoSelecionada = null;
            cards.forEach(card => {
                card.style.setProperty('display', 'flex', 'important');
                card.style.setProperty('grid-column', 'auto', 'important');
                card.style.setProperty('background', '#ffffff', 'important');
                card.style.setProperty('border-color', '#cbd5e1', 'important');
                card.style.setProperty('color', '#1e293b', 'important');
                card.style.setProperty('box-shadow', 'none', 'important');
                const badge = card.querySelector('.badge-card-selecionado');
                if (badge) badge.remove();
            });

            const areaTroco = document.getElementById('area-troco-focus');
            if (areaTroco) areaTroco.style.display = 'none';
            return;
        }

        formaPagamentoSelecionada = tipo;

        cards.forEach(card => {
            const ehEscolhido = card.getAttribute('data-tipo') === tipo;
            const badgeAntigo = card.querySelector('.badge-card-selecionado');
            if (badgeAntigo) badgeAntigo.remove();

            if (ehEscolhido) {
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
                card.style.setProperty('display', 'none', 'important');
                card.style.setProperty('grid-column', 'auto', 'important');
            }
        });

        const areaTroco = document.getElementById('area-troco-focus');
        if (areaTroco) {
            if (tipo === 'dinheiro') {
                areaTroco.style.display = 'block';
                setTimeout(() => document.getElementById('valor-recebido-focus')?.focus(), 80);
            } else {
                areaTroco.style.display = 'none';
            }
        }
    }

    // Intercepta cliques dentro do container de pagamento do modo foco na fase de captura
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
    } catch (e) {
        // Ignora erro de áudio
    }
}

async function atualizarResumoDiario() {
    try {
        const response = await fetch('http://localhost:3000/vendas-pdv');
        const vendasData = await response.json();

        const vendas = vendasData.vendas || [];

        // ✅ CORREÇÃO: Gera a data de hoje no formato yyyy-mm-dd respeitando o fuso horário local
        const hojeLocal = new Date();
        const ano = hojeLocal.getFullYear();
        const mes = String(hojeLocal.getMonth() + 1).padStart(2, '0');
        const dia = String(hojeLocal.getDate()).padStart(2, '0');
        const hojeFormatado = `${ano}-${mes}-${dia}`;

        // Filtra comparando apenas a parte da data convertida para o fuso local
        const vendasHoje = vendas.filter(v => {
            if (!v.data) return false;
            // Pega a data original salva em UTC e converte para a data local correspondente
            const dataLocalVenda = new Date(v.data);
            const anoV = dataLocalVenda.getFullYear();
            const mesV = String(dataLocalVenda.getMonth() + 1).padStart(2, '0');
            const diaV = String(dataLocalVenda.getDate()).padStart(2, '0');
            const dataVendaFormatada = `${anoV}-${mesV}-${diaV}`;

            return dataVendaFormatada === hojeFormatado;
        });

        const total = vendasHoje.reduce((acc, v) => acc + parseFloat(v.total || 0), 0);

        // Atualiza o elemento no header
        const totalEl = document.getElementById('resumo-total-header');
        if (totalEl) {
            totalEl.innerText = `R$ ${total.toFixed(2).replace('.', ',')}`;
        }

    } catch (err) {
        console.error("Erro ao atualizar resumo:", err);
    }
}

let vendasCache = []; // Guarda todas as vendas para filtrar sem precisar buscar de novo
let modalJaCarregado = false;

async function abrirModalHistorico() {
    const modal = document.getElementById('modal-historico');
    const listaVendas = document.getElementById('lista-vendas-dia');
    const filtroData = document.getElementById('filtro-data');

    if (!modal || !listaVendas) return;

    modal.style.display = 'flex';

    // ✅ CORREÇÃO: Garante a data de hoje no fuso local SEMPRE que o modal abrir
    if (filtroData) {
        const hoje = new Date();
        const ano = hoje.getFullYear();
        const mes = String(hoje.getMonth() + 1).padStart(2, '0');
        const dia = String(hoje.getDate()).padStart(2, '0');
        filtroData.value = `${ano}-${mes}-${dia}`;
    }

    // Agora sim, se o cache já existir, renderiza direto com a data atualizada acima
    if (vendasCache.length > 0) {
        renderizarVendas();
        return;
    }

    listaVendas.innerHTML = '<p style="text-align:center; padding:40px; color:#666;">Carregando...</p>';

    try {
        const resVendas = await fetch('http://localhost:3000/vendas-pdv');
        const vendasData = await resVendas.json();

        vendasCache = vendasData.vendas || [];

        renderizarVendas();

    } catch (err) {
        console.error("Erro ao carregar histórico:", err);
        listaVendas.innerHTML = '<p style="text-align:center; color:#ef4444; padding:20px;">Erro ao carregar vendas. Tente novamente.</p>';
    }
}

function renderizarVendas() {
    const listaVendas = document.getElementById('lista-vendas-dia');
    const filtroData = document.getElementById('filtro-data');

    if (!listaVendas) return;

    // Aplica blur no fundo/overlay do modal de histórico sem travar o Focus
    const overlayHistorico =
        listaVendas.closest('[id*="historico" i], [class*="historico" i], .modal-overlay, .modal-backdrop') ||
        listaVendas.parentElement;

    if (overlayHistorico) {
        overlayHistorico.style.backdropFilter = 'blur(3px)';
        overlayHistorico.style.webkitBackdropFilter = 'blur(3px)';
        const bgAtual = getComputedStyle(overlayHistorico).backgroundColor;
        if (!bgAtual || bgAtual === 'rgba(0, 0, 0, 0)' || bgAtual === 'transparent') {
            overlayHistorico.style.backgroundColor = 'rgba(15, 23, 42, 0.45)';
        }
    }

    let dataSelecionada = filtroData?.value || '';

    if (!dataSelecionada) {
        const hoje = new Date();
        const ano = hoje.getFullYear();
        const mes = String(hoje.getMonth() + 1).padStart(2, '0');
        const dia = String(hoje.getDate()).padStart(2, '0');
        dataSelecionada = `${ano}-${mes}-${dia}`;
    }

    const vendasFiltradas = vendasCache.filter(v => {
        if (!v.data) return false;
        const dataVenda = v.data.split('T')[0];
        return dataVenda === dataSelecionada;
    });

    vendasFiltradas.sort((a, b) => new Date(b.data) - new Date(a.data));

    if (vendasFiltradas.length === 0) {
        listaVendas.innerHTML = `
            <div style="text-align:center; padding:42px 20px; background:#ffffff; border:1px solid #e2e8f0; border-radius:14px; color:#64748b;">
                <i class="bi bi-inbox" style="font-size:40px; display:block; margin-bottom:10px; color:#94a3b8;"></i>
                <div style="font-weight:700; color:#334155;">Nenhuma venda encontrada</div>
                <div style="font-size:12px; margin-top:4px;">Selecione outra data no filtro acima para consultar.</div>
            </div>
        `;
        return;
    }

    let totalDia = 0;

    vendasFiltradas.forEach(v => {
        const subtotal = parseFloat(v.subtotal || v.total || 0);
        const desconto = parseFloat(v.desconto || 0);
        totalDia += subtotal - desconto;
    });

    const partes = dataSelecionada.split('-');
    const dataFormatada = `${partes[2]}/${partes[1]}/${partes[0]}`;

    let html = `
        <div style="margin-bottom: 16px; font-variant-numeric: tabular-nums;">
            <div style="background: #0f172a; color: #ffffff; padding: 14px 18px; border-radius: 14px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; gap: 12px; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.14);">
                <div>
                    <div style="font-size: 14px; font-weight: 800; letter-spacing: 0.01em;">
                        📅 ${dataFormatada}
                    </div>
                    <div style="font-size: 11px; color: #cbd5e1; margin-top: 3px; font-weight: 600;">
                        ${vendasFiltradas.length} venda${vendasFiltradas.length === 1 ? '' : 's'}
                    </div>
                </div>
                <div style="font-size: 18px; font-weight: 900; color: #34d399;">
                    R$ ${totalDia.toFixed(2).replace('.', ',')}
                </div>
            </div>
    `;

    vendasFiltradas.forEach(v => {
        const nomeForma = v.formaPagamento || 'N/A';
        const hora = new Date(v.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const valorLiquido = parseFloat(v.subtotal || v.total || 0) - parseFloat(v.desconto || 0);

        let itensHtml = '';
        if (v.itens && v.itens.length > 0) {
            itensHtml = '<div style="display: flex; flex-direction: column; gap: 6px; margin-top: 10px; padding-top: 8px; border-top: 1px solid #f1f5f9;">';
            v.itens.forEach(item => {
                const precoTotal = (parseFloat(item.preco) || 0) * (item.quantidade || 1);

                itensHtml += `
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px; font-size: 12px; padding: 4px 0; border-bottom: 1px dashed #e2e8f0;">
                        <span style="color: #0f172a;">
                            <strong>${item.quantidade || 1}x</strong> ${item.nome}
                            <span style="color: #64748b;">(${item.variacaoInfo || '-'})</span>
                        </span>
                        <span style="color: #64748b; font-size: 11px; font-family: monospace; text-align: right; flex-shrink: 0;">
                            ${item.sku_variacao || 'N/A'}<br>
                            <strong style="color: #0f172a; font-family: inherit; font-size: 12px;">${precoTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</strong>
                        </span>
                    </div>
                `;
            });
            itensHtml += '</div>';
        } else {
            itensHtml = '<div style="font-size: 12px; color: #94a3b8; margin-top: 8px;">Sem itens</div>';
        }

        html += `
            <div style="border: 1.5px solid #e2e8f0; border-radius: 14px; padding: 14px 16px; margin-bottom: 10px; background: #ffffff; box-shadow: 0 3px 10px rgba(15, 23, 42, 0.05); cursor: pointer;"
                 onclick="iniciarTroca('${v.id}')">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;">
                    <div>
                        <div style="display: flex; align-items: center; gap: 8px;">
                            <strong style="color: #0f172a; font-size: 13px; font-family: monospace;">#${(v.id || '').slice(-6).toUpperCase()}</strong>
                            <span style="font-size: 12px; color: #64748b; font-weight: 600;">${hora}</span>
                        </div>
                        <div style="margin-top: 6px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                            <span style="background: #f1f5f9; color: #334155; border: 1px solid #e2e8f0; padding: 3px 9px; border-radius: 8px; font-size: 11px; font-weight: 700;">
                                💳 ${nomeForma}
                            </span>
                            <span style="background: #fffbeb; color: #b45309; border: 1px solid #fcd34d; padding: 3px 9px; border-radius: 8px; font-size: 11px; font-weight: 800;">
                                🔄 Trocar
                            </span>
                        </div>
                    </div>
                    <div style="text-align: right; flex-shrink: 0;">
                        ${v.desconto > 0 ? `
                            <div style="font-size: 11px; color: #dc2626; font-weight: 600; margin-bottom: 2px;">
                                Desconto de R$ ${parseFloat(v.desconto || 0).toFixed(2).replace('.', ',')} no pagamento
                            </div>
                        ` : ''}
                        <strong style="color: #059669; font-size: 17px; font-weight: 900;">
                            R$ ${valorLiquido.toFixed(2).replace('.', ',')}
                        </strong>
                    </div>
                </div>
                ${itensHtml}
            </div>
        `;
    });

    html += '</div>';
    listaVendas.innerHTML = html;
}

function filtrarVendasPorData() {
    // ✅ SO CHAMA O RENDER COM A NOVA DATA
    renderizarVendas();
}

function fecharModalHistorico() {
    const modal = document.getElementById('modal-historico');
    if (modal) modal.style.display = 'none';
}

// ============== TROCA DE PRODUTOS ==============
let vendaSelecionadaParaTroca = null;
let produtoParaTrocar = null;
let produtosNovosTroca = [];
let formaPagamentoTroca = null; // Armazena a forma selecionada no fluxo de troca

function iniciarTroca(vendaId) {
    vendaSelecionadaParaTroca = vendasCache.find(v => v.id == vendaId || (v.id && v.id.toString() === vendaId.toString()));

    if (!vendaSelecionadaParaTroca) {
        console.error("Venda não encontrada no cache para o ID:", vendaId);
        alert("Erro: Não foi possível abrir esta venda.");
        return;
    }

    produtoParaTrocar = null;
    produtosNovosTroca = [];
    formaPagamentoTroca = null;

    document.getElementById('modal-troca').style.display = 'flex';

    const listaRetorno = document.getElementById('lista-produtos-troca');
    listaRetorno.innerHTML = '';

    const itensVenda = vendaSelecionadaParaTroca.itens || [];

    if (itensVenda.length === 0) {
        listaRetorno.innerHTML = '<p style="text-align:center; padding:10px; color:#64748b;">Nenhum produto nesta venda.</p>';
    } else {
        itensVenda.forEach(item => {
            const preco = parseFloat(item.preco || 0);
            listaRetorno.innerHTML += `
                <div onclick="selecionarProdutoRetorno('${item.sku_variacao}')" 
                    style="padding: 10px; border: 1px solid #e2e8f0; border-radius: 6px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; margin-bottom: 5px;"
                    id="item-retorno-${item.sku_variacao}">
                    <div>
                        <strong>${item.nome}</strong>
                        <div style="font-size: 11px; color: #666;">${item.variacaoInfo || '-'} (x${item.quantidade || 1})</div>
                    </div>
                    <strong style="color: #ef4444;">R$ ${preco.toFixed(2).replace('.', ',')}</strong>
                </div>
            `;
        });
    }

    renderizarProdutosNovos();

    if (document.getElementById('produto-selecionado-retorno')) document.getElementById('produto-selecionado-retorno').style.display = 'none';
    if (document.getElementById('produto-selecionado-novo')) document.getElementById('produto-selecionado-novo').style.display = 'none';
    if (document.getElementById('valor-retorno-display')) document.getElementById('valor-retorno-display').innerText = 'R$ 0,00';
    if (document.getElementById('valor-novo-display')) document.getElementById('valor-novo-display').innerText = 'R$ 0,00';
    if (document.getElementById('diferenca-display')) document.getElementById('diferenca-display').innerText = 'R$ 0,00';
    if (document.getElementById('btn-confirmar-troca')) document.getElementById('btn-confirmar-troca').disabled = true;
}

function selecionarProdutoRetorno(sku) {
    const item = vendaSelecionadaParaTroca.itens.find(i => i.sku_variacao === sku);
    if (!item) return;

    produtoParaTrocar = item;

    document.querySelectorAll('[id^="item-retorno-"]').forEach(el => {
        el.style.background = 'white';
        el.style.borderColor = '#e2e8f0';
    });
    document.getElementById(`item-retorno-${sku}`).style.background = '#fef2f2';
    document.getElementById(`item-retorno-${sku}`).style.borderColor = '#ef4444';

    document.getElementById('produto-selecionado-retorno').style.display = 'block';
    document.getElementById('nome-produto-retorno').innerText = `${item.nome} (${item.variacaoInfo})`;
    document.getElementById('valor-produto-retorno').innerText = parseFloat(item.preco).toFixed(2).replace('.', ',');
    document.getElementById('valor-retorno-display').innerText = `R$ ${parseFloat(item.preco).toFixed(2).replace('.', ',')}`;

    calcularDiferenca();
}

function renderizarProdutosNovos(busca = '') {
    const container = document.getElementById('lista-produtos-novos');
    const termo = busca.toLowerCase();

    const filtrados = produtosData.filter(p => {
        const temEstoque = p.variacoes?.reduce((acc, v) => acc + (parseInt(v.estoque) || 0), 0) > 0;
        if (!temEstoque) return false;

        const nomeMatch = p.nome?.toLowerCase().includes(termo);
        const skuBaseMatch = p.sku?.toLowerCase().includes(termo);
        const skuVariacaoMatch = p.variacoes?.some(v => v.sku_variacao?.toLowerCase().includes(termo));

        return nomeMatch || skuBaseMatch || skuVariacaoMatch;
    }).slice(0, 20);

    container.innerHTML = filtrados.map(p => {
        const preco = p.preco_promocional && parseFloat(p.preco_promocional) > 0
            ? parseFloat(p.preco_promocional)
            : parseFloat(p.preco);

        return `
            <div onclick="selecionarProdutoNovo('${p.id}')" 
                style="padding: 8px; border: 1px solid #e2e8f0; border-radius: 6px; cursor: pointer; text-align: center;">
                <div style="font-size: 11px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${p.nome}</div>
                <div style="font-size: 10px; color: #64748b;">${p.sku}</div>
                <div style="font-size: 12px; color: #10b981; font-weight: 700;">R$ ${preco.toFixed(2).replace('.', ',')}</div>
            </div>
        `;
    }).join('');
}

document.addEventListener('input', function (e) {
    if (e.target && e.target.id === 'input-busca-produto-novo') {
        renderizarProdutosNovos(e.target.value);
    }
});

function selecionarProdutoNovo(produtoId) {
    const produto = produtosData.find(p => p.id === produtoId);
    if (!produto) return;

    const modal = document.getElementById('modal-variacoes');
    const container = document.getElementById('variacoes-container');
    document.getElementById('modal-titulo').innerText = produto.nome;

    container.innerHTML = (produto.variacoes || []).map(v => {
        const estoque = parseInt(v.estoque || 0);
        return `
            <div onclick="${estoque > 0 ? `finalizarSelecaoProdutoNovo('${produto.id}', '${v.sku_variacao}', '${v.cor}/${v.tamanho}')` : ''}"
                style="cursor: ${estoque > 0 ? 'pointer' : 'not-allowed'}; opacity: ${estoque > 0 ? '1' : '0.5'}; padding: 10px; border-bottom: 1px solid #e2e8f0;">
                <span>${v.cor || ''} - ${v.tamanho || ''}</span>
                <small>Estoque: ${estoque}</small>
            </div>
        `;
    }).join('');

    modal.style.display = 'flex';
}

function finalizarSelecaoProdutoNovo(produtoId, skuVariacao, variacaoInfo) {
    const produto = produtosData.find(p => p.id === produtoId);
    const variacao = produto?.variacoes?.find(v => v.sku_variacao === skuVariacao);

    if (!produto || !variacao) return;

    const preco = produto.preco_promocional && parseFloat(produto.preco_promocional) > 0
        ? parseFloat(produto.preco_promocional)
        : parseFloat(produto.preco);

    produtosNovosTroca.push({
        produtoId: produto.id,
        sku_variacao: skuVariacao,
        variacaoInfo: variacaoInfo,
        nome: produto.nome,
        preco: preco,
        quantidade: 1
    });

    document.getElementById('modal-variacoes').style.display = 'none';
    atualizarListaProdutosNovosTroca();
}

function atualizarListaProdutosNovosTroca() {
    const container = document.getElementById('produto-selecionado-novo');
    if (!container) return;

    if (produtosNovosTroca.length === 0) {
        container.style.display = 'none';
        container.innerHTML = '';
        return;
    }

    container.style.display = 'block';
    let html = '<strong style="display:block; margin-bottom:5px; font-size:12px;">Produtos Novos Selecionados:</strong>';

    let totalNovo = 0;
    produtosNovosTroca.forEach((item, idx) => {
        totalNovo += item.preco;
        html += `
            <div style="display:flex; justify-content:space-between; align-items:center; background:#f0fdf4; padding:6px 10px; border-radius:6px; margin-bottom:4px; font-size:12px;">
                <span>${item.nome} (${item.variacaoInfo})</span>
                <div>
                    <strong style="color:#10b981; margin-right:8px;">R$ ${item.preco.toFixed(2).replace('.', ',')}</strong>
                    <button onclick="removerProdutoNovoTroca(${idx})" style="background:none; border:none; color:#ef4444; cursor:pointer; font-weight:bold;">X</button>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;

    const valorNovoDisplay = document.getElementById('valor-novo-display');
    if (valorNovoDisplay) valorNovoDisplay.innerText = `R$ ${totalNovo.toFixed(2).replace('.', ',')}`;

    calcularDiferenca();
}

function removerProdutoNovoTroca(index) {
    produtosNovosTroca.splice(index, 1);
    atualizarListaProdutosNovosTroca();
}

function calcularDiferenca() {
    const valorRetorno = parseFloat(produtoParaTrocar?.preco || 0);
    const valorNovo = produtosNovosTroca.reduce((acc, item) => acc + item.preco, 0);
    const diferenca = valorNovo - valorRetorno;

    const diferencaEl = document.getElementById('diferenca-display');
    const textoEl = document.getElementById('texto-diferenca');
    const btnConfirmar = document.getElementById('btn-confirmar-troca');

    if (!diferencaEl || !textoEl || !btnConfirmar) return;

    if (produtosNovosTroca.length === 0) {
        diferencaEl.innerText = 'R$ 0,00';
        textoEl.innerText = 'Aguardando produtos...';
        btnConfirmar.disabled = true;
        return;
    }

    if (diferenca === 0) {
        diferencaEl.innerText = 'R$ 0,00';
        diferencaEl.style.color = '#10b981';
        textoEl.innerText = 'Troca Igualada:';
        btnConfirmar.disabled = false;
    } else if (diferenca > 0) {
        diferencaEl.innerText = `R$ ${diferenca.toFixed(2).replace('.', ',')}`;
        diferencaEl.style.color = '#ef4444';
        textoEl.innerText = 'Cliente Paga Diferença:';
        btnConfirmar.disabled = false;
    } else {
        diferencaEl.innerText = `R$ ${Math.abs(diferenca).toFixed(2).replace('.', ',')}`;
        diferencaEl.style.color = '#f59e0b';
        textoEl.innerText = 'Adicione mais produtos (Falta):';
        btnConfirmar.disabled = true;
    }
}

// Botão principal de confirmação disparado pelo modal de troca
function confirmarTroca() {
    if (!vendaSelecionadaParaTroca || !vendaSelecionadaParaTroca.data) {
        return alert("Erro: Dados da venda original não carregados.");
    }
    if (!produtoParaTrocar) {
        return alert("Selecione o produto devolvido primeiro!");
    }
    if (produtosNovosTroca.length === 0) {
        return alert("Selecione pelo menos um produto novo para a troca!");
    }

    // Validação de Prazo (3 dias)
    const dataVenda = new Date(vendaSelecionadaParaTroca.data);
    const dataAtual = new Date();
    const diferencaTempo = Math.abs(dataAtual - dataVenda);
    const diferencaDias = Math.ceil(diferencaTempo / (1000 * 60 * 60 * 24));

    window.senhaGerenteTroca = null;
    if (diferencaDias > 3) {
        const senha = prompt(`⚠️ Compra realizada há ${diferencaDias} dias.\nDigite a senha de gerente para liberar:`);
        if (senha === null) return;
        if (senha.trim() === "") return alert("Senha de liberação obrigatória!");
        window.senhaGerenteTroca = senha;
    }

    const valorRetorno = parseFloat(produtoParaTrocar.preco || 0);
    const valorNovo = produtosNovosTroca.reduce((acc, item) => acc + item.preco, 0);
    const diferencaCalculada = valorNovo - valorRetorno;

    if (diferencaCalculada > 0) {
        // Se tem diferença, abre direto o modal de formas de pagamento
        abrirModalPagamentoTroca(diferencaCalculada);
    } else {
        // Se for troca com valor igual (0) processa direto
        processarEnvioServidor('troca_gratuita', 0);
    }
}

// Abre/Cria o modal de pagamentos de forma dinâmica
function abrirModalPagamentoTroca(valorDiferenca) {
    window.valorDiferencaTroca = valorDiferenca;
    let modal = document.getElementById('modal-pagamento-troca');

    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-pagamento-troca';
        modal.style.cssText = 'display:none; position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:9999; justify-content:center; align-items:center;';
        document.body.appendChild(modal);
    }

    modal.innerHTML = `
        <div style="background:white; padding:25px; border-radius:12px; max-width:400px; width:90%; box-shadow:0 10px 40px rgba(0,0,0,0.2); font-family: sans-serif;">
            <h3 style="margin-top:0; margin-bottom:15px; color:#1e293b;">💰 Receber Diferença</h3>
            <p style="margin-bottom:15px; color:#666;">
                Valor a pagar: <strong style="color:#ef4444; font-size:22px;">R$ ${valorDiferenca.toFixed(2).replace('.', ',')}</strong>
            </p>
            <p style="margin-bottom:10px; font-weight:600; color:#475569; font-size:13px;">Selecione como a cliente pagou:</p>
            <div id="opcoes-pagamento-troca" style="display:flex; flex-direction:column; gap:10px; margin-bottom:20px;">
                <div style="text-align:center; padding:10px; color:#999;">Carregando...</div>
            </div>
            <div style="text-align:right;">
                <button onclick="fecharModalPagamentoTroca()" style="padding:10px 15px; background:#e4e4e7; border:none; border-radius:6px; cursor:pointer; margin-right:10px; font-weight:500;">Cancelar</button>
                <button onclick="confirmarPagamentoTroca()" id="btn-confirmar-pagamento-troca" style="padding:10px 20px; background:#10b981; color:white; border:none; border-radius:6px; cursor:pointer; font-weight:bold; opacity:0.5;" disabled>Confirmar Troca</button>
            </div>
        </div>
    `;

    modal.style.display = 'flex';
    formaPagamentoTroca = null;

    fetch('http://localhost:3000/config-pdv')
        .then(res => res.json())
        .then(dados => {
            const container = document.getElementById('opcoes-pagamento-troca');
            if (!container || !dados.formaPagamento) return;

            const icones = { "dinheiro": "💵", "pix": "📱", "cartao_credito": "💳", "cartao_debito": "💳" };

            container.innerHTML = dados.formaPagamento.map(forma => {
                const icone = icones[forma.id] || "💰";
                return `
                    <div onclick="selecionarFormaPagamentoTroca('${forma.id}', this)" 
                        style="padding:12px; border:2px solid #e2e8f0; border-radius:8px; cursor:pointer; display:flex; align-items:center; gap:10px; font-size:14px; transition:all 0.2s;"
                        id="opcao-pagamento-troca-${forma.id}">
                        <span style="font-size:18px;">${icone}</span>
                        <strong>${forma.nome}</strong>
                    </div>
                `;
            }).join('');
        }).catch(err => console.error("Erro ao buscar formas de pagamento da troca:", err));
}

function selecionarFormaPagamentoTroca(formaId, elemento) {
    formaPagamentoTroca = formaId;

    document.querySelectorAll('[id^="opcao-pagamento-troca-"]').forEach(el => {
        el.style.borderColor = '#e2e8f0';
        el.style.background = 'white';
    });

    elemento.style.borderColor = '#10b981';
    elemento.style.background = '#f0fdf4';

    const btn = document.getElementById('btn-confirmar-pagamento-troca');
    if (btn) {
        btn.disabled = false;
        btn.style.opacity = '1';
    }
}

function fecharModalPagamentoTroca() {
    const modal = document.getElementById('modal-pagamento-troca');
    if (modal) modal.style.display = 'none';
}

function confirmarPagamentoTroca() {
    if (!formaPagamentoTroca) return alert("Selecione uma forma de pagamento!");

    const diferenca = window.valorDiferencaTroca;
    fecharModalPagamentoTroca();

    // Envia ao servidor salvando a forma correta selecionada e o valor
    processarEnvioServidor(formaPagamentoTroca, diferenca);
}

async function processarEnvioServidor(formaPgto, valorDiferenca) {
    const valorRetorno = parseFloat(produtoParaTrocar.preco || 0);
    const valorNovo = produtosNovosTroca.reduce((acc, item) => acc + item.preco, 0);

    const dadosTroca = {
        vendaOriginalId: vendaSelecionadaParaTroca.id,
        produtoRetorno: {
            produtoId: produtoParaTrocar.produtoId,
            sku_variacao: produtoParaTrocar.sku_variacao,
            variacaoInfo: produtoParaTrocar.variacaoInfo,
            preco: valorRetorno
        },
        produtosNovos: produtosNovosTroca,
        totalNovos: valorNovo,
        diferencaCaixa: valorDiferenca,
        valorRecebido: valorDiferenca,
        troco: 0,
        formaPagamento: formaPgto,
        prazoUltrapassado: !!window.senhaGerenteTroca,
        senhaGerente: window.senhaGerenteTroca || null,
        tipo: valorDiferenca > 0 ? 'troca_com_diferenca' : 'troca_sem_diferenca',
        // Descrição informativa para acréscimo de saldo do dia no backend
        historicoCaixa: `Acréscimo de troca referente à venda ID: ${vendaSelecionadaParaTroca.id}`
    };

    try {
        const response = await fetch('http://localhost:3000/processar-troca-pdv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dadosTroca)
        });

        const result = await response.json();

        if (result.sucesso) {
            let msgSucesso = `✅ Troca realizada com sucesso!\n🔄 Itens atualizados no estoque.`;
            if (valorDiferenca > 0) {
                msgSucesso += `\n💰 Acréscimo de R$ ${valorDiferenca.toFixed(2).replace('.', ',')} lançado no Saldo do Dia via ${formaPgto.toUpperCase()}!`;
            }
            alert(msgSucesso);

            fecharModalTroca();
            fecharModalHistorico();

            await carregarProdutos();
            await atualizarResumoDiario();
            vendasCache = []; // Reseta cache para forçar recarregamento atualizado
        } else {
            alert("Erro ao processar troca: " + result.erro);
        }
    } catch (err) {
        console.error("Erro na conexão da troca:", err);
        alert("Erro de conexão com o servidor!");
    }
}

function fecharModalTroca() {
    document.getElementById('modal-troca').style.display = 'none';
    vendaSelecionadaParaTroca = null;
    produtoParaTrocar = null;
    produtosNovosTroca = [];
    window.senhaGerenteTroca = null;
    window.valorDiferencaTroca = null;

    const inputBuscaNovo = document.getElementById('input-busca-produto-novo');
    if (inputBuscaNovo) inputBuscaNovo.value = '';
}

// Função para sincronizar o sistema com o GitHub no meio do expediente
async function sincronizarSistema() {
    const icone = document.getElementById('icone-sincronizar');
    if (!icone) return;

    // Adiciona efeito visual de rotação no ícone
    icone.classList.add('bi-spin');
    icone.style.transition = "transform 1s linear";
    icone.style.display = "inline-block";

    // Cria uma animação CSS temporária se ela não existir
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

        // Para a animação do ícone giratório
        icone.classList.remove('bi-spin');

        if (resultado.sucesso) {
            if (resultado.jaAtualizado) {
                // Alerta discreto informando que está tudo OK, sem dar F5 desnecessário
                alert(`✨ Tudo pronto!\n${resultado.mensagem}`);
            } else {
                // Se trouxe mudanças, avisa e atualiza a tela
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

    // Se já tem cliente selecionado, mostra o nome
    if (clienteSelecionado) {
        inputBusca.value = clienteSelecionado.nome;
        inputBusca.disabled = true;
    }

    inputBusca.addEventListener('input', function () {
        const termo = this.value.toLowerCase().trim();
        const container = document.getElementById('cliente-results-focus');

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

    // Fecha ao clicar fora
    document.addEventListener('click', function (e) {
        const container = document.getElementById('cliente-results-focus');
        const input = document.getElementById('input-cliente-focus');
        if (container && !input.contains(e.target) && !container.contains(e.target)) {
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

function desativarModoFocoCarrinho() {
    if (!cartFocusMode) return;
    cartFocusMode = false;

    const overlay = document.getElementById('cart-focus-overlay');
    const containerFocus = document.getElementById('cart-container-focus');

    if (overlay) overlay.classList.remove('ativo');
    if (containerFocus) containerFocus.classList.remove('ativo');
}

// ============================================================
// ATUALIZAÇÃO DO CARRINHO EM MODO FOCO
// ============================================================

function atualizarCarrinhoFocus() {
    const container = document.getElementById('cart-items-focus');
    const inputDesconto = document.getElementById('input-desconto-focus');

    if (!container) return;

    // Calcula o subtotal
    subtotalCarrinho = carrinho.reduce((acc, item) => acc + (item.preco * item.quantidade), 0);
    const desconto = parseFloat(inputDesconto?.value) || 0;
    const total = Math.max(0, subtotalCarrinho - desconto);

    // Atualiza os itens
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

    // Atualiza os totais
    const subtotalEl = document.getElementById('subtotal-valor-focus');
    const descontoEl = document.getElementById('desconto-valor-focus');
    const totalEl = document.getElementById('total-valor-focus');

    if (subtotalEl) subtotalEl.innerText = `R$ ${subtotalCarrinho.toFixed(2).replace('.', ',')}`;
    if (descontoEl) descontoEl.innerText = `- R$ ${desconto.toFixed(2).replace('.', ',')}`;
    if (totalEl) totalEl.innerText = `R$ ${total.toFixed(2).replace('.', ',')}`;

    // Atualiza também o badge de itens
    const badge = document.querySelector('.badge-cart');
    if (badge) {
        const totalItens = carrinho.reduce((acc, item) => acc + item.quantidade, 0);
        badge.innerText = `${totalItens} ${totalItens === 1 ? 'Item' : 'Itens'}`;
    }
}

// ============================================================
// CÁLCULO DO TOTAL COM DESCONTO EM MODO FOCO
// ============================================================

function calcularTotalComDescontoFocus() {
    const inputDesconto = document.getElementById('input-desconto-focus');
    if (!inputDesconto) return;

    const desconto = parseFloat(inputDesconto.value) || 0;
    const total = Math.max(0, subtotalCarrinho - desconto);

    // Sincroniza também com o carrinho original
    const inputDescontoOriginal = document.getElementById('input-desconto');
    if (inputDescontoOriginal) inputDescontoOriginal.value = inputDesconto.value;
    descontoAplicado = desconto;

    // Atualiza os valores na tela de foco
    const descontoEl = document.getElementById('desconto-valor-focus');
    const totalEl = document.getElementById('total-valor-focus');

    if (descontoEl) descontoEl.innerText = `- R$ ${desconto.toFixed(2).replace('.', ',')}`;
    if (totalEl) totalEl.innerText = `R$ ${total.toFixed(2).replace('.', ',')}`;
}

// ============================================================
// BUSCA NO MODO FOCO (para digitar código)
// ============================================================

function configurarBuscaFocus() {
    const inputBusca = document.getElementById('input-busca-focus');
    if (!inputBusca) return;

    // Limpa eventos anteriores para evitar duplicação
    inputBusca.removeEventListener('keydown', handleBuscaFocusKeydown);
    inputBusca.removeEventListener('input', handleBuscaFocusInput);

    inputBusca.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            const termo = inputBusca.value.toLowerCase().trim();

            if (!termo) return;

            // Primeiro tenta encontrar por SKU de variação completo
            for (const p of produtosData) {
                const v = p.variacoes?.find(v => (v.sku_variacao || '').toLowerCase() === termo);
                if (v) {
                    adicionarAoCarrinho(p.id, v.sku_variacao);
                    inputBusca.value = '';
                    inputBusca.focus();
                    return;
                }
            }

            // Se não encontrou, busca por nomeparcial
            const filtrados = produtosData.filter(p =>
                p.nome.toLowerCase().includes(termo) ||
                (p.sku || '').toLowerCase().includes(termo)
            );

            if (filtrados.length === 1) {
                // Se encontrou apenas 1, abre as variações
                abrirVariacoes(filtrados[0].id);
                inputBusca.value = '';
                inputBusca.focus();
            } else if (filtrados.length > 1) {
                // Se encontrou muitos, mostra o primeiro em ordem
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
    });
}

// Handlers separados para poder remover
let handleBuscaFocusKeydown = null;
let handleBuscaFocusInput = null;

// ============================================================
// PAGAMENTO EM MODO FOCO
// ============================================================

function togglePaymentMenuFocus() {
    const dropdown = document.getElementById('payment-dropdown-focus');
    const seta = document.getElementById('seta-pagamento-focus');

    if (dropdown.style.display === 'none' || dropdown.style.display === '') {
        dropdown.style.display = 'block';
        if (seta) seta.style.transform = 'rotate(180deg)';
    } else {
        dropdown.style.display = 'none';
        if (seta) seta.style.transform = 'rotate(0deg)';
    }
}

function selecionarPagamentoFocus(tipo) {
    formaPagamentoSelecionada = tipo;

    // Atualiza visual
    document.querySelectorAll('#payment-dropdown-focus .payment-option').forEach(opt => {
        opt.style.background = 'transparent';
    });

    const botaoClicado = document.querySelector(`#payment-dropdown-focus .payment-option[data-tipo="${tipo}"]`);
    if (botaoClicado) {
        botaoClicado.style.background = '#f0fdf4';
        const nomeEl = document.getElementById('nome-forma-pagamento-focus');
        if (nomeEl) nomeEl.innerText = botaoClicado.innerText.trim();
        nomeEl.style.color = '#1e293b';
    }

    // Fecha o dropdown
    const dropdown = document.getElementById('payment-dropdown-focus');
    const seta = document.getElementById('seta-pagamento-focus');
    if (dropdown) dropdown.style.display = 'none';
    if (seta) seta.style.transform = 'rotate(0deg)';

    // Lógica de Troco
    const areaTroco = document.getElementById('area-troco-focus');
    if (areaTroco) {
        if (tipo === 'dinheiro') {
            areaTroco.style.display = 'block';
            setTimeout(() => {
                document.getElementById('valor-recebido-focus')?.focus();
            }, 100);
        } else {
            areaTroco.style.display = 'none';
            const input = document.getElementById('valor-recebido-focus');
            if (input) input.value = '';
            const labelTroco = document.getElementById('valor-troco-focus');
            if (labelTroco) labelTroco.innerText = 'R$ 0,00';
        }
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

// ============================================================
// MODIFICAR A FUNÇÃO adicionarAoCarrinho
// ============================================================

function adicionarAoCarrinho(produtoId, skuVariacao) {
    const produto = produtosData.find(p => p.id === produtoId);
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
    atualizarCarrinho();      // Atualiza carrinho original
    reproduzirSomSucesso();

    // Ativa modo foco se for o produto for adicionado
    if (!cartFocusMode) {
        ativarModoFocoCarrinho();
    } else {
        // Já está em modo foco - atualiza os itens
        atualizarCarrinhoFocus();
    }
}

// ============================================================
// MODIFICAR A FUNÇÃO finalizarVenda
// ============================================================

// Guarda referência da função original
const finalizarVendaOriginal = finalizarVenda;

async function finalizarVenda() {
    // ============================================
    // 1. VALIDAÇÕES INICIAIS
    // ============================================
    if (carrinho.length === 0) {
        mostrarNotificacao('Carrinho vazio!', 'aviso');
        return;
    }

    if (!formaPagamentoSelecionada) {
        mostrarNotificacao('Por favor, selecione uma forma de pagamento!', 'erro');
        return;
    }

    // ============================================
    // 2. PREPARA DADOS DA VENDA
    // ============================================
    const totalEl = document.getElementById('total-valor');
    const recebidoEl = document.getElementById('valor-recebido');

    const total = totalEl ? parseFloat(totalEl.innerText.replace('R$ ', '').replace(',', '.')) || 0 : 0;
    const recebido = recebidoEl ? parseFloat(recebidoEl.value) || 0 : 0;
    const troco = Math.max(0, recebido - total);

    const venda = {
        itens: carrinho,
        subtotal: subtotalCarrinho,
        desconto: descontoAplicado,
        total: total,
        formaPagamento: formaPagamentoSelecionada,
        clienteId: clienteSelecionado?.id || null,
        clienteNome: clienteSelecionado?.nome || null,
        clienteTelefone: clienteSelecionado?.telefone || null,
        valorRecebido: recebido,
        troco: troco,
        data: new Date().toISOString()
    };

    // 💡 GUARDAMOS O CARRINHO ANTES DE ENVIAR PARA CASOS DE LIMPEZA EM SUCESSO PARCIAL
    const itensVendidos = [...carrinho];

    try {
        // ============================================
        // 3. ENVIA PARA O SERVIDOR
        // ============================================
        const response = await fetch('http://localhost:3000/finalizar-venda-pdv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(venda)
        });

        // 🔍 SE O SERVIDOR DEVOLVEU OK (Status 200 a 299), A VENDA FOI COMPUTADA!
        if (response.ok) {
            // Se o servidor deu OK, limpamos o carrinho na hora para evitar duplicidade
            carrinho = [];
            atualizarCarrinho();
        }

        // ============================================
        // 4. TRATA RESPOSTA COM SEGURANÇA
        // ============================================
        let result;
        try {
            result = await response.json();
        } catch (e) {
            // Se cair aqui, a venda foi salva (response.ok), mas o JSON falhou ou sumiu
            if (response.ok) {
                concluirInterfaceSucesso(total);
                return; // Encerra com sucesso simulado
            }
            const text = await response.text();
            console.error("Resposta inválida do servidor:", text);
            throw new Error(`Servidor retornou erro ${response.status}`);
        }

        // ============================================
        // 5. VERIFICA STATUS DA RESPOSTA SE NÃO CONCLUIU ANTES
        // ============================================
        if (!response.ok) {
            // Se deu erro real, devolvemos os itens pro carrinho se ele foi limpo antes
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

        // ============================================
        // 7. SUCESSO TOTAL - FINALIZA
        // ============================================
        const vendaId = result.vendaId || result.id || 'N/A';
        concluirInterfaceSucesso(total, vendaId);

    } catch (err) {
        // ============================================
        // 8. TRATAMENTO DE ERROS DE CONEXÃO
        // ============================================
        console.error("Erro detalhado:", err);

        // Mensagem amigável para o operador se a venda foi gravada mas a rede oscilou
        mostrarNotificacao(
            err.message || 'Erro de conexão, mas verifique o histórico se a venda foi computada!',
            'erro'
        );
    }
}

// Função auxiliar para evitar repetição de código de limpeza visual
function concluirInterfaceSucesso(total, vendaId = 'N/A') {
    const clienteTexto = clienteSelecionado ? clienteSelecionado.nome : 'Avulso';
    const idFormatado = vendaId !== 'N/A' ? `#${vendaId.slice(-6).toUpperCase()}` : '';

    // 1. Mostra a notificação de sucesso para o operador
    mostrarNotificacao(
        `Venda ${idFormatado}\nR$ ${total.toFixed(2).replace('.', ',')}\n${clienteTexto}`,
        'sucesso'
    );

    // O código abaixo se torna opcional já que a página vai atualizar, 
    // mas mantemos aqui por segurança caso o recarregamento falhe por algum motivo.
    carrinho = [];
    clienteSelecionado = null;

    const inputDesconto = document.getElementById('input-desconto');
    const inputRecebido = document.getElementById('valor-recebido');
    if (inputDesconto) inputDesconto.value = '';
    if (inputRecebido) inputRecebido.value = '';

    formaPagamentoSelecionada = null;
    const nomeEl = document.getElementById('nome-forma-pagamento');
    if (nomeEl) {
        nomeEl.innerText = 'Selecione...';
        nomeEl.style.color = '#64748b';
    }

    document.querySelectorAll('.payment-option').forEach(opt => {
        opt.removeAttribute('style');
    });

    atualizarInfoCliente();
    atualizarCarrinho();
    carregarProdutos();
    atualizarResumoDiario();
    carregarClientes();
    vendasCache = [];
}

// FUNÇÃO NO FRONT-END (Sem depender de variáveis globais frágeis)
async function registrarNovaCompraCliente(clienteId, valorNovaCompra) {
    try {
        // 1. Vai buscar os dados atualizados dessa cliente específica na API
        const responseCliente = await fetch(`${API_URL}/clientes/${clienteId}`);
        const cliente = await responseCliente.json();

        if (!cliente || responseCliente.status !== 200) {
            console.error("Não foi possível resgatar o histórico da cliente.");
            return;
        }

        // 2. Soma o total antigo com o valor da nova compra atual
        const totalAcumulado = parseFloat(cliente.totalComprado || 0) + parseFloat(valorNovaCompra);
        const qtdComprasAtualizada = parseInt(cliente.quantidade_compras || 0) + 1;

        // 3. Aplica as regras de negócio de pontos e nível VIP
        let vipId = 0;
        if (totalAcumulado >= 8000) vipId = 5;
        else if (totalAcumulado >= 5500) vipId = 4;
        else if (totalAcumulado >= 2800) vipId = 3;
        else if (totalAcumulado >= 1200) vipId = 2;
        else if (totalAcumulado >= 320) vipId = 1;

        const pontosGanhos = Math.floor(totalAcumulado); // Respeitando o Math.floor

        // 4. Monta o payload limpo para enviar de volta para o servidor
        const dadosProntos = {
            totalComprado: totalAcumulado,
            quantidade_compras: qtdComprasAtualizada,
            vip: vipId,
            pontos: pontosGanhos
        };

        // 5. Envia para a rota padrão de edição de cliente que você já tem funcionando
        const responseUpdate = await fetch(`${API_URL}/clientes/editar/${clienteId}`, {
            method: 'PUT', // ou 'POST' dependendo de como está o seu back-end
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dadosProntos)
        });

        const resultado = await responseUpdate.json();

        if (resultado.sucesso || responseUpdate.ok) {
            console.log("Histórico recalculado com sucesso!");
            // Recarrega a tabela de clientes na tela para atualizar os pontos e badges dinamicamente
            if (typeof carregarClientes === 'function') await carregarClientes();
        } else {
            alert("Erro ao salvar os novos valores da cliente.");
        }

    } catch (error) {
        console.error("Erro crítico ao processar pontos/gastos:", error);
    }
}

// ============================================================
// HOTKEYS ADICIONAIS
// ============================================================

document.addEventListener('keydown', function (e) {
    // F5 - Finalizar
    if (e.key === 'F5') {
        e.preventDefault();
        finalizarVenda();
    }

    // Escape - Sair do modo foco
    if (e.key === 'Escape' && cartFocusMode) {
        desativarModoFocoCarrinho();
    }

    // F2 - Focar na busca
    if (e.key === 'F2') {
        e.preventDefault();
        if (cartFocusMode) {
            document.getElementById('input-busca-focus')?.focus();
        } else {
            document.getElementById('input-busca')?.focus();
        }
    }
});

// ============================================================
// VINcula as funções ao window para funcionar no HTML
// ============================================================

window.desativarModoFocoCarrinho = desativarModoFocoCarrinho;
window.selecionarPagamentoFocus = selecionarPagamentoFocus;
window.togglePaymentMenuFocus = togglePaymentMenuFocus;
window.calcularTrocoFocus = calcularTrocoFocus;
window.atualizarCarrinhoFocus = atualizarCarrinhoFocus;
window.calcularTotalComDescontoFocus = calcularTotalComDescontoFocus;

// Vinculação global das funções para o HTML encontrar
window.selecionarPagamento = selecionarPagamento;
window.finalizarVenda = finalizarVenda;
window.abrirModalHistorico = abrirModalHistorico;
window.fecharModalHistorico = fecharModalHistorico;
window.fecharModal = fecharModal;
window.iniciarTroca = iniciarTroca;
window.selecionarProdutoRetorno = selecionarProdutoRetorno;
window.selecionarProdutoNovo = selecionarProdutoNovo;
window.finalizarSelecaoProdutoNovo = finalizarSelecaoProdutoNovo;
window.confirmarTroca = confirmarTroca;
window.fecharModalTroca = fecharModalTroca;
window.fecharModalPagamentoTroca = fecharModalPagamentoTroca;
window.confirmarPagamentoTroca = confirmarPagamentoTroca;
window.removerProdutoNovoTroca = removerProdutoNovoTroca;
window.sincronizarSistema = sincronizarSistema;
window.abrirVariacoes = abrirVariacoes;
window.trocarCor = trocarCor;
window.adicionarAoCarrinho = adicionarAoCarrinho;
window.removerItem = removerItem;
window.atualizarCarrinho = atualizarCarrinho;
window.calcularTotalComDesconto = calcularTotalComDesconto;
window.calcularTroco = calcularTroco;
window.togglePaymentMenu = togglePaymentMenu;
window.selecionarPagamentoFocus = selecionarPagamentoFocus;
window.togglePaymentMenuFocus = togglePaymentMenuFocus;
window.desativarModoFocoCarrinho = desativarModoFocoCarrinho;
window.atualizarCarrinhoFocus = atualizarCarrinhoFocus;
window.filtrarVendasPorData = filtrarVendasPorData;