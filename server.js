const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors()); // Permite requisições de outros domínios (ex: se o HTML estiver em outro servidor)
app.use(express.json());
app.use(express.static(path.join(__dirname))); // Serve arquivos estáticos (como produtos.json, imagens, etc.)

// Configuração do Multer para upload de imagens
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = path.join(__dirname, 'uploads', 'produtos');
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        const timestamp = Date.now();
        const ext = path.extname(file.originalname);
        cb(null, `${timestamp}-${file.originalname}`);
    }
});
const upload = multer({ storage });

// Caminho do arquivo produtos.json
const produtosPath = path.join(__dirname, 'produtos.json');

// Função auxiliar para ler o JSON
function lerProdutos() {
    try {
        const data = fs.readFileSync(produtosPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Erro ao ler produtos.json:', err);
        return { produtos: [], categorias: [], cores: [], tamanhos: [], tags: [], fornecedores: [], redes_sociais: [] };
    }
}

// Função auxiliar para salvar o JSON
function salvarProdutos(dados) {
    try {
        fs.writeFileSync(produtosPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar produtos.json:', err);
    }
}

// Endpoint GET /dados-iniciais: Retorna categorias, cores, tamanhos, tags, fornecedores para popular os selects
app.get('/dados-iniciais', (req, res) => {
    const dados = lerProdutos();
    res.json({
        categorias: dados.categorias || [],
        cores: dados.cores || [],
        tamanhos: dados.tamanhos || [],
        tags: dados.tags || [],
        fornecedores: dados.fornecedores || [],
        redes_sociais: dados.redes_sociais || []
    });
});

// Endpoint GET /produtos: Serve o JSON completo (para o site carregar produtos)
app.get('/produtos', (req, res) => {
    const dados = lerProdutos();
    res.json(dados);
});

// Endpoint POST /adicionar-produto: Adiciona um novo produto
app.post('/adicionar-produto', upload.array('fotos', 10), (req, res) => {
    const dados = lerProdutos();
    const produtoData = JSON.parse(req.body.dados);

    // Gerar ID único e SKU base
    const id = uuidv4();
    const categoriaPrefix = produtoData.categoria_id || 'GEN';
    const skuBase = `${categoriaPrefix}${String(dados.produtos.length + 1).padStart(4, '0')}`;

    // Processar variações e gerar SKUs para cada uma
    const variacoes = produtoData.variacoes.map((v, index) => {
        const corSigla = dados.cores.find(c => c.nome === v.cor)?.sigla || 'XX';
        const tamanhoSigla = dados.tamanhos.find(t => t.nome === v.tamanho)?.sigla || v.tamanho.substring(0, 2).toUpperCase();
        return {
            cor: v.cor,
            tamanho: v.tamanho,
            estoque: v.estoque,
            sku_variacao: `${skuBase}${corSigla}${tamanhoSigla}`
        };
    });

    // Caminhos das imagens
    const imagens = req.files ? req.files.map(file => `uploads/produtos/${file.filename}`) : [];
    const imagemPrincipal = imagens.length > 0 ? imagens[0] : '';

    // Montar o produto completo (seguindo a estrutura do JSON)
    const novoProduto = {
        id: id,
        nome: produtoData.nome,
        colecao: produtoData.colecao,
        categoria_id: produtoData.categoria_id,
        subcategoria: produtoData.subcategoria,
        sku: skuBase,
        preco_compra: produtoData.preco_compra,
        preco: produtoData.preco,
        preco_promocional: produtoData.preco_promocional,
        tags: produtoData.tags ? [produtoData.tags] : [], // Ajuste para array
        fornecedor: produtoData.fornecedor,
        descricao: produtoData.descricao,
        variacoes: variacoes,
        medidas: produtoData.medidas,
        imagem_principal: imagemPrincipal,
        imagens: imagens,
        marketing: {
            postado: false,
            data_programada: '',
            notas: '',
            redes_sociais: []
        },
        status_produto: 'ativo', // Padrão
        observacoes: '',
        criado_em: new Date().toISOString(),
        atualizado_em: new Date().toISOString()
    };

    // Adicionar ao array de produtos
    dados.produtos.push(novoProduto);
    salvarProdutos(dados);

    res.json({ sucesso: true, sku: skuBase, id: id });
});

// Endpoint POST /atualizar-produto: Atualiza um produto existente
app.post('/atualizar-produto', upload.array('fotos', 10), (req, res) => {
    const dados = lerProdutos();
    const produtoData = JSON.parse(req.body.dados);
    const produtoIndex = dados.produtos.findIndex(p => p.id === produtoData.id);

    if (produtoIndex === -1) {
        return res.json({ sucesso: false, erro: 'Produto não encontrado.' });
    }

    // Processar variações (similar ao adicionar)
    const variacoes = produtoData.variacoes.map(v => {
        const corSigla = dados.cores.find(c => c.nome === v.cor)?.sigla || 'XX';
        const tamanhoSigla = dados.tamanhos.find(t => t.nome === v.tamanho)?.sigla || v.tamanho.substring(0, 2).toUpperCase();
        return {
            cor: v.cor,
            tamanho: v.tamanho,
            estoque: v.estoque,
            sku_variacao: `${dados.produtos[produtoIndex].sku}${corSigla}${tamanhoSigla}`
        };
    });

    // Novas imagens (se enviadas)
    const novasImagens = req.files ? req.files.map(file => `uploads/produtos/${file.filename}`) : [];
    const imagensAtuais = dados.produtos[produtoIndex].imagens || [];
    const todasImagens = [...imagensAtuais, ...novasImagens];

    // Atualizar o produto
    dados.produtos[produtoIndex] = {
        ...dados.produtos[produtoIndex],
        nome: produtoData.nome,
        colecao: produtoData.colecao,
        categoria_id: produtoData.categoria_id,
        subcategoria: produtoData.subcategoria,
        preco_compra: produtoData.preco_compra,
        preco: produtoData.preco,
        preco_promocional: produtoData.preco_promocional,
        tags: produtoData.tags ? [produtoData.tags] : [],
        fornecedor: produtoData.fornecedor,
        descricao: produtoData.descricao,
        variacoes: variacoes,
        medidas: produtoData.medidas,
        imagens: todasImagens,
        imagem_principal: todasImagens.length > 0 ? todasImagens[0] : '',
        atualizado_em: new Date().toISOString()
    };

    salvarProdutos(dados);
    res.json({ sucesso: true });
});

// Iniciar o servidor
app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});