class FuncionariosManager {
    constructor() {
        this.funcionarios = []; this.departamentos = []; this.cargos = []; this.statusList = [];
        this.filteredFuncionarios = []; this.currentEditId = null; this.init();
    }

    async init() {
        this.loading(true);
        await Promise.all([this.carregarFuncionarios(), this.carregarEstatisticas()]);
        this.loading(false); this.renderizarTabela(); this.setupEventListeners(); this.popularSelects();
    }

    async carregarFuncionarios() {
        try {
            const response = await fetch('/funcionarios');
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const dados = await response.json();
            this.funcionarios = dados.funcionarios || [];
            this.departamentos = dados.departamentos || [];
            this.cargos = dados.cargos || [];
            this.statusList = dados.status_funcionario || [];
            this.filteredFuncionarios = [...this.funcionarios];
        } catch (error) {
            console.error('Erro ao carregar:', error);
            this.mostrarErro(`Erro: ${error.message}`);
        }
    }

    async carregarEstatisticas() {
        try {
            const response = await fetch('/stats-funcionarios');
            const stats = await response.json();
            document.getElementById('totalFuncionarios').textContent = stats.totalFuncionarios;
            document.getElementById('ativos').textContent = stats.ativos;
            document.getElementById('performanceMedia').textContent = stats.performanceMedia;
            document.getElementById('comissoesTotais').textContent = stats.comissoesTotais;
        } catch (error) {
            console.error('Erro stats:', error);
        }
    }

    setupEventListeners() {
        document.getElementById('searchInput').addEventListener('input', (e) => this.filtrarFuncionarios(e.target.value));
        document.getElementById('btnNovoFuncionario').addEventListener('click', () => this.abrirModal(null));
        document.getElementById('btnCancelar').addEventListener('click', () => this.fecharModal());
        document.getElementById('formFuncionario').addEventListener('submit', (e) => { e.preventDefault(); this.salvarFuncionario(); });
    }

    popularSelects() {
        document.getElementById('cargo').innerHTML = '<option value="">Selecione...</option>' +
            this.cargos.map(c => `<option value="${c.id}">${c.nome}</option>`).join('');
        document.getElementById('departamento').innerHTML = '<option value="">Selecione...</option>' +
            this.departamentos.map(d => `<option value="${d.id}">${d.nome}</option>`).join('');
        document.getElementById('status').innerHTML = '<option value="">Selecione...</option>' +
            this.statusList.map(s => `<option value="${s.id}">${s.nome}</option>`).join('');
    }

    abrirModal(id) {
        this.currentEditId = id;
        const isEdit = !!id;
        document.getElementById('modalTitle').textContent = isEdit ? 'Editar Funcionário' : 'Novo Funcionário';
        document.getElementById('modalSubtitle').textContent = isEdit ? 'Altere as informações' : 'Preencha todos os campos';

        if (isEdit) {
            const f = this.funcionarios.find(x => x.id === id);
            document.getElementById('nome').value = f.nome;
            document.getElementById('cargo').value = f.cargo;
            document.getElementById('departamento').value = f.departamento;
            document.getElementById('dataAdmissao').value = f.dataAdmissao;
            document.getElementById('email').value = f.email;
            document.getElementById('telefone').value = f.telefone;
            document.getElementById('status').value = f.status;
            document.getElementById('metaMensal').value = f.metaMensal;
            document.getElementById('performanceAtual').value = f.performanceAtual;
            document.getElementById('performancePercentual').value = f.performancePercentual;
            document.getElementById('comissao').value = f.comissao;
        } else {
            document.getElementById('formFuncionario').reset();
        }

        document.getElementById('modalFuncionario').classList.add('active');
        document.getElementById('nome').focus();
    }

    fecharModal() {
        document.getElementById('modalFuncionario').classList.remove('active');
        this.currentEditId = null;
    }

    async salvarFuncionario() {
        const data = {
            nome: document.getElementById('nome').value,
            cargo: document.getElementById('cargo').value,
            departamento: document.getElementById('departamento').value,
            dataAdmissao: document.getElementById('dataAdmissao').value || new Date().toISOString().split('T')[0],
            email: document.getElementById('email').value,
            telefone: document.getElementById('telefone').value,
            status: document.getElementById('status').value,
            metaMensal: parseFloat(document.getElementById('metaMensal').value) || 0,
            performanceAtual: parseFloat(document.getElementById('performanceAtual').value) || 0,
            performancePercentual: parseFloat(document.getElementById('performancePercentual').value) || 0,
            comissao: parseFloat(document.getElementById('comissao').value) || 0
        };

        try {
            const url = this.currentEditId ? `/editar-funcionario/${this.currentEditId}` : '/adicionar-funcionario';
            const response = await fetch(url, {
                method: this.currentEditId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });
            if (response.ok) {
                this.fecharModal(); await this.init();
                this.mostrarSucesso(this.currentEditId ? 'Atualizado!' : 'Cadastrado!');
            }
        } catch (error) {
            this.mostrarErro('Erro ao salvar');
        }
    }

    editarFuncionario(id) { this.abrirModal(id); }
    async excluirFuncionario(id) {
        if (!confirm('Excluir funcionário?')) return;
        try {
            const response = await fetch(`/excluir-funcionario/${id}`, { method: 'DELETE' });
            if (response.ok) { await this.init(); this.mostrarSucesso('Excluído!'); }
        } catch (error) { this.mostrarErro('Erro ao excluir'); }
    }

    filtrarFuncionarios(termo) {
        const termoLower = termo.toLowerCase().trim();
        this.filteredFuncionarios = this.funcionarios.filter(f =>
            f.nome.toLowerCase().includes(termoLower) ||
            this.getCargoNome(f.cargo)?.toLowerCase().includes(termoLower) ||
            this.getDepartamentoNome(f.departamento)?.toLowerCase().includes(termoLower)
        );
        this.renderizarTabela();
    }

    getCargoNome(id) { return this.cargos.find(c => c.id === id)?.nome; }
    getDepartamentoNome(id) { return this.departamentos.find(d => d.id === id)?.nome; }
    getStatusInfo(id) { return this.statusList.find(s => s.id === id); }
    formatarData(iso) { return new Date(iso).toLocaleDateString('pt-BR'); }
    formatarMoeda(v) { return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v); }

    renderizarTabela() {
        const tbody = document.getElementById('tbodyFuncionarios');
        const tabela = document.getElementById('tabelaFuncionarios');
        const noData = document.getElementById('noData');
        if (this.filteredFuncionarios.length === 0) {
            tabela.style.display = 'none'; noData.style.display = 'block'; return;
        }
        noData.style.display = 'none'; tabela.style.display = 'table';
        tbody.innerHTML = this.filteredFuncionarios.map(f => {
            const status = this.getStatusInfo(f.status);
            const perfClass = f.performancePercentual >= 100 ? 'sucesso' : '';
            return `
                <tr>
                    <td><div class="user-info"><span class="user-name">${f.nome}</span>
                    <span class="user-date"><i class="bi bi-calendar3"></i> Desde ${this.formatarData(f.dataAdmissao)}</span></div></td>
                    <td><i class="bi ${this.cargos.find(c => c.id === f.cargo)?.icone || 'bi-person'}" style="color: var(--text-sub); margin-right: 5px;"></i>${this.getCargoNome(f.cargo)}</td>
                    <td><span class="department-pill">${this.getDepartamentoNome(f.departamento)}</span></td>
                    <td style="font-size: 11px; line-height: 1.4; color: var(--text-sub);">${f.email}<br>${f.telefone}</td>
                    <td><strong>${this.formatarMoeda(f.metaMensal)}</strong><br><span style="font-size: 10px; color: var(--text-sub)">Meta mensal</span></td>
                    <td><div class="perf-container"><div class="perf-bar-bg"><div class="perf-bar-fill ${perfClass}" style="width: ${Math.min(f.performancePercentual, 100)}%;"></div></div><span class="perf-value">${f.performancePercentual}%</span></div><span style="font-size: 10px; color: var(--text-sub); display: block;">${this.formatarMoeda(f.performanceAtual)}</span></td>
                    <td style="color: var(--green); font-weight: 800;">${this.formatarMoeda(f.comissao)}</td>
                    <td><span class="status-badge" style="background: ${status?.cor ? status.cor + '20' : '#ecfdf5'}; color: ${status?.cor || 'var(--green)'};">${status?.nome || 'Ativo'}</span></td>
                    <td><div class="action-btns"><button class="btn-action" onclick="gerenciador.editarFuncionario('${f.id}')" title="Editar"><i class="bi bi-pencil-square"></i></button><button class="btn-action btn-delete" onclick="gerenciador.excluirFuncionario('${f.id}')" title="Excluir"><i class="bi bi-trash"></i></button></div></td>
                </tr>`;
        }).join('');
    }

    loading(show) {
        document.getElementById('loading').style.display = show ? 'block' : 'none';
        document.getElementById('tabelaFuncionarios').style.display = show ? 'none' : 'table';
    }

    mostrarSucesso(msg) {
        const toast = document.createElement('div');
        toast.style.cssText = `position:fixed;top:20px;right:20px;background:var(--green);color:white;padding:16px 24px;border-radius:10px;font-weight:600;z-index:10000;transform:translateX(400px);transition:transform 0.3s;`;
        toast.textContent = `✅ ${msg}`;
        document.body.appendChild(toast);
        setTimeout(() => toast.style.transform = 'translateX(0)', 100);
        setTimeout(() => {
            toast.style.transform = 'translateX(400px)';
            setTimeout(() => document.body.removeChild(toast), 300);
        }, 3000);
    }

    mostrarErro(msg) { alert('❌ ' + msg); }
}

const gerenciador = new FuncionariosManager(); 