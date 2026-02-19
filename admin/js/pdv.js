let produtosData = [];
let carrinho = [];
let formaPagamentoSelecionada = 'dinheiro';

// Inicialização
document.addEventListener('DOMContentLoaded', () => {
    carregarProdutos();
    carregarFormasPagamento();
    configurarBusca();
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
    grid.innerHTML = lista.map(p => `
        <div class="product-card" onclick="abrirVariacoes('${p.id}')">
            <div class="product-img">
                <img src="http://localhost:3000/${p.imagem_principal || 'admin/img/sem-foto.jpg'}" alt="${p.nome}">
            </div>
            <div class="product-info">
                <span class="product-sku">${p.sku}</span>
                <strong class="product-name">${p.nome}</strong>
                <span class="product-price">R$ ${parseFloat(p.preco).toFixed(2).replace('.', ',')}</span>
            </div>
        </div>
    `).join('');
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

        if (dados.forma_pagamento) {
            container.innerHTML = dados.forma_pagamento.map((forma, index) => {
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
            if (dados.forma_pagamento.length > 0) {
                formaPagamentoSelecionada = dados.forma_pagamento[0].id;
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
            carregarProdutos(); // Recarrega para atualizar estoques na tela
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
    document.getElementById('input-busca').addEventListener('input', (e) => {
        const termo = e.target.value.toLowerCase();
        const filtrados = produtosData.filter(p => 
            p.nome.toLowerCase().includes(termo) || 
            p.sku.toLowerCase().includes(termo)
        );
        renderizarGradeProdutos(filtrados);
    });
}