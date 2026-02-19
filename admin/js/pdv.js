let produtosData = [];
let carrinho = [];
let formaPagamentoSelecionada = 'dinheiro';

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
    carregarProdutos();
    carregarFormasPagamento();
    configurarBusca();
    atualizarResumoDiario();
});

// Carrega produtos do produtos.json (via servidor)
async function carregarProdutos() {
    try {
        const response = await fetch('http://localhost:3000/produtos');
        const dados = await response.json();
        produtosData = dados.produtos;
        renderizarGradeProdutos(produtosData);
    } catch (err) {
        console.error("Erro ao carregar produtos:", err);
    }
}

// Renderiza os produtos na tela principal
function renderizarGradeProdutos(lista) {
    const grid = document.querySelector('.products-grid');

    const temEstoque = (p) => {
        return p.variacoes.reduce((acc, v) => acc + (parseInt(v.estoque) || 0), 0) > 0;
    };

    const listaOrdenada = [...lista].sort((a, b) => {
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
        
        const estiloEsgotado = esgotado 
            ? 'filter: grayscale(1); opacity: 0.4; cursor: not-allowed;' 
            : 'cursor: pointer;';
        
        let badge = '';
        if (esgotado) {
            badge = '<span style="position:absolute; top:8px; right:8px; background:#475569; color:white; font-size:9px; padding:3px 6px; border-radius:4px; font-weight:bold; z-index: 20;">ESGOTADO</span>';
        } else if (pausado) {
            badge = '<span style="position:absolute; top:8px; right:8px; background:#f59e0b; color:white; font-size:9px; padding:3px 6px; border-radius:4px; font-weight:bold; z-index: 20;">PAUSADO</span>';
        }

        return `
            <div class="product-card" 
                 onclick="${esgotado ? '' : `abrirVariacoes('${p.id}')`}" 
                 style="position: relative; transition: all 0.2s; ${estiloEsgotado}">
                
                ${badge}

                <div class="product-img" style="position: relative; overflow: hidden;">
                    <span style="position: absolute; bottom: 8px; left: 8px; background: rgba(255,255,255,0.8); color: #64748b; font-size: 9px; padding: 2px 6px; border-radius: 4px; font-weight: bold; letter-spacing: 0.5px; z-index: 10;">
                        ${p.sku}
                    </span>
                    
                    <img src="http://localhost:3000/${p.imagem_principal || 'admin/img/sem-foto.jpg'}" alt="${p.nome}" style="display: block; width: 100%;">
                </div>
                
                <div class="product-info" style="display: flex; flex-direction: column; gap: 2px; padding: 10px; text-align: center;">
                    <strong class="product-name" style="font-size: 14px; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; display: block;">
                        ${p.nome}
                    </strong>
                    
                    <span class="product-price" style="font-size: 15px; color: #10b981; font-weight: 700;">
                        R$ ${parseFloat(p.preco).toFixed(2).replace('.', ',')}
                    </span>
                </div>
            </div>
        `;
    }).join('');
}

// Abre modal para escolher Cor/Tamanho antes de adicionar ao carrinho
function abrirVariacoes(produtoId) {
    const produto = produtosData.find(p => p.id === produtoId);
    const modal = document.getElementById('modal-variacoes');
    const container = document.getElementById('variacoes-container');
    document.getElementById('modal-titulo').innerText = produto.nome;

    container.innerHTML = produto.variacoes.map(v => `
        <div class="variacao-item ${v.estoque <= 0 ? 'sem-estoque' : ''}" 
             onclick="${v.estoque > 0 ? `adicionarAoCarrinho('${produto.id}', '${v.sku_variacao}')` : ''}">
            <span>${v.cor} - ${v.tamanho}</span>
            <small>Estoque: ${v.estoque}</small>
        </div>
    `).join('');

    modal.style.display = 'flex';
}

function adicionarAoCarrinho(produtoId, skuVariacao) {
    const produto = produtosData.find(p => p.id === produtoId);
    const variacao = produto.variacoes.find(v => v.sku_variacao === skuVariacao);

    const itemExistente = carrinho.find(item => item.sku_variacao === skuVariacao);

    if (itemExistente) {
        if (itemExistente.quantidade < variacao.estoque) {
            itemExistente.quantidade++;
        } else {
            alert("Limite de estoque atingido!");
        }
    } else {
        carrinho.push({
            produtoId: produto.id,
            nome: produto.nome,
            sku_variacao: skuVariacao,
            variacaoInfo: `${variacao.cor} / ${variacao.tamanho}`,
            preco: parseFloat(produto.preco),
            quantidade: 1
        });
    }

    fecharModal();
    atualizarCarrinho();
}

function atualizarCarrinho() {
    const container = document.getElementById('cart-items');
    const badge = document.querySelector('.badge-cart');
    let total = 0;

    // Atualiza o contador no topo
    const totalItens = carrinho.reduce((acc, item) => acc + item.quantidade, 0);
    badge.innerText = `${totalItens} ${totalItens === 1 ? 'Item' : 'Itens'}`;

    if (carrinho.length === 0) {
        container.innerHTML = '<div style="text-align:center; padding:20px; color:#94a3b8;">Carrinho vazio</div>';
    } else {
        container.innerHTML = carrinho.map((item, index) => {
            const valorItem = item.preco * item.quantidade;
            total += valorItem;

            return `
                <div class="cart-item" style="display: flex; justify-content: space-between; align-items: center; padding: 12px 0; border-bottom: 1px solid #f1f5f9;">
                    <div style="flex: 1;">
                        <strong style="display: block; font-size: 14px; color: #1e293b;">${item.nome}</strong>
                        <small style="color: #64748b;">${item.variacaoInfo} (x${item.quantidade})</small>
                    </div>
                    <div style="text-align: right; min-width: 80px;">
                        <strong style="display: block; font-size: 14px; color: #1e293b;">R$ ${valorItem.toFixed(2).replace('.', ',')}</strong>
                        <button onclick="removerItem(${index})" style="background: none; border: none; color: #ef4444; cursor: pointer; padding: 4px;">
                            <i class="bi bi-trash"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    }

    // Atualiza os valores financeiros
    const totalFormatado = `R$ ${total.toFixed(2).replace('.', ',')}`;
    document.getElementById('subtotal-valor').innerText = totalFormatado;
    document.getElementById('total-valor').innerText = totalFormatado;

    // Chama o cálculo de troco sempre que o total mudar
    if (typeof calcularTroco === "function") {
        calcularTroco();
    }
}

async function carregarFormasPagamento() {
    try {
        const response = await fetch('http://localhost:3000/config-pdv');
        const dados = await response.json();
        const container = document.getElementById('pagamento-options');

        // Mapeamento de ícones por ID (conforme seu vendas_pdv.json)
        const icones = {
            "dinheiro": "bi-cash-stack",
            "pix": "bi-qr-code",
            "cartao_credito": "bi-credit-card",
            "cartao_debito": "bi-credit-card-2-front",
            "outros": "bi-plus-circle"
        };

        if (dados.formaPagamento) {
            container.innerHTML = dados.formaPagamento.map((forma, index) => {
                // Seleciona o ícone do mapa acima ou usa um padrão
                const iconeClasse = icones[forma.id] || "bi-wallet2";

                // A primeira opção (index 0) começa com a classe 'active'
                return `
                    <div class="pay-option ${index === 0 ? 'active' : ''}" 
                         data-tipo="${forma.id}" 
                         onclick="selecionarPagamento('${forma.id}')">
                        <i class="bi ${iconeClasse}"></i>
                        ${forma.nome}
                    </div>
                `;
            }).join('');

            // Define a forma inicial no estado global do sistema
            if (dados.formaPagamento.length > 0) {
                formaPagamentoSelecionada = dados.formaPagamento[0].id;
            }
        }
    } catch (err) {
        console.error("Erro ao buscar formas de pagamento do servidor:", err);
    }
}

function selecionarPagamento(tipo) {
    formaPagamentoSelecionada = tipo;

    // 1. Atualiza o visual dos botões
    document.querySelectorAll('.pay-option').forEach(opt => opt.classList.remove('active'));
    const botaoClicado = document.querySelector(`[data-tipo="${tipo}"]`);
    if (botaoClicado) botaoClicado.classList.add('active');

    // 2. Lógica inteligente para o campo de Troco
    const areaTroco = document.getElementById('area-troco');
    if (tipo === 'dinheiro') {
        areaTroco.style.display = 'block'; // Mostra para dinheiro
    } else {
        areaTroco.style.display = 'none';  // Esconde para Cartão/Pix
        document.getElementById('valor-recebido').value = '';
    }
}

function calcularTroco() {
    const total = parseFloat(document.getElementById('total-valor').innerText.replace('R$ ', '').replace(',', '.'));
    const recebido = parseFloat(document.getElementById('valor-recebido').value) || 0;
    const troco = recebido - total;

    document.getElementById('valor-troco').innerText = `R$ ${troco > 0 ? troco.toFixed(2).replace('.', ',') : '0,00'}`;
}

async function finalizarVenda() {
    if (carrinho.length === 0) return alert("Carrinho vazio!");

    const total = parseFloat(document.getElementById('total-valor').innerText.replace('R$ ', '').replace(',', '.'));

    const venda = {
        itens: carrinho,
        total: total,
        formaPagamento: formaPagamentoSelecionada,
        data: new Date().toISOString()
    };

    try {
        const response = await fetch('http://localhost:3000/finalizar-venda-pdv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(venda)
        });

        const result = await response.json();

        if (result.sucesso) {
            alert("Venda realizada com sucesso!");
            carrinho = [];
            atualizarCarrinho();
            carregarProdutos(); // Atualiza estoque visualmente
            atualizarResumoDiario(); // Atualiza o painel de "Vendas Hoje" imediatamente
        }
    } catch (err) {
        alert("Erro ao finalizar venda.");
    }
}

function fecharModal() {
    document.getElementById('modal-variacoes').style.display = 'none';
}

function removerItem(index) {
    carrinho.splice(index, 1);
    atualizarCarrinho();
}

function configurarBusca() {
    const inputBusca = document.getElementById('input-busca');

    inputBusca.addEventListener('input', (e) => {
        const termo = e.target.value.toLowerCase().trim();
        const filtrados = produtosData.filter(p => {
            const nomeMatch = p.nome.toLowerCase().includes(termo);
            const skuBaseMatch = p.sku.toLowerCase().includes(termo);
            const skuVariacaoMatch = p.variacoes && p.variacoes.some(v => 
                v.sku_variacao && v.sku_variacao.toLowerCase().includes(termo)
            );
            return nomeMatch || skuBaseMatch || skuVariacaoMatch;
        });
        renderizarGradeProdutos(filtrados);
    });

    // LÓGICA PARA LEITOR DE CÓDIGO DE BARRAS (ENTER)
   inputBusca.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            const termo = e.target.value.toLowerCase().trim();
            
            let produtoIdAchado = null;
            let skuVariacaoAchado = null;
            let estoqueDisponivel = 0;

            // Busca nas variações para encontrar os IDs corretos
            for (const p of produtosData) {
                const v = p.variacoes.find(v => v.sku_variacao && v.sku_variacao.toLowerCase() === termo);
                if (v) {
                    produtoIdAchado = p.id;
                    skuVariacaoAchado = v.sku_variacao;
                    estoqueDisponivel = parseInt(v.estoque) || 0;
                    break;
                }
            }

            if (produtoIdAchado && skuVariacaoAchado) {
                if (estoqueDisponivel > 0) {
                    // Chamar passando exatamente o que a sua função espera: (string, string)
                    adicionarAoCarrinho(produtoIdAchado, skuVariacaoAchado);
                    
                    // Som de Sucesso
                    reproduzirSomSucesso();
                    
                    e.target.value = '';
                    renderizarGradeProdutos(produtosData); 
                } else {
                    alert("Produto esgotado!");
                    e.target.value = '';
                }
            } else {
                console.warn("Código não encontrado:", termo);
            }
        }
    });
}

function reproduzirSomSucesso() {
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = context.createOscillator();
    const gain = context.createGain();

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, context.currentTime); // Tom agudo
    
    gain.gain.setValueAtTime(0.1, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, context.currentTime + 0.1);

    oscillator.connect(gain);
    gain.connect(context.destination);

    oscillator.start();
    oscillator.stop(context.currentTime + 0.1);
}

// Função para atualizar os números do dashboard no topo
async function atualizarResumoDiario() {
    try {
        const response = await fetch('http://localhost:3000/vendas-pdv'); // Rota que lê vendas_pdv.json
        const vendas = await response.json();

        const hoje = new Date().toISOString().split('T')[0];

        // Filtra apenas vendas de hoje
        const vendasHoje = vendas.filter(v => v.data.startsWith(hoje));

        const totalDinheiro = vendasHoje.reduce((acc, v) => acc + parseFloat(v.total), 0);

        // Atualiza o HTML
        document.getElementById('resumo-total-hoje').innerText = `R$ ${totalDinheiro.toFixed(2).replace('.', ',')}`;
        document.getElementById('resumo-qtd-hoje').innerText = `+ ${vendasHoje.length} pedidos realizados`;
    } catch (err) {
        console.error("Erro ao atualizar resumo:", err);
    }
}

// Função para abrir o modal e listar as vendas
async function abrirModalHistorico() {
    const modal = document.getElementById('modal-historico');
    const listaVendas = document.getElementById('lista-vendas-dia');
    
    try {
        // 1. Busca as vendas e as configurações (para pegar os nomes das formas de pgto)
        const [resVendas, resConfig] = await Promise.all([
            fetch('http://localhost:3000/vendas-pdv'),
            fetch('http://localhost:3000/config-pdv')
        ]);
        
        const vendas = await resVendas.json();
        const config = await resConfig.json();
        const formasPagamento = config.formaPagamento || [];

        const hoje = new Date().toISOString().split('T')[0];
        const vendasHoje = vendas.filter(v => v.data.startsWith(hoje)).reverse();

        listaVendas.innerHTML = vendasHoje.map(v => {
            // 2. Encontra o nome da forma de pagamento baseado no ID salvo na venda
            const formaEncontrada = formasPagamento.find(f => f.id === v.formaPagamento);
            const nomeExibicao = formaEncontrada ? formaEncontrada.nome : (v.formaPagamento || 'N/A');

            const htmlProdutos = v.itens.map(item => `
                <div style="font-size: 12px; color: #555; padding-left: 10px; border-left: 2px solid #ddd; margin: 4px 0;">
                    ${item.quantidade}x ${item.nome} (${item.variacaoInfo}) - R$ ${(item.preco * item.quantidade).toFixed(2).replace('.', ',')}
                </div>
            `).join('');

            return `
                <div class="item-venda-historico" style="border-bottom: 1px solid #eee; padding: 15px 10px;">
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
                        <div>
                            <strong style="color: var(--primary);">#${v.id.toString().slice(-4)}</strong> 
                            <span style="font-size: 12px; color: #999; margin-left: 5px;">${new Date(v.data).toLocaleTimeString()}</span><br>
                            <small style="background: #e2e8f0; padding: 2px 8px; border-radius: 4px; font-weight: bold; color: #475569; text-transform: uppercase; font-size: 10px;">
                                <i class="bi bi-credit-card-2-back"></i> ${nomeExibicao}
                            </small>
                        </div>
                        <div style="text-align: right;">
                            <strong style="color: var(--success); font-size: 16px;">R$ ${parseFloat(v.total).toFixed(2).replace('.', ',')}</strong>
                        </div>
                    </div>
                    <div class="detalhe-produtos">${htmlProdutos}</div>
                </div>
            `;
        }).join('') || '<p style="padding: 20px; text-align:center;">Nenhuma venda realizada hoje.</p>';

        modal.style.display = 'flex';
    } catch (err) {
        console.error("Erro ao carregar histórico:", err);
    }
}

function fecharModalHistorico() {
    document.getElementById('modal-historico').style.display = 'none';
}

