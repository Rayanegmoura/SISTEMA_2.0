const API_URL = 'http://localhost:3000';

let movimentacoes = [];
let produtosGlobal = [];       // Para resolver nomes de produtos
let configPdvGlobal = {};       // Para resolver formas de pagamento do PDV
let configPedidosGlobal = {};   // Para resolver tipos de envio dos pedidos

// 1. Inicialização
document.addEventListener('DOMContentLoaded', () => {
    carregarDados();
});

// 2. Carregar Dados de todas as fontes necessárias
async function carregarDados() {
    try {
        // Busca tudo em paralelo para ter tudo disponível na hora de processar
        const [resVendasPdv, resPedidos, resProdutos, resConfigPdv, resConfigPedidos] = await Promise.all([
            fetch(`${API_URL}/vendas-pdv-lista`),
            fetch(`${API_URL}/pedidos-lista`),
            fetch(`${API_URL}/produtos`),
            fetch(`${API_URL}/config-pdv`),
            fetch(`${API_URL}/pedidos`)
        ]);

        const vendasPdv = await resVendasPdv.json();
        const pedidos = await resPedidos.json();
        const produtosData = await resProdutos.json();
        produtosGlobal = produtosData.produtos || [];

        const configPdv = await resConfigPdv.json();
        configPdvGlobal = configPdv.formaPagamento || [];

        const configPedidos = await resConfigPedidos.json();
        configPedidosGlobal = {
            formaPagamento: configPedidos.formaPagamento || [],
            tipo_envio: configPedidos.tipo_envio || []
        };

        // Processa os dados
        const entradasIniciais = processarEntradasIniciais(produtosGlobal);
        const saidasPdv = processarVendasPdv(vendasPdv);
        const saidasPedidos = processarPedidos(pedidos);

        // Junta tudo e ordena por data (mais recente primeiro)
        movimentacoes = [...entradasIniciais, ...saidasPdv, ...saidasPedidos].sort((a, b) => {
            return new Date(b.dataRaw) - new Date(a.dataRaw);
        });

        renderizarTabela();
        atualizarEstatisticas();

    } catch (err) {
        console.error("Erro ao carregar movimentações:", err);
    }
}

// 3. Função auxiliar para resolver o nome do produto e variação
function buscarNomeProduto(produtoId, skuVariacao) {
    const produto = produtosGlobal.find(p => p.id === produtoId);

    if (!produto) return { nome: "Produto não encontrado", variacao: "-" };

    let variacaoTexto = "-";
    if (skuVariacao && produto.variacoes) {
        const variacao = produto.variacoes.find(v => v.sku_variacao === skuVariacao);
        if (variacao) {
            variacaoTexto = `${variacao.cor} / ${variacao.tamanho}`;
        }
    }

    return {
        nome: produto.nome,
        variacao: variacaoTexto
    };
}

// 4. Função auxiliar para resolver nome da forma de pagamento
function resolverFormaPagamento(id, origem) {
    if (origem === 'PDV') {
        const forma = configPdvGlobal.find(f => f.id === id);
        return forma ? forma.nome : (id || 'N/I');
    } else {
        // Pedidos (E-commerce)
        const forma = configPedidosGlobal.formaPagamento.find(f => f.id === id);
        return forma ? forma.nome : (id || 'N/I');
    }
}

// 5. Função auxiliar para resolver nome do tipo de envio
function resolverTipoEnvio(id) {
    const envio = configPedidosGlobal.tipo_envio.find(e => e.id === id);
    return envio ? envio.nome : (id || 'N/I');
}

function processarEntradasIniciais(produtos) {
    const movs = [];
    
    produtos.forEach(produto => {
        const quantidadeTotal = produto.variacoes ? 
            produto.variacoes.reduce((acc, v) => acc + (Number(v.estoque) || 0), 0) : 0;
            
        if (quantidadeTotal <= 0) return;

        // Função para converter "DD/MM/YYYY" em objeto Date
        const formatarParaData = (stringData) => {
            if(!stringData) return new Date();
            const [dia, mes, ano] = stringData.split('/');
            return new Date(ano, mes - 1, dia);
        };

        // 1. ENTRADA INICIAL (CADASTRO)
        const dataCriacao = formatarParaData(produto.data_criacao);
        movs.push({
            codigo: `#CAD-${produto.id.slice(0, 6)}`,
            data: produto.data_criacao, 
            dataRaw: dataCriacao,
            produto: produto.nome,
            variacao: "Carga Inicial",
            tipo: 'entrada',
            subtipo: 'estoque_inicial',
            quantidade: quantidadeTotal,
            origem: 'Sistema / Cadastro',
            usuario: 'Admin',
            observacao: 'Cadastro inicial do produto'
        });

        // 2. REPOSIÇÃO (Se a última atualização for após o cadastro)
        if (produto.ultima_atualizacao && produto.ultima_atualizacao !== produto.data_criacao) {
            const dataRep = formatarParaData(produto.ultima_atualizacao);
            movs.push({
                codigo: `#REP-${produto.id.slice(0, 6)}`, // Código de Reposição
                data: produto.ultima_atualizacao,
                dataRaw: dataRep,
                produto: produto.nome,
                variacao: "Estoque Renovado",
                tipo: 'entrada',
                subtipo: 'reposicao', // Mudamos o subtipo aqui
                quantidade: quantidadeTotal,
                origem: 'Abastecimento',
                usuario: 'Admin',
                observacao: 'Reposição de estoque efetuada'
            });
        }
    });
    return movs;
}

// 6. Processar Vendas do PDV (Saídas)
function processarVendasPdv(vendas) {
    return vendas.flatMap(venda => {
        return venda.itens.map(item => {
            const nomeProduto = item.nome || "Produto Desconhecido";
            const variacaoProduto = item.variacaoInfo || "-";

            // Resolve o nome do pagamento (ex: dinheiro -> Dinheiro)
            const nomePagamento = resolverFormaPagamento(venda.formaPagamento, 'PDV');

            return {
                codigo: `#PDV-${venda.id.slice(0, 6)}`,
                data: new Date(venda.data).toLocaleString('pt-BR'),
                dataRaw: venda.data, // Para ordenação
                produto: nomeProduto,
                variacao: variacaoProduto,
                tipo: 'saida',
                quantidade: item.quantidade,
                origem: 'Loja Física / PDV',
                usuario: 'PDV',
                observacao: `Pagamento: ${nomePagamento}`
            };
        });
    });
}

// 7. Processar Pedidos (Saídas e Entradas por Cancelamento)
function processarPedidos(pedidos) {
    return pedidos.flatMap(pedido => {
        // Verifica o status do pagamento para definir o tipo de movimentação

        // SE FOR PAGO = SAÍDA
        if (pedido.statusPagamento === 'Pago') {
            return pedido.itens.map(item => {
                const infoProduto = buscarNomeProduto(item.produtoId, item.skuVariacao);
                const partesData = pedido.data ? pedido.data.split('-') : [];
                const dataFormatada = partesData.length === 3
                    ? `${partesData[2]}/${partesData[1]}/${partesData[0]}`
                    : pedido.data;
                const nomePagamento = resolverFormaPagamento(pedido.formaPagamento, 'PEDIDO');
                const nomeEnvio = resolverTipoEnvio(pedido.tipoEnvio);

                return {
                    codigo: `#PED-${pedido.id.slice(0, 6)}`,
                    data: dataFormatada,
                    dataRaw: pedido.data,
                    produto: infoProduto.nome,
                    variacao: item.skuVariacao || infoProduto.variacao,
                    tipo: 'saida',
                    quantidade: item.quantidade,
                    origem: 'E-commerce / Pedido',
                    usuario: 'Online',
                    observacao: `${nomePagamento} - ${nomeEnvio}`
                };
            });
        }

        // SE FOR CANCELADO = ENTRADA (Devolução)
else if (pedido.statusPagamento === 'Cancelado') {
    return pedido.itens.map(item => {
        // 1. Busca os dados reais do produto e variação usando o ID e o SKU
        const infoProduto = buscarNomeProduto(item.produtoId, item.skuVariacao);
        
        const partesData = pedido.data ? pedido.data.split('-') : [];
        const dataFormatada = partesData.length === 3
            ? `${partesData[2]}/${partesData[1]}/${partesData[0]}`
            : pedido.data;

        return {
            codigo: `#PED-${pedido.id.slice(0, 6)}`,
            data: dataFormatada,
            dataRaw: pedido.data,
            produto: infoProduto.nome, 
            variacao: (infoProduto.variacao === '-' || !infoProduto.variacao) ? 'Tamanho Único' : infoProduto.variacao,
            tipo: 'entrada',
            subtipo: 'devolucao',
            quantidade: item.quantidade,
            origem: 'E-commerce / Pedido',
            usuario: 'Online',
            observacao: `CANCELAMENTO - ${resolverFormaPagamento(pedido.formaPagamento, 'PEDIDO')}`
        };
    });
}

        // Pendente = Não aparece (nem tirou, nem devolveu)
        return [];
    });
}

// 8. Renderizar na Tabela HTML
function renderizarTabela(filtroTipo = 'todas') {
    const tbody = document.getElementById('tabela-movimentacoes');
    if (!tbody) return;

    tbody.innerHTML = '';

    const movsFiltradas = filtroTipo === 'todas'
        ? movimentacoes
        : movimentacoes.filter(m => m.tipo === filtroTipo);

    if (movsFiltradas.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" style="text-align: center; padding: 30px; color: #94a3b8;">
                    Nenhuma movimentação encontrada.
                </td>
            </tr>
        `;
        return;
    }

    movsFiltradas.forEach(mov => {
        const tr = document.createElement('tr');

        // Usa as classes do CSS do usuário

        const badgeClasse = mov.subtipo === 'devolucao' ? 'type-devolucao' : (mov.tipo === 'entrada' ? 'type-entrada' : 'type-saida');
        const iconTipo = mov.subtipo === 'devolucao' ? 'bi-arrow-counterclockwise' : (mov.tipo === 'entrada' ? 'bi-arrow-up' : 'bi-arrow-down');
        const qtdClasse = mov.subtipo === 'devolucao' ? 'qty-devolucao' : (mov.tipo === 'entrada' ? 'qty-plus' : 'qty-minus');

        tr.innerHTML = `
            <td><strong>${mov.codigo}</strong></td>
            <td class="date-cell">${mov.data}</td>
            <td>
                <div class="product-name">${mov.produto}</div>
                <small style="color: var(--text-sub)">${mov.variacao}</small>
            </td>
          <td>
    <span class="type-badge ${badgeClasse}">
        <i class="bi ${iconTipo}"></i>
        ${mov.subtipo === 'devolucao' ? 'Devolução' : (mov.tipo === 'entrada' ? 'Entrada' : 'Saída')}
    </span>
</td>
            <td>
                <span class="${qtdClasse}">${mov.tipo === 'entrada' ? '+' : '-'}${mov.quantidade}</span>
            </td>
            <td class="origin-cell">${mov.origem}</td>
            <td>${mov.usuario}</td>
            <td class="obs-cell" title="${mov.observacao}">${mov.observacao}</td>
        `;
        tbody.appendChild(tr);
    });
}

// 9. Atualizar Cards de Estatísticas
function atualizarEstatisticas() {
    const total = movimentacoes.length;
    const saidas = movimentacoes.filter(m => m.tipo === 'saida').length;
    const entradas = movimentacoes.filter(m => m.tipo === 'entrada' && m.subtipo !== 'devolucao').length;
    const devolucoes = movimentacoes.filter(m => m.subtipo === 'devolucao').length;

    const cards = document.querySelectorAll('.stat-card');
    if (cards.length > 0) cards[0].querySelector('strong').innerText = total;
    if (cards.length > 1) cards[1].querySelector('strong').innerText = entradas;
    if (cards.length > 2) cards[2].querySelector('strong').innerText = saidas;
    if (cards.length > 3) cards[3].querySelector('strong').innerText = devolucoes;
}

// 10. Lógica das Abas (Filtros)
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', function () {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        this.classList.add('active');

        const texto = this.innerText.toLowerCase();

        if (texto.includes('todas')) renderizarTabela('todas');
        else if (texto.includes('entradas')) renderizarTabela('entrada');
        else if (texto.includes('saídas')) renderizarTabela('saida');
        else renderizarTabela('todas');
    });
});

// 11. Lógica de Busca (também atualizada para usar as classes)
document.querySelector('.search-box input').addEventListener('input', function (e) {
    const termo = e.target.value.toLowerCase();

    const filtradas = movimentacoes.filter(m => {
        return m.produto.toLowerCase().includes(termo) ||
            m.codigo.toLowerCase().includes(termo) ||
            m.origem.toLowerCase().includes(termo);
    });

    const tbody = document.getElementById('tabela-movimentacoes');
    tbody.innerHTML = '';

    filtradas.forEach(mov => {
        const tr = document.createElement('tr');

        const badgeClasse = mov.tipo === 'entrada' ? 'type-entrada' : 'type-saida';
        const iconTipo = mov.tipo === 'entrada' ? 'bi-arrow-up' : 'bi-arrow-down';
        const qtdClasse = mov.tipo === 'entrada' ? 'qty-plus' : 'qty-minus';

        tr.innerHTML = `
            <td><strong>${mov.codigo}</strong></td>
            <td class="date-cell">${mov.data}</td>
            <td>
                <div class="product-name">${mov.produto}</div>
                <small style="color: var(--text-sub)">${mov.variacao}</small>
            </td>
            <td>
                <span class="type-badge ${badgeClasse}">
                    <i class="bi ${iconTipo}"></i>
                    ${mov.tipo === 'entrada' ? 'Entrada' : 'Saída'}
                </span>
            </td>
            <td>
                <span class="${qtdClasse}">${mov.tipo === 'entrada' ? '+' : '-'}${mov.quantidade}</span>
            </td>
            <td class="origin-cell">${mov.origem}</td>
            <td>${mov.usuario}</td>
            <td class="obs-cell" title="${mov.observacao}">${mov.observacao}</td>
        `;
        tbody.appendChild(tr);
    });
});