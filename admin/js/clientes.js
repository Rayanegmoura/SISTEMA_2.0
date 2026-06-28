const API_URL = 'http://localhost:3000';
let todosClientes = []; // Armazena a lista bruta para os filtros funcionarem
let statusCliente = [];
let vipCliente = [];

// Função auxiliar para formatar valores monetários
function formatarValorMonetario(valor) {
    return 'R$ ' + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Função auxiliar para formatar data (YYYY-MM-DD para DD/MM/YYYY)
function formatarData(data) {
    if (!data) return '---';
    const [ano, mes, dia] = data.split('-');
    return `${dia}/${mes}/${ano}`;
}

// 1. CARREGAR E EXIBIR COM FILTROS
async function carregarClientes(filtroManual = 'Todos') {
    try {
        const response = await fetch(`${API_URL}/clientes`);
        const dados = await response.json();

        todosClientes = dados.clientes || [];
        statusCliente = dados.status || [];
        vipCliente = dados.vip || [];

        // =========================================================
        // REGRA DE NEGÓCIO: AUTOMAÇÃO DE CLIENTES INATIVOS (60 DIAS)
        // =========================================================
        const hoje = new Date();
        todosClientes.forEach(c => {
            if (c.ultimaCompra) {
                const dataCompra = new Date(c.ultimaCompra);
                const diferencaDias = Math.floor((hoje - dataCompra) / (1000 * 60 * 60 * 24));
                
                if (diferencaDias > 60 && c.statusId === 1) {
                    c.statusId = 2; 
                }
            }
        });
        // =========================================================

        // Atualizar métricas globais
        const totalClientes = todosClientes.length;
        const clientesAtivos = todosClientes.filter(c => c.statusId === 1).length;
        const receitaTotal = todosClientes.reduce((soma, c) => soma + (c.totalComprado || 0), 0);
        const ticketMedio = totalClientes > 0 ? receitaTotal / totalClientes : 0;

        document.getElementById('total-clientes').innerText = totalClientes;
        document.getElementById('clientes-ativos').innerText = clientesAtivos;
        document.getElementById('receita-total').innerText = formatarValorMonetario(receitaTotal);
        document.getElementById('ticket-medio').innerText = formatarValorMonetario(ticketMedio);

        // Aplicar Lógica de Filtro das Abas
        let listaExibicao = todosClientes;
        if (filtroManual === 'Ativos') {
            listaExibicao = todosClientes.filter(c => c.statusId === 1);
        } else if (filtroManual === 'Inativos') {
            listaExibicao = todosClientes.filter(c => c.statusId === 2);
        } else if (filtroManual === 'Bloqueados') {
            listaExibicao = todosClientes.filter(c => c.statusId === 3);
        }

        // Aplicar busca se houver texto no input
        const termoBusca = document.getElementById('searchInput').value.toLowerCase().trim();
        if (termoBusca) {
            listaExibicao = listaExibicao.filter(c =>
                c.nome.toLowerCase().includes(termoBusca) ||
                c.email.toLowerCase().includes(termoBusca) ||
                c.telefone.includes(termoBusca) ||
                c.endereco.toLowerCase().includes(termoBusca) ||
                c.cpf.includes(termoBusca)
            );
        }

        const tbody = document.getElementById('tabela-clientes');
        tbody.innerHTML = '';

        listaExibicao.forEach((c, index) => {
            const statusInfo = statusCliente.find(s => s.id === c.statusId) || { nome: 'Desconhecido' };
            const vipInfo = vipCliente.find(v => v.id === c.vip) || { nome: 'Não VIP' };

            const qtdCompras = c.quantidade_compras || 0;
            const pontosFidelidade = c.pontos || 0;

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>CLI-${String(index + 1).padStart(3, '0')}</strong></td>
                <td class="client-info">
                    <div>${c.nome}</div>
                    <div style="font-size:12px; color:var(--text-muted); margin-top: 2px;">CPF: ${c.cpf}</div>
                </td>
                <td class="contact-info">
                    <div><i class="bi bi-envelope"></i> ${c.email}</div>
                    <div><i class="bi bi-telephone"></i> ${c.telefone}</div>
                </td>
                <td><span class="badge-status status-${statusInfo.nome.toLowerCase()}">${statusInfo.nome}</span></td>
                <td style="text-align: center;"><strong>${qtdCompras}x</strong></td>
                <td style="font-weight: 700; color: var(--success);">${formatarValorMonetario(c.totalComprado || 0)}</td>
                <td style="color: #2563eb; font-weight: 600;">${pontosFidelidade} pts</td>
                <td>${formatarData(c.ultimaCompra)}</td>
                
                <!-- Nova coluna exclusiva para o Selo VIP (substituindo o endereço) -->
                <td style="text-align: center;">
                    <span class="badge-vip vip-${vipInfo.nome.toLowerCase().replace(' ', '-')}" style="font-size:12px; font-weight:bold; padding: 4px 8px; border-radius: 4px; display:inline-block;">
                        <i class="bi bi-gem"></i> ${vipInfo.nome}
                    </span>
                </td>

                <td>
                    <div style="display:flex; gap:8px;">
                        <button class="btn-action" onclick="prepararEdicao('${c.id}')" title="Editar">
                            <i class="bi bi-pencil-square" style="color: var(--info)"></i>
                        </button>
                        <button class="btn-action" onclick="excluirCliente('${c.id}')" title="Excluir">
                            <i class="bi bi-trash" style="color: #ef4444"></i>
                        </button>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (error) {
        console.error('Erro ao carregar:', error);
    }
}

// Lógica para as abas de filtro clicáveis
document.querySelectorAll('.filters .tab-btn').forEach(botao => {
    botao.onclick = function () {
        document.querySelector('.filters .tab-btn.active').classList.remove('active');
        this.classList.add('active');
        carregarClientes(this.innerText.trim());
    };
});

// Busca em tempo real
document.getElementById('searchInput').addEventListener('input', () => {
    const filtroAtual = document.querySelector('.filters .tab-btn.active').innerText.trim();
    carregarClientes(filtroAtual);
});

// 2. EXCLUIR CLIENTE
async function excluirCliente(id) {
    if (confirm('Deseja realmente excluir este cliente?')) {
        try {
            const response = await fetch(`${API_URL}/excluir-cliente/${id}`, { method: 'DELETE' });
            const result = await response.json();
            if (result.sucesso) {
                await carregarClientes();
            } else {
                alert('Erro ao excluir: ' + result.erro);
            }
        } catch (error) {
            console.error('Erro:', error);
        }
    }
}

// 3. PREPARAR EDIÇÃO (Com suporte aos novos campos sem perder os antigos)
function prepararEdicao(id) {
    const c = todosClientes.find(item => item.id === id);
    if (!c) {
        alert('Cliente não encontrado!');
        return;
    }

    // Preenche o formulário com os dados existentes
    document.getElementById('nome').value = c.nome || '';
    document.getElementById('cpf').value = c.cpf || '';
    document.getElementById('email').value = c.email || '';
    document.getElementById('telefone').value = c.telefone || '';
    document.getElementById('endereco').value = c.endereco || '';
    document.getElementById('dataNascimento').value = c.dataNascimento || '';
    document.getElementById('vip').value = c.vip || 0;
    document.getElementById('totalComprado').value = c.totalComprado || 0;
    document.getElementById('ultimaCompra').value = c.ultimaCompra || '';
    document.getElementById('statusId').value = c.statusId || 1;

    // Seta o campo de compras caso ele exista no form
    if (document.getElementById('quantidade_compras')) {
        document.getElementById('quantidade_compras').value = c.quantidade_compras || 0;
    }

    // Muda o título e abre o modal
    document.getElementById('modalTitle').innerText = "Editar Cliente";
    document.getElementById('modalCliente').style.display = 'flex';

    // Armazena o ID no form para o submit saber que é edição
    document.getElementById('formCliente').dataset.editId = id;
}

// Função para fechar o modal
function fecharModal() {
    document.getElementById('modalCliente').style.display = 'none';
    document.getElementById('formCliente').reset();
    delete document.getElementById('formCliente').dataset.editId;
    document.getElementById('modalTitle').innerText = "Novo Cliente";
}

// Função para abrir modal de novo cliente
function abrirModalNovoCliente() {
    fecharModal();
    document.getElementById('modalCliente').style.display = 'flex';
}

// 4. ENVIAR PARA O SERVER (CADASTRO OU EDIÇÃO)
document.getElementById('formCliente').onsubmit = async (e) => {
    e.preventDefault();
    const editId = e.target.dataset.editId;

    const dadosParaEnviar = {
        id: editId || uuidv4(), // Mantém o ID se for edição, gera um novo se for cadastro
        nome: document.getElementById('nome').value || '',
        cpf: document.getElementById('cpf').value || '',
        email: document.getElementById('email').value || '',
        telefone: document.getElementById('telefone').value || '',
        endereco: document.getElementById('endereco').value || '',
        dataNascimento: document.getElementById('dataNascimento').value || '',
        vip: parseInt(document.getElementById('vip').value) || 0,
        totalComprado: parseFloat(document.getElementById('totalComprado').value) || 0,
        quantidade_compras: document.getElementById('quantidade_compras') ? parseInt(document.getElementById('quantidade_compras').value) : undefined,
        ultimaCompra: document.getElementById('ultimaCompra').value || '',
        statusId: parseInt(document.getElementById('statusId').value) || 1
    };

    const rota = editId ? `/editar-cliente/${editId}` : `/adicionar-cliente`;
    const metodo = editId ? 'PUT' : 'POST';

    try {
        const response = await fetch(`${API_URL}${rota}`, {
            method: metodo,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(dadosParaEnviar)
        });

        const result = await response.json();

        if (result.sucesso) {
            fecharModal();
            await carregarClientes();
        } else {
            alert('Erro: ' + result.erro);
        }
    } catch (error) {
        console.error('Erro no fetch:', error);
    }
};

// Função auxiliar para gerar UUID (caso não tenha uuid no navegador)
function uuidv4() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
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

// Carregar status no modal ao carregar a página
window.onload = async () => {
    try {
        const response = await fetch(`${API_URL}/clientes`);
        const dados = await response.json();
        statusCliente = dados.status || [];
        vipCliente = dados.vip || [];

        const selectStatus = document.getElementById('statusId');
        selectStatus.innerHTML = '';
        statusCliente.forEach(s => {
            const option = document.createElement('option');
            option.value = s.id;
            option.textContent = s.nome;
            selectStatus.appendChild(option);
        });

        // Carregar vip
        const selectVip = document.getElementById('vip');
        selectVip.innerHTML = '';
        vipCliente.forEach(v => {
            const option = document.createElement('option');
            option.value = v.id;
            option.textContent = v.nome;
            selectVip.appendChild(option);
        });


    } catch (error) {
        console.error('Erro ao carregar status:', error);
    }
    carregarClientes();
}; 