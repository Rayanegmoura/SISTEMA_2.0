let produtosData = [];
let carrinho = [];
let formaPagamentoSelecionada = null;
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
    
    // ✅ ABRE O CHECKOUT AUTOMATICAMENTE APÓS ADICIONAR O PRODUTO
    abrirCheckout();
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
    if (carrinho.length === 0) {
        mostrarNotificacao('Carrinho vazio!', 'aviso');
        return;
    }

    if (!formaPagamentoSelecionada) {
        mostrarNotificacao('Por favor, selecione uma forma de pagamento!', 'erro');
        return; // Bloqueia a execução do código se for null
    }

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

        if (!response.ok) {
            throw new Error(`Erro HTTP: ${response.status}`);
        }

        const result = await response.json();
        
        if (!result.sucesso) {
            mostrarNotificacao('Erro ao registrar venda!', 'erro');
            return;
        }

        // ✅ SUCESSO - Notificação visual
        const clienteTexto = clienteSelecionado ? clienteSelecionado.nome : 'Avulso';
        mostrarNotificacao(`Venda #${result.vendaId.slice(-6).toUpperCase()}\nR$ ${total.toFixed(2).replace('.', ',')}\n${clienteTexto}`, 'sucesso');
        
        // Limpa tudo
        carrinho = [];
        clienteSelecionado = null;
        document.getElementById('input-desconto').value = '';
        document.getElementById('valor-recebido').value = '';
        vendasCache = [];
        
        formaPagamentoSelecionada = null;
        document.getElementById('nome-forma-pagamento').innerText = 'Selecione...';
        document.getElementById('nome-forma-pagamento').style.color = '#64748b';
        document.getElementById('icon-forma-pagamento').innerHTML = '<i class="bi bi-wallet2"></i>';
        document.querySelectorAll('.payment-option').forEach(opt => opt.removeAttribute('style'));

        atualizarInfoCliente();
        atualizarCarrinho();
        carregarProdutos();
        atualizarResumoDiario();
        carregarClientes();
        
    } catch (err) {
        console.error("Erro de conexão:", err);
        mostrarNotificacao('Erro de conexão!', 'erro');
    }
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
    
    if (vendasCache.length > 0) {
        renderizarVendas();
        return;
    }
    
    listaVendas.innerHTML = '<p style="text-align:center; padding:40px; color:#666;">Carregando...</p>';
    
    try {
        const resVendas = await fetch('http://localhost:3000/vendas-pdv');
        const vendasData = await resVendas.json();
        
        vendasCache = vendasData.vendas || [];
        
        // ✅ CORREÇÃO: Formata a data manualmente para evitar problema de fuso horário
        if (filtroData) {
            const hoje = new Date();
            const ano = hoje.getFullYear();
            const mes = String(hoje.getMonth() + 1).padStart(2, '0');
            const dia = String(hoje.getDate()).padStart(2, '0');
            filtroData.value = `${ano}-${mes}-${dia}`;
        }
        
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
    
    // 1. Pega o valor da data selecionada
    let dataSelecionada = filtroData?.value || '';
    
    if (!dataSelecionada) {
        const hoje = new Date();
        const ano = hoje.getFullYear();
        const mes = String(hoje.getMonth() + 1).padStart(2, '0');
        const dia = String(hoje.getDate()).padStart(2, '0');
        dataSelecionada = `${ano}-${mes}-${dia}`;
    }
    
    // 2. Filtra as vendas comparando apenas o ano-mes-dia (respeitando o fuso local)
    const vendasFiltradas = vendasCache.filter(v => {
        if (!v.data) return false;
        const dataVenda = v.data.split('T')[0];
        return dataVenda === dataSelecionada;
    });
    
    // 3. Ordena da mais recente para a mais antiga
    vendasFiltradas.sort((a, b) => new Date(b.data) - new Date(a.data));
    
    if (vendasFiltradas.length === 0) {
        listaVendas.innerHTML = '<p style="text-align:center; padding:40px; color:#94a3b8;"><i class="bi bi-inbox" style="font-size:48px; display:block; margin-bottom:15px;"></i>Nenhuma venda encontrada</p>';
        return;
    }
    
    // 4. Calcula o total do dia perfeitamente
    let totalDia = 0;
    vendasFiltradas.forEach(v => {
        totalDia += parseFloat(v.total || 0);
    });
    
    // Formata a data para o cabeçalho (pt-BR)
    const partes = dataSelecionada.split('-');
    const dataFormatada = `${partes[2]}/${partes[1]}/${partes[0]}`;
    
    let html = `
        <div style="margin-bottom: 25px;">
            <div style="background: #000; color: white; padding: 12px 15px; border-radius: 12px; margin-bottom: 15px; font-weight: 600; font-size: 14px;">
                📅 ${dataFormatada} 
                <span style="float: right; font-size: 16px;">R$ ${totalDia.toFixed(2).replace('.', ',')}</span>
                <div style="font-size: 11px; opacity: 0.9; margin-top: 4px;">${vendasFiltradas.length} venda${vendasFiltradas.length === 1 ? '' : 's'}</div>
            </div>
    `;
    
    // 5. Monta a lista de cards passando o ID correto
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
        
        // ✅ AQUI: Passando o ID único da venda entre aspas simples
        html += `
            <div style="border: 1px solid #e2e8f0; border-radius: 10px; padding: 15px; margin-bottom: 10px; background: white; box-shadow: 0 2px 8px rgba(0,0,0,0.05); cursor: pointer;" 
                 onclick="iniciarTroca('${v.id}')">
                <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 8px;">
                    <div>
                        <strong style="color: #3b82f6;">#${(v.id || '').slice(-6).toUpperCase()}</strong>
                        <span style="font-size: 12px; color: #999; margin-left: 8px;">${hora}</span>
                        <div style="margin-top: 4px; font-size: 12px;">
                            <span style="background: #dcfce7; color: #166534; padding: 4px 8px; border-radius: 12px; font-size: 11px; font-weight: 500;">
                                💳 ${nomeForma}
                            </span>
                            <span style="background: #fef3c7; color: #92400e; padding: 4px 8px; border-radius: 12px; font-size: 11px; font-weight: 500; margin-left: 5px;">
                                🔄 Trocar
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
    
    if(document.getElementById('produto-selecionado-retorno')) document.getElementById('produto-selecionado-retorno').style.display = 'none';
    if(document.getElementById('produto-selecionado-novo')) document.getElementById('produto-selecionado-novo').style.display = 'none';
    if(document.getElementById('valor-retorno-display')) document.getElementById('valor-retorno-display').innerText = 'R$ 0,00';
    if(document.getElementById('valor-novo-display')) document.getElementById('valor-novo-display').innerText = 'R$ 0,00';
    if(document.getElementById('diferenca-display')) document.getElementById('diferenca-display').innerText = 'R$ 0,00';
    if(document.getElementById('btn-confirmar-troca')) document.getElementById('btn-confirmar-troca').disabled = true;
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

document.addEventListener('input', function(e) {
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


// ==========================================================================
// CHECKOUT OVERLAY COMPLETO (ABRE AUTOMATICAMENTE)
// ==========================================================================

let formaPagamentoCheckout = null;
let checkoutDesconto = 0;

/**
 * Abre o checkoutoverlay de fechamento da venda
 * Sincroniza com dados reais do carrinho e cliente
 */
function abrirCheckout() {
    if (carrinho.length === 0) {
        mostrarNotificacao('Carrinho vazio!', 'aviso');
        return;
    }

    const listaContainer = document.getElementById('checkout-lista-produtos');
    if (!listaContainer) return;
    
    listaContainer.innerHTML = '';
    
    let totalItens = 0;
    let totalValor = 0;

    carrinho.forEach((item, index) => {
        totalItens += item.quantidade;
        const valorItem = item.preco * item.quantidade;
        totalValor += valorItem;
        
        const variacaoTxt = item.variacaoInfo ? ` (${item.variacaoInfo})` : '';
        
        const html = `
            <div class="checkout-item-etiqueta">
                <div style="display:flex; flex-direction:column; flex:1;">
                    <strong style="color:#1e293b; font-size:14px;">${item.nome}</strong>
                    <span style="color:#64748b; font-size:12px;">${item.quantidade}x de R$ ${item.preco.toFixed(2).replace('.', ',')}${variacaoTxt}</span>
                </div>
                <div style="display:flex; align-items:center; gap:12px;">
                    <strong style="color:#0f172a; font-size:14px;">R$ ${valorItem.toFixed(2).replace('.', ',')}</strong>
                    <button type="button" onclick="removerItemCheckout(${index})" 
                        style="background:none; border:none; color:#ef4444; cursor:pointer; padding:4px; font-size:18px;" title="Remover">
                        <i class="bi bi-trash"></i>
                    </button>
                </div>
            </div>
        `;
        listaContainer.insertAdjacentHTML('beforeend', html);
    });

    // Atualiza badge quantidade
    document.getElementById('checkout-badge-qtd').innerText = `${totalItens} ${totalItens === 1 ? 'item' : 'itens'}`;

    // Calcula subtotal
    checkoutDesconto = 0;
    document.getElementById('checkout-desconto').value = '';
    document.getElementById('checkout-total-valor').innerText = `R$ ${totalValor.toFixed(2).replace('.', ',')}`;

    // Cliente selecionado (busca do PDV principal)
    const nomeCliente = clienteSelecionado ? clienteSelecionado.nome : 'Venda Avulsa';
    document.getElementById('checkout-cliente-nome').innerHTML = 
        `<i class="bi bi-person-check" style="margin-right:6px;"></i>${nomeCliente}`;

    // Reseta pagamento
    formaPagamentoCheckout = null;
    document.getElementById('checkout-texto-atual').innerText = 'Selecione o pagamento...';
    document.getElementById('checkout-icone-atual').innerHTML = '<i class="bi bi-wallet2"></i>';
    
    // Esconde troco
    document.getElementById('checkout-secao-troco').style.display = 'none';
    document.getElementById('checkout-recebido').value = '';
    document.getElementById('checkout-box-troco').style.display = 'none';

    // Abre modal
    const overlay = document.getElementById('checkout-overlay');
    overlay.style.display = 'flex';
    
    // Auto-foca
    setTimeout(() => {
        document.getElementById('checkout-codigo-manual')?.focus();
    }, 200);
}

/**
 * Remove item direto do checkout
 */
function removerItemCheckout(index) {
    if (confirm('Remover este item do carrinho?')) {
        carrinho.splice(index, 1);
        atualizarCarrinho();
        
        if (carrinho.length === 0) {
            fecharCheckout();
        } else {
            abrirCheckout();
        }
    }
}

/**
 * Toggle dropdown pagamento
 */
function toggleDropdownCheckout() {
    document.getElementById('checkout-dropdown-opcoes').classList.toggle('show');
}

/**
 * Seleciona forma de pagamento
 */
function selecionarPagamentoCheckout(id, nome, icone) {
    formaPagamentoCheckout = id;
    document.getElementById('checkout-texto-atual').innerText = nome;
    document.getElementById('checkout-icone-atual').innerHTML = `<i class="bi ${icone}"></i>`;
    document.getElementById('checkout-dropdown-opcoes').classList.remove('show');

    const secaoTroco = document.getElementById('checkout-secao-troco');
    if (id === 'dinheiro') {
        secaoTroco.style.display = 'flex';
        setTimeout(() => {
            document.getElementById('checkout-recebido')?.focus();
        }, 100);
    } else {
        secaoTroco.style.display = 'none';
        document.getElementById('checkout-recebido').value = '';
        document.getElementById('checkout-box-troco').style.display = 'none';
    }
}

/**
 * Recalcula total com desconto
 */
function recalcularTotalCheckout() {
    const valorBase = carrinho.reduce((acc, item) => acc + (item.preco * item.quantidade), 0);
    checkoutDesconto = parseFloat(document.getElementById('checkout-desconto').value) || 0;
    
    const novoTotal = Math.max(0, valorBase - checkoutDesconto);
    document.getElementById('checkout-total-valor').innerText = `R$ ${novoTotal.toFixed(2).replace('.', ',')}`;
    
    if (formaPagamentoCheckout === 'dinheiro') {
        calcularTrocoCheckout();
    }
}

/**
 * Calcula troco
 */
function calcularTrocoCheckout() {
    const textoTotal = document.getElementById('checkout-total-valor').innerText;
    const total = parseFloat(textoTotal.replace('R$ ', '').replace(',', '.')) || 0;
    const recebido = parseFloat(document.getElementById('checkout-recebido').value) || 0;
    const troco = recebido - total;
    
    const boxTroco = document.getElementById('checkout-box-troco');
    const txtTroco = document.getElementById('checkout-txt-troco');
    
    if (troco > 0) {
        txtTroco.innerText = `R$ ${troco.toFixed(2).replace('.', ',')}`;
        boxTroco.style.display = 'flex';
    } else {
        boxTroco.style.display = 'none';
    }
}

/**
 * Verifica código digitado
 */
function verificarCodigoNoCheckout(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        const input = document.getElementById('checkout-codigo-manual');
        const codigo = input.value.trim();
        
        if (codigo) {
            // Busca produto por SKU de variação
            for (const p of produtosData) {
                const v = p.variacoes?.find(vi => vi.sku_variacao?.toLowerCase() === codigo.toLowerCase());
                if (v) {
                    adicionarAoCarrinho(p.id, v.sku_variacao);
                    input.value = '';
                    return;
                }
            }
            alert('Produto não encontrado!');
            input.value = '';
        }
    }
}

/**
 * Abre menu para selecionar/cadastrar cliente dentro do checkout
 */
function abrirModalCliente() {
    // Se já tem cliente selecionado, pergunta se quer trocar
    if (clienteSelecionado) {
        if (!confirm(`Trocar cliente atual (${clienteSelecionado.nome})?`)) {
            return;
        }
        clienteSelecionado = null;
    }

    // Usa o prompt simples para buscar ou criar cliente
    const input = prompt('Digite nome ou telefone do cliente (ou "novo" para cadastrar):');
    
    if (!input) return;
    
    if (input.toLowerCase() === 'novo') {
        const nomeNovo = prompt('Nome do novo cliente:');
        if (!nomeNovo) return;
        
        const telNovo = prompt('Telefone (opcional):');
        
        // Cadastra via API
        fetch('http://localhost:3000/adicionar-cliente', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                nome: nomeNovo,
                telefone: telNovo || '',
                email: '',
                endereco: '',
                dataNascimento: '',
                vip: 0,
                totalComprado: 0,
                ultimaCompra: new Date().toISOString().split('T')[0],
                statusId: 1
            })
        })
        .then(res => res.json())
        .then(result => {
            if (result.sucesso) {
                clienteSelecionado = {
                    id: result.cliente.id,
                    nome: result.cliente.nome,
                    telefone: result.cliente.telefone
                };
                document.getElementById('checkout-cliente-nome').innerHTML = 
                    `<i class="bi bi-person-check" style="margin-right:6px;"></i>${clienteSelecionado.nome}`;
                mostrarNotificacao(`Cliente ${clienteSelecionado.nome} cadastrado!`, 'sucesso');
            }
        });
        return;
    }

    // Busca cliente existente
    const termo = input.toLowerCase();
    const clientes = clientesData.clientes || [];
    const achado = clientes.find(c => 
        c.nome?.toLowerCase().includes(termo) || 
        c.telefone?.includes(termo)
    );
    
    if (achado) {
        clienteSelecionado = {
            id: achado.id,
            nome: achado.nome,
            telefone: achado.telefone
        };
        document.getElementById('checkout-cliente-nome').innerHTML = 
            `<i class="bi bi-person-check" style="margin-right:6px;"></i>${clienteSelecionado.nome}`;
    } else {
        alert('Cliente não encontrado. Digite "novo" para cadastrar.');
    }
}

/**
 * Confirma venda direto do checkout
 */
function confirmarVendaCheckout() {
    if (!formaPagamentoCheckout) {
        alert('Selecione a forma de pagamento!');
        return;
    }

    const textoTotal = document.getElementById('checkout-total-valor').innerText;
    const total = parseFloat(textoTotal.replace('R$ ', '').replace(',', '.')) || 0;
    const recebido = parseFloat(document.getElementById('checkout-recebido').value) || 0;
    const troco = Math.max(0, recebido - total);

    const venda = {
        itens: carrinho,
        subtotal: carrinho.reduce((acc, item) => acc + (item.preco * item.quantidade), 0),
        desconto: checkoutDesconto,
        total: total,
        formaPagamento: formaPagamentoCheckout,
        clienteId: clienteSelecionado?.id || null,
        clienteNome: clienteSelecionado?.nome || 'Venda Avulsa',
        clienteTelefone: clienteSelecionado?.telefone || null,
        valorRecebido: recebido,
        troco: troco,
        data: new Date().toISOString()
    };

    // Envia para o servidor
    fetch('http://localhost:3000/finalizar-venda-pdv', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(venda)
    })
    .then(res => res.json())
    .then(result => {
        if (result.sucesso) {
            const nome = clienteSelecionado ? clienteSelecionado.nome : 'Avulsa';
            mostrarNotificacao(
                `Venda #${result.vendaId.slice(-6).toUpperCase()}\nR$ ${total.toFixed(2).replace('.', ',')}\n${nome}`,
                'sucesso'
            );
            
            // Limpa tudo
            carrinho = [];
            clienteSelecionado = null;
            atualizarCarrinho();
            atualizarInfoCliente();
            carregarProdutos();
            atualizarResumoDiario();
            
            fecharCheckout();
        } else {
            alert('Erro ao registrar venda!');
        }
    })
    .catch(err => {
        console.error(err);
        alert('Erro de conexão!');
    });
}

/**
 * Fecha o checkout
 */
function fecharCheckout() {
    document.getElementById('checkout-overlay').style.display = 'none';
    document.getElementById('checkout-dropdown-opcoes').classList.remove('show');
}

// Hotkeys globais
document.addEventListener('keydown', function(e) {
    const overlay = document.getElementById('checkout-overlay');
    
    if (overlay && overlay.style.display === 'flex') {
        if (e.key === 'Escape') {
            e.preventDefault();
            fecharCheckout();
        } else if (e.key === 'F5') {
            e.preventDefault();
            confirmarVendaCheckout();
        }
    }
});

// Vincula funções ao window
window.abrirCheckout = abrirCheckout;
window.fecharCheckout = fecharCheckout;
window.toggleDropdownCheckout = toggleDropdownCheckout;
window.selecionarPagamentoCheckout = selecionarPagamentoCheckout;
window.recalcularTotalCheckout = recalcularTotalCheckout;
window.calcularTrocoCheckout = calcularTrocoCheckout;
window.verificarCodigoNoCheckout = verificarCodigoNoCheckout;
window.confirmarVendaCheckout = confirmarVendaCheckout;
window.abrirModalCliente = abrirModalCliente;

// Vinculação global das novas funções criadas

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