let todosOsProdutos = [];

async function carregarDados() {
    try {
        const response = await fetch('http://localhost:3000/produtos');
        const dados = await response.json();

        if (!dados.produtos || !Array.isArray(dados.produtos)) {
            console.error("Formato de dados inválido:", dados);
            document.getElementById('lista-produtos-corpo').innerHTML = '<tr><td colspan="9">Erro ao carregar produtos.</td></tr>';
            return;
        }

        let listaBruta = dados.produtos;
        listaBruta.sort((a, b) => {
            return new Date(b.criado_em) - new Date(a.criado_em);
        });

        todosOsProdutos = listaBruta;

        renderizarCategorias(dados.categorias);
        renderizarTabela(todosOsProdutos);
        atualizarCards(todosOsProdutos);
    } catch (erro) {
        console.error('Erro ao carregar dados:', erro);
        document.getElementById('lista-produtos-corpo').innerHTML = '<tr><td colspan="9">Erro ao conectar com o servidor.</td></tr>';
    }
}

function renderizarCategorias(categorias) {
    const select = document.getElementById('selectCategorias');
    // Limpa mantendo apenas a opção "Todas"
    select.innerHTML = '<option value="todas">Todas as Categorias</option>';

    categorias.forEach(cat => {
        const option = document.createElement('option');
        option.value = cat.id;
        option.innerText = cat.nome.toUpperCase();
        select.appendChild(option);
    });
}

function filtrarPorSelect() {
    const select = document.getElementById('selectCategorias');
    const valorSelecionado = select.value;

    const filtrados = (valorSelecionado === 'todas')
        ? todosOsProdutos
        : todosOsProdutos.filter(p => p.categoria_id === valorSelecionado);

    renderizarTabela(filtrados);
}

function formatarMoeda(valor) {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL',
        minimumFractionDigits: 2
    }).format(valor || 0);
}

function renderizarTabela(produtos) {
    const tbody = document.getElementById('lista-produtos-corpo');
    tbody.innerHTML = '';

    if (produtos.length === 0) {
        // Mudei o colspan para 10, já que adicionamos uma coluna extra (a da seta)
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center;">Nenhum produto encontrado.</td></tr>';
        return;
    }

    produtos.forEach(p => {
        const estoqueTotal = p.variacoes.reduce((acc, v) => acc + parseInt(v.estoque || 0), 0);

        // 1. Lógica de Status
        let statusClass = 'status-normal';
        let statusTexto = 'Normal';
        if (estoqueTotal <= 0) { statusClass = 'status-critical'; statusTexto = 'Esgotado'; }
        else if (estoqueTotal <= 2) { statusClass = 'status-critical'; statusTexto = 'Crítico'; }
        else if (estoqueTotal < 5) { statusClass = 'status-low'; statusTexto = 'Baixo'; }

        // 2. Lógica de Preço
        const isPromo = p.preco_promocional && parseFloat(p.preco_promocional) > 0;
        let htmlPreco = `<span class="price-text">${formatarMoeda(p.preco)}</span>`;
        if (isPromo) {
            htmlPreco = `
            <div style="display: flex; flex-direction: column; line-height: 1.1;">
                <small style="text-decoration: line-through; color: var(--text-sub); font-size: 0.85em;">${formatarMoeda(p.preco)}</small>
                <strong style="color: #e74c3c;">${formatarMoeda(p.preco_promocional)}</strong>
            </div>`;
        }

        const isPausado = p.status_produto === 'status_pausado';
        const isArquivado = p.status_produto === 'status_arquivado';
        const idDetalhes = `detalhes-${p.id}`; // ID para a linha de expansão

        // Linha Principal
        const tr = document.createElement('tr');
        
        // Aplica as classes de estilo que você já usava
        if (isPausado || isArquivado) tr.classList.add('linha-pausada');
        else if (estoqueTotal <= 0) { tr.style.opacity = '0.5'; tr.style.backgroundColor = '#f9f9f9'; }
        else if (isPromo) { tr.style.backgroundColor = '#fffafb'; }

        tr.innerHTML = `
            <td>
                <button class="btn-action" onclick="toggleDetalhes('${idDetalhes}')">
                    <i class="bi bi-chevron-down"></i>
                </button>
            </td>
            <td>${p.id.substring(0, 8)}</td>
            <td style="color:var(--text-sub)"><strong>${p.sku}</strong></td>
            <td>
                <div style="display:flex; align-items:center; gap:10px;">
                    <img src="http://localhost:3000/${p.imagem_principal}" onerror="this.src='https://placehold.co/40x40?text=S/F'" width="35" height="35" style="border-radius:6px; object-fit:cover;">
                    <strong>${p.nome}</strong>
                </div>
            </td>
            <td>${p.categoria_id}</td>
            <td>${htmlPreco}</td>
            <td style="color:var(--text-sub)">${formatarMoeda(p.preco_compra)}</td>
            <td class="stock-info"><strong>${estoqueTotal}</strong> <small>un</small></td>
            <td><span class="status-badge ${statusClass}">${statusTexto}</span></td>
            <td>
                <div style="display:flex; gap:5px;">
                    <button class="btn-action" title="Imprimir" onclick="imprimir('${p.id}')"><i class="bi bi-printer"></i></button>
                    <button class="btn-action" title="Estoque" onclick="abrirModalEstoque('${p.id}')"><i class="bi bi-box-seam"></i></button>
                    <button class="btn-action" title="Promoção" onclick="abrirPromocao('${p.id}')"><i class="bi bi-tag" style="${isPromo ? 'color: var(--warning)' : ''}"></i></button>
                    <button class="btn-action" title="Marketing" onclick="abrirModalMarketing('${p.id}')"><i class="bi bi-megaphone" style="${p.status_postagem === 'sim' ? 'color: #0d6efd' : ''}"></i></button>
                    <button class="btn-action" title="Status" onclick="alterarStatus('${p.id}')" ${isArquivado ? 'disabled' : ''}><i class="bi ${p.status_produto === 'status_pausado' ? 'bi-eye-slash' : 'bi-eye'}" style="${p.status_produto === 'status_pausado' ? 'color: var(--text-sub);' : ''}"></i></button>
                    <button class="btn-action" title="Editar" onclick="editarProduto('${p.id}')" ${isArquivado ? 'disabled' : ''}><i class="bi bi-pencil"></i></button>
                    <button class="btn-action" title="Excluir" onclick="deletarProduto('${p.id}')" style="color:var(--danger)" ${isArquivado ? 'disabled' : ''}><i class="bi bi-trash3"></i></button>
                </div>
            </td>
        `;
        tbody.appendChild(tr);

       // A lógica de extração permanece a mesma
const tamanhos = [...new Set(p.variacoes.map(v => v.tamanho))];
const cores = [...new Set(p.variacoes.map(v => v.cor))];

const trDetalhes = document.createElement('tr');
trDetalhes.id = idDetalhes;
trDetalhes.style.display = 'none';

trDetalhes.innerHTML = `
    <td colspan="10" style="background-color: #ffffff; padding: 25px;">
        <div style="border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);">
            <table style="width: 100%; border-collapse: collapse;">
                <thead>
                    <tr style="background-color: #f8fafc; font-size: 0.75rem; color: #64748b; text-transform: uppercase; letter-spacing: 0.05em;">
                        <th style="padding: 16px; text-align: center; border-bottom: 2px solid #e2e8f0;">Tam</th>
                        ${cores.map(cor => `
                            <th style="padding: 16px; text-align: center; border-bottom: 2px solid #e2e8f0;">${cor}</th>
                        `).join('')}
                    </tr>
                </thead>
                <tbody>
                    ${tamanhos.map(tamanho => `
                        <tr style="border-bottom: 1px solid #f1f5f9;">
                            <td style="padding: 16px; text-align: center; font-weight: 600; color: #1e293b; background-color: #fcfcfd;">
                                ${tamanho}
                            </td>
                            ${cores.map(cor => {
                                const variacao = p.variacoes.find(v => v.tamanho === tamanho && v.cor === cor);
                                const estoque = variacao ? variacao.estoque : 0;
                                const isEsgotado = estoque === 0;

                                // Design moderno: uso de cores mais suaves (pastel) para destaque de esgotado
                                const cellStyle = isEsgotado 
                                    ? 'padding: 16px; text-align: center; color: #ef4444; font-weight: 700; background-color: #fef2f2;' 
                                    : 'padding: 16px; text-align: center; color: #334155;';

                                return `<td style="${cellStyle}">${estoque}</td>`;
                            }).join('')}
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    </td>
`;

tbody.appendChild(trDetalhes);
    });
}

function toggleDetalhes(id) {
    const linha = document.getElementById(id);
    const btn = event.currentTarget;
    const icone = btn.querySelector('i');
    
    if (linha.style.display === 'none') {
        linha.style.display = 'table-row';
        icone.classList.replace('bi-chevron-down', 'bi-chevron-up');
    } else {
        linha.style.display = 'none';
        icone.classList.replace('bi-chevron-up', 'bi-chevron-down');
    }
}

// Função alterarStatus ATUALIZADA (com tratamento para arquivado)
async function alterarStatus(id) {
    try {
        const response = await fetch(`http://localhost:3000/alterar-status/${id}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
        });

        if (response.ok) {
            carregarDados();  // Recarrega para atualizar
        } else {
            const erro = await response.json();
            alert(`Erro ao alterar o status: ${erro.erro || 'Erro desconhecido.'}`);
        }
    } catch (erro) {
        console.error('Erro na requisição:', erro);
        alert('Erro de conexão. Verifique o servidor.');
    }
}

function atualizarCards(produtos) {
    const totalProdutos = produtos.length;

    const criticoCount = produtos.filter(p => {
        const total = p.variacoes.reduce((acc, v) => acc + parseInt(v.estoque || 0), 0);
        return total < 5;
    }).length;

    // CÁLCULOS DE VALORES
    let somaCusto = 0;
    let somaVenda = 0;

    produtos.forEach(p => {
        const qtd = p.variacoes.reduce((acc, v) => acc + parseInt(v.estoque || 0), 0);
        somaCusto += (qtd * parseFloat(p.preco_compra || 0));

        const precoEfetivo = (p.preco_promocional && parseFloat(p.preco_promocional) > 0)
            ? parseFloat(p.preco_promocional)
            : parseFloat(p.preco || 0);

        somaVenda += (qtd * precoEfetivo);
    });

    document.getElementById('card-total-produtos').innerText = totalProdutos;
    document.getElementById('card-estoque-baixo').innerText = criticoCount;
    document.getElementById('card-valor-custo').innerText = formatarMoeda(somaCusto);
    document.getElementById('card-valor-venda').innerText = formatarMoeda(somaVenda);
}

// Buscar produtos

document.getElementById('inputBusca').addEventListener('input', (e) => {
    const termo = e.target.value.toLowerCase();

    const filtrados = todosOsProdutos.filter(p => {
        // Verifica se o SKU do produto pai, nome ou ID correspondem
        const matchBase = p.nome.toLowerCase().includes(termo) ||
            p.sku.toLowerCase().includes(termo) ||
            p.id.toLowerCase().includes(termo);

        // Verifica se alguma das variações possui o SKU pesquisado
        const matchVariacao = p.variacoes && p.variacoes.some(v =>
            v.sku_variacao && v.sku_variacao.toLowerCase().includes(termo)
        );

        return matchBase || matchVariacao;
    });

    renderizarTabela(filtrados);
});

// Filtro Categorias
function filtrarCategoria(catId, btn) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const filtrados = (catId === 'todas') ? todosOsProdutos : todosOsProdutos.filter(p => p.categoria_id === catId);
    renderizarTabela(filtrados);
}

function aplicarFiltros() {
    const termoBusca = document.getElementById('inputBusca')?.value.toLowerCase().trim() || '';
    const categoriaSelecionada = document.getElementById('selectCategorias')?.value || 'todas';
    const mesSelecionado = document.getElementById('selectMesCadastro')?.value || 'todos';

    const produtosFiltrados = todosOsProdutos.filter(produto => {
        // 1. Filtro por busca textual
        const atendeBusca = !termoBusca || 
            produto.nome.toLowerCase().includes(termoBusca) ||
            (produto.sku && produto.sku.toLowerCase().includes(termoBusca));

        // 2. Filtro por Categoria
        const atendeCategoria = categoriaSelecionada === 'todas' || produto.categoria_id == categoriaSelecionada;

        // 3. Filtro por Mês de Cadastro
        let atendeMes = true;
        if (mesSelecionado !== 'todos') {
            // Ajuste o nome do campo de data conforme o seu backend (ex: data_criacao, criado_em, createdAt)
            const dataCriacao = produto.data_criacao || produto.criado_em || produto.createdAt;
            
            if (dataCriacao) {
                // Extrai o mês da string no formato YYYY-MM-DD
                const mesProduto = dataCriacao.split('-')[1]; 
                atendeMes = (mesProduto === mesSelecionado);
            } else {
                atendeMes = false;
            }
        }

        return atendeBusca && atendeCategoria && atendeMes;
    });

    renderizarTabelaProdutos(produtosFiltrados);
}

// Garanta que o select chame a função principal de filtro ao mudar
function filtrarPorSelect() {
    aplicarFiltros();
}

async function deletarProduto(id) {
    if (confirm('Excluir este produto?')) {
        const res = await fetch(`http://localhost:3000/deletar-produto/${id}`, { method: 'DELETE' });
        if (res.ok) carregarDados();
    }
}

function editarProduto(id) {
    location.href = `cadastro.html?id=${id}`;
}

// Variável global para armazenar o ID do produto atual no modal
let produtoIdAtual = null;

// 1. Abre o modal e preenche as variações com estoque travado + campo de adição
function abrirModalEstoque(produtoId) {
    produtoIdAtual = produtoId;
    const produto = todosOsProdutos.find(p => p.id === produtoId);
    if (!produto) return;

    // Nome do produto no topo
    document.getElementById('produtoNome').innerText = produto.nome;

    const container = document.getElementById('variacoesContainer');
    container.innerHTML = ''; // Limpa tudo

    if (!produto.variacoes || produto.variacoes.length === 0) {
        container.innerHTML = '<p class="p-3 text-center">Nenhuma variação encontrada.</p>';
        return;
    }

    // Criando cada linha da lista
    produto.variacoes.forEach(variacao => {
        const row = document.createElement('div');
        // A classe 'row' é essencial para alinhar lado a lado
        row.className = 'row align-items-center py-2 px-3 border-bottom mx-0';

        row.innerHTML = `
            <div class="col-6 text-start">
                <span class="fw-bold" style="color: #475569; font-size: 0.9rem;">
                    ${variacao.cor} / ${variacao.tamanho}
                </span>
            </div>
            <div class="col-3 text-center">
                <span class="stock-badge-fixed">${variacao.estoque || 0}</span>
            </div>
            <div class="col-3 text-end">
                <input type="number" 
                       class="form-control form-control-sm text-center input-movimento" 
                       id="mov-estoque-${variacao.cor}-${variacao.tamanho}" 
                       placeholder="0" 
                       min="0"
                       style="width: 70px; margin-left: auto;">
            </div>
        `;
        container.appendChild(row);
    });

    // Mostra o modal
    const modal = new bootstrap.Modal(document.getElementById('modalEstoque'));
    modal.show();
}

// 2. Salva as alterações calculando a entrada ou saída
async function salvarEstoque() {
    if (!produtoIdAtual) return;

    const produto = todosOsProdutos.find(p => p.id === produtoIdAtual);
    if (!produto) return;

    // Detecta se é Entrada ou Saída pelos Radio Buttons
    const tipoMov = document.querySelector('input[name="tipoMovimentacao"]:checked').value;
    const observacaoUser = document.getElementById('observacaoMovimento').value;

    let houveAlteracao = false;

    // Mapeia as variações calculando o NOVO ESTOQUE baseado no que foi digitado
    const variacoesAtualizadas = produto.variacoes.map(variacao => {
        const inputMov = document.getElementById(`mov-estoque-${variacao.cor}-${variacao.tamanho}`);
        const qtdInformada = parseInt(inputMov.value) || 0;
        const estoqueAtual = parseInt(variacao.estoque) || 0;

        if (qtdInformada > 0) houveAlteracao = true;

        let novoValor;
        if (tipoMov === 'entrada') {
            novoValor = estoqueAtual + qtdInformada;
        } else {
            novoValor = estoqueAtual - qtdInformada;
            if (novoValor < 0) novoValor = 0; // Impede estoque negativo
        }

        return {
            cor: variacao.cor,
            tamanho: variacao.tamanho,
            estoque: novoValor,
            // Enviamos também os dados da movimentação para o servidor registrar no histórico
            movimentacao: {
                tipo: tipoMov,
                quantidade: qtdInformada,
                observacao: observacaoUser || (tipoMov === 'entrada' ? 'Reposição' : 'Ajuste de Saída')
            }
        };
    });

    if (!houveAlteracao) {
        alert('Informe uma quantidade para movimentar o estoque.');
        return;
    }

    try {
        const response = await fetch(`http://localhost:3000/atualizar-estoque/${produtoIdAtual}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                variacoes: variacoesAtualizadas,
                infoMovimentacao: { // Objeto extra caso seu backend queira salvar o log
                    tipo: tipoMov,
                    data: new Date().toISOString(),
                    observacao: observacaoUser
                }
            })
        });

        if (response.ok) {
            const modalElement = document.getElementById('modalEstoque');
            const modalInstance = bootstrap.Modal.getInstance(modalElement);
            modalInstance.hide();

            // Recarrega os dados da tela principal
            carregarDados();
            alert(`Estoque atualizado com sucesso (${tipoMov === 'entrada' ? 'Entrada' : 'Saída'})!`);
        } else {
            const erro = await response.json();
            alert(`Erro ao atualizar: ${erro.erro || 'Erro desconhecido'}`);
        }
    } catch (erro) {
        console.error('Erro na requisição:', erro);
        alert('Erro de conexão. Verifique o servidor.');
    }
}

// Variável global para armazenar o ID do produto atual no modal de promoção
let produtoIdAtualPromo = null;

// Função para abrir o modal de promoção e preencher com os valores atuais
function abrirPromocao(produtoId) {
    produtoIdAtualPromo = produtoId;
    const produto = todosOsProdutos.find(p => p.id === produtoId);
    if (!produto) return;

    // Preenche o nome do produto
    document.getElementById('produtoNomePromo').innerText = `Produto: ${produto.nome}`;

    // Preenche o preço atual (formatação em reais)
    const precoAtual = parseFloat(produto.preco) || 0;
    document.getElementById('precoAtual').value = formatarMoeda(precoAtual);

    // Reseta os campos de desconto
    document.getElementById('descontoReais').checked = true;
    document.getElementById('valorDesconto').value = '';
    document.getElementById('precoPromocional').value = formatarMoeda(precoAtual);

    // Adiciona event listeners para cálculo em tempo real
    document.getElementById('valorDesconto').addEventListener('input', calcularPrecoPromocional);
    document.querySelectorAll('input[name="tipoDesconto"]').forEach(radio => {
        radio.addEventListener('change', calcularPrecoPromocional);
    });

    // Abre o modal
    const modal = new bootstrap.Modal(document.getElementById('modalPromocao'));
    modal.show();
}

// Função para calcular o preço promocional em tempo real
function calcularPrecoPromocional() {
    const precoAtual = parseFloat(document.getElementById('precoAtual').value.replace('R$', '').replace(',', '.').trim()) || 0;
    const valorDesconto = parseFloat(document.getElementById('valorDesconto').value) || 0;
    const tipoDesconto = document.querySelector('input[name="tipoDesconto"]:checked').value;

    let precoPromocional = precoAtual;

    if (tipoDesconto === 'reais') {
        precoPromocional = precoAtual - valorDesconto;
    } else if (tipoDesconto === 'percentual') {
        const desconto = (precoAtual * valorDesconto) / 100;
        precoPromocional = precoAtual - desconto;
    }

    // Validações: não permitir negativo ou maior que o preço atual
    if (precoPromocional < 0) precoPromocional = 0;
    if (precoPromocional > precoAtual) precoPromocional = precoAtual;

    document.getElementById('precoPromocional').value = formatarMoeda(precoPromocional);
}

// Função para salvar a promoção
async function salvarPromocao() {
    if (!produtoIdAtualPromo) return;

    const precoPromocionalStr = document.getElementById('precoPromocional').value;
    const precoPromocional = parseFloat(precoPromocionalStr.replace('R$', '').replace(',', '.').trim()) || 0;

    try {
        const response = await fetch(`http://localhost:3000/atualizar-promocao/${produtoIdAtualPromo}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ preco_promocional: precoPromocional })
        });

        if (response.ok) {
            // Fecha o modal e recarrega os dados
            const modal = bootstrap.Modal.getInstance(document.getElementById('modalPromocao'));
            modal.hide();
            carregarDados(); // Recarrega a tabela e cards
            alert('Promoção atualizada com sucesso!');
        } else {
            const erro = await response.json();
            alert(`Erro ao atualizar: ${erro.erro || 'Erro desconhecido'}`);
        }
    } catch (erro) {
        console.error('Erro na requisição:', erro);
        alert('Erro de conexão. Verifique o servidor.');
    }
}

// Abre o modal e preenche os dados existentes
async function abrirModalMarketing(id, nomePadrao) {
    try {
        // 1. Carregar arquivo de redes sociais
        let redesDisponiveis = [];
        try {
            const resRedes = await fetch('json/redes-sociais.json');
            if (!resRedes.ok) throw new Error("Não achou redes-sociais.json");
            const dataRedes = await resRedes.json();
            redesDisponiveis = dataRedes.redes_sociais || [];

            if (redesDisponiveis.length === 0) {
                throw new Error("Array de redes sociais vazio no JSON");
            }
        } catch (redeError) {
            console.error("Erro ao carregar redes sociais:", redeError);
            // Fallback com redes padrão
            redesDisponiveis = ['instagram', 'facebook', 'tiktok', 'youtube'];
        }

        // 2. Buscar dados do produto na API
        let produtoCarcado = null;
        try {
            const resProd = await fetch(`http://localhost:3000/produtos/${id}`);
            if (resProd.ok) {
                const dadosApi = await resProd.json();
                // Verificar se a resposta tem a estrutura correta
                produtoCarcado = dadosApi.produto || dadosApi.data || dadosApi || null;
            }
        } catch (e) {
            console.warn("Não conseguiu buscar dados extras da API:", e);
        }

        // 3. Preencher campos básicos
        document.getElementById('marketingProdutoId').value = id;
        document.getElementById('marketingProdutoNome').innerText = produtoCarcado?.nome || nomePadrao || 'Produto';
        document.getElementById('marketing_obs_modal').value = produtoCarcado?.marketing || '';
        document.getElementById('data_programada_modal').value = produtoCarcado?.data_programada || '';

        // 4. Renderizar Checkboxes das Redes Sociais
        const containerRedes = document.getElementById('container-redes-sociais');
        containerRedes.innerHTML = '';

        // Obter redes já marcadas do produto
        const redesMarcadas = produtoCarcado?.redes_sociais || [];

        redesDisponiveis.forEach(rede => {
            const label = rede.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
            const isChecked = redesMarcadas.includes(rede) ? 'checked' : '';

            containerRedes.innerHTML += `
                <div class="form-check" style="min-width: 140px;">
                    <input class="form-check-input" type="checkbox" name="redes_sociais_modal" value="${rede}" id="check-${rede}" ${isChecked}>
                    <label class="form-check-label" for="check-${rede}">${label}</label>
                </div>`;
        });

        // 5. Marcar o Radio do Status de Postagem
        const status = produtoCarcado?.status_postagem || 'nao';
        const radio = document.querySelector(`input[name="status_postagem_modal"][value="${status}"]`);
        if (radio) {
            radio.checked = true;
        } else {
            // Se não encontrar o status salvo, marca como "não"
            const radioNao = document.querySelector('input[name="status_postagem_modal"][value="nao"]');
            if (radioNao) radioNao.checked = true;
        }

        // 6. Abrir o Modal
        const modalElement = document.getElementById('modalMarketing');
        if (modalElement) {
            const modal = new bootstrap.Modal(modalElement);
            modal.show();
        } else {
            console.error("Elemento modalMarketing não encontrado no DOM");
            alert("Erro: Modal de marketing não encontrado");
        }

    } catch (error) {
        console.error("Erro Crítico na função abrirModalMarketing:", error);
        alert("Erro ao abrir o modal de marketing: " + error.message);
    }
}
async function salvarMarketing() {
    const produtoId = document.getElementById('marketingProdutoId').value;
    if (!produtoId) {
        alert("ID do produto não encontrado");
        return;
    }

    // Coletar redes sociais marcadas
    const redesSelecionadas = [];
    document.querySelectorAll('input[name="redes_sociais_modal"]:checked').forEach(checkbox => {
        redesSelecionadas.push(checkbox.value);
    });

    // Coletar status da postagem
    const statusPostagem = document.querySelector('input[name="status_postagem_modal"]:checked')?.value || 'nao';

    // Coletar observações e data
    const marketing = document.getElementById('marketing_obs_modal').value;
    const dataProgramada = document.getElementById('data_programada_modal').value;

    const dadosAtualizados = {
        redes_sociais: redesSelecionadas,
        status_postagem: statusPostagem,
        marketing: marketing,
        data_programada: dataProgramada
    };

    try {
        const response = await fetch(`http://localhost:3000/atualizar-marketing/${produtoId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(dadosAtualizados)
        });

        if (response.ok) {
            const modal = bootstrap.Modal.getInstance(document.getElementById('modalMarketing'));
            modal.hide();
            carregarDados(); // Recarrega a tabela principal
            alert('Dados de marketing atualizados com sucesso!');
        } else {
            const erro = await response.json();
            alert(`Erro ao salvar: ${erro.erro || 'Erro desconhecido'}`);
        }
    } catch (erro) {
        console.error('Erro na requisição:', erro);
        alert('Erro de conexão. Verifique o servidor.');
    }
}


// ==========================================
// FUNÇÕES DE IMPRESSÃO DE ETIQUETAS
// ==========================================

// Variável global para armazenar o produto atual para impressão
let produtoParaImpressao = null;

// Armazena as quantidades selecionadas para cada variação
let quantidadesSelecionadas = {};

// Função principal chamada pelo botão na tabela
function imprimir(produtoId) {
    const produto = todosOsProdutos.find(p => p.id === produtoId);
    if (!produto) {
        alert('Produto não encontrado');
        return;
    }

    produtoParaImpressao = produto;
    quantidadesSelecionadas = {};

    // Preenche a tabela de variações
    preencherTabelaVariacoes(produto);

    // Limpa a visualização
    document.getElementById('grid-etiquetas').innerHTML = '<p class="text-muted text-center w-100 py-3">Selecione as variações acima para visualizar as etiquetas</p>';

    // Abre o modal
    const modal = new bootstrap.Modal(document.getElementById('modalImpressao'));
    modal.show();
}

// Preenche a tabela de variações com estoque e campos de quantidade
function preencherTabelaVariacoes(produto) {
    // Dentro da função que abre o modal:
    const nomeSalvo = localStorage.getItem('nomeLoja_salvo');
    const cnpjSalvo = localStorage.getItem('cnpjLoja_salvo');

    document.getElementById('nomeLojaEtiqueta').value = nomeSalvo || 'ER FASHION | MODA FEMININA';
    document.getElementById('cnpjLojaEtiqueta').value = cnpjSalvo || '52.151.773/0001-72';

    const tbody = document.getElementById('corpo-tabela-variacoes');
    tbody.innerHTML = '';

    if (!produto.variacoes || produto.variacoes.length === 0) {
        // Produto sem variação
        const sku = produto.sku;
        const nome = produto.nome;
        const preco = parseFloat(produto.preco_promocional || produto.preco || 0);

        tbody.innerHTML = `
            <tr data-sku="${sku}" data-tamanho="-" data-nome="${nome}" data-preco="${preco}">
                <td><strong>${nome}</strong></td>
                <td class="text-center"><span class="badge bg-secondary">-</span></td>
                <td class="text-center">
                    <input type="number" class="form-control form-control-sm d-inline-block" 
                           id="qtd-${sku}" value="1" min="0" max="99" 
                           onchange="atualizarQuantidade('${sku}', this.value)">
                </td>
                <td class="text-center">
                    <button class="btn btn-outline-primary btn-sm btn-imprimir-variacao" 
                            onclick="imprimirUmaVariacao('${sku}')">
                        <i class="bi bi-printer"></i>
                    </button>
                </td>
            </tr>
        `;
        return;
    }

    // Produto com variações
    produto.variacoes.forEach((variacao, index) => {
        const sku = variacao.sku_variacao;
        const estoque = variacao.estoque || 0;
        const nome = produto.nome;
        const preco = parseFloat(produto.preco_promocional || produto.preco || 0);
        const tamanho = variacao.tamanho;
        const cor = variacao.cor;

        // Inicializa a quantidade selecionada com o estoque
        quantidadesSelecionadas[sku] = estoque > 0 ? estoque : 1;

        tbody.innerHTML += `
            <tr data-sku="${sku}" data-tamanho="${tamanho}" data-nome="${nome}" data-preco="${preco}">
                <td>
                    <strong>${cor}</strong> / ${tamanho}
                    <br><small class="text-muted">${sku}</small>
                </td>
                <td class="text-center">
                    <span class="badge ${estoque > 0 ? 'bg-success' : 'bg-danger'}">${estoque}</span>
                </td>
                <td class="text-center">
                    <input type="number" class="form-control form-control-sm d-inline-block" 
                           id="qtd-${sku}" value="${estoque > 0 ? estoque : 1}" min="0" max="99" 
                           onchange="atualizarQuantidade('${sku}', this.value)">
                </td>
                <td class="text-center">
                    <button class="btn btn-outline-primary btn-sm btn-imprimir-variacao" 
                            onclick="imprimirUmaVariacao('${sku}')">
                        <i class="bi bi-printer"></i>
                    </button>
                </td>
            </tr>
        `;
    });
}

// Atualiza a quantidade selecionada para uma variação
function atualizarQuantidade(sku, valor) {
    quantidadesSelecionadas[sku] = parseInt(valor) || 0;
}

// Imprime todas as etiquetas com base no estoque
function imprimirTodasEstoque() {
    if (!produtoParaImpressao) return;

    const areaImpressao = document.getElementById('area-impressao');
    areaImpressao.innerHTML = ''; // Limpa a área de impressão real

    let htmlEtiquetas = '';

    // Para cada variação, cria a quantidade de etiquetas igual ao estoque
    if (produtoParaImpressao.variacoes && produtoParaImpressao.variacoes.length > 0) {
        produtoParaImpressao.variacoes.forEach((variacao) => {
            const estoque = variacao.estoque || 0;
            if (estoque > 0) {
                for (let i = 0; i < estoque; i++) {
                    htmlEtiquetas += criarEtiquetaHTML(produtoParaImpressao, variacao);
                }
            }
        });
    } else {
        // Caso o produto não tenha variações, imprime pelo menos 1
        htmlEtiquetas += criarEtiquetaHTML(produtoParaImpressao, null);
    }

    // Coloca tudo dentro da área de impressão
    areaImpressao.innerHTML = `<div class="etiquetas-grid">${htmlEtiquetas}</div>`;

    // Renderiza os códigos de barras na área de impressão
    renderizarCodigosBarras('area-impressao');

    // Dispara a impressão
    setTimeout(() => {
        window.print();
        areaImpressao.innerHTML = '';
    }, 500);
}

// Imprime apenas uma variação específica
function imprimirUmaVariacao(sku) {
    if (!produtoParaImpressao) return;

    const grid = document.getElementById('grid-etiquetas');
    const inputQtd = document.getElementById(`qtd-${sku}`);
    const qtd = parseInt(inputQtd.value) || 0;

    if (qtd <= 0) {
        alert("Informe uma quantidade maior que zero para esta variação.");
        return;
    }

    // Limpa a frase de "Selecione as variações" se ela existir
    if (grid.innerHTML.includes("Selecione as variações")) {
        grid.innerHTML = '';
    }

    const variacao = produtoParaImpressao.variacoes?.find(v => v.sku_variacao === sku);

    // Adiciona as etiquetas à prévia
    for (let i = 0; i < qtd; i++) {
        grid.innerHTML += criarEtiquetaHTML(produtoParaImpressao, variacao);
    }

    // Atualiza os códigos de barras na visualização do modal
    renderizarCodigosBarras('grid-etiquetas');
}

// Imprime as etiquetas selecionadas (múltiplas variações)
function imprimirSelecionadas() {
    const gridOriginal = document.getElementById('grid-etiquetas');
    const areaImpressao = document.getElementById('area-impressao');

    // Em vez de gerar tudo de novo, vamos usar exatamente o que você adicionou na prévia
    if (!gridOriginal || gridOriginal.querySelectorAll('.etiqueta').length === 0) {
        alert('Adicione pelo menos uma etiqueta à prévia clicando no ícone da impressora ou ajustando as quantidades.');
        return;
    }

    // Copia o que está aparecendo no modal para a área de impressão
    areaImpressao.innerHTML = `<div class="etiquetas-grid">${gridOriginal.innerHTML}</div>`;

    // Renderiza os códigos de barras especificamente para a área de impressão
    renderizarCodigosBarras('area-impressao');

    // Dispara a impressão
    setTimeout(() => {
        window.print();
        areaImpressao.innerHTML = ''; // Limpa após imprimir
    }, 500);
}

// Limpa a seleção de quantidades
function limparSelecao() {
    if (!produtoParaImpressao) return;

    // Reseta todas as quantidades para 1 ou 0
    Object.keys(quantidadesSelecionadas).forEach(sku => {
        quantidadesSelecionadas[sku] = 1;
        const input = document.getElementById(`qtd-${sku}`);
        if (input) input.value = 1;
    });

    // Limpa a visualização
    document.getElementById('grid-etiquetas').innerHTML = '<p class="text-muted text-center w-100 py-3">Seleção limpa. Selecione as variações acima.</p>';
}

function renderizarCodigosBarras(containerId) {
    const container = document.getElementById(containerId);
    const barcodes = container.querySelectorAll('.barcode');

    barcodes.forEach(el => {
        const codigo = el.getAttribute('data-code');
        try {
            JsBarcode(`#${el.id}`, codigo, {
                format: "CODE128",
                width: 1.7, // Altura da barra
                height: 65, // Largura da barra
                displayValue: true, // Se quiser o texto do SKU abaixo das barras
                fontSize: 22,  // Tamanho da fonte do texto do SKU
                fontOptions: "bold", // Deixa o texto em negrito para melhor legibilidade
                margin: 0, // Remove margens extras
                textMargin: 5 // Espaçamento entre a barra e o texto
            });
        } catch (e) {
            console.error("Erro ao gerar código para: " + codigo, e);
        }
    });
}

function imprimirArea() {
    const gridOriginal = document.getElementById('grid-etiquetas');
    const areaImpressao = document.getElementById('area-impressao');

    if (!gridOriginal || gridOriginal.querySelectorAll('.etiqueta').length === 0) {
        alert('Nenhuma etiqueta na prévia para imprimir');
        return;
    }

    // Copia o conteúdo e garante que a classe de grid esteja presente
    areaImpressao.innerHTML = `<div class="etiquetas-grid">${gridOriginal.innerHTML}</div>`;

    // Renderiza os códigos de barras novamente na área oculta
    renderizarCodigosBarras('area-impressao');

    // Um tempinho para o navegador processar o HTML novo antes de abrir a janela
    setTimeout(() => {
        window.print();
    }, 300);
}

function criarEtiquetaHTML(produto, variacao) {
    const nomeLoja = document.getElementById('nomeLojaEtiqueta').value || 'ER FASHION | MODA FEMININA';
    const cnpj = document.getElementById('cnpjLojaEtiqueta').value || '52.151.773/0001-72';
    const nomeProduto = produto.nome;
    const precoNormal = parseFloat(produto.preco || 0);

    const precoNormalFormatado = precoNormal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    const tamanho = variacao ? variacao.tamanho : '-';
    const cor = variacao ? (variacao.cor || '') : '';
    const sku = variacao ? variacao.sku_variacao : produto.sku;
    const idBarcode = `barcode-${sku}-${Math.random().toString(36).substr(2, 9)}`;

    return `
        <div class="etiqueta">
            <div class="etiqueta-header">
                <div class="loja-nome">${nomeLoja}</div>
            </div>
            
            <div class="etiqueta-detalhes">
                <div class="produto-nome">${nomeProduto > 13 ? nomeProduto.substring(0, 13) + '.' : nomeProduto}</div>
                <div class="etiqueta-preco">${precoNormalFormatado}</div>
                <div class="etiqueta-pagamento">no DINHEIRO ou PIX</div>
                <div class="produto-detalhes">${cor.length > 13 ? cor.substring(0, 13) + '.' : cor}</div>
                <div class="produto-tamanho">TAM: ${tamanho}</div>
            </div>
            
            <div class="etiqueta-barcode-container">
                <svg class="barcode" id="${idBarcode}" data-code="${sku}"></svg>
            </div>
        </div>
    `;
}

// Gera código de barras usando API bwipjs
function gerarCodigoBarras(codigo) {
    // Limpa o código para garantir que apenas caracteres válidos sejam enviados
    const codigoLimpo = codigo.trim();

    // URL da API bwip-js
    const urlBarcode = `https://bwipjs-api.metafloor.com/v3?text=${encodeURIComponent(codigoLimpo)}&bcid=code128&height=10&scale=2&includetext=false&backgroundcolor=ffffff`;

    // Retornamos a imagem. Removi o 'onerror' do placeholder para ajudar a identificar se o link está quebrado.
    return `<img src="${urlBarcode}" class="codigo-barras-img" alt="Código: ${codigo}">`;
}

// Atualiza as etiquetas quando mudar o nome da loja ou CNPJ
document.getElementById('nomeLojaEtiqueta').addEventListener('input', function () {
    localStorage.setItem('nomeLoja_salvo', this.value);

    // Atualiza a visualização se houver etiquetas
    const grid = document.getElementById('grid-etiquetas');
    if (grid.children.length > 0 && grid.children[0].classList.contains('etiqueta')) {
        if (produtoParaImpressao) {
            const primeiraVariacao = produtoParaImpressao.variacoes?.[0] || null;
            grid.innerHTML = criarEtiquetaHTML(produtoParaImpressao, primeiraVariacao);
            renderizarCodigosBarras('grid-etiquetas'); // Garante que o código de barras não suma ao digitar
        }
    }
});

document.getElementById('cnpjLojaEtiqueta').addEventListener('input', function () {
    localStorage.setItem('cnpjLoja_salvo', this.value);

    // Atualiza a visualização se houver etiquetas
    const grid = document.getElementById('grid-etiquetas');
    if (grid.children.length > 0 && grid.children[0].classList.contains('etiqueta')) {
        if (produtoParaImpressao) {
            const primeiraVariacao = produtoParaImpressao.variacoes?.[0] || null;
            grid.innerHTML = criarEtiquetaHTML(produtoParaImpressao, primeiraVariacao);
            renderizarCodigosBarras('grid-etiquetas'); // Garante que o código de barras não suma ao digitar
        }
    }
});

async function sincronizarSistema() {
    const icone = document.getElementById('icone-sincronizar');
    if (icone) icone.classList.add('girando-sync');

    try {
        const res = await fetch('http://localhost:3000/sincronizar', {
            method: 'POST'
        });
        const dados = await res.json().catch(() => ({}));

        if (res.ok) {
            await carregarDados();
            alert(dados.mensagem || 'Sistema sincronizado com sucesso!');
        } else {
            alert(dados.erro || 'Não foi possível sincronizar o sistema.');
        }
    } catch (erro) {
        console.error('Erro ao sincronizar:', erro);
        alert('Erro de conexão ao tentar sincronizar.');
    } finally {
        if (icone) icone.classList.remove('girando-sync');
    }
}

window.onload = carregarDados;

function carregarDadosSalvos() {
    const nomeSalvo = localStorage.getItem('nomeLoja_salvo');
    const cnpjSalvo = localStorage.getItem('cnpjLoja_salvo');

    if (nomeSalvo) {
        document.getElementById('nomeLojaEtiqueta').value = nomeSalvo;
    } else {
        // Valor padrão caso nunca tenha sido salvo
        document.getElementById('nomeLojaEtiqueta').value = 'ER FASHION | MODA FEMININA';
    }

    if (cnpjSalvo) {
        document.getElementById('cnpjLojaEtiqueta').value = cnpjSalvo;
    } else {
        // Valor padrão caso nunca tenha sido salvo
        document.getElementById('cnpjLojaEtiqueta').value = '52.151.773/0001-72';
    }
}

// Chame a função ao carregar a página
window.addEventListener('load', carregarDadosSalvos); 