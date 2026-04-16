const API_URL = 'http://localhost:3000';
        let todosFornecedores = []; // Armazena a lista bruta para os filtros funcionarem
        let statusFornecedor = [];

        // Função auxiliar para parsear valores monetários (ex: "R$ 456.800" -> 456800)
        function parseValorMonetario(valor) {
            if (!valor || typeof valor !== 'string') return 0;
            return parseFloat(valor.replace(/R\$\s?/g, '').replace(/\./g, '').replace(',', '.')) || 0;
        }

        // Função auxiliar para formatar valores monetários (ex: 456800 -> "R$ 456.800")
        function formatarValorMonetario(valor) {
            return 'R$ ' + valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }

        // 1. CARREGAR E EXIBIR COM FILTROS
        async function carregarFornecedores(filtroManual = 'Todos') {
            try {
                const response = await fetch(`${API_URL}/fornecedores`);
                const dados = await response.json();

                todosFornecedores = dados.fornecedores || [];
                statusFornecedor = dados.status_fornecedor || [];

                // Atualizar métricas globais (sempre baseadas na lista total)
                const totalFornecedores = todosFornecedores.length;
                const confiaveis = todosFornecedores.filter(f => f.status === 'status_confiavel').length;
                const totalCompras = todosFornecedores.reduce((soma, f) => soma + parseValorMonetario(f['total-compra']), 0);

                document.querySelector('.stats-grid .stat-card:nth-child(1) strong').innerText = totalFornecedores;
                document.querySelector('.stats-grid .stat-card:nth-child(2) strong').innerText = confiaveis;
                document.querySelector('.stats-grid .stat-card:nth-child(3) strong').innerText = formatarValorMonetario(totalCompras);

                // Aplicar Lógica de Filtro das Abas
                let listaExibicao = todosFornecedores;
                if (filtroManual === 'Ativos') {
                    listaExibicao = todosFornecedores.filter(f => f.status === 'status_confiavel' || f.status === 'status_analise');
                } else if (filtroManual === 'Inativos') {
                    listaExibicao = todosFornecedores.filter(f => f.status === 'status_atraso' || f.status === 'status_nao_entrega');
                }

                // Aplicar busca se houver texto no input
                const termoBusca = document.getElementById('searchInput').value.toLowerCase().trim();
                if (termoBusca) {
                    listaExibicao = listaExibicao.filter(f =>
                        f.nome.toLowerCase().includes(termoBusca) ||
                        (f.telefone && f.telefone.includes(termoBusca)) ||
                        (f.celular && f.celular.includes(termoBusca)) ||
                        (f.localizacao && f.localizacao.toLowerCase().includes(termoBusca)) ||
                        (f.produto_principal && f.produto_principal.toLowerCase().includes(termoBusca))
                    );
                }

                const tbody = document.getElementById('tbodyFornecedores');
                tbody.innerHTML = '';

                listaExibicao.forEach((f, index) => {
                    const statusInfo = statusFornecedor.find(s => s.id === f.status) || { nome: 'Desconhecido' };

                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><strong>FORN-${String(index + 1).padStart(3, '0')}</strong></td>
                        <td class="provider-info">
                            <div>${f.nome}</div>
                            <span>${f.produto_principal || '---'}</span>
                        </td>
                        <td class="contact-cell">
                            <div><i class="bi bi-telephone"></i> ${f.celular || f.telefone || '---'}</div>
                            <div style="font-size: 11px; color: var(--info)"><i class="bi bi-instagram"></i> ${f.instagram || '---'}</div>
                        </td>
                        <td class="location-cell"><i class="bi bi-geo-alt"></i> ${f.localizacao || '---'}</td>
                        <td style="font-weight: 700; color: #3b82f6;">${f["total-compra"] || 'R$ 0,00'}</td>
                        <td>${f["ultima-compra"] || '---'}</td>
                        <td class="rating-cell"><i class="bi bi-star-fill"></i> ${f.avaliacao || '0.0'}</td>
                        <td><span class="status-badge status-${f.status}">${statusInfo.nome}</span></td>
                        <td>
                            <div style="display:flex; gap:8px;">
                                <button class="btn-action" onclick="prepararEdicao('${f.id}')" title="Editar">
                                    <i class="bi bi-pencil-square" style="color: var(--info)"></i>
                                </button>
                                <button class="btn-action" onclick="excluirFornecedor('${f.id}')" title="Excluir">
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
            botao.onclick = function() {
                document.querySelector('.filters .tab-btn.active').classList.remove('active');
                this.classList.add('active');
                carregarFornecedores(this.innerText.trim());
            };
        });

        // Busca em tempo real
        document.getElementById('searchInput').addEventListener('input', () => {
            const filtroAtual = document.querySelector('.filters .tab-btn.active').innerText.trim();
            carregarFornecedores(filtroAtual);
        });

        // 2. EXCLUIR FORNECEDOR
        async function excluirFornecedor(id) {
            if (confirm('Deseja realmente excluir este fornecedor?')) {
                try {
                    const response = await fetch(`${API_URL}/excluir-fornecedor/${id}`, { method: 'DELETE' });
                    const result = await response.json();
                    if (result.sucesso) {
                        await carregarFornecedores();
                    } else {
                        alert('Erro ao excluir: ' + result.erro);
                    }
                } catch (error) {
                    console.error('Erro:', error);
                }
            }
        }

        // 3. PREPARAR EDIÇÃO (Preenche o modal com dados existentes)
        function prepararEdicao(id) {
            const f = todosFornecedores.find(item => item.id === id);
            if (!f) {
                alert('Fornecedor não encontrado!');
                return;
            }

            // Preenche o formulário com os dados existentes
            document.getElementById('nome').value = f.nome || '';
            document.getElementById('telefone').value = f.telefone || '';
            document.getElementById('celular').value = f.celular || '';
            document.getElementById('localizacao').value = f.localizacao || '';
            document.getElementById('instagram').value = f.instagram || '';
            document.getElementById('produto_principal').value = f.produto_principal || '';
            document.getElementById('total_compra').value = f['total-compra'] || '';
            document.getElementById('avaliacao').value = f.avaliacao || '';
            document.getElementById('status').value = f.status || 'status_confiavel';

            // Muda o título e abre o modal
            document.getElementById('modalTitle').innerText = "Editar Fornecedor";
            document.getElementById('modalFornecedor').style.display = 'flex';
            
            // Armazena o ID no form para o submit saber que é edição
            document.getElementById('formFornecedor').dataset.editId = id;
        }

        // Função para fechar o modal
        function fecharModal() {
            document.getElementById('modalFornecedor').style.display = 'none';
            document.getElementById('formFornecedor').reset();
            delete document.getElementById('formFornecedor').dataset.editId;
            document.getElementById('modalTitle').innerText = "Novo Fornecedor";
        }

        // 4. ENVIAR PARA O SERVER (CADASTRO OU EDIÇÃO)
        document.getElementById('formFornecedor').onsubmit = async (e) => {
            e.preventDefault();
            const editId = e.target.dataset.editId;

            const dadosParaEnviar = {
                id: editId || uuidv4(), // Mantém o ID se for edição, gera um novo se for cadastro
                nome: document.getElementById('nome').value || '',
                telefone: document.getElementById('telefone').value || '',
                celular: document.getElementById('celular').value || '',
                localizacao: document.getElementById('localizacao').value || '',
                instagram: document.getElementById('instagram').value || '',
                produto_principal: document.getElementById('produto_principal').value || '',
                "total-compra": document.getElementById('total_compra').value || "R$ 0,00",
                "ultima-compra": new Date().toLocaleDateString('pt-BR'),
                avaliacao: document.getElementById('avaliacao').value || "0.0",
                status: document.getElementById('status').value
            };

            const rota = editId ? `/editar-fornecedor/${editId}` : `/adicionar-fornecedor`;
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
                    await carregarFornecedores();
                } else {
                    alert('Erro: ' + result.erro);
                }
            } catch (error) {
                console.error('Erro no fetch:', error);
            }
        };

        // Botão Novo (Reseta o estado de edição)
        document.getElementById('btnNovoFornecedor').onclick = () => {
            fecharModal();
            document.getElementById('modalFornecedor').style.display = 'flex';
        };

        // Função auxiliar para gerar UUID (caso não tenha uuid no navegador)
        function uuidv4() {
            return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
                const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
                return v.toString(16);
            });
        }

        window.onload = carregarFornecedores; 