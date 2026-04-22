let editandoID = null;
let coresDisponiveis = [];
let produtoCarregado = null;
let imagensParaManter = []; // Gerenciamento das fotos atuais

window.onload = async () => {
    try {
        const resIniciais = await fetch('http://localhost:3000/dados-iniciais');
        const dataIniciais = await resIniciais.json();
        coresDisponiveis = dataIniciais.cores || [];

        preencherSelect('categoria_id', dataIniciais.categorias, "Selecione a Categoria");
        preencherSelect('fornecedor', dataIniciais.fornecedores, "Selecione o Fornecedor");
        preencherSelect('tags', dataIniciais.tags, "Selecione a Tag");

        const urlParams = new URLSearchParams(window.location.search);
        const idParaEditar = urlParams.get('id');

        if (idParaEditar) {
            editandoID = idParaEditar;
            await carregarProdutoParaEdicao(idParaEditar);
        } else {
            popularSelectCores(document.querySelector('.v-cor'));
        }
    } catch (e) {
        console.error("Erro ao iniciar página:", e);
        alert("Erro ao conectar com o servidor.");
    }
};

async function carregarProdutoParaEdicao(id) {
    try {
        const res = await fetch('http://localhost:3000/produtos');
        const dados = await res.json();
        const produto = dados.produtos.find(p => p.id == id);

        if (!produto) {
            alert("Produto não encontrado!");
            return;
        }

        produtoCarregado = produto;
        imagensParaManter = [...(produto.imagens || [])];

        // Preencher Campos Básicos
        document.getElementById('nome').value = produto.nome || '';
        document.getElementById('colecao').value = produto.colecao || '';
        document.getElementById('categoria_id').value = produto.categoria_id || '';
        document.getElementById('subcategoria').value = produto.subcategoria || '';
        document.getElementById('preco_compra').value = produto.preco_compra || '';
        document.getElementById('preco').value = produto.preco || '';
        document.getElementById('preco_promocional').value = produto.preco_promocional || '';
        document.getElementById('fornecedor').value = produto.fornecedor || '';
        document.getElementById('descricao').value = produto.descricao || '';

        // *** CORREÇÃO DO CAMPO TAGS ***
        const tagSelect = document.getElementById('tags');
        const tagValue = produto.tags?.[0] || '';
        tagSelect.value = tagValue;
        
        // Garante que a tag selecionada apareça (caso o select não reconheça o valor)
        if (tagValue && !Array.from(tagSelect.options).some(opt => opt.value === tagValue)) {
            console.warn(`Tag "${tagValue}" não encontrada nas opções. Adicionando manualmente...`);
            const novaOption = new Option(tagValue, tagValue, true, true);
            tagSelect.appendChild(novaOption);
        }

        // Medidas
        document.getElementById('peso_produto').value = produto.medidas?.peso_produto || '';
        document.getElementById('busto').value = produto.medidas?.busto || '';
        document.getElementById('cintura').value = produto.medidas?.cintura || '';
        document.getElementById('quadril').value = produto.medidas?.quadril || '';
        document.getElementById('comprimento').value = produto.medidas?.comprimento || '';
        document.getElementById('manga').value = produto.medidas?.manga || '';
        document.getElementById('observacoes-medidas').value = produto.medidas?.['observacoes-medidas'] || '';

        renderizarPreviewImagens();
        await renderizarVariacoesEdicao(produto.variacoes);

        document.querySelector('h2').innerHTML = '🚀 Editando Produto: <small>' + (produto.sku || '') + '</small>';
        document.querySelector('button[onclick="salvarProduto()"]').innerText = 'SALVAR ALTERAÇÕES';

        if (produto.criado_em) document.getElementById('criado_em').value = new Date(produto.criado_em).toLocaleDateString();
        if (produto.atualizado_em) document.getElementById('atualizado_em').value = new Date(produto.atualizado_em).toLocaleDateString();

        if (produto.observacoes) document.getElementById('obs_internas').value = produto.observacoes;

    } catch (erro) {
        console.error("Erro ao carregar produto:", erro);
    }
}

// --- AJUSTE NA FUNÇÃO DE PREVIEW PARA NÃO APAGAR AS NOVAS ---
function renderizarPreviewImagens() {
    const previewContainer = document.getElementById('preview-fotos-atuais');
    const inputFotos = document.getElementById('fotos'); // Referência ao input de novas fotos
    if (!previewContainer) return;
    previewContainer.innerHTML = '';

    // 1. Renderiza as Imagens Atuais (Salvas no Servidor)
    if (imagensParaManter.length > 0) {
        const title = document.createElement('h4'); title.innerText = 'Imagens Atuais:';
        previewContainer.appendChild(title);
        imagensParaManter.forEach((imgUrl, index) => {
            const wrap = document.createElement('div');
            wrap.style.position = 'relative'; wrap.style.display = 'inline-block'; wrap.style.marginRight = '10px';
            wrap.innerHTML = `
                        <img src="http://localhost:3000/${imgUrl}" style="width:80px; height:80px; object-fit:cover; border-radius:8px;">
                        <button type="button" onclick="removerFotoExistente(${index})" style="position:absolute; top:-5px; right:-5px; background:red; color:white; border:none; border-radius:50%; width:20px; height:20px; cursor:pointer;">×</button>
                    `;
            previewContainer.appendChild(wrap);
        });
    }

    // 2. Renderiza as Novas Fotos (que estão selecionadas no input agora)
    if (inputFotos && inputFotos.files.length > 0) {
        const h4 = document.createElement('h4'); h4.innerText = 'Novas fotos selecionadas:';
        previewContainer.appendChild(h4);

        Array.from(inputFotos.files).forEach(file => {
            const reader = new FileReader();
            reader.onload = function (e) {
                const img = document.createElement('img');
                img.src = e.target.result;
                img.style.width = "80px"; img.style.height = "80px";
                img.style.objectFit = "cover"; img.style.borderRadius = "8px";
                img.style.marginRight = "10px"; img.style.border = "2px dashed #28a745";
                previewContainer.appendChild(img);
            }
            reader.readAsDataURL(file);
        });
    }
}

function removerFotoExistente(index) {
    imagensParaManter.splice(index, 1);
    renderizarPreviewImagens(); // Agora ele chama a função que redesenha TUDO (atuais e novas)
}

document.addEventListener('DOMContentLoaded', () => {
    const inputFotos = document.getElementById('fotos');
    if (inputFotos) {
        inputFotos.addEventListener('change', function () {
            renderizarPreviewImagens(); // Apenas chama a função centralizada
        });
    }
});

// --- MANTENDO SUAS FUNÇÕES DE VARIAÇÕES E AUXILIARES EXATAMENTE IGUAIS ---
async function renderizarVariacoesEdicao(variacoes) {
    if (!variacoes || variacoes.length === 0) return;

    const lista = document.getElementById('listaVariacoes');
    lista.innerHTML = '';

    const coresAgrupadas = {};
    variacoes.forEach(v => {
        if (!coresAgrupadas[v.cor]) coresAgrupadas[v.cor] = [];
        coresAgrupadas[v.cor].push(v);
    });

    for (const cor of Object.keys(coresAgrupadas)) {
        addNovaCor();

        const cards = document.querySelectorAll('.variacao-card');
        const cardAtual = cards[cards.length - 1];
        const selectCor = cardAtual.querySelector('.v-cor');
        const selectGrade = cardAtual.querySelector('.v-grade');

        // IMPORTANTE: Define a cor
        selectCor.value = cor;

        const tamanhosExistentes = coresAgrupadas[cor].map(v => v.tamanho);

        // Lógica de identificação da grade
        if (tamanhosExistentes.some(t => ['ÚNICO', 'P', 'M', 'G'].includes(t))) {
            selectGrade.value = 'pp-g3';
        } else if (tamanhosExistentes.some(t => parseInt(t) > 40)) {
            selectGrade.value = 'numeracao';
        } else {
            selectGrade.value = 'sapatos';
        }

        // Gera a grade visualmente
        gerarGrade(selectGrade, tamanhosExistentes);

        // Preenche o estoque nos inputs criados
        coresAgrupadas[cor].forEach(v => {
            const inputEstoque = cardAtual.querySelector(`.v-estoque[data-tamanho="${v.tamanho}"]`);
            if (inputEstoque) {
                inputEstoque.value = v.estoque;
                // Garante que o input apareça
                inputEstoque.style.display = 'block';
                inputEstoque.parentElement.classList.add('ativo');
            }
        });
    }
}

function preencherSelect(id, lista, textoPadrao) {
    const el = document.getElementById(id);
    if (!el) return;
    
    el.innerHTML = `<option value="">${textoPadrao}</option>`;
    
    lista.forEach(item => {
        const valor = item.id || item.nome || item;
        const texto = item.nome || item;
        el.innerHTML += `<option value="${valor}">${texto}</option>`;
    });
}

function popularSelectCores(selectElement) {
    if (!selectElement) return;
    const valorAtual = selectElement.value;
    selectElement.innerHTML = '<option value="">Selecione a Cor</option>';
    coresDisponiveis.forEach(c => {
        selectElement.innerHTML += `<option value="${c.nome}">${c.nome}</option>`;
    });
    selectElement.value = valorAtual;
}

function gerarGrade(selectElement, tamanhosAtivosAnteriores = []) {
    const card = selectElement.closest('.variacao-card');
    const gridTamanhos = card.querySelector('.grid-tamanhos');
    const grade = selectElement.value;
    gridTamanhos.innerHTML = '';

    if (!grade) return;

    let tamanhosParaExibir = [];
    if (grade === 'pp-g3') {
        tamanhosParaExibir = ['ÚNICO', 'PP', 'P', 'M', 'G', 'GG', 'G1', 'G2', 'G3'];
    } else if (grade === 'sapatos') {
        tamanhosParaExibir = ['34', '35', '36', '37', '38', '39', '40'];
    } else if (grade === 'numeracao') {
        tamanhosParaExibir = ['34', '36', '38', '40', '42', '44', '46', '48', '50', '52', '54'];
    }

    // 🔥 Puxa preço padrão do topo como sugestão
    const precoPadraoVenda = parseFloat(document.getElementById('preco')?.value) || 89.90;
    const precoPadraoCompra = parseFloat(document.getElementById('preco_compra')?.value) || 50.00;

    tamanhosParaExibir.forEach(tam => {
        const div = document.createElement('div');
        div.className = 'tamanho-item';
        const estaAtivo = tamanhosAtivosAnteriores.includes(tam);
        if (estaAtivo) div.classList.add('ativo');

        div.innerHTML = `
            <span class="tamanho-label" onclick="toggleTamanho(this)">${tam}</span>
            <div class="inputs-variacao" style="${estaAtivo ? 'display:block' : 'display:none'}">
                <label>Qtd</label>
                <input type="number" class="v-estoque" data-tamanho="${tam}" placeholder="0" min="0">
                <label>Compra R$</label>
                <input type="number" class="v-preco-compra" data-tamanho="${tam}" step="0.01" value="${precoPadraoCompra.toFixed(2)}">
                <label>Venda R$</label>
                <input type="number" class="v-preco-venda" data-tamanho="${tam}" step="0.01" value="${precoPadraoVenda.toFixed(2)}">
            </div>
        `;
        gridTamanhos.appendChild(div);
    });
}

// Função para ativar/desativar o tamanho ao clicar
function toggleTamanho(labelElement) {
    const container = labelElement.parentElement;
    const inputsDiv = container.querySelector('.inputs-variacao');

    container.classList.toggle('ativo');
    inputsDiv.style.display = container.classList.contains('ativo') ? 'block' : 'none';

    if (!container.classList.contains('ativo')) {
        // Limpa valores se desativar
        container.querySelectorAll('input').forEach(input => input.value = '');
    }
}

function addNovaCor() {
    const lista = document.getElementById('listaVariacoes');
    const cardsExistentes = document.querySelectorAll('.variacao-card');

    let ultimaGrade = "";
    let tamanhosSelecionados = [];

    // Se já existe uma cor, vamos descobrir o que o usuário selecionou nela
    if (cardsExistentes.length > 0) {
        const ultimoCard = cardsExistentes[cardsExistentes.length - 1];
        ultimaGrade = ultimoCard.querySelector('.v-grade').value;

        // Pega apenas os tamanhos que o usuário ativou no card anterior
        ultimoCard.querySelectorAll('.tamanho-item.ativo').forEach(item => {
            tamanhosSelecionados.push(item.querySelector('.v-estoque').dataset.tamanho);
        });
    }

    // [Seu template original de botões...]
    const template = `
    <div class="variacao-card">
        <div class="variacao-header">
            <div class="field-group"><label>Cor</label><select class="v-cor"></select></div>
            <div class="field-group"><label>Tipo de Grade</label>
                <select class="v-grade" onchange="gerarGrade(this)">
                    <option value="">Selecione a Grade...</option>
                    <option value="pp-g3">Vestuário (Único, P ao G3)</option>
                    <option value="sapatos">Sapatos (34 ao 40)</option>
                    <option value="numeracao">Numeração (34 ao 52)</option>
                </select>
            </div>
           ${lista.children.length > 0 ? '<button type="button" class="btn-remove" onclick="this.closest(\'.variacao-card\').remove()"><i class="bi bi-trash3"></i></button>' : ''}
        </div>
        <div class="grid-tamanhos"></div>
    </div>`;

    lista.insertAdjacentHTML('beforeend', template);

    const todosCards = lista.querySelectorAll('.variacao-card');
    const cardNovo = todosCards[todosCards.length - 1];

    popularSelectCores(cardNovo.querySelector('.v-cor'));

    // Aplica a grade anterior e "acende" os mesmos tamanhos
    if (ultimaGrade) {
        const selectGrade = cardNovo.querySelector('.v-grade');
        selectGrade.value = ultimaGrade;
        gerarGrade(selectGrade, tamanhosSelecionados);
    }
}

async function salvarProduto() {
    if (!document.getElementById('nome').value) { 
        alert("Nome é obrigatório"); 
        return; 
    }

    const variacoes = [];
    document.querySelectorAll('.variacao-card').forEach(card => {
        const cor = card.querySelector('.v-cor').value;
        card.querySelectorAll('.tamanho-item.ativo').forEach(item => {
            const tamanho = item.querySelector('.v-estoque').dataset.tamanho;
            const estoqueInput = item.querySelector('.v-estoque');
            const compraInput = item.querySelector('.v-preco-compra');
            const vendaInput = item.querySelector('.v-preco-venda');

            if (cor && estoqueInput.value !== "") {
                variacoes.push({
                    cor: cor,
                    tamanho: tamanho,
                    estoque: parseInt(estoqueInput.value) || 0,
                    preco_compra: parseFloat(compraInput.value) || 0,
                    preco_venda: parseFloat(vendaInput.value) || 0
                });
            }
        });
    });

    const dados = {
        id: editandoID || null,
        nome: document.getElementById('nome').value,
        colecao: document.getElementById('colecao').value,
        categoria_id: document.getElementById('categoria_id').value,
        subcategoria: document.getElementById('subcategoria').value,
        sku: produtoCarregado ? produtoCarregado.sku : '',
        // 🔥 Preços gerais continuam como fallback
        preco_compra: parseFloat(document.getElementById('preco_compra').value) || 0,
        preco: parseFloat(document.getElementById('preco').value) || 0,
        preco_promocional: parseFloat(document.getElementById('preco_promocional').value) || 0,
        tags: [document.getElementById('tags').value],
        fornecedor: document.getElementById('fornecedor').value,
        descricao: document.getElementById('descricao').value,
        imagens: imagensParaManter,
        imagem_principal: imagensParaManter.length > 0 ? imagensParaManter[0] : '',
        variacoes: variacoes, // 🔥 AGORA COM PREÇOS POR TAMANHO!
        medidas: {
            peso_produto: parseFloat(document.getElementById('peso_produto').value) || 0,
            busto: document.getElementById('busto').value,
            cintura: document.getElementById('cintura').value,
            quadril: document.getElementById('quadril').value,
            comprimento: document.getElementById('comprimento').value,
            manga: document.getElementById('manga').value,
            "observacoes-medidas": document.getElementById('observacoes-medidas').value
        },
        status_produto: "status_ativo",
        observacoes: document.getElementById('obs_internas').value,
        criado_em: produtoCarregado ? produtoCarregado.criado_em : new Date().toISOString(),
        atualizado_em: new Date().toISOString()
    };

    // ... resto do código de upload e fetch permanece IGUAL ...
    const formData = new FormData();
    const inputFotos = document.getElementById('fotos');
    for (let i = 0; i < inputFotos.files.length; i++) {
        formData.append('fotos', inputFotos.files[i]);
    }
    formData.append('dados', JSON.stringify(dados));

    try {
        const url = editandoID ? 'http://localhost:3000/atualizar-produto' : 'http://localhost:3000/adicionar-produto';
        const res = await fetch(url, { method: 'POST', body: formData });
        const info = await res.json();
        if (info.sucesso) {
            alert(editandoID ? "✅ Produto atualizado com preços por tamanho!" : "✅ Produto cadastrado com preços por tamanho!");
            window.location.href = 'lista-produtos.html';
        } else { 
            alert("Erro: " + info.erro); 
        }
    } catch (err) { 
        alert("Erro ao salvar."); 
    }
}