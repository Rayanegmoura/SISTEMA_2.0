let todosOsProdutos = [];

async function carregarDados() {
    try {
        const response = await fetch('http://localhost:3000/produtos');
        const dados = await response.json();
        todosOsProdutos = dados.produtos;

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
        tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;">Nenhum produto encontrado.</td></tr>';
        return;
    }

    produtos.forEach(p => {
        const estoqueTotal = p.variacoes.reduce((acc, v) => acc + parseInt(v.estoque || 0), 0);

        // 1. Lógica de Status (Adicionado Esgotado)
        let statusClass = 'status-normal';
        let statusTexto = 'Normal';
        if (estoqueTotal <= 0) { statusClass = 'status-critical'; statusTexto = 'Esgotado'; }
        else if (estoqueTotal <= 2) { statusClass = 'status-critical'; statusTexto = 'Crítico'; }
        else if (estoqueTotal < 5) { statusClass = 'status-low'; statusTexto = 'Baixo'; }

        // 2. Lógica de Preço (Promoção com visual De/Por)
        const isPromo = p.preco_promocional && parseFloat(p.preco_promocional) > 0;
        let htmlPreco = `<span class="price-text">${formatarMoeda(p.preco)}</span>`;

        if (isPromo) {
            htmlPreco = `
            <div style="display: flex; flex-direction: column; line-height: 1.1;">
                <small style="text-decoration: line-through; color: var(--text-sub); font-size: 0.85em;">
                    ${formatarMoeda(p.preco)}
                </small>
                <strong style="color: #e74c3c;">
                    ${formatarMoeda(p.preco_promocional)}
                </strong>
            </div>`;
        }

        // Usar status_produto (ativo = visível, pausado = invisível, arquivado = especial)
        const isPausado = p.status_produto === 'status_pausado';
        const isArquivado = p.status_produto === 'status_arquivado';
        const tr = document.createElement('tr');

        // Aplica as cores de fundo e opacidade para pausado ou esgotado
        if (isPausado || isArquivado) {
            tr.classList.add('linha-pausada');
        } else if (estoqueTotal <= 0) {
            tr.style.opacity = '0.5';
            tr.style.backgroundColor = '#f9f9f9';
        } else if (isPromo) {
            tr.style.backgroundColor = '#fffafb';
        }

        // Lógica do ícone do Olho baseada em status_produto
        let iconeOlho = 'bi-eye';
        let corOlho = '';
        let tituloOlho = 'Ativar/Desativar Visibilidade';

        if (p.status_produto === 'status_pausado') {
            iconeOlho = 'bi-eye-slash';
            corOlho = 'color: var(--text-sub);';
            tituloOlho = 'Produto pausado (clique para ativar)';
        } else if (p.status_produto === 'status_arquivado') {
            iconeOlho = 'bi-archive';
            corOlho = 'color: var(--danger);';
            tituloOlho = 'Produto arquivado (não editável)';
        } else {
            tituloOlho = 'Produto ativo (clique para pausar)';
        }

        const detalhesEstoque = p.variacoes.map(v => `${v.nome}: ${v.estoque}`).join('\n');

        tr.innerHTML = `
    <td>${p.id.substring(0, 8)}</td>
    <td style="color:var(--text-sub)"><strong>${p.sku}</strong></td>
    <td>
        <div style="display:flex; align-items:center; gap:10px;">
            <img src="http://localhost:3000/${p.imagem_principal}" 
                 onerror="this.src='https://placehold.co/40x40?text=S/F'" 
                 width="35" height="35" style="border-radius:6px; object-fit:cover;">
            <strong>${p.nome}</strong>
        </div>
    </td>
    <td>${p.categoria_id}</td>
    <td>${htmlPreco}</td>
    <td style="color:var(--text-sub)">${formatarMoeda(p.preco_compra)}</td>
    <td class="stock-info">
        <strong>${estoqueTotal}</strong> <small>un</small>
    </td>
    <td><span class="status-badge ${statusClass}">${statusTexto}</span></td>
    <td>
        <div style="display:flex; gap:5px;">
            <button class="btn-action" title="Imprimir" onclick="imprimir('${p.id}')">
                <i class="bi bi-printer"></i>
            </button>

            <button class="btn-action" title="Estoque" onclick="abrirModalEstoque('${p.id}')">
                <i class="bi bi-box-seam"></i>
            </button>

            <button class="btn-action" title="Promoção" onclick="abrirPromocao('${p.id}')">
                <i class="bi bi-tag" style="${isPromo ? 'color: var(--warning)' : ''}"></i>
            </button>

            <button class="btn-action" title="Marketing/Redes Sociais" onclick="abrirModalMarketing('${p.id}')">
                <i class="bi bi-megaphone" style="${p.status_postagem === 'sim' ? 'color: #0d6efd' : ''}"></i>
            </button>

            <button class="btn-action" title="${tituloOlho}" onclick="alterarStatus('${p.id}')" ${isArquivado ? 'disabled' : ''}>
                <i class="bi ${iconeOlho}" style="${corOlho}"></i>
            </button>

            <button class="btn-action" title="Editar" onclick="editarProduto('${p.id}')" ${isArquivado ? 'disabled' : ''}>
                <i class="bi bi-pencil"></i>
            </button>

            <button class="btn-action" title="Excluir" onclick="deletarProduto('${p.id}')" style="color:var(--danger)" ${isArquivado ? 'disabled' : ''}>
                <i class="bi bi-trash3"></i>
            </button>
        </div>
    </td>
`;
        tbody.appendChild(tr);
    });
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

// Busca
document.getElementById('inputBusca').addEventListener('input', (e) => {
    const termo = e.target.value.toLowerCase();
    const filtrados = todosOsProdutos.filter(p =>
        p.nome.toLowerCase().includes(termo) ||
        p.sku.toLowerCase().includes(termo) ||
        p.id.toLowerCase().includes(termo)
    );
    renderizarTabela(filtrados);
});

// Filtro Categorias
function filtrarCategoria(catId, btn) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const filtrados = (catId === 'todas') ? todosOsProdutos : todosOsProdutos.filter(p => p.categoria_id === catId);
    renderizarTabela(filtrados);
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
            const resRedes = await fetch('/redes-sociais.json');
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


window.onload = carregarDados;