const API_URL = 'http://localhost:3000';
let editandoPedidoId = null;
let pedidoAbertoId = null;
let pedidos = [];
let clientes = [];
let produtos = [];
let statusMap = {};
let envioMap = {};
let freteMap = {};
let pagamentosLista = [];
let itensPedido = [];
let statusPagamentoMap = {};
let statusPagamentoLista = [];


// 1. CARREGAR DADOS INICIAIS
async function carregarDados() {
    try {
        const [pedidosRes, clientesRes, produtosRes] = await Promise.all([
            fetch(`${API_URL}/pedidos`),
            fetch(`${API_URL}/clientes`),
            fetch(`${API_URL}/produtos`)
        ]);

        const pedidosData = await pedidosRes.json();
        pedidos = pedidosData.pedidos || [];
        statusPagamentoLista = pedidosData.status_pagamento || [];
        statusPagamentoMap = Object.fromEntries(statusPagamentoLista.map(s => [s.id, s.nome]));

        // Mapeamentos fundamentais do JSON
        statusMap = Object.fromEntries((pedidosData.status_pedido || []).map(s => [s.id, s.nome]));
        envioMap = Object.fromEntries((pedidosData.tipo_envio || []).map(e => [e.id, e.nome]));
        freteMap = Object.fromEntries((pedidosData.tipo_envio || []).map(e => [e.id, e.valor || 0]));
        pagamentosLista = pedidosData.formaPagamento || [];

        const clientesData = await clientesRes.json();
        clientes = clientesData.clientes || [];

        const produtosData = await produtosRes.json();
        produtos = produtosData.produtos || [];

        console.log("Dados Carregados:", { pedidos, clientes, produtos, pagamentosLista });
    } catch (error) {
        console.error('Erro ao carregar dados:', error);
    }
}

function atualizarEstatisticas() {
    // 1. Total de Pedidos (Todos no array)
    const totalPedidos = pedidos.length;

    // 2. Pendentes (Filtra exatamente pelo ID 'pendente' do seu JSON)
    const pendentes = pedidos.filter(p => p.status === 'pendente').length;

    // 3. Aguardando Envio (Ajuste o termo 'aguardando' conforme o ID exato no seu pedidos.json)
    const aguardandoEnvio = pedidos.filter(p => p.status === 'aguardando' || p.status === 'transito').length;

    // 4. Faturamento Total (Soma de todos os totais)
    const faturamento = pedidos.reduce((sum, p) => sum + (parseFloat(p.total) || 0), 0);

    // Injeção nos elementos HTML (Certifique-se que os IDs batem com seu HTML)
    if (document.getElementById('stat-total'))
        document.getElementById('stat-total').textContent = totalPedidos;

    if (document.getElementById('stat-pending'))
        document.getElementById('stat-pending').textContent = pendentes;

    if (document.getElementById('stat-transit'))
        document.getElementById('stat-transit').textContent = aguardandoEnvio;

    if (document.getElementById('stat-revenue'))
        document.getElementById('stat-revenue').textContent = `R$ ${faturamento.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`;
}

function renderizarPedidos() {
    const tbody = document.getElementById('lista-pedidos');
    if (!tbody) return;

    tbody.innerHTML = '';
    const pedidosOrdenados = [...pedidos].reverse();

    pedidosOrdenados.forEach(pedido => {
        const cliente = clientes.find(c => String(c.id) === String(pedido.clienteId));

        let dataExibicao = '---';
        if (pedido.data) {
            const partes = pedido.data.split('-');
            dataExibicao = `${partes[2]}/${partes[1]}/${partes[0]}`;
        }

        // Mapeamentos
        const statusNome = statusMap[pedido.status] || 'Pendente';
        const envioNome = envioMap[pedido.tipoEnvio] || 'Não definido';

        // BUSCA O NOME DA FORMA DE PAGAMENTO (Ex: "pix" -> "Pix")
        const idForma = pedido.formaPagamento || pedido.forma_pagamento;
        const formaPagObj = pagamentosLista.find(p => String(p.id) === String(idForma));
        const formaPagNome = formaPagObj ? formaPagObj.nome : (pedido.formaPagamento || '---');

        // BUSCA O NOME DO STATUS (Ex: "Pago", "Pendente")
        const statusPagNome = statusPagamentoMap[pedido.statusPagamento] || pedido.statusPagamento || 'Pendente';

        const tr = document.createElement('tr');
        tr.setAttribute('data-pagamento', pedido.statusPagamento);

        tr.innerHTML = `
            <td><strong>#${pedido.id ? pedido.id.slice(0, 8) : '---'}</strong></td>
            <td>${cliente ? cliente.nome : 'Cliente não encontrado'}</td>
            <td>${dataExibicao}</td>
            <td><span class="badge" style="background:#f1f5f9; color: #475569">${envioNome}</span></td>
            <td style="font-weight: 700;">R$ ${parseFloat(pedido.total || 0).toFixed(2).replace('.', ',')}</td>
            
            <td style="font-weight: 500; color: #1e293b;">
                ${formaPagNome}
            </td>

            <td>
                <span class="badge-pagamento pag-${String(pedido.statusPagamento).toLowerCase()}">
                    ${statusPagNome}
                </span>
            </td>

            <td><span class="badge status-${pedido.status}">${statusNome}</span></td>
            
            <td>
                <button class="btn-new" style="background:#fff; color:var(--text-main); border:1px solid var(--border); padding:5px 10px; font-size:12px" onclick="verDetalhes('${pedido.id}')">
                    <i class="bi bi-eye"></i> Detalhes
                </button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

function popularSelects() {
    const selectCliente = document.getElementById('modal_cliente');
    const selectEnvio = document.getElementById('modal_envio');
    const selectPagamento = document.getElementById('modal_pagamento');
    const selectStatusPag = document.getElementById('modal_status_pagamento'); // Seleciona o campo de status

    if (selectCliente) {
        selectCliente.innerHTML = '<option value="">Selecione um cliente...</option>';
        clientes.forEach(c => {
            selectCliente.innerHTML += `<option value="${c.id}">${c.nome} - ${c.cpf}</option>`;
        });
    }

    if (selectEnvio) {
        selectEnvio.innerHTML = '';
        Object.keys(envioMap).forEach(id => {
            selectEnvio.innerHTML += `<option value="${id}">${envioMap[id]}</option>`;
        });
    }

    if (selectPagamento) {
        selectPagamento.innerHTML = '';
        pagamentosLista.forEach(p => {
            selectPagamento.innerHTML += `<option value="${p.id}">${p.nome}</option>`;
        });
    }

    // NOVA LÓGICA: Preenche o Status do Pagamento vindo do JSON
    if (selectStatusPag) {
        selectStatusPag.innerHTML = '';
        statusPagamentoLista.forEach(s => {
            selectStatusPag.innerHTML += `<option value="${s.id}">${s.nome}</option>`;
        });
    }
}

// 3. LOGICA FINANCEIRA
function atualizarFrete() {
    const tipoEnvio = document.getElementById('modal_envio').value;
    const freteSugerido = freteMap[tipoEnvio] || 0;
    document.getElementById('modal_frete').value = freteSugerido.toFixed(2);
    calcularTotal();
}

function calcularTotal() {
    const subtotal = itensPedido.reduce((sum, item) => sum + (item.precoUnitario * item.quantidade), 0);
    const frete = parseFloat(document.getElementById('modal_frete').value) || 0;
    const desconto = parseFloat(document.getElementById('modal_desconto').value) || 0;
    const total = subtotal + frete - desconto;

    // Atualiza o Subtotal no resumo visual (se você tiver esse ID lá)
    const displaySubtotal = document.getElementById('display_subtotal');
    if (displaySubtotal) displaySubtotal.textContent = `R$ ${subtotal.toFixed(2).replace('.', ',')}`;

    const displayFrete = document.getElementById('display_frete');
    if (displayFrete) displayFrete.textContent = `R$ ${frete.toFixed(2).replace('.', ',')}`;

    document.getElementById('modal_total').textContent = `R$ ${total.toFixed(2).replace('.', ',')}`;

    return { subtotal, total };
}

// 4. ADICIONAR ITEM
function adicionarItem() {
    const inputProd = document.getElementById('modal_produto');
    const inputQtd = document.getElementById('modal_quantidade');
    const valorBusca = inputProd.value;
    const quantidade = parseInt(inputQtd.value) || 1;

    // Encontrar o produto no datalist
    const options = document.querySelectorAll('#produtos-datalist option');
    let produtoEncontrado = null;

    options.forEach(opt => {
        if (opt.value === valorBusca) {
            produtoEncontrado = {
                produtoId: opt.dataset.produtoId,
                sku_variacao: opt.dataset.skuVariacao || '',
                precoUnitario: parseFloat(opt.dataset.preco) || 0
            };
        }
    });

    if (!produtoEncontrado) {
        alert("Produto não encontrado na lista!");
        return;
    }

    const existente = itensPedido.find(i => i.produtoId === produtoEncontrado.produtoId && i.skuVariacao === produtoEncontrado.skuVariacao);

    if (existente) {
        existente.quantidade += quantidade;
    } else {
        itensPedido.push({ ...produtoEncontrado, quantidade });
    }

    inputProd.value = '';
    inputQtd.value = 1;
    renderizarItensPedido();
    calcularTotal();
}

function renderizarItensPedido() {
    const listaItens = document.getElementById('lista-itens');
    const resumoItens = document.getElementById('resumo-itens');

    listaItens.innerHTML = '';
    resumoItens.innerHTML = '';

    itensPedido.forEach((item, index) => {
        const pInfo = produtos.find(p => p.id === item.produtoId);
        const nome = pInfo ? pInfo.nome : "Produto";
        const totalLinha = (item.precoUnitario * item.quantidade).toFixed(2).replace('.', ',');

        listaItens.innerHTML += `
            <div class="item-linha" style="display:flex; justify-content:space-between; align-items:center; padding:10px; border-bottom:1px solid #eee">
                <span style="font-size:13px"><strong>${item.quantidade}x</strong> ${nome}</span>
                <button type="button" onclick="removerItem(${index})" style="color:red; background:none; border:none; cursor:pointer; font-size:18px">&times;</button>
            </div>`;

        resumoItens.innerHTML += `
            <div class="summary-row" style="display:flex; justify-content:space-between; margin-bottom:8px; font-size:12px">
                <span style="color:#94a3b8">${item.quantidade}x ${nome}</span>
                <span>R$ ${totalLinha}</span>
            </div>`;
    });
}

function removerItem(index) {
    itensPedido.splice(index, 1);
    renderizarItensPedido();
    calcularTotal();
}

// 5. INICIALIZAÇÃO E MODAL
function openModal() {
    const modal = document.getElementById('modalPedido');
    if (modal) modal.style.display = 'flex';

    itensPedido = []; // Limpa o carrinho
    renderizarItensPedido(); // Limpa a tela

    // ESSENCIAL: Chama as funções que preenchem os dados do JSON
    popularSelects();
    popularDatalistProdutos(); // <--- Esta linha faz os produtos aparecerem

    // Define data de hoje por padrão
    document.getElementById('modal_data').value = new Date().toISOString().split('T')[0];
}

function closeModal() {
    document.getElementById('modalPedido').style.display = 'none';
    document.getElementById('formPedido').reset();
}

async function salvar() {
    // 1. Obtém os valores financeiros calculados
    const { subtotal, total } = calcularTotal();

    // 2. Captura o ID do cliente
    const clienteId = document.getElementById('modal_cliente').value;

    // 3. Validação básica de segurança
    if (!clienteId || itensPedido.length === 0) {
        alert("Erro: Selecione um cliente e adicione pelo menos um produto.");
        return;
    }

    const statusPagamento = document.getElementById('modal_status_pagamento') ? document.getElementById('modal_status_pagamento').value : "Pendente";

    // Criamos uma variável para definir o status da logística baseado no pagamento
    let statusLogistica = "pendente";
    if (statusPagamento === "Pago") {
        statusLogistica = "confirmado";
    } else if (statusPagamento === "Cancelado") {
        statusLogistica = "cancelado";
    }

    const pedido = {
        clienteId: clienteId,
        endereco: document.getElementById('modal_endereco').value,
        origem: document.getElementById('modal_origem') ? document.getElementById('modal_origem').value : "Direto",
        data: document.getElementById('modal_data').value,
        vendedor: "ER Fashion - Matriz",
        itens: [...itensPedido],
        subtotal: subtotal,
        frete: parseFloat(document.getElementById('modal_frete').value) || 0,
        cupom: document.getElementById('modal_cupom') ? document.getElementById('modal_cupom').value : "",
        desconto: parseFloat(document.getElementById('modal_desconto').value) || 0,
        total: total,
        tipoEnvio: document.getElementById('modal_envio').value,
        formaPagamento: document.getElementById('modal_pagamento').value,
        statusPagamento: statusPagamento,
        status: statusLogistica
    };

    console.log("Tentando salvar pedido:", pedido); // Para você ver no F12 se algo falta

    try {
        const res = await fetch(`${API_URL}/pedidos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(pedido)
        });

        const result = await res.json();

        if (res.ok && result.sucesso) {
            alert("Venda finalizada com sucesso!");
            closeModal();

            // Atualiza a tela sem precisar de F5
            await carregarDados();
            renderizarPedidos();
            atualizarEstatisticas();
        } else {
            alert("Erro ao salvar: " + (result.erro || "Resposta inválida do servidor"));
        }
    } catch (err) {
        console.error("Erro na requisição POST:", err);
        alert("Erro crítico: Não foi possível conectar ao servidor.");
    }
}

function popularDatalistProdutos() {
    const datalist = document.getElementById('produtos-datalist');
    if (!datalist) return;

    datalist.innerHTML = ''; // Limpa antes de preencher

    produtos.forEach(p => {
        if (p.variacoes && p.variacoes.length > 0) {
            // Se tiver variações (Ex: Camisa P, Camisa M)
            p.variacoes.forEach(v => {
                const option = document.createElement('option');
                // O valor que aparece na busca
                option.value = `${p.nome} - ${v.cor}/${v.tamanho} (SKU: ${v.sku_variacao})`;

                // Atributos ocultos para o JS usar depois
                option.dataset.produtoId = p.id;
                option.dataset.skuVariacao = v.sku_variacao;
                option.dataset.preco = p.preco;
                datalist.appendChild(option);
            });
        } else {
            // Produto simples
            const option = document.createElement('option');
            option.value = `${p.nome} - ${p.sku || ''}`;
            option.dataset.produtoId = p.id;
            option.dataset.preco = p.preco;
            datalist.appendChild(option);
        }
    });
    console.log("Datalist de produtos populada!");
}

function autoPreencherEndereco() {
    const clienteIdSelecionado = document.getElementById('modal_cliente').value;

    // Procura o objeto do cliente dentro da sua lista global de clientes
    const clienteEncontrado = clientes.find(c => String(c.id) === String(clienteIdSelecionado));

    const campoEndereco = document.getElementById('modal_endereco');

    if (clienteEncontrado && clienteEncontrado.endereco) {
        // Preenche com o endereço vindo do JSON de clientes
        campoEndereco.value = clienteEncontrado.endereco;

        // Opcional: Se houver campos de bairro/cidade no seu JSON, você pode concatenar
        // ex: `${clienteEncontrado.rua}, ${clienteEncontrado.bairro}`
    } else {
        // Se o cliente não tiver endereço cadastrado ou for "Selecione", limpa o campo
        campoEndereco.value = '';
        campoEndereco.placeholder = "Endereço não encontrado no cadastro. Digite manualmente...";
    }
}

/**
 * Abre o modal de detalhes preenchendo todos os dados dinamicamente
 */
function verDetalhes(id) {
    const pedido = pedidos.find(p => p.id === id);
    if (!pedido) return;

    pedidoAbertoId = id; // Variável global para saber qual pedido estamos editando

    const cliente = clientes.find(c => String(c.id) === String(pedido.clienteId));

    // Cabeçalho e Dados Básicos
    document.getElementById('detalhe_id').textContent = `Pedido #${pedido.id.slice(0, 8)}`;
    const partesData = pedido.data.split('-');
    document.getElementById('detalhe_data').textContent = `Realizado em ${partesData[2]}/${partesData[1]}/${partesData[0]}`;

    document.getElementById('detalhe_cliente_nome').textContent = cliente ? cliente.nome : 'Cliente não encontrado';
    document.getElementById('detalhe_endereco').textContent = pedido.endereco || (cliente ? cliente.endereco : 'Não informado');
    document.getElementById('detalhe_envio_tag').textContent = envioMap[pedido.tipoEnvio] || pedido.tipoEnvio;
    document.getElementById('detalhe_origem_tag').textContent = (pedido.origem || 'Direto').toUpperCase();

    // Itens do Pedido
    const containerItens = document.getElementById('detalhe_lista_itens');
    containerItens.innerHTML = '';
    pedido.itens.forEach(item => {
        const prod = produtos.find(p => p.id === item.produtoId);
        const nomeProd = prod ? prod.nome : "Produto";
        containerItens.innerHTML += `
            <div class="item-linha" style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid #eee">
                <span>${item.quantidade}x ${nomeProd}</span>
                <strong>R$ ${(item.precoUnitario * item.quantidade).toFixed(2).replace('.', ',')}</strong>
            </div>`;
    });

    // Financeiro
    document.getElementById('detalhe_subtotal').textContent = `R$ ${parseFloat(pedido.subtotal || 0).toFixed(2).replace('.', ',')}`;
    document.getElementById('detalhe_frete').textContent = `R$ ${parseFloat(pedido.frete || 0).toFixed(2).replace('.', ',')}`;
    document.getElementById('detalhe_desconto').textContent = `- R$ ${parseFloat(pedido.desconto || 0).toFixed(2).replace('.', ',')}`;
    document.getElementById('detalhe_total').textContent = `R$ ${parseFloat(pedido.total || 0).toFixed(2).replace('.', ',')}`;

    // Popula os Selects de Status dentro do Modal de Detalhes
    popularStatusNoDetalhe(pedido);

    document.getElementById('modalDetalhes').style.display = 'flex';
}

function fecharModalDetalhes() {
    document.getElementById('modalDetalhes').style.display = 'none';
}

/**
 * Preenche os selects de status no modal de detalhes usando as listas do seu JSON
 */
function popularStatusNoDetalhe(pedido) {
    const selPag = document.getElementById('detalhe_status_pagamento');
    const selPed = document.getElementById('detalhe_status_pedido');

    console.log("Status pagamento do pedido:", pedido.statusPagamento);
    console.log("Lista de status disponível:", statusPagamentoLista);

    if (selPag) {
        selPag.innerHTML = statusPagamentoLista.map(s => {
            const selected = s.id === pedido.statusPagamento ? 'selected' : '';
            return `<option value="${s.id}" ${selected}>${s.nome}</option>`;
        }).join('');
    }

    if (selPed) {
        const listaStatus = Object.entries(statusMap).map(([id, nome]) => ({ id, nome }));
        selPed.innerHTML = listaStatus.map(s =>
            `<option value="${s.id}" ${s.id === pedido.status ? 'selected' : ''}>${s.nome}</option>`
        ).join('');
    }
}

async function atualizarStatusPedido() {
    if (!pedidoAbertoId) {
        alert("Erro: ID do pedido não identificado.");
        return;
    }

    const statusPag = document.getElementById('detalhe_status_pagamento').value;
    const statusLog = document.getElementById('detalhe_status_pedido').value;

    try {
        // Mudamos a URL e o método para garantir a conexão
        const res = await fetch(`${API_URL}/pedidos/atualizar-status/${pedidoAbertoId}`, {
            method: 'POST', // Usando POST para evitar erros de PATCH em alguns navegadores
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                statusPagamento: statusPag,
                status: statusLog
            })
        });

        const result = await res.json();

        if (res.ok && result.sucesso) {
            alert("✅ Status atualizado!");
            fecharModalDetalhes();

            // Recarrega tudo
            await carregarDados();
            renderizarPedidos();
            atualizarEstatisticas();
        } else {
            alert("❌ Erro: " + (result.erro || "Falha ao salvar"));
        }
    } catch (err) {
        console.error("Erro de conexão:", err);
        alert("Erro de conexão: Verifique se o servidor Node está ligado!");
    }
}

function filter() {
    const termoBusca = document.getElementById('search').value.toLowerCase();
    const abaAtivaElemento = document.querySelector('.tab.active');
    const abaAtiva = abaAtivaElemento ? abaAtivaElemento.textContent.trim() : 'Todos';

    const tbody = document.getElementById('lista-pedidos');
    const linhas = tbody.getElementsByTagName('tr');

    for (let i = 0; i < linhas.length; i++) {
        const linha = linhas[i];
        const textoLinha = linha.innerText.toLowerCase();
        const statusPagamentoLinha = linha.getAttribute('data-pagamento'); // Lê o atributo que colocamos na renderização

        const bateComBusca = textoLinha.includes(termoBusca);

        let bateComAba = true;
        // Ajuste os IDs abaixo ('Pago', 'Pendente') conforme os IDs que vêm no seu JSON
        if (abaAtiva === 'Pagos') {
            bateComAba = (statusPagamentoLinha === 'Pago' || statusPagamentoLinha === 'pago');
        } else if (abaAtiva === 'Aguardando') {
            bateComAba = (statusPagamentoLinha === 'Pendente' || statusPagamentoLinha === 'pendente');
        } else if (abaAtiva === 'Cancelados') {
            bateComAba = (statusPagamentoLinha === 'Cancelado' || statusPagamentoLinha === 'cancelado');
        }

        linha.style.display = (bateComBusca && bateComAba) ? "" : "none";
    }
}

// Inicializar página
window.onload = async () => {
    await carregarDados();
    renderizarPedidos();
    atualizarEstatisticas();

    // Configura o comportamento das abas
    document.querySelectorAll('.tabs .tab').forEach(tab => {
        tab.addEventListener('click', function () {
            // Remove 'active' de todas e adiciona na clicada
            document.querySelectorAll('.tabs .tab').forEach(t => t.classList.remove('active'));
            this.classList.add('active');

            // Executa o filtro
            filter();
        });
    });
}; 