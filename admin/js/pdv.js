let produtosData = [];
let carrinho = [];
let formaPagamentoSelecionada = 'dinheiro';
let subtotalCarrinho = 0;
let descontoAplicado = 0;
let clienteSelecionado = null; // {id, nome, telefone}
let clientesData = [];
let mostrandoFormCliente = false;

// Inicialização
document.addEventListener('DOMContentLoaded', async function() {
    await Promise.all([
        carregarProdutos(),
        carregarClientes(),
        carregarFormasPagamento()
    ]);
    configurarBusca();
    atualizarResumoDiario();
    
    // Hotkeys
    document.addEventListener('keydown', function(e) {
        if (e.key === 'F2') {
            e.preventDefault();
            document.getElementById('input-busca').focus();
        } else if (e.key === 'F5') {
            e.preventDefault();
            finalizarVenda();
        }
    });
});

let pinAtual = "";

const funcionariosPinData = [
    { nome: "Rayane", pin: "1234" },
    { nome: "Elis", pin: "4321" },
    { nome: "Mariana", pin: "2580" }
];

// ✅ Função para verificar se o PIN já foi validado hoje
function jaValidouPinHoje() {
    const dataUltimaValidacao = localStorage.getItem('pin_validado_data');
    const hoje = new Date().toISOString().split('T')[0];
    return dataUltimaValidacao === hoje;
}

// Captura cliques no teclado visual
function digitarPin(numero) {
    if (pinAtual.length < 4) {
        pinAtual += numero;
        document.getElementById('pin-input-field').value = pinAtual;
        // Usa asteriscos para ocultar
        document.getElementById('pin-input-field').value = pinAtual.replace(/./g, '•');
        document.getElementById('pin-error-msg').style.display = 'none';
    }
}

function apagarPin() {
    pinAtual = pinAtual.slice(0, -1);
    document.getElementById('pin-input-field').value = pinAtual.replace(/./g, '•');
}

function validarPin() {
    const funcionarioEncontrado = funcionariosPinData.find(f => f.pin === pinAtual);
    
    if (funcionarioEncontrado) {
        const hoje = new Date().toISOString().split('T')[0];
        localStorage.setItem('pin_validado_data', hoje);
        localStorage.setItem('pin_funcionario', JSON.stringify(funcionarioEncontrado));
        
        document.getElementById('pin-screen-lock').style.display = 'none';
        document.getElementById('nome-funcionaria').innerText = funcionarioEncontrado.nome;
        
        pinAtual = "";
    } else {
        document.getElementById('pin-error-msg').style.display = 'block';
        pinAtual = "";
        document.getElementById('pin-input-field').value = "";
    }
}

// Teclado físico
document.addEventListener('keydown', function(e) {
    const telaBloqueio = document.getElementById('pin-screen-lock');
    if (!telaBloqueio || telaBloqueio.style.display === 'none') return;
    
    if (e.key >= '0' && e.key <= '9') {
        if (pinAtual.length < 4) {
            pinAtual += e.key;
            e.target.value = pinAtual.replace(/./g, '•');
        }
    } else if (e.key === 'Backspace') {
        pinAtual = pinAtual.slice(0, -1);
        if (e.target) e.target.value = pinAtual.replace(/./g, '•');
    } else if (e.key === 'Enter') {
        validarPin();
    }
});

// ✅ INICIALIZAÇÃO - verifica o PIN primeiro
document.addEventListener('DOMContentLoaded', async function() {
    // Verifica se já validou hoje
    if (jaValidouPinHoje()) {
        const funcSalva = localStorage.getItem('pin_funcionario');
        if (funcSalva) {
            const func = JSON.parse(funcSalva);
            document.getElementById('pin-screen-lock').style.display = 'none';
            document.getElementById('nome-funcionaria').innerText = func.nome;
        }
    }
    
    await Promise.all([
        carregarProdutos(),
        carregarClientes(),
        carregarFormasPagamento()
    ]);
    
    configurarBusca();
    atualizarResumoDiario();
    
    document.addEventListener('keydown', function(e) {
        if (e.key === 'F2') {
            e.preventDefault();
            document.getElementById('input-busca').focus();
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

    const listaOrdenada = [...(lista || [])].sort((a, b) => {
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
        const estiloEsgotado = esgotado ? 'filter: grayscale(1); opacity: 0.4; cursor: not-allowed;' : 'cursor: pointer;';
        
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

        let badge = '';
        if (esgotado) {
            badge = '<span style="position:absolute; top:8px; right:8px; background:#475569; color:white; font-size:9px; padding:3px 6px; border-radius:4px; font-weight:bold; z-index: 20;">ESGOTADO</span>';
        } else if (pausado) {
            badge = '<span style="position:absolute; top:8px; right:8px; background:#f59e0b; color:white; font-size:9px; padding:3px 6px; border-radius:4px; font-weight:bold; z-index: 20;">PAUSADO</span>';
        }

        return `
            <div class="product-card" onclick="${esgotado ? '' : `abrirVariacoes('${p.id}')`}" style="position: relative; transition: all 0.2s; ${estiloEsgotado}">
                ${badge}
                <div class="product-img" style="position: relative; overflow: hidden;">
                    <span style="position: absolute; bottom: 8px; left: 8px; background: rgba(255,255,255,0.8); color: #64748b; font-size: 9px; padding: 2px 6px; border-radius: 4px; font-weight: bold; letter-spacing: 0.5px; z-index: 10;">
                        ${p.sku || 'N/A'}
                    </span>
                    <img src="http://localhost:3000/${p.imagem_principal || 'admin/img/sem-foto.jpg'}" alt="${p.nome}" style="display: block; width: 100%;">
                </div>
                <div class="product-info" style="display: flex; flex-direction: column; gap: 2px; padding: 10px; text-align: center;">
                    <strong class="product-name" style="font-size: 14px; color: #1e293b; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                        ${p.nome}
                    </strong>
                    ${precoHTML}
                </div>
            </div>
        `;
    }).join('');
}

// Modal variações
function abrirVariacoes(produtoId) {
    const produto = produtosData.find(p => p.id === produtoId);
    if (!produto) return;

    const modal = document.getElementById('modal-variacoes');
    const container = document.getElementById('variacoes-container');
    document.getElementById('modal-titulo').innerText = produto.nome;

    container.innerHTML = (produto.variacoes || []).map(v => {
        const estoque = parseInt(v.estoque || 0);
        return `
            <div class="variacao-item ${estoque <= 0 ? 'sem-estoque' : ''}" 
                 onclick="${estoque > 0 ? `adicionarAoCarrinho('${produto.id}', '${v.sku_variacao}')` : ''}"
                 style="cursor: ${estoque > 0 ? 'pointer' : 'not-allowed'}; opacity: ${estoque > 0 ? '1' : '0.5'};">
                <span>${v.cor || ''} - ${v.tamanho || ''}</span>
                <small>Estoque: ${estoque}</small>
            </div>
        `;
    }).join('');

    modal.style.display = 'flex';
}

function adicionarAoCarrinho(produtoId, skuVariacao) {
    const produto = produtosData.find(p => p.id === produtoId);
    const variacao = produto?.variacoes?.find(v => v.sku_variacao === skuVariacao);
    
    if (!produto || !variacao) {
        alert("Produto não encontrado!");
        return;
    }

    // Define qual preço usar: Promocional ou Normal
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
                        <strong style="display: block; font-size: 14px; color: #1e293b;">${item.nome}</strong>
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
        if(seta) seta.style.transform = 'rotate(180deg)';
    } else {
        dropdown.style.display = 'none';
        if(seta) seta.style.transform = 'rotate(0deg)';
    }
}

// Fecha o menu se clicar fora
document.addEventListener('click', function(e) {
    const dropdown = document.getElementById('payment-dropdown');
    const btnPayment = document.querySelector('.payment-selected');
    
    if (dropdown && dropdown.style.display === 'block') {
        if (!dropdown.contains(e.target) && !btnPayment.contains(e.target)) {
            dropdown.style.display = 'none';
            const seta = document.getElementById('seta-pagamento');
            if(seta) seta.style.transform = 'rotate(0deg)';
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
                if(inputRecebido) inputRecebido.focus();
            }, 100);
        } else {
            areaTroco.style.display = 'none';
            const input = document.getElementById('valor-recebido');
            if(input) input.value = '';
            const labelTroco = document.getElementById('valor-troco');
            if(labelTroco) labelTroco.innerText = 'R$ 0,00';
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
    inputBusca.addEventListener('input', function() {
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
    document.addEventListener('click', function(e) {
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
document.addEventListener('input', function(e) {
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
            clienteSelecionado = {id: result.cliente.id, nome: result.cliente.nome, telefone: result.cliente.telefone};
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

async function finalizarVenda() {
    if (carrinho.length === 0) return alert("Carrinho vazio!");

    const total = parseFloat(document.getElementById('total-valor').innerText.replace('R$ ', '').replace(',', '.')) || 0;
    const recebido = parseFloat(document.getElementById('valor-recebido')?.value || 0) || 0;
    const troco = recebido - total;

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

    try {
        const response = await fetch('http://localhost:3000/finalizar-venda-pdv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(venda)
        });

        const result = await response.json();
        if (result.sucesso) {
            const clienteTexto = clienteSelecionado ? `👤 ${clienteSelecionado.nome}` : '👤 Avulso';
            alert(`✅ Venda #${result.vendaId.slice(-6).toUpperCase()} realizada!\n💰 Total: R$ ${total.toFixed(2).replace('.', ',')}\n${clienteTexto}`);
            
            // Limpa tudo
            carrinho = [];
            clienteSelecionado = null;
            document.getElementById('input-desconto').value = '';
            document.getElementById('valor-recebido').value = '';
            document.getElementById('select-cliente').value = '';
            atualizarInfoCliente();
            
            atualizarCarrinho();
            carregarProdutos();
            atualizarResumoDiario();
            carregarClientes(); // Atualiza lista de clientes
        }
    } catch (err) {
        alert("Erro de conexão!");
        console.error(err);
    }
}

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

    inputBusca.addEventListener('input', function(e) {
        const termo = e.target.value.toLowerCase().trim();
        const filtrados = produtosData.filter(p => {
            const nomeMatch = p.nome.toLowerCase().includes(termo);
            const skuBaseMatch = (p.sku || '').toLowerCase().includes(termo);
            const skuVariacaoMatch = p.variacoes?.some(v => (v.sku_variacao || '').toLowerCase().includes(termo));
            return nomeMatch || skuBaseMatch || skuVariacaoMatch;
        });
        renderizarGradeProdutos(filtrados);
    });

    inputBusca.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            const termo = e.target.value.toLowerCase().trim();
            
            for (const p of produtosData) {
                const v = p.variacoes?.find(v => (v.sku_variacao || '').toLowerCase() === termo);
                if (v) {
                    adicionarAoCarrinho(p.id, v.sku_variacao);
                    e.target.value = '';
                    renderizarGradeProdutos(produtosData);
                    return;
                }
            }
            alert("Produto não encontrado!");
            e.target.value = '';
        }
    });
}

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
        
        // ✅ CORREÇÃO: era "datas.vendas" o erro
        const vendas = vendasData.vendas || [];

        // Data de hoje no formato yyyy-mm-dd
        const hoje = new Date().toISOString().split('T')[0];
        
        // Filtra vendas de hoje (funciona porque o formato ISO começa com a data)
        const vendasHoje = vendas.filter(v => {
            return v.data && v.data.startsWith(hoje);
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
    
    // Se já tem dados em cache, só renderiza
    if (vendasCache.length > 0) {
        renderizarVendas();
        return;
    }
    
    listaVendas.innerHTML = '<p style="text-align:center; padding:40px; color:#666;">Carregando...</p>';
    
    try {
        const resVendas = await fetch('http://localhost:3000/vendas-pdv');
        const vendasData = await resVendas.json();
        
        // ✅ ARMAZENA EM CACHE
        vendasCache = vendasData.vendas || [];
        
        // Define data de hoje no filtro
        if (filtroData) filtroData.value = new Date().toISOString().split('T')[0];
        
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
    
    // ✅ CORREÇÃO DO FUSO HORÁRIO - pega a data do input e adiciona horário local
    let dataSelecionada;
    if (filtroData && filtroData.value) {
        // Converte "yyyy-mm-dd" para data local
        const [ano, mes, dia] = filtroData.value.split('-').map(Number);
        const dataObj = new Date(ano, mes - 1, dia);
        dataSelecionada = dataObj.toISOString().split('T')[0];
    } else {
        dataSelecionada = new Date().toISOString().split('T')[0];
    }
    
    const vendasFiltradas = vendasCache.filter(v => {
        const dataVenda = v.data.split('T')[0];
        return dataVenda === dataSelecionada;
    });
    
    vendasFiltradas.sort((a, b) => new Date(b.data) - new Date(a.data));
    
    if (vendasFiltradas.length === 0) {
        listaVendas.innerHTML = '<p style="text-align:center; padding:40px; color:#94a3b8;"><i class="bi bi-inbox" style="font-size:48px; display:block; margin-bottom:15px;"></i>Nenhuma venda encontrada</p>';
        return;
    }
    
    const totalDia = vendasFiltradas.reduce((acc, v) => acc + parseFloat(v.total || 0), 0);
    
    // ✅ USA A DATA DO INPUT diretamente, não do Date
    const dataFormatada = filtroData?.value 
        ? new Date(filtroData.value + 'T12:00:00').toLocaleDateString('pt-BR')
        : new Date().toLocaleDateString('pt-BR');
    
    let html = `
        <div style="margin-bottom: 25px;">
            <div style="background: #000; color: white; padding: 12px 15px; border-radius: 12px; margin-bottom: 15px; font-weight: 600; font-size: 14px;">
                📅 ${dataFormatada} 
                <span style="float: right; font-size: 16px;">R$ ${totalDia.toFixed(2).replace('.', ',')}</span>
                <div style="font-size: 11px; opacity: 0.9; margin-top: 4px;">${vendasFiltradas.length} venda${vendasFiltradas.length === 1 ? '' : 's'}</div>
            </div>
    `;
    
    vendasFiltradas.forEach(v => {
        const nomeForma = v.formaPagamento || 'N/A';
        const hora = new Date(v.data).toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
        
        let itensHtml = '';
        if (v.itens && v.itens.length > 0) {
            itensHtml = '<div style="display: flex; flex-direction: column; gap: 4px; margin-top: 8px;">';
            v.itens.forEach(item => {
                itensHtml += `
                    <div style="display: flex; justify-content: space-between; align-items: center; font-size: 12px; padding: 4px 0; border-bottom: 1px dashed #e2e8f0;">
                        <span>
                            <strong>${item.quantidade || 1}x</strong> ${item.nome}
                            <span style="color: #64748b;">(${item.variacaoInfo || '-'})</span>
                        </span>
                        <span style="color: #94a3b8; font-size: 11px; font-family: monospace;">
                            ${item.sku_variacao || 'N/A'}
                        </span>
                    </div>
                `;
            });
            itensHtml += '</div>';
        } else {
            itensHtml = '<div style="font-size: 12px; color: #999;">Sem itens</div>';
        }
        
        html += `
            <div style="border: 1px solid #e2e8f0; border-radius: 10px; padding: 15px; margin-bottom: 10px; background: white; box-shadow: 0 2px 8px rgba(0,0,0,0.05);">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
                    <div>
                        <strong style="color: #3b82f6;">#${(v.id || '').slice(-6).toUpperCase()}</strong>
                        <span style="font-size: 12px; color: #999; margin-left: 8px;">${hora}</span>
                        <div style="margin-top: 4px; font-size: 12px;">
                            <span style="background: #dcfce7; color: #166534; padding: 4px 8px; border-radius: 12px; font-size: 11px; font-weight: 500;">
                                💳 ${nomeForma}
                            </span>
                        </div>
                    </div>
                    <div style="text-align: right;">
                        ${v.desconto > 0 ? `<div style="font-size: 12px; color: #ef4444; margin-bottom: 2px;">-${v.desconto.toFixed(2).replace('.', ',')}</div>` : ''}
                        <strong style="color: #10b981; font-size: 18px;">R$ ${parseFloat(v.total || 0).toFixed(2).replace('.', ',')}</strong>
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

// Funções globais para onclick dos botões HTML
window.selecionarPagamento = selecionarPagamento;
window.finalizarVenda = finalizarVenda;
window.abrirModalHistorico = abrirModalHistorico;
window.fecharModalHistorico = fecharModalHistorico;
window.fecharModal = fecharModal; 