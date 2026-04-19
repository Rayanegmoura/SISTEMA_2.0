// ==========================================
// 0. CONTROLE DE ACESSO GLOBAL (MANUTENÇÃO E VIP)
// ==========================================
async function controlarAcesso() {
    try {
        // 1. Busca os dados atualizados do servidor - ALTERADO PARA configuracoes.json
        const resposta = await fetch('json/configuracoes.json', { cache: "no-store" });
        const dados = await resposta.json();
        localStorage.setItem('er_fashion_config', JSON.stringify(dados));

        // 2. Pega o horário de Brasília
        const agora = new Date();
        const horaBrasilia = new Date(agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));

        // Novos campos: datas de início e fim do VIP
        const inicioVip = new Date(dados.vip_comeca_em);
        const fimVip = new Date(dados.vip_expira_em);
        const paginaAtual = window.location.pathname;

        // ==========================================
        // PRIORIDADE 1: VIP (se estiver ativo, ignora manutenção)
        // ==========================================
        if (dados.modo_vip) {
            // 1. Primeiro checa se JÁ EXPIROU (passou do fim)
            if (horaBrasilia >= fimVip) {
                sessionStorage.removeItem('acesso_vip_concedido');
                sessionStorage.removeItem('chave_utilizada');
                // VIP expirou, continua para verificação de manutenção
            } else {
                // 2. Se NÃO expirou e o usuário NÃO está logado
                const jaLogouVip = sessionStorage.getItem('acesso_vip_concedido');
                if (!jaLogouVip && !paginaAtual.includes('vip.html')) {
                    // Redireciona para vip.html
                    window.location.href = 'vip.html';
                    return;
                }

                // 3. Verificação de Senha
                const senhaQueOUsuarioUsou = sessionStorage.getItem('chave_utilizada');
                if (jaLogouVip && senhaQueOUsuarioUsou !== dados.senha_vip.toString()) {
                    sessionStorage.removeItem('acesso_vip_concedido');
                    sessionStorage.removeItem('chave_utilizada');
                    window.location.href = 'vip.html';
                    return;
                }
            }
        } else {
            // Se o modo VIP estiver false, limpa tudo
            sessionStorage.removeItem('acesso_vip_concedido');
            sessionStorage.removeItem('chave_utilizada');
        }

        // ==========================================
        // PRIORIDADE 2: MANUTENÇÃO (só roda se VIP não estiver ativo)
        // ==========================================
        if (dados.site_em_manutencao && !paginaAtual.includes('manutencao.html')) {
            window.location.href = 'manutencao.html';
            return;
        }

    } catch (erro) {
        console.error("Erro na vigilância de acesso:", erro);
    }
}

// Executa a verificação assim que a página carrega
controlarAcesso();

let carrosselAtivo = null;

function atualizarBarraMensagens() {
    const elemento = document.getElementById('barra-anuncio-texto');

    // Pega os dados que o script de Controle salvou no navegador
    const dadosSalvos = localStorage.getItem('er_fashion_config');
    if (!dadosSalvos) return;

    const config = JSON.parse(dadosSalvos);

    // Se o alerta estiver desligado, para tudo
    if (!config.exibir_alerta) {
        pararCarrossel();
        elemento.textContent = "Seja Bem-Vinda a ER Fashion";
        return;
    }

    // Monta a lista de mensagens (Alerta + Anúncios)
    let listaParaRodar = [...(config.mensagens_anuncio || [])];
    if (config.mensagem_alerta) listaParaRodar.unshift(config.mensagem_alerta);

    if (listaParaRodar.length > 0) {
        iniciarCarrossel(listaParaRodar);
    }
}

function iniciarCarrossel(lista) {
    const elemento = document.getElementById('barra-anuncio-texto');
    if (carrosselAtivo) clearInterval(carrosselAtivo);

    let i = 0;
    elemento.textContent = lista[0];

    if (lista.length <= 1) return;

    carrosselAtivo = setInterval(() => {
        elemento.style.transition = 'opacity 0.4s';
        elemento.style.opacity = '0';

        setTimeout(() => {
            i = (i + 1) % lista.length;
            elemento.textContent = lista[i];
            elemento.style.opacity = '1';
        }, 400);
    }, 5000);
}

function pararCarrossel() {
    if (carrosselAtivo) clearInterval(carrosselAtivo);
}

// Executa após o controle de acesso ter tempo de salvar os dados
setTimeout(atualizarBarraMensagens, 500);

// ==========================================
// 1. MENU HAMBURGUER MOBILE
// ==========================================

let btnMenu = document.getElementById('btn-hamburguer');
let menu = document.querySelector('.menu-mobile');

btnMenu.addEventListener('click', () => {
    menu.classList.toggle('abrir-menu');
});

menu.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
        menu.classList.remove('abrir-menu');
    });
});

// ==========================================
// 2. SISTEMA DE PRODUTOS E FILTROS (CORRIGIDO)
// ==========================================

let produtosOriginais = [];
let coresDisponiveisGlobal = [];

// Função para obter o preço efetivo
function getPrecoEfetivo(produto) {
    return produto.preco_promocional || produto.preco;
}

function gerarFiltrosDinamicos(dados) {
    const containerCat = document.getElementById('container-filtro-categorias');
    const containerCores = document.getElementById('container-filtro-cores');
    const containerTam = document.getElementById('container-filtro-tamanhos');

    // --- CORREÇÃO AQUI: Usando cat.id como value ---
    if (containerCat && dados.categorias) {
        containerCat.innerHTML = dados.categorias.map(cat => `
            <label><input type="checkbox" class="check-categoria" value="${cat.id}" onchange="aplicarFiltros()"> ${cat.nome}</label>
        `).join('');
    }

    if (containerCores && dados.cores) {
        containerCores.innerHTML = dados.cores.map(cor => `
            <label><input type="checkbox" class="check-cor" value="${cor.nome}" onchange="aplicarFiltros()"> 
            <span class="mini-cor" style="background: ${cor.hex}"></span> ${cor.nome}</label>
        `).join('');
    }

    if (containerTam && dados.tamanhos) {
        containerTam.innerHTML = dados.tamanhos.map(tam => `
            <label><input type="checkbox" class="check-tamanho" value="${tam.nome}" onchange="aplicarFiltros()"> ${tam.nome}</label>
        `).join('');
    }
}

async function carregarProdutos() {
    const container = document.getElementById('container-produtos');
    if (!container) return;

    // Coloca um aviso visual que está carregando (opcional)
    container.innerHTML = "<p style='text-align:center; grid-column: 1/-1;'>Carregando nossa coleção...</p>";

    try {
        const [resConfig, resProdutos] = await Promise.all([
            fetch('json/configuracoes.json', { cache: "no-store" }),
            fetch('json/produtos.json', { cache: "no-store" })
        ]);

        const dadosConfig = await resConfig.json();
        const dadosProdutos = await resProdutos.json();

        produtosOriginais = dadosProdutos.produtos.filter(p => p.status_produto === 'status_ativo');
        coresDisponiveisGlobal = dadosProdutos.cores || [];

        // Renderiza filtros e produtos
        gerarFiltrosDinamicos(dadosProdutos);

        // Pequeno truque: renderiza primeiro e depois lê a URL no "fundo"
        aplicarFiltros();

        setTimeout(() => lerFiltrosDaURL(), 10);

    } catch (erro) {
        console.error("Erro na carga rápida:", erro);
        container.innerHTML = "Erro ao carregar produtos.";
    }
}

function aplicarFiltros() {
    const container = document.getElementById('container-produtos');

    // Captura os filtros
    const categoriasSel = Array.from(document.querySelectorAll('.check-categoria:checked')).map(el => el.value);
    const coresSel = Array.from(document.querySelectorAll('.check-cor:checked')).map(el => el.value);
    const tamanhosSel = Array.from(document.querySelectorAll('.check-tamanho:checked')).map(el => el.value);

    const filtroTag = document.getElementById('filtro-tag')?.value || "todos";
    const filtroPreco = document.getElementById('filtro-preco')?.value || "padrao";
    const ehPaginaHome = container.getAttribute('data-page') === 'home';

    let resultado = [...produtosOriginais];

    // --- CORREÇÃO AQUI: Filtrando por categoria_id ---
    if (categoriasSel.length > 0) {
        resultado = resultado.filter(p => {
            // Verifica se o produto tem categoria_id e se está na lista selecionada
            return p.categoria_id && categoriasSel.includes(p.categoria_id);
        });

        // Log para debug (F12 > Console)
        console.log("Filtro Categoria Ativo:", categoriasSel);
        console.log("Produtos filtrados por categoria:", resultado.length);
    }
    // ------------------------------------------------

    // Filtro por Cores (Varre variações)
    if (coresSel.length > 0) {
        resultado = resultado.filter(p =>
            p.variacoes && p.variacoes.some(v => coresSel.includes(v.cor) && parseInt(v.estoque) > 0)
        );
    }

    // Filtro por Tamanhos (Varre variações)
    if (tamanhosSel.length > 0) {
        resultado = resultado.filter(p =>
            p.variacoes && p.variacoes.some(v => tamanhosSel.includes(v.tamanho) && parseInt(v.estoque) > 0)
        );
    }

    // 1. Filtro de categoria (SUA LÓGICA ORIGINAL - TAGS)
    if (filtroTag !== "todos") {
        resultado = resultado.filter(p => {
            let tagDinamica = "";
            if (p.preco_promocional) {
                tagDinamica = "Promoção";
            } else if (p.tags && p.tags.length > 0) {
                tagDinamica = p.tags[0];
            }
            return tagDinamica === filtroTag;
        });
    }

    // 2. Ordenação Inteligente
resultado.sort((a, b) => {
    if (filtroPreco === "menor") return a.preco - b.preco;
    if (filtroPreco === "maior") return b.preco - a.preco;

    const getPeso = (produto) => {
        const estoqueTotal = produto.variacoes ? produto.variacoes.reduce((acc, v) => acc + (parseInt(v.estoque) || 0), 0) : 0;
        
        // 1. Se estiver esgotado, vai para o fim (Peso 5)
        if (estoqueTotal <= 0) return 5;

        // 2. Coleção Nova é a prioridade máxima (Peso 1)
        if (produto.tags && produto.tags.includes("Coleção Nova")) {
            return 1;
        }

        // 3. Novo/Reposição (Peso 2)
        if (produto.tags && produto.tags.some(tag => tag.toLowerCase() === "novo" || tag.toLowerCase() === "reposição")) {
            return 2;
        }

        // 4. Produtos comuns (Peso 3)
        // 5. Promoção (Peso 4) - Conforme sua lógica original
        if (produto.preco_promocional || (produto.tags && produto.tags.includes("Promoção"))) {
            return 4;
        }

        return 3;
    };

    const pesoA = getPeso(a);
    const pesoB = getPeso(b);

    // Se os pesos forem diferentes, segue a ordem numérica (1, 2, 3, 4, 5)
    if (pesoA !== pesoB) {
        return pesoA - pesoB;
    }

    // DESEMPATE: Se ambos têm o mesmo peso (ex: ambos são Coleção Nova),
    // o que estiver por último no JSON (maior índice) aparece primeiro na tela.
    return produtosOriginais.indexOf(b) - produtosOriginais.indexOf(a);
});

    // 3. Regra da Home
    const nenhumFiltroNovoAtivo = categoriasSel.length === 0 && coresSel.length === 0 && tamanhosSel.length === 0;

    if (ehPaginaHome && filtroTag === "todos" && filtroPreco === "padrao" && nenhumFiltroNovoAtivo) {
        resultado = resultado
            .filter(p => p.tags && p.tags.includes("Coleção Nova"))
            .slice(0, 12);
    }

    renderizarNoHTML(resultado);
}

function renderizarNoHTML(produtos) {
    const container = document.getElementById('container-produtos');
    const ehPaginaTodos = container && container.getAttribute('data-page') === 'todos';

    if (ehPaginaTodos) container.classList.add('pag-produtos');
    if (!container) return;

    container.innerHTML = "";

    produtos.forEach((produto, index) => {
        // --- 1. LÓGICA DE ESTOQUE ---
        const estoqueTotalGeral = produto.variacoes ? produto.variacoes.reduce((acc, v) => acc + (parseInt(v.estoque) || 0), 0) : 0;
        const isEsgotado = estoqueTotalGeral <= 0;

        let tagTexto = "";

        if (isEsgotado) {
            // Se esgotou, a tag é sempre "Esgotado", ignorando promoções ou coleções
            tagTexto = "Esgotado";
        } else {
            // Só verifica as outras tags se o produto ESTIVER em estoque
            if (produto.preco_promocional) {
                tagTexto = "Promoção";
            } else if (produto.tags && produto.tags.length > 0) {
                tagTexto = produto.tags[0];
            }
        }

        // Gera a classe CSS (ex: tag-esgotado, tag-promocao)
        const tagClasse = tagTexto.toLowerCase().replace(/\s+/g, '-');

        // --- 2. VARIAÇÕES E CORES (COM ORDENAÇÃO DE ESTOQUE) ---
        const variacoesPorCor = {};
        if (produto.variacoes && produto.variacoes.length > 0) {
            produto.variacoes.forEach(v => {
                if (!variacoesPorCor[v.cor]) {
                    variacoesPorCor[v.cor] = { tamanhos: [], temEstoque: false };
                }
                variacoesPorCor[v.cor].tamanhos.push({ tamanho: v.tamanho, estoque: v.estoque });
                // Se qualquer tamanho dessa cor tiver estoque > 0, a cor é considerada disponível
                if (parseInt(v.estoque) > 0) variacoesPorCor[v.cor].temEstoque = true;
            });
        }

        // ORDENAÇÃO: Cores com estoque primeiro, cores com "X" por último
        const coresDisponiveis = Object.keys(variacoesPorCor).sort((a, b) => {
            const estoqueA = variacoesPorCor[a].temEstoque ? 0 : 1;
            const estoqueB = variacoesPorCor[b].temEstoque ? 0 : 1;
            return estoqueA - estoqueB;
        });

        let selecaoHTML = '';
        if (coresDisponiveis.length > 0) {
            // Dentro do map das coresDisponiveis:
            const bolinhasCores = coresDisponiveis.map(cor => {
                const corObj = coresDisponiveisGlobal.find(c => c.nome === cor);
                const corHex = corObj ? corObj.hex : "#CCCCCC";

                // CORREÇÃO AQUI: Verificação ultra rigorosa do estoque
                const dadosCor = variacoesPorCor[cor];
                const temEstoque = dadosCor.tamanhos.some(t => {
                    const qtd = parseInt(t.estoque);
                    return !isNaN(qtd) && qtd > 0;
                });

                const classeExtra = temEstoque ? '' : 'desabilitado';
                const onclick = temEstoque ? `onclick="selecionarCor(this, ${JSON.stringify(variacoesPorCor).replace(/"/g, '&quot;')}, ${JSON.stringify(produto).replace(/"/g, '&quot;')})"` : '';

                // Garante que o X apareça se temEstoque for falso
                const xVermelho = temEstoque ? '' : '<span style="color: #bd0202; font-weight: bold; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); font-size: 14px; z-index: 2;">X</span>';
                const fundoEstilo = temEstoque ? corHex : `linear-gradient(rgba(255, 255, 255, 0.7), rgba(255, 255, 255, 0.7)), ${corHex}`;

                return `<button class="bolinha-cor ${classeExtra}" data-cor="${cor}" style="background: ${fundoEstilo}; position: relative;" ${onclick}>${xVermelho}</button>`;
            }).join('');

            selecaoHTML = `
                <div class="selecao-variacao">
                    <div class="cor-selecionada-nome" style="font-size: 15px; color: #555; margin-bottom: 5px; height: 18px;">Cores disponíveis:</div>
                    <div class="bolinhas-cores">${bolinhasCores}</div>
                    <div class="botoes-tamanhos"></div>
                </div>`;
        }

        // --- 4. LÓGICA DE BOTÕES (PRESERVANDO SUA ESTRUTURA DE CLASSES) ---
        let botoesHTML = "";

        if (isEsgotado) {
            // Mantém a estrutura de container e botões, mas aplica o estilo "Esgotado"
            botoesHTML = ehPaginaTodos ? `
                <div class="botoes-container">
                    <button class="comprar-agora" style="background: #333 !important; color: #666 !important; cursor: not-allowed; width: 100% !important; border-radius: 8px !important;" disabled>Esgotado</button>
                </div>` : `
                <button class="comprar-agora" style="background: #333 !important; color: #666 !important; cursor: not-allowed;" disabled> 
                    <i class="bi bi-whatsapp"></i> Esgotado
                </button>`;
        } else if (ehPaginaTodos) {
            botoesHTML = `
                <div class="botoes-container">
                    <button class="comprar-agora" onclick="enviarUmProduto(${JSON.stringify(produto).replace(/"/g, '&quot;')}, this.closest('.tela-produto'))">Quero esse</button>
                    <button class="add-carrinho" onclick="adicionarAoCarrinho(${JSON.stringify(produto).replace(/"/g, '&quot;')}, this.closest('.tela-produto'))">
                        <i class="bi bi-cart-plus"></i>
                    </button>
                </div>`;
        } else {
            botoesHTML = `<button class="comprar-agora" onclick="enviarUmProduto(${JSON.stringify(produto).replace(/"/g, '&quot;')}, this.closest('.tela-produto'))"> 
                            <i class="bi bi-whatsapp"></i>  Comprar Agora
                          </button>`;
        }

        // --- 5. PREÇO E RENDERIZAÇÃO ---
        let precoHTML = `R$ ${produto.preco.toFixed(2).replace('.', ',')}`;
        if (produto.preco_promocional) {
            precoHTML = `<div style="display: flex; flex-direction: column; align-items: center; line-height: 1.2;">
                <span style="text-decoration: line-through; color: #666; font-size: 14px;">${precoHTML}</span>
                <span style="color: #c70404; font-weight: bold; font-size: 22px;">R$ ${produto.preco_promocional.toFixed(2).replace('.', ',')}</span>
            </div>`;
        }

        const estiloEsgotado = isEsgotado ? 'style="opacity: 0.6; filter: grayscale(0.5);"' : '';

        container.innerHTML += `
            <div class="tela-produto ${tagTexto ? 'tag ' + tagClasse : ''}" data-label="${tagTexto}" ${estiloEsgotado}>
                <div class="slider-produto">
                    ${produto.imagens.map((img, i) => `<img src="${img}" class="${i === 0 ? 'active' : ''}">`).join('')}
                </div>
                <div class="slider-dots">
                    ${produto.imagens.map((_, i) => `<span class="dot ${i === 0 ? 'active' : ''}"></span>`).join('')}
                </div>
                <h3>${produto.nome}</h3>
                <p>${precoHTML}</p>
                ${selecaoHTML}
                ${botoesHTML}
            </div>
        `;
    });

    inicializarSliders();
    if (ehPaginaTodos) {
        atualizarBotaoCarrinho();
        renderizarItensCarrinho();
    }
}

// Função para selecionar cor (bolinha clicada)
function selecionarCor(bolinha, variacoesPorCor, produto) {
    const card = bolinha.closest('.tela-produto');
    const corSelecionada = bolinha.getAttribute('data-cor');
    const labelCor = card.querySelector('.cor-selecionada-nome');
    if (labelCor) {
        labelCor.innerHTML = `Cor: <b>${corSelecionada}</b>`;
    }

    card.querySelectorAll('.bolinha-cor').forEach(b => b.classList.remove('ativo'));
    bolinha.classList.add('ativo');

    atualizarTamanhos(card, corSelecionada, variacoesPorCor, produto);
}

// Função para atualizar botões de tamanhos - Atualizada para desabilitar sem estoque
function atualizarTamanhos(card, corSelecionada, variacoesPorCor, produto) {
    const containerTamanhos = card.querySelector('.botoes-tamanhos');
    containerTamanhos.innerHTML = '';

    if (corSelecionada && variacoesPorCor[corSelecionada]) {
        const tamanhos = variacoesPorCor[corSelecionada].tamanhos;
        const botoesTamanhos = tamanhos.map(t => {
            const temEstoque = t.estoque > 0;
            const classeExtra = temEstoque ? '' : 'desabilitado';
            const onclick = temEstoque ? `onclick="selecionarTamanho(this)"` : '';
            const ativo = tamanhos.length === 1 && temEstoque ? 'ativo' : '';
            // Adiciona X vermelho se esgotado (anexado ao tamanho)
            const xVermelho = temEstoque ? '' : ' <span style="color: red; font-weight: bold;">X</span>';
            return `<button class="botao-tamanho ${ativo} ${classeExtra}" data-tamanho="${t.tamanho}" ${onclick}>${t.tamanho}${xVermelho}</button>`;
        }).join('');
        containerTamanhos.innerHTML = botoesTamanhos;
    }
}

// Função para selecionar tamanho (botão clicado)
function selecionarTamanho(botao) {
    const card = botao.closest('.tela-produto');
    // Remove seleção anterior de tamanhos
    card.querySelectorAll('.botao-tamanho').forEach(b => b.classList.remove('ativo'));
    botao.classList.add('ativo'); // Marca o botão como ativo
}

// FILTROS
document.getElementById('filtro-tag')?.addEventListener('change', aplicarFiltros);
document.getElementById('filtro-preco')?.addEventListener('change', aplicarFiltros);

// ==========================================
// LÓGICA DO BOTÃO LIMPAR FILTROS
// ==========================================
document.getElementById('limpar-filtros')?.addEventListener('click', () => {
    // 1. Desmarca todos os checkboxes de Categorias, Cores e Tamanhos
    document.querySelectorAll('.check-categoria, .check-cor, .check-tamanho').forEach(input => {
        input.checked = false;
    });

    // 2. Volta o select de preço para o padrão (se você usar o ID filtro-preco)
    const selectPreco = document.getElementById('filtro-preco');
    if (selectPreco) selectPreco.value = 'padrao';

    // 3. Volta o select de Tags para o padrão (se você usar o ID filtro-tag)
    const selectTag = document.getElementById('filtro-tag');
    if (selectTag) selectTag.value = 'todos';

    // 4. Chama a sua função original para atualizar a lista de produtos na tela
    aplicarFiltros();
});

// ==========================================
// 3. SLIDERS
// ==========================================

function inicializarSliders() {
    const containers = document.querySelectorAll('.tela-produto');
    containers.forEach(container => {
        const imgs = container.querySelectorAll('.slider-produto img');
        const dots = container.querySelectorAll('.slider-dots .dot');
        const clickArea = container.querySelector('.slider-produto');
        let index = 0;
        if (!clickArea || imgs.length === 0) return;

        clickArea.onclick = () => {
            index = (index + 1) % imgs.length;
            imgs.forEach(img => img.classList.remove('active'));
            dots.forEach(dot => dot.classList.remove('active'));
            imgs[index].classList.add('active');
            if (dots[index]) dots[index].classList.add('active');
        };
    });
}

// ==========================================
// 4. WHATSAPP
// ==========================================

function inicializarWhatsApp() {
    const numeroWhats = "5521987209252";
    document.querySelectorAll('.comprar-agora').forEach(botao => {
        botao.onclick = function () {
            const card = this.closest('.tela-produto');
            const nome = card.querySelector('h3').innerText;
            const valor = card.querySelector('p').innerText;
            const img = card.querySelector('img.active').src;
            let msg = `Oi! Quero comprar: ${nome} - ${valor}\nImagem: ${img}`;
            window.open(`https://wa.me/${numeroWhats}?text=${encodeURIComponent(msg)}`, '_blank');
        };
    });
}

// ==========================================
// 5. MOSAICO DE FOTOS - LOJA FÍSICA
// ==========================================

function trocarFoto(elemento) {
    document.getElementById('foto-foco').src = elemento.src;
    const minis = document.querySelectorAll('.miniatura');
    minis.forEach(m => m.classList.remove('active'));
    elemento.classList.add('active');
}

// ==========================================
// 6. CARRINHO
// ==========================================

let carrinho = JSON.parse(sessionStorage.getItem('carrinho_erfashion')) || [];

function toggleCarrinho() {
    const lateral = document.getElementById('carrinho-lateral');
    const overlay = document.getElementById('overlay-carrinho');
    if (lateral) lateral.classList.toggle('aberto');
    if (overlay) overlay.style.display = lateral.classList.contains('aberto') ? 'block' : 'none';
}

function adicionarAoCarrinho(produto, card) {
    // Verifica se há opções de cor disponíveis e se nenhuma foi selecionada
    const temCores = card.querySelector('.bolinha-cor');
    const bolinhaAtiva = card.querySelector('.bolinha-cor.ativo');
    if (temCores && !bolinhaAtiva) {
        mostrarToastErro("Por favor, selecione uma cor.");
        return;
    }

    // Verifica se há opções de tamanho disponíveis e se nenhum foi selecionado
    const temTamanhos = card.querySelector('.botao-tamanho');
    const botaoAtivo = card.querySelector('.botao-tamanho.ativo');
    if (temTamanhos && !botaoAtivo) {
        mostrarToastErro("Por favor, selecione um tamanho.");
        return;
    }

    // Pegar valores selecionados
    const corSelecionada = bolinhaAtiva ? bolinhaAtiva.getAttribute('data-cor') : '';
    const tamanhoSelecionado = botaoAtivo ? botaoAtivo.getAttribute('data-tamanho') : '';

    // Adicionar variação ao produto (para exibir no carrinho)
    const produtoComVariacao = { ...produto, corSelecionada, tamanhoSelecionado };

    carrinho.push(produtoComVariacao);
    atualizarBotaoCarrinho();
    renderizarItensCarrinho();
    mostrarToast(produto.nome);
}

function atualizarBotaoCarrinho() {
    const btn = document.getElementById('carrinho-flutuante');
    if (!btn) return;

    if (carrinho.length > 0) {
        btn.style.display = 'flex';
        btn.innerHTML = `<i class="bi bi-cart-fill"></i> ${carrinho.length} itens - Ver sacola`;
        sessionStorage.setItem('carrinho_erfashion', JSON.stringify(carrinho));
    } else {
        btn.style.display = 'none';
        sessionStorage.removeItem('carrinho_erfashion');
    }
}

function renderizarItensCarrinho() {
    const lista = document.getElementById('itens-carrinho-lista');
    const totalElemento = document.getElementById('carrinho-total-valor');

    if (!lista) return;

    lista.innerHTML = "";
    let total = 0;

    carrinho.forEach((item, index) => {
        const precoEfetivo = getPrecoEfetivo(item);
        total += precoEfetivo;
        const detalhesVariacao = item.corSelecionada && item.tamanhoSelecionado ? ` (${item.corSelecionada}, ${item.tamanhoSelecionado})` : '';
        lista.innerHTML += `
            <div class="item-carrinho">
                                <img src="${item.imagens[0]}" alt="${item.nome}">
                <div class="item-info">
                    <h4>${item.nome}${detalhesVariacao}</h4>
                    <p>R$ ${precoEfetivo.toFixed(2).replace('.', ',')}</p>
                    <button onclick="removerItem(${index})" class="btn-remover">Remover</button>
                </div>
            </div>
        `;
    });

    if (totalElemento) totalElemento.innerText = `R$ ${total.toFixed(2).replace('.', ',')}`;
}

function removerItem(index) {
    carrinho.splice(index, 1);
    atualizarBotaoCarrinho();
    renderizarItensCarrinho();
}

function enviarCarrinho() {
    const numeroWhats = "5521987209252";

    if (carrinho.length === 0) {
        alert("Seu carrinho está vazio!");
        return;
    }

    let texto = "✨ *NOVO PEDIDO - ER FASHION* ✨\n";
    texto += "-----------------------------------\n";

    let total = 0;
    carrinho.forEach((item, i) => {
        const precoEfetivo = getPrecoEfetivo(item);
        const precoFormatado = precoEfetivo.toFixed(2).replace('.', ',');

        // Detalhes de variação
        const detalhesVariacao = (item.corSelecionada && item.tamanhoSelecionado)
            ? `\n🎨 Cor: ${item.corSelecionada} | 📏 Tam: ${item.tamanhoSelecionado}`
            : '';

        // Adicionando o SKU (caso exista no seu objeto item)
        const skuFormatado = item.sku ? `\n🆔 SKU: ${item.sku}` : '';

        texto += `*${i + 1}. ${item.nome.toUpperCase()}*${skuFormatado}${detalhesVariacao}\n`;
        texto += `💰 Preço: R$ ${precoFormatado}\n`;
        texto += `------------------------------------------\n`;
        total += precoEfetivo;
    });

    const totalFinal = total.toFixed(2).replace('.', ',');
    texto += `\n🛍️ *RESUMO DO PEDIDO*\n`;
    texto += `🔢 Quantidade: ${carrinho.length} itens\n`;
    texto += `\n💳 *TOTAL: R$ ${totalFinal}*`;

    // Encode da mensagem
    const msgFinal = encodeURIComponent(texto);
    const url = `https://api.whatsapp.com/send?phone=${numeroWhats}&text=${msgFinal}`;

    // Tenta abrir em nova aba (mais compatível)
    window.open(url, '_blank');

    setTimeout(() => {
        if (confirm("Deseja esvaziar sua sacola para uma nova compra?")) {
            carrinho = [];
            sessionStorage.removeItem('carrinho_erfashion');
            atualizarBotaoCarrinho();
            renderizarItensCarrinho();
            if (typeof toggleCarrinho === "function") toggleCarrinho();
        }
        // SÓ AQUI:
        window.location.href = 'obrigado.html';
    }, 2000);
}

function enviarUmProduto(produto, card) {
    // Validação corrigida: Verifica se há opções de cor disponíveis e se nenhuma foi selecionada
    const temCores = card.querySelector('.bolinha-cor');
    const bolinhaAtiva = card.querySelector('.bolinha-cor.ativo');
    if (temCores && !bolinhaAtiva) {
        mostrarToastErro("Por favor, selecione uma cor.");
        return;
    }

    // Verifica se há opções de tamanho disponíveis e se nenhum foi selecionado
    const temTamanhos = card.querySelector('.botao-tamanho');
    const botaoAtivo = card.querySelector('.botao-tamanho.ativo');
    if (temTamanhos && !botaoAtivo) {
        mostrarToastErro("Por favor, selecione um tamanho.");
        return;
    }

    // Resto da função (lógica original para montar e enviar a mensagem via WhatsApp)
    const numeroWhats = "5521987209252";
    const nome = produto.nome;
    const precoEfetivo = getPrecoEfetivo(produto);
    const preco = precoEfetivo.toFixed(2).replace('.', ',');
    const img = produto.imagens[0];

    // Pegar cor e tamanho selecionados (usando bolinhas/botões)
    const corSelecionada = bolinhaAtiva ? bolinhaAtiva.getAttribute('data-cor') : '';
    const tamanhoSelecionado = botaoAtivo ? botaoAtivo.getAttribute('data-tamanho') : '';

    let msg = `Oi! Quero comprar: ${nome} - R$ ${preco}`;
    if (corSelecionada) msg += ` | Cor: ${corSelecionada}`;
    if (tamanhoSelecionado) msg += ` | Tamanho: ${tamanhoSelecionado}`;
    msg += `\nImagem: ${img}`;

    window.open(`https://wa.me/${numeroWhats}?text=${encodeURIComponent(msg)}`, '_blank');


    setTimeout(() => {
        window.location.href = 'obrigado.html';
    }, 2000);
}

function mostrarToast(nome) {
    const toast = document.createElement('div');
    toast.className = 'toast-sucesso';
    toast.innerHTML = `✅ <b>${nome}</b> adicionado ao carrinho`;

    document.body.appendChild(toast);

    setTimeout(() => {
        carrinho = [];
        sessionStorage.removeItem('carrinho_erfashion');
        atualizarBotaoCarrinho();
        renderizarItensCarrinho();
        if (typeof toggleCarrinho === "function") {
            const lateral = document.getElementById('carrinho-lateral');
            if (lateral.classList.contains('aberto')) toggleCarrinho();
        }
    }, 1800000);
}

function mostrarToastErro(mensagem) {
    const toast = document.createElement('div');
    toast.className = 'toast-erro';
    toast.innerHTML = `❌ ${mensagem}`;
    document.body.appendChild(toast);
    setTimeout(() => {
        toast.remove(); // Remove automaticamente após 3 segundos
    }, 3000);
}

// ==========================================
// CONTROLE DE POPUPS (VIP E INSTAGRAM)
// ==========================================

// 1. FUNÇÕES DO POPUP INSTAGRAM
function showIGPopup() {
    if (!sessionStorage.getItem('ig_popup_viewed')) {
        const popup = document.getElementById('instagram-popup');
        if (popup) {
            popup.style.display = 'flex';
            setTimeout(() => popup.classList.add('show'), 100);
            sessionStorage.setItem('ig_popup_viewed', 'true');
        }
    }
}

function closeIGPopup() {
    const popup = document.getElementById('instagram-popup');
    if (popup) {
        popup.classList.remove('show');
        setTimeout(() => { popup.style.display = 'none'; }, 400);
    }
}

// 2. FUNÇÕES DO POPUP VIP
function showVIPPopup() {
    if (!sessionStorage.getItem('vip_popup_respondido')) {
        const popup = document.getElementById('vip-popup');
        if (popup) {
            popup.style.display = 'flex';
            setTimeout(() => popup.classList.add('show'), 100);
        }
    }
}

function entrarVIP(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    sessionStorage.setItem('vip_popup_respondido', 'true');
    sessionStorage.setItem('ja_no_vip', 'true');
    closeVIPPopup();
}

function entrarGrupo(e) {
    if (e) {
        e.preventDefault();
        e.stopPropagation();
    }
    const linkGrupo = "https://wa.me/5521987209252?text=Quero%20fazer%20parte%20da%20Lista%20VIP"; 
    window.open(linkGrupo, '_blank');
    sessionStorage.setItem('vip_popup_respondido', 'true');
    closeVIPPopup();
}

function closeVIPPopup() {
    const popup = document.getElementById('vip-popup');
    if (popup) {
        popup.classList.remove('show');
        setTimeout(() => {
            popup.style.display = 'none';
            sessionStorage.setItem('vip_popup_respondido', 'true');
        }, 400);
    }
}

// ==========================================
// INICIALIZAÇÃO ÚNICA (WINDOW.ONLOAD)
// ==========================================
window.onload = function () {
    // Inicia o VIP após 5 segundos
    setTimeout(showVIPPopup, 5000);

    // Inicia o Instagram após 12 segundos (para não sobrepor o VIP)
    setTimeout(showIGPopup, 12000);
};

// ==========================================
// FECHAR AO CLICAR FORA (PARA AMBOS)
// ==========================================
window.onclick = function (event) {
    const igPopup = document.getElementById('instagram-popup');
    const vipPopup = document.getElementById('vip-popup');

    if (event.target == igPopup) {
        closeIGPopup();
    }
    if (event.target == vipPopup) {
        closeVIPPopup();
    }
};

// ==========================================
// INICIALIZAÇÃO GERAL
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    // 1. Carrega os produtos e gera os filtros dinâmicos
    carregarProdutos();

    // 2. Configura os elementos do Painel de Filtros
    const btnAbrir = document.getElementById('btn-abrir-filtros');
    const painel = document.getElementById('painel-filtros');
    const overlay = document.getElementById('overlay-filtros');
    const btnFechar = document.getElementById('btn-fechar-filtros');
    const btnAplicar = document.getElementById('aplicar-filtros-btn');

    // Função para Abrir
    if (btnAbrir) {
        btnAbrir.onclick = function () {
            painel.classList.add('ativo');
            overlay.classList.add('ativo');
            document.body.style.overflow = 'hidden';
        };
    }

    // Função para Fechar
    function fecharMenu() {
        painel.classList.remove('ativo');
        overlay.classList.remove('ativo');
        document.body.style.overflow = 'auto';
    }

    if (btnFechar) btnFechar.onclick = fecharMenu;
    if (overlay) overlay.onclick = fecharMenu;

    // Fechar ao clicar em "Aplicar Filtros"
    if (btnAplicar) {
        btnAplicar.onclick = function () {
            aplicarFiltros(); // Chama sua função de filtragem
            fecharMenu();     // Fecha o painel
        };
    }
});