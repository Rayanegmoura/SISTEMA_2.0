const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const cors = require('cors');
const app = express();
const PORT = 3000;
const simpleGit = require('simple-git');
const git = simpleGit();
let commitRodando = false;

// ==========================================
// CONFIGURAÇÕES GERAIS DO SERVIDOR
// ==========================================
app.use(cors());
app.use(express.json());
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// ==========================================
// CONFIGURAÇÃO DO MULTER PARA UPLOAD DE IMAGENS
// ==========================================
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

// ==========================================
//  CAMINHOS E FUNÇÕES AUXILIARES PARA PRODUTOS
// ==========================================
const produtosPath = path.join(__dirname, 'json', 'produtos.json');

// ==========================================
//  FUNÇÃO AUXILIAR PARA LER O JSON DE PRODUTOS
// ==========================================
function lerProdutos() {
    try {
        const data = fs.readFileSync(produtosPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Erro ao ler produtos.json:', err);
        return {
            produtos: [],
            categorias: [],
            cores: [],
            tamanhos: [],
            tags: [],
            fornecedores: [],
            redes_sociais: [],
            status_produto: []
        };
    }
}

// ==========================================
//  FUNÇÃO AUXILIAR PARA SALVAR O JSON DE PRODUTOS (COM BACKUP ANTES DE SOBRESCREVER)
// ==========================================
function salvarProdutos(dados) {
    try {
        if (fs.existsSync(produtosPath)) {
            fs.copyFileSync(produtosPath, produtosPath + '.bak');
        }
        fs.writeFileSync(produtosPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar produtos.json:', err);
    }
}

// ==========================================
//  FUNÇÃO COMMIT INTELIGENTE 
// ==========================================
async function commitInteligente(tipo, detalhes, idRef) {
    if (commitRodando) {
        console.log('⏳ Operação em fila: aguardando commit anterior...');
        return;
    }
    commitRodando = true;

    try {
        const timestamp = new Date().toLocaleString('pt-BR');
        const emojiMap = {
            'PRODUTO': '👗',    
            'ESTOQUE': '🔢',    
            'VENDA': '💰',      
            'CORES': '🎨',      
            'TAMANHOS': '📏',  
            'FORNECEDOR': '🚛', 
            'CLIENTE': '💎',    
            'PEDIDO': '🛍️',     
            'CONFIG': '🛠️'     
        };
        const emoji = emojiMap[tipo.toUpperCase()] || '✨';
        const idCurto = idRef ? String(idRef).slice(0, 8) : 'S-ID';
        const mensagem = `[${emoji} ${tipo}] ${detalhes} (#${idCurto}) - ${timestamp}`;

        console.log(`\n🚀 Iniciando Backup: ${mensagem}`);

        try {
            await git.pull('origin', 'main');
        } catch (pullError) {
            console.log('ℹ️ Pull ignorado (primeiro commit ou sem alterações remotas)');
        }

        await git.add('.');
        await git.commit(mensagem);
        await git.push('origin', 'main');

        const logGit = await git.log({ n: 1 });
        const hash = logGit.latest?.hash?.slice(0, 7) || 'hash-error';
        
        console.log(`✅ SINCRO: OK! [Hash: ${hash}]`);
        console.log(`🌍 Link: https://github.com/Rayanegmoura/SISTEMA_2.0/commit/${logGit.latest?.hash}`);

    } catch (error) {
        if (error.message.includes('nothing to commit')) {
            console.log('ℹ️ Sem alterações detectadas para backup.');
        } else {
            console.error('❌ Erro Crítico no Git:', error.message);
            console.log('📢 O sistema continuará funcionando apenas localmente.');
        }
    } finally {
        commitRodando = false;
    }
}

// ==========================================
// CAMINHOS E FUNÇÕES AUXILIARES PARA FORNECEDORES
// ==========================================
const fornecedoresPath = path.join(__dirname, 'json', 'fornecedores.json');

// Nova função para ler Fornecedores
function lerFornecedores() {
    try {
        if (!fs.existsSync(fornecedoresPath)) {
            const estruturaInicial = {
                status_fornecedor: [
                    { "id": "status_confiavel", "nome": "Confiável", "cor": "#10b981" },
                    { "id": "status_atraso", "nome": "Atrasa Entrega", "cor": "#f59e0b" },
                    { "id": "status_nao_entrega", "nome": "Não Entrega", "cor": "#ef4444" },
                    { "id": "status_analise", "nome": "Em Análise", "cor": "#64748b" }
                ],
                fornecedores: []
            };
            fs.writeFileSync(fornecedoresPath, JSON.stringify(estruturaInicial, null, 2));
            return estruturaInicial;
        }
        const data = fs.readFileSync(fornecedoresPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Erro ao ler fornecedores:', err);
        return { status_fornecedor: [], fornecedores: [] };
    }
}

// ==========================================
// FUNÇÃO AUXILIAR PARA SALVAR O JSON DE FORNECEDORES
// ==========================================
function salvarFornecedores(dados) {
    try {
        fs.writeFileSync(fornecedoresPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar fornecedores.json:', err);
    }
}

// ==========================================
//  FUNÇÃO AUXILIAR PARA GERAR O PRÓXIMO SKU COM BASE NA CATEGORIA E VARIAÇÕES
// ==========================================
function gerarProximoSku(categoriaId, dados) {
    const prefixo = categoriaId || 'GEN';
    
    const skusExistentes = dados.produtos
        .map(p => p.sku)
        .filter(sku => sku && sku.startsWith(prefixo))
        .map(sku => parseInt(sku.replace(prefixo, ''))) 
        .filter(num => !isNaN(num)); 

    
    const maiorNumero = skusExistentes.length > 0 ? Math.max(...skusExistentes) : 0;
    const proximoNumero = maiorNumero + 1;
    return `${prefixo}${String(proximoNumero).padStart(4, '0')}`;
}

// ==========================================
//   FUNÇÃO AUXILIAR PARA MAPEAR TAGS POR NOME EM VEZ DE ID 
// ==========================================
function mapearTagsParaNomes(tagsIds, dados) {
    if (!Array.isArray(tagsIds)) return [];
    return tagsIds.map(tagId => {
        const tagObj = dados.tags.find(t => t.id === tagId);
        return tagObj ? tagObj.nome : tagId;
    });
}

// ==========================================
//   ENDPOINTS PRINCIPAIS PARA PRODUTOS E DADOS INICIAIS
// ==========================================
app.get('/dados-iniciais', (req, res) => {
    const dados = lerProdutos();

    const dadosFornecedores = lerFornecedores();

    res.json({
        categorias: dados.categorias || [],
        cores: dados.cores || [],
        tamanhos: dados.tamanhos || [],
        tags: dados.tags || [],
        fornecedores: dadosFornecedores.fornecedores || [],
        redes_sociais: dados.redes_sociais || [],
        status_produto: dados.status_produto || []
    });
});

// ==========================================
//   ENDPOINT PARA LISTAR PRODUTOS
// ==========================================
app.get('/produtos', (req, res) => {
    const dados = lerProdutos();
    res.json(dados);
});

// ==========================================
//   ENDPOINT PARA LISTAR FORNECEDORES
// ==========================================
app.get('/fornecedores', (req, res) => {
    const dados = lerFornecedores();
    res.json(dados);
});

// ==========================================
//   ENDPOINT POST ADICIONAR PRODUTO
// ==========================================
app.post('/adicionar-produto', upload.array('fotos', 10), (req, res) => {
    const dados = lerProdutos();
    const produtoData = JSON.parse(req.body.dados);

    const id = uuidv4();
    const skuBase = gerarProximoSku(produtoData.categoria_id, dados);

    const variacoes = produtoData.variacoes.map((v) => {
        const corSigla = dados.cores.find(c => c.nome === v.cor)?.sigla || 'XX';
        const tamanhoSigla = dados.tamanhos.find(t => t.nome === v.tamanho)?.sigla || v.tamanho.substring(0, 2).toUpperCase();
        return {
            cor: v.cor,
            tamanho: v.tamanho,
            estoque: v.estoque,
            sku_variacao: `${skuBase}${corSigla}${tamanhoSigla}`
        };
    });

    const imagens = req.files ? req.files.map(file => `uploads/produtos/${file.filename}`) : [];
    const imagemPrincipal = imagens.length > 0 ? imagens[0] : '';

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
        tags: mapearTagsParaNomes(produtoData.tags, dados),
        fornecedor: produtoData.fornecedor,
        descricao: produtoData.descricao,
        variacoes: variacoes,
        medidas: produtoData.medidas || {},
        imagem_principal: imagemPrincipal,
        imagens: imagens,
        marketing: produtoData.marketing || { postado: false, data_programada: '', notas: '', redes_sociais: [] },
        status_produto: produtoData.status_produto || 'status_ativo',
        observacoes: produtoData.observacoes || '',
        criado_em: produtoData.criado_em || new Date().toISOString(),
        atualizado_em: produtoData.atualizado_em || new Date().toISOString()
    };

    dados.produtos.push(novoProduto);
    salvarProdutos(dados);

    const idRef = id;
    commitInteligente('PRODUTO', `Criou: ${produtoData.nome}`, idRef);

    res.json({ sucesso: true, sku: skuBase, id: id });
});

// ==========================================
//  ENDPOINT POST ATUALIZAR PRODUTO 
// ==========================================
app.post('/atualizar-produto', upload.array('fotos', 10), (req, res) => {
    const dados = lerProdutos();
    const produtoData = JSON.parse(req.body.dados);
    const produtoIndex = dados.produtos.findIndex(p => p.id === produtoData.id);

    if (produtoIndex === -1) {
        return res.json({ sucesso: false, erro: 'Produto não encontrado.' });
    }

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

    const novasImagens = req.files ? req.files.map(file => `uploads/produtos/${file.filename}`) : [];
    const imagensAtuais = dados.produtos[produtoIndex].imagens || [];
    const todasImagens = [...imagensAtuais, ...novasImagens];

    dados.produtos[produtoIndex] = {
        ...dados.produtos[produtoIndex],
        nome: produtoData.nome,
        colecao: produtoData.colecao,
        categoria_id: produtoData.categoria_id,
        subcategoria: produtoData.subcategoria,
        preco_compra: produtoData.preco_compra,
        preco: produtoData.preco,
        preco_promocional: produtoData.preco_promocional,
        tags: mapearTagsParaNomes(produtoData.tags, dados),
        fornecedor: produtoData.fornecedor,
        descricao: produtoData.descricao,
        variacoes: variacoes,
        medidas: produtoData.medidas || {},
        imagens: todasImagens,
        imagem_principal: todasImagens.length > 0 ? todasImagens[0] : '',
        marketing: produtoData.marketing || { postado: false, data_programada: '', notas: '', redes_sociais: [] },
        status_produto: produtoData.status_produto || 'status_ativo',
        observacoes: produtoData.observacoes || '',
        atualizado_em: produtoData.atualizado_em || new Date().toISOString()
    };

    salvarProdutos(dados);
    commitInteligente('PRODUTO', `Editou: ${produtoData.nome}`, produtoData.id);

    res.json({ sucesso: true });
});

// ==========================================
//  CONFIGURAÇÕES DO SISTEMA - CAMINHO E FUNÇÕES AUXILIARES
// ==========================================

const configuracoesPath = path.join(__dirname, 'json', 'configuracoes.json');

// ==========================================
//  FUNÇÕES AUXILIARES PARA CONFIGURAÇÕES DO SISTEMA
// ==========================================
function lerConfiguracoes() {
    try {
        if (!fs.existsSync(configuracoesPath)) {
            const inicial = {
                site_em_manutencao: false,
                modo_vip: false,
                senha_vip: "CLIENTEVIP2026",
                vip_comeca_em: "",
                vip_expira_em: "",
                exibir_alerta: false,
                mensagem_alerta: "",
                mensagens_anuncio: [
                    "Peça pelo WhatsApp: (21) 98720-9252",
                    "Horário: Seg-Sáb 10h às 19h"
                ]
            };
            fs.writeFileSync(configuracoesPath, JSON.stringify(inicial, null, 2));
            return inicial;
        }
        return JSON.parse(fs.readFileSync(configuracoesPath, 'utf8'));
    } catch (err) {
        console.error('Erro ao ler configuracoes.json:', err);
        return {
            site_em_manutencao: false,
            modo_vip: false,
            senha_vip: "CLIENTEVIP2026",
            vip_comeca_em: "",
            vip_expira_em: "",
            exibir_alerta: false,
            mensagem_alerta: "",
            mensagens_anuncio: ["Peça pelo WhatsApp: (21) 98720-9252"]
        };
    }
}

// ==========================================
//  ENDPOINT POST PARA SALVAR CONFIGURAÇÕES DO SISTEMA (COM COMMIT AUTOMÁTICO)
// ==========================================
app.post('/salvar-configuracoes', (req, res) => {
    try {
        const config = req.body;
        fs.writeFileSync(configuracoesPath, JSON.stringify(config, null, 2));
        res.json({ sucesso: true });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

// ==========================================
//  ENDPOINT GET PARA OBTER CONFIGURAÇÕES DO SISTEMA
// ==========================================
app.get('/obter-configuracoes', (req, res) => {
    res.json(lerConfiguracoes());
});

// ==========================================
//  ENDPOINT DELETE PARA DELETAR PRODUTO 
// ==========================================
app.delete('/deletar-produto/:id', (req, res) => {
    const dados = lerProdutos();
    const id = req.params.id;
    const index = dados.produtos.findIndex(p => p.id === id);

    if (index === -1) {
        return res.json({ sucesso: false, erro: 'Produto não encontrado.' });
    }

    const produto = dados.produtos[index];
    if (produto.imagens && Array.isArray(produto.imagens)) {
        produto.imagens.forEach(caminhoRelativo => {
            const caminhoAbsoluto = path.join(__dirname, caminhoRelativo);
            if (fs.existsSync(caminhoAbsoluto)) {
                try {
                    fs.unlinkSync(caminhoAbsoluto); 
                } catch (err) {
                    console.error(`Erro ao apagar arquivo: ${caminhoAbsoluto}`, err);
                }
            }
        });
    }
    dados.produtos.splice(index, 1);
    salvarProdutos(dados);
    commitInteligente('PRODUTO', `Deletou: ${dados.produtos[index].nome}`, id);

    res.json({ sucesso: true, mensagem: "Produto e imagens removidos com sucesso!" });
});

// ==========================================
//  FUNÇÃO AUXILIAR PARA GERAR SIGLA ÚNICA PARA CORES
// ==========================================
function gerarSiglaUnica(novaCor) {
    const palavras = novaCor.toUpperCase().trim().split(/\s+/); 
    const siglasExistentes = coresDisponiveis.map(c => c.sigla.toUpperCase());

    let sigla;
    if (palavras.length === 1) {
        const palavra = palavras[0];
        sigla = palavra.charAt(0) + (palavra.charAt(2) || 'X');
    } else if (palavras.length >= 2) {
        sigla = palavras[0].charAt(0) + palavras[1].charAt(0);
    } else {
        sigla = 'XX';
    }

    if (!siglasExistentes.includes(sigla)) {
        return sigla;
    }

    let contador = 1;
    while (siglasExistentes.includes(`${sigla}${contador}`)) {
        contador++;
        if (contador > 99) break;
    }
    return `${sigla}${contador}`;
}

// ==========================================
//  ENDPOINT POST PARA ADICIONAR FORNECEDOR
// ==========================================
app.post('/adicionar-fornecedor', (req, res) => {
    try {
        const dados = lerFornecedores();
        const f = req.body;

        const novoFornecedor = {
            id: uuidv4(),
            nome: f.nome || "Sem Nome",
            telefone: f.telefone || "",
            celular: f.celular || "",
            localizacao: f.localizacao || "",
            instagram: f.instagram || "",
            produto_principal: f.produto_principal || "",
            "total-compra": f["total-compra"] || "R$ 0,00",
            "ultima-compra": f["ultima-compra"] || new Date().toLocaleDateString('pt-BR'),
            avaliacao: f.avaliacao || "0.0",
            status: f.status || "status_confiavel"
        };

        dados.fornecedores.push(novoFornecedor);
        salvarFornecedores(dados);
        commitInteligente('FORNECEDOR', `Novo: ${novoFornecedor.nome}`, novoFornecedor.id);
        res.json({ sucesso: true, fornecedor: novoFornecedor });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao salvar fornecedor" });
    }
});

// ==========================================
//  ENDPOINT DELETE PARA EXCLUIR FORNECEDOR
// ==========================================
app.delete('/excluir-fornecedor/:id', (req, res) => {
    try {
        const idParaRemover = req.params.id;
        let dados = lerFornecedores();

        const totalOriginal = dados.fornecedores.length;
        // Filtra comparando como String para evitar erro de tipo
        dados.fornecedores = dados.fornecedores.filter(f => String(f.id) !== String(idParaRemover));

        if (dados.fornecedores.length === totalOriginal) {
            return res.status(404).json({ sucesso: false, erro: "Fornecedor não encontrado" });
        }

        salvarFornecedores(dados);
        commitInteligente('FORNECEDOR', `Removeu: ${dados.fornecedores.find(f => String(f.id) === String(idParaRemover))?.nome || 'ID ' + idParaRemover}`, idParaRemover);
        res.json({ sucesso: true });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao excluir" });
    }
});

// ==========================================
//  ENDPOINT PUT PARA EDITAR FORNECEDOR
// ==========================================
app.put('/editar-fornecedor/:id', (req, res) => {
    try {
        const idParaEditar = req.params.id;
        const novosDados = req.body;
        let dados = lerFornecedores();

        const index = dados.fornecedores.findIndex(f => String(f.id) === String(idParaEditar));

        if (index !== -1) {
            // Mescla dados mantendo o ID original
            dados.fornecedores[index] = {
                ...dados.fornecedores[index],
                ...novosDados,
                id: idParaEditar
            };
            salvarFornecedores(dados);
            commitInteligente('FORNECEDOR', `Editou: ${dados.fornecedores[index].nome}`, idParaEditar);
            res.json({ sucesso: true });
        } else {
            res.status(404).json({ sucesso: false, erro: "Fornecedor não encontrado para edição" });
        }
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao editar" });
    }
});

// ==========================================
//  CAMINHOS E FUNÇÕES AUXILIARES PARA CLIENTES
// ==========================================
const clientesPath = path.join(__dirname, 'json', 'clientes.json');

// ==========================================
//  FUNÇÃO AUXILIAR PARA LER CLIENTES 
// ==========================================
function lerClientes() {
    try {
        if (!fs.existsSync(clientesPath)) {
            const estruturaInicial = {
                clientes: [],
                vip: [
                    { "id": 0, "nome": "Não VIP" },
                    { "id": 1, "nome": "VIP Bronze" },
                    { "id": 2, "nome": "VIP Prata" },
                    { "id": 3, "nome": "VIP Ouro" },
                    { "id": 4, "nome": "VIP Diamante" },
                    { "id": 5, "nome": "VIP Rubi" }
                ],
                status: [
                    { "id": 1, "nome": "Ativo" },
                    { "id": 2, "nome": "Inativo" },
                    { "id": 3, "nome": "Bloqueado" }
                ]
            };
            fs.writeFileSync(clientesPath, JSON.stringify(estruturaInicial, null, 2));
            return estruturaInicial;
        }
        const data = fs.readFileSync(clientesPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Erro ao ler clientes:', err);
        return { clientes: [], vip: [], status: [] };
    }
}

// ==========================================
// LÓGICA DE RECALCULAR PONTOS E NÍVEL VIP (CORRIGIDA)
// ==========================================
function calcularFidelidadeCliente(totalComprado) {
    let vipId = 0; // Não VIP
    
    // Checagem em ordem decrescente para evitar conflitos de faixas
    if (totalComprado >= 8000) {
        vipId = 5; // VIP Rubi
    } else if (totalComprado >= 5500) {
        vipId = 4; // VIP Diamante
    } else if (totalComprado >= 2800) {
        vipId = 3; // VIP Ouro
    } else if (totalComprado >= 1200) {
        vipId = 2; // VIP Prata
    } else if (totalComprado >= 320) {
        vipId = 1; // VIP Bronze
    }

    // Math.floor garante que R$ 89,9
    const pontos = parseFloat(totalComprado.toFixed(2));

    return { vipId, pontos };
}

// ==========================================
//  ENDPOINT POST PARA ADICIONAR CLIENTE (COM COMMIT AUTOMÁTICO)
// ==========================================
app.post('/adicionar-cliente', (req, res) => {
    try {
        const dados = lerClientes();
        const c = req.body;

        const totalComprado = parseFloat(c.totalComprado) || 0;
        const fidelidade = calcularFidelidadeCliente(totalComprado);

        const novoCliente = {
            id: uuidv4(),
            nome: c.nome || "Sem Nome",
            cpf: c.cpf || "",
            email: c.email || "",
            telefone: c.telefone || "",
            endereco: c.endereco || "",
            dataNascimento: c.dataNascimento || "",
            totalComprado: totalComprado,
            quantidade_compras: parseInt(c.quantidade_compras) || (totalComprado > 0 ? 1 : 0),
            pontos: fidelidade.pontos,
            vip: fidelidade.vipId, // ID calculado dinamicamente
            ultimaCompra: c.ultimaCompra || "",
            statusId: c.statusId || 1
        };

        dados.clientes.push(novoCliente);
        salvarClientes(dados);
        commitInteligente('CLIENTE', `Novo: ${novoCliente.nome}`, novoCliente.id);
        res.json({ sucesso: true, cliente: novoCliente });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao salvar cliente" });
    }
});

// ROTA NO SEU BACK-END (Exemplo usando Express e um banco em memória/JSON ou SQL)
app.put('/clientes/atualizar-gasto/:id', async (req, res) => {
    try {
        const clienteId = req.params.id;
        const { valorNovaCompra } = req.body; // Recebe apenas o valor da nova compra do Front-end

        // 1. Busca a cliente direto no Banco de Dados (Garante o histórico passado real)
        const cliente = await db.buscarClientePorId(clienteId); 
        if (!cliente) {
            return res.status(404).json({ sucesso: false, erro: "Cliente não encontrada" });
        }

        // 2. SOMA PERFEITA: Passado + Futuro
        const totalPassado = parseFloat(cliente.totalComprado || 0);
        const novoTotalComprado = totalPassado + parseFloat(valorNovaCompra);
        const novaQuantidadeCompras = parseInt(cliente.quantidade_compras || 0) + 1;

        // 3. Lógica VIP e Pontos (Math.floor para não arredondar pra cima)
        let vipId = 0;
        if (novoTotalComprado >= 8000) vipId = 5;       // Rubi
        else if (novoTotalComprado >= 5500) vipId = 4;  // Diamante
        else if (novoTotalComprado >= 2800) vipId = 3;  // Ouro
        else if (novoTotalComprado >= 1200) vipId = 2;  // Prata
        else if (novoTotalComprado >= 320) vipId = 1;   // Bronze

        const pontos = Math.floor(novoTotalComprado);

        // 4. Salva tudo atualizado de volta no seu Banco de Dados
        await db.atualizarCliente(clienteId, {
            totalComprado: novoTotalComprado,
            quantidade_compras: novaQuantidadeCompras,
            vip: vipId,
            pontos: pontos
        });

        res.json({ sucesso: true, mensagem: "Histórico e VIP atualizados com sucesso!" });

    } catch (error) {
        res.status(500).json({ sucesso: false, erro: error.message });
    }
});

// ==========================================
//  ENDPOINT PUT PARA EDITAR CLIENTE
// ==========================================
app.put('/editar-cliente/:id', (req, res) => {
    try {
        const idParaEditar = req.params.id;
        const novosDados = req.body;
        let dados = lerClientes();

        const index = dados.clientes.findIndex(c => String(c.id) === String(idParaEditar));

        if (index !== -1) {
            const totalComprado = parseFloat(novosDados.totalComprado) || 0;
            const fidelidade = calcularFidelidadeCliente(totalComprado);

            dados.clientes[index] = {
                ...dados.clientes[index],
                ...novosDados,
                totalComprado: totalComprado,
                pontos: fidelidade.pontos,
                vip: fidelidade.vipId, // Atualiza dinamicamente o ID do nível
                id: idParaEditar
            };
            
            salvarClientes(dados);
            commitInteligente('CLIENTE', `Editou: ${dados.clientes[index].nome}`, idParaEditar);
            res.json({ sucesso: true });
        } else {
            res.status(404).json({ sucesso: false, erro: "Cliente não encontrado para edição" });
        }
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao editar" });
    }
});

// ==========================================
//  FUNÇÃO AUXILIAR PARA SALVAR CLIENTES
// ==========================================
function salvarClientes(dados) {
    try {
        fs.writeFileSync(clientesPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar clientes.json:', err);
    }
}

// ==========================================
//  ENDPOINT GET PARA LISTAR CLIENTES (COM STATUS E VIP)
// ==========================================
app.get('/clientes', (req, res) => {
    const dados = lerClientes();
    res.json(dados);
});

// ==========================================
//  ENDPOINT DELETE PARA EXCLUIR CLIENTE
// ==========================================
app.delete('/excluir-cliente/:id', (req, res) => {
    try {
        const idParaRemover = req.params.id;
        let dados = lerClientes();

        const totalOriginal = dados.clientes.length;
        dados.clientes = dados.clientes.filter(c => String(c.id) !== String(idParaRemover));

        if (dados.clientes.length === totalOriginal) {
            return res.status(404).json({ sucesso: false, erro: "Cliente não encontrado" });
        }

        salvarClientes(dados);

        commitInteligente('CLIENTE', `Removeu cliente ID: ${idParaRemover}`, idParaRemover);

        res.json({ sucesso: true });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao excluir" });
    }
});

// ==========================================
//  CAMINHOS E FUNÇÕES AUXILIARES PARA PEDIDOS
// ==========================================
const pedidosPath = path.join(__dirname, 'json', 'pedidos.json');

// ==========================================
//  FUNÇÃO AUXILIAR PARA LER PEDIDOS
// ==========================================
function lerPedidos() {
    try {
        if (!fs.existsSync(pedidosPath)) {
            const estruturaInicial = {
                status_pedido: [
                    { "id": "confirmado", "nome": "Confirmado" },
                    { "id": "pendente", "nome": "Pendente" },
                    { "id": "transito", "nome": "Em Trânsito" },
                    { "id": "cancelado", "nome": "Cancelado" }
                ],
                tipo_envio: [
                    { "id": "uber_flash", "nome": "Uber Flash" },
                    { "id": "retirada_loja", "nome": "Retirada em Loja" },
                    { "id": "sedex", "nome": "Correios (Sedex)" }
                ],
                formaPagamento: [
                    { "id": "pix", "nome": "Pix" },
                    { "id": "cartao_credito", "nome": "Cartão de Crédito" },
                    { "id": "dinheiro", "nome": "Dinheiro" }
                ],
                pedidos: []
            };
            fs.writeFileSync(pedidosPath, JSON.stringify(estruturaInicial, null, 2));
            return estruturaInicial;
        }
        const data = fs.readFileSync(pedidosPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Erro ao ler pedidos:', err);
        return { status_pedido: [], tipo_envio: [], formaPagamento: [], pedidos: [] };
    }
}

// ==========================================
//  FUNÇÃO AUXILIAR PARA SALVAR PEDIDOS
// ==========================================
function salvarPedidos(dados) {
    try {
        fs.writeFileSync(pedidosPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar pedidos.json:', err);
    }
}

// ==========================================
//  ENDPOINT GET PARA LISTAR PEDIDOS
// ==========================================
app.get('/pedidos', (req, res) => {
    const dados = lerPedidos();
    res.json(dados);
});

// ==========================================
//  ENDPOINT POST PARA ADICIONAR PEDIDO
// ==========================================
app.post('/pedidos', (req, res) => {
    try {
        const dados = lerPedidos();
        const p = req.body;
        const novoPedido = {
            id: uuidv4(),
            clienteId: p.clienteId,
            data: p.data || new Date().toISOString().split('T')[0],
            vendedor: p.vendedor || "ER Fashion - Matriz",
            itens: p.itens || [], 
            subtotal: p.subtotal || 0,        
            frete: parseFloat(p.frete) || 0,  
            cupom: p.cupom || "",             
            desconto: parseFloat(p.desconto) || 0, 
            total: p.total || 0,             
            tipoEnvio: p.tipoEnvio || "Uber Flash",
            formaPagamento: p.formaPagamento || "Pix",
            statusPagamento: p.statusPagamento || "Pendente", 
            status: p.status || "pendente"
        };
        dados.pedidos.push(novoPedido);
        salvarPedidos(dados);
        commitInteligente('PEDIDO', `Novo pedido #${novoPedido.id.slice(0, 8)}`, novoPedido.id);

        res.json({ sucesso: true, pedido: novoPedido });
    } catch (err) {
        console.error('Erro ao processar POST /pedidos:', err);
        res.status(500).json({ sucesso: false, erro: "Erro ao salvar pedido" });
    }
});

// ==========================================
//  ENDPOINT POST PARA ATUALIZAR STATUS DE PEDIDO COM LÓGICA DE ESTOQUE
// ==========================================
app.post('/pedidos/atualizar-status/:id', (req, res) => {
    try {
        const dadosPedidos = lerPedidos();
        const dadosProdutos = lerProdutos();
        const { id } = req.params;
        const { statusPagamento: novoStatusPag, status: novoStatusLog } = req.body;
        console.log("=== ATUALIZANDO STATUS PEDIDO ===");
        console.log("ID do pedido:", id);
        console.log("Novo Status Pagamento:", novoStatusPag);
        console.log("Status Logística:", novoStatusLog);
        const index = dadosPedidos.pedidos.findIndex(p => String(p.id) === String(id));

        if (index !== -1) {
            const pedido = dadosPedidos.pedidos[index];
            const statusAntigoPag = pedido.statusPagamento;
            console.log("Status Antigo:", statusAntigoPag);

            if (String(statusAntigoPag) !== String(novoStatusPag)) {
                console.log("Mudou! Processando estoque...");
                pedido.itens.forEach(itemPedido => {
                    console.log("Item:", itemPedido);
                    const produto = dadosProdutos.produtos.find(p => String(p.id) === String(itemPedido.produtoId));
                    if (produto) {
                        console.log("Produto encontrado:", produto.nome);
                        if (novoStatusPag === "Pago") {
                            console.log(`>> RETIRANDO ${itemPedido.quantidade} unidades`);
                            alterarEstoque(produto, itemPedido, "subtrair");
                        }
                        else if (statusAntigoPag === "Pago") {
                            console.log(`>> DEVOLVENDO ${itemPedido.quantidade} unidades`);
                            alterarEstoque(produto, itemPedido, "devolver");
                        }
                    } else {
                        console.log(">> PRODUTO NÃO ENCONTRADO NO ESTOQUE!");
                    }
                });
                salvarProdutos(dadosProdutos);
            }

            pedido.statusPagamento = novoStatusPag;
            pedido.status = novoStatusLog;

            salvarPedidos(dadosPedidos);
            commitInteligente('PEDIDO', `Status: ${novoStatusLog} (${novoStatusPag})`, id);

            res.json({ sucesso: true });
        } else {
            res.status(404).json({ sucesso: false, erro: "Pedido não encontrado" });
        }
    } catch (err) {
        console.error("Erro no servidor:", err);
        res.status(500).json({ sucesso: false, erro: "Erro interno no servidor" });
    }
});

function alterarEstoque(produto, itemPedido, operacao) {
    const qtd = parseInt(itemPedido.quantidade) || 0;
    const skuAlvo = itemPedido.skuVariacao || itemPedido.sku_variacao || null;

    console.log("Procurando SKU:", skuAlvo);

    if (produto.variacoes && produto.variacoes.length > 0 && skuAlvo) {
        const vIdx = produto.variacoes.findIndex(v => String(v.sku_variacao) === String(skuAlvo));
        console.log("Índice variação encontrada:", vIdx);

        if (vIdx !== -1) {
            if (operacao === "subtrair") {
                produto.variacoes[vIdx].estoque = (parseInt(produto.variacoes[vIdx].estoque) || 0) - qtd;
            } else {
                produto.variacoes[vIdx].estoque = (parseInt(produto.variacoes[vIdx].estoque) || 0) + qtd;
            }
            console.log("Novo estoque variação:", produto.variacoes[vIdx].estoque);
        } else {
            console.log(">> VARIAÇÃO NÃO ENCONTRADA!");
        }
    } else {
        console.log("Produto sem variações ou sem SKU");
        if (operacao === "subtrair") {
            produto.estoque = (parseInt(produto.estoque) || 0) - qtd;
        } else {
            produto.estoque = (parseInt(produto.estoque) || 0) + qtd;
        }
    }
}

// ==========================================
//  ENDPOINT PUT PARA ALTERAR STATUS DO PRODUTO
// ==========================================
app.put('/alterar-status/:id', (req, res) => {
    try {
        const dados = lerProdutos();
        const id = req.params.id;
        const produtoIndex = dados.produtos.findIndex(p => p.id === id);
        if (produtoIndex === -1) {
            return res.status(404).json({ sucesso: false, erro: 'Produto não encontrado.' });
        }
        const statusAtual = dados.produtos[produtoIndex].status_produto;
        if (statusAtual === 'status_arquivado') {
            return res.status(400).json({ sucesso: false, erro: 'Produto arquivado não pode ter o status alterado.' });
        }
        dados.produtos[produtoIndex].status_produto = (statusAtual === 'status_ativo') ? 'status_pausado' : 'status_ativo';
        dados.produtos[produtoIndex].atualizado_em = new Date().toISOString();

        salvarProdutos(dados);
        res.json({ sucesso: true, novoStatus: dados.produtos[produtoIndex].status_produto });
    } catch (err) {
        console.error('Erro ao alterar status:', err);
        res.status(500).json({ sucesso: false, erro: 'Erro interno do servidor.' });
    }
});

// ==========================================
//  ENDPOINT PUT PARA ATUALIZAR ESTOQUE DE VARIAÇÕES
// ==========================================
app.put('/atualizar-estoque/:id', (req, res) => {
    try {
        const dados = lerProdutos();
        const produtoId = req.params.id;
        const produtoIndex = dados.produtos.findIndex(p => p.id === produtoId);

        if (produtoIndex === -1) {
            return res.status(404).json({ erro: 'Produto não encontrado' });
        }

        const { variacoes } = req.body;
        const produto = dados.produtos[produtoIndex];

        variacoes.forEach(v => {
            const variacao = produto.variacoes.find(vari => vari.cor === v.cor && vari.tamanho === v.tamanho);
            if (variacao) {
                variacao.estoque = parseInt(v.estoque) || 0;
            }
        });
        produto.atualizado_em = new Date().toISOString();

        salvarProdutos(dados);
        res.json({ sucesso: true });
    } catch (err) {
        console.error('Erro ao atualizar estoque:', err);
        res.status(500).json({ erro: 'Erro interno do servidor' });
    }
});

// ==========================================
//  ENDPOINT PUT PARA ATUALIZAR PREÇO PROMOCIONAL DO PRODUTO
// ==========================================
app.put('/atualizar-promocao/:id', (req, res) => {
    try {
        const dados = lerProdutos();
        const id = req.params.id;
        const produtoIndex = dados.produtos.findIndex(p => p.id === id);

        if (produtoIndex === -1) {
            return res.status(404).json({ erro: 'Produto não encontrado' });
        }
        const { preco_promocional } = req.body;
        dados.produtos[produtoIndex].preco_promocional = preco_promocional || 0; 
        dados.produtos[produtoIndex].atualizado_em = new Date().toISOString();

        salvarProdutos(dados);
        res.json({ sucesso: true });
    } catch (err) {
        console.error('Erro ao atualizar promoção:', err);
        res.status(500).json({ erro: 'Erro interno do servidor' });
    }
});

// ==========================================
//  ROTAS DE PDV (PONTO DE VENDA
// ==========================================
const pdvPath = path.join(__dirname, 'json', 'vendas_pdv.json');

// ==========================================
// FUNÇÃO AUXILIAR PARA LER PDV 
// ==========================================
function lerPdv() {
    try {
        if (!fs.existsSync(pdvPath)) {
            const estruturaInicial = {
                formaPagamento: [
                    { "id": "pix", "nome": "Pix" },
                    { "id": "cartao_credito", "nome": "Cartão de Crédito" },
                    { "id": "cartao_debito", "nome": "Cartão de Débito" },
                    { "id": "dinheiro", "nome": "Dinheiro" }
                ],
                vendas: []
            };
            fs.writeFileSync(pdvPath, JSON.stringify(estruturaInicial, null, 2));
            return estruturaInicial;
        }
        return JSON.parse(fs.readFileSync(pdvPath, 'utf8'));
    } catch (err) {
        console.error('Erro ao ler vendas_pdv.json:', err);
        return { formaPagamento: [], vendas: [] };
    }
}

// ==========================================
//  FUNÇÃO AUXILIAR PARA SALVAR PDV
// ==========================================
function salvarPdv(dados) {
    try {
        fs.writeFileSync(pdvPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar vendas_pdv.json:', err);
    }
}

// ==========================================
//  ENDPOINTS DE PDV
// ==========================================
app.get('/config-pdv', (req, res) => {
    const dadosPdv = lerPdv();
    res.json({
        formaPagamento: dadosPdv.formaPagamento,
    });
});

app.get('/vendas-pdv', (req, res) => {
    const dadosPdv = lerPdv();
    res.json(dadosPdv);
});

// ==========================================
//  ENDPOINT POST PARA FINALIZAR VENDA NO PDV
// ==========================================
app.post('/finalizar-venda-pdv', (req, res) => {
    try {
        const dadosPdv = lerPdv();
        const dadosProdutos = lerProdutos();
        const dadosClientes = lerClientes(); // Lendo os clientes cadastrados
        const venda = req.body;

        const novaVenda = {
            id: uuidv4(),
            data: new Date().toISOString(),
            clienteId: venda.clienteId || null, // Recebe o id do cliente adicionado
            itens: venda.itens,
            subtotal: venda.subtotal,
            desconto: venda.desconto || 0,
            total: venda.total,
            formaPagamento: venda.formaPagamento,
            valor_recebido: venda.valorRecebido,
            troco: venda.troco
        };

        // Lógica de Atualização Automática do Cliente
        if (venda.clienteId) {
            const cIdx = dadosClientes.clientes.findIndex(c => String(c.id) === String(venda.clienteId));
            if (cIdx !== -1) {
                let cliente = dadosClientes.clientes[cIdx];
                
                // 1. Soma o valor da venda em total_compras (totalComprado)
                cliente.totalComprado = (parseFloat(cliente.totalComprado) || 0) + parseFloat(venda.total);
                
                // 2. Incrementa quantidade_compras
                cliente.quantidade_compras = (parseInt(cliente.quantidade_compras) || 0) + 1;
                
                // 3. Atualiza ultima_compra (Formato YYYY-MM-DD)
                cliente.ultimaCompra = new Date().toISOString().split('T')[0];
                
                // 4. Recalcula nível e adiciona pontos arredondados
                const novaFidelidade = calcularFidelidadeCliente(cliente.totalComprado);
                cliente.vip = novaFidelidade.vipId;
                cliente.pontos = novaFidelidade.pontos;

                console.log(`[FIDELIDADE] Cliente ${cliente.nome} atualizado! Total: R$ ${cliente.totalComprado} | Pontos: ${cliente.pontos}`);
            }
        }

        // Atualiza estoque dos produtos
        venda.itens.forEach(itemVenda => {
            const produto = dadosProdutos.produtos.find(p => String(p.id) === String(itemVenda.produtoId));
            if (produto) {
                const skuAlvo = itemVenda.sku_variacao;
                const qtd = parseInt(itemVenda.quantidade);

                if (produto.variacoes && produto.variacoes.length > 0) {
                    const vIdx = produto.variacoes.findIndex(v => String(v.sku_variacao) === String(skuAlvo));
                    if (vIdx !== -1) {
                        produto.variacoes[vIdx].estoque = (parseInt(produto.variacoes[vIdx].estoque) || 0) - qtd;
                    }
                }
                produto.atualizado_em = new Date().toISOString();
            }
        });

        dadosPdv.vendas.push(novaVenda);

        // Salva os arquivos atualizados
        salvarPdv(dadosPdv);
        salvarProdutos(dadosProdutos);
        salvarClientes(dadosClientes); // Salva as alterações do cliente

        res.json({
            sucesso: true,
            vendaId: novaVenda.id
        });

        commitInteligente('VENDA', `PDV R$ ${(venda.total || 0).toLocaleString('pt-BR')}`, novaVenda.id);

    } catch (err) {
        console.error("Erro PDV:", err);
        res.status(500).json({ sucesso: false, erro: "Erro ao processar venda" });
    }
});

// ==========================================
//  CAMINHOS E FUNÇÕES AUXILIARES PARA FUNCIONÁRIOS
// ==========================================
const funcionariosPath = path.join(__dirname, 'json', 'funcionarios.json');

// ==========================================
//  FUNÇÃO AUXILIAR PARA INICIALIZAR FUNCIONÁRIOS
// ==========================================
function inicializarFuncionarios() {
    const estruturaInicial = {
        "departamentos": [
            { "id": "vendas", "nome": "Vendas" },
            { "id": "caixa", "nome": "Caixa" },
            { "id": "estoque", "nome": "Estoque" },
            { "id": "gerencia", "nome": "Gerência" }
        ],
        "status_funcionario": [
            { "id": "ativo", "nome": "Ativo", "cor": "#10b981" },
            { "id": "ferias", "nome": "Férias", "cor": "#f59e0b" },
            { "id": "licenca", "nome": "Licença", "cor": "#3b82f6" },
            { "id": "inativo", "nome": "Inativo", "cor": "#ef4444" }
        ],
        "cargos": [
            { "id": "gerente_vendas", "nome": "Gerente de Vendas", "icone": "bi-briefcase" },
            { "id": "vendedor", "nome": "Vendedor", "icone": "bi-person-badge" },
            { "id": "caixa", "nome": "Caixa", "icone": "bi-cash-stack" },
            { "id": "estoquista", "nome": "Estoquista", "icone": "bi-box-seam" }
        ],
        "funcionarios": [
            {
                "id": "1",
                "nome": "Ana Silva",
                "cargo": "gerente_vendas",
                "departamento": "vendas",
                "email": "ana.silva@erfashion.com",
                "telefone": "(11) 98765-4321",
                "dataAdmissao": "2023-01-14",
                "metaMensal": 50000,
                "performanceAtual": 45600,
                "performancePercentual": 91,
                "comissao": 4560,
                "status": "ativo"
            },
            {
                "id": "2",
                "nome": "Carlos Santos",
                "cargo": "vendedor",
                "departamento": "vendas",
                "email": "carlos.santos@erfashion.com",
                "telefone": "(11) 98765-4322",
                "dataAdmissao": "2023-03-19",
                "metaMensal": 30000,
                "performanceAtual": 38900,
                "performancePercentual": 130,
                "comissao": 3890,
                "status": "ativo"
            }
        ]
    };

    try {
        if (!fs.existsSync(funcionariosPath)) {
            console.log('📁 Criando funcionarios.json...');
            fs.writeFileSync(funcionariosPath, JSON.stringify(estruturaInicial, null, 2));
            console.log('✅ funcionarios.json criado com sucesso!');
        }
    } catch (err) {
        console.error('❌ Erro ao criar funcionarios.json:', err);
    }
}

// ==========================================
//  FUNÇÃO AUXILIAR PARA LER FUNCIONÁRIOS
// ==========================================
function lerFuncionarios() {
    try {
        inicializarFuncionarios();

        if (!fs.existsSync(funcionariosPath)) {
            return { funcionarios: [], departamentos: [], status_funcionario: [], cargos: [] };
        }

        const data = fs.readFileSync(funcionariosPath, 'utf8');
        const parsed = JSON.parse(data);
        return {
            funcionarios: parsed.funcionarios || [],
            departamentos: parsed.departamentos || [],
            status_funcionario: parsed.status_funcionario || [],
            cargos: parsed.cargos || []
        };
    } catch (err) {
        console.error('❌ Erro ao ler funcionarios.json:', err);
        return { funcionarios: [], departamentos: [], status_funcionario: [], cargos: [] };
    }
}

// ==========================================
//  FUNÇÃO AUXILIAR PARA SALVAR FUNCIONÁRIOS
// ==========================================
function salvarFuncionarios(dados) {
    try {
        fs.writeFileSync(funcionariosPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar funcionarios.json:', err);
    }
}

// ==========================================
//  ENDPOINT GET PARA LISTAR FUNCIONÁRIOS
// ==========================================
app.get('/funcionarios', (req, res) => {
    const dados = lerFuncionarios();
    res.json(dados);
});

// ==========================================
//  ENDPOINT GET PARA ESTATÍSTICAS DE FUNCIONÁRIOS
// ==========================================
app.get('/stats-funcionarios', (req, res) => {
    try {
        const dados = lerFuncionarios();
        const funcionarios = dados.funcionarios || [];

        const totalFuncionarios = funcionarios.length;
        const ativos = funcionarios.filter(f => f.status === 'ativo').length;
        const performanceMedia = funcionarios.length > 0
            ? (funcionarios.reduce((sum, f) => sum + (f.performancePercentual || 0), 0) / totalFuncionarios).toFixed(1)
            : 0;
        const comissoesTotais = funcionarios.reduce((sum, f) => sum + (f.comissao || 0), 0);

        res.json({
            totalFuncionarios,
            ativos,
            performanceMedia: `${performanceMedia}%`,
            comissoesTotais: `R$ ${comissoesTotais.toLocaleString('pt-BR')}`
        });
    } catch (error) {
        console.error('Erro nas estatísticas:', error);
        res.json({
            totalFuncionarios: 0,
            ativos: 0,
            performanceMedia: '0%',
            comissoesTotais: 'R$ 0'
        });
    }
});

// ==========================================
//  ENDPOINT POST PARA ADICIONAR FUNCIONÁRIO 
// ==========================================
app.post('/adicionar-funcionario', (req, res) => {
    try {
        const dados = lerFuncionarios();
        const f = req.body;

        const novoFuncionario = {
            id: uuidv4(),
            nome: f.nome || "Sem Nome",
            cargo: f.cargo || "",
            departamento: f.departamento || "",
            email: f.email || "",
            telefone: f.telefone || "",
            dataAdmissao: f.dataAdmissao || new Date().toISOString().split('T')[0],
            metaMensal: parseFloat(f.metaMensal) || 0,
            performanceAtual: parseFloat(f.performanceAtual) || 0,
            performancePercentual: parseFloat(f.performancePercentual) || 0,
            comissao: parseFloat(f.comissao) || 0,
            status: f.status || "ativo"
        };

        dados.funcionarios.push(novoFuncionario);
        salvarFuncionarios(dados);

        commitInteligente('FUNCIONARIO', `Contratou: ${novoFuncionario.nome}`, novoFuncionario.id);

        res.json({ sucesso: true, funcionario: novoFuncionario });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao salvar funcionário" });
    }
});

// ==========================================
//  ENDPOINT DELETE PARA EXCLUIR FUNCIONÁRIO
// ==========================================
app.delete('/excluir-funcionario/:id', (req, res) => {
    try {
        const idParaRemover = req.params.id;
        let dados = lerFuncionarios();

        const totalOriginal = dados.funcionarios.length;
        dados.funcionarios = dados.funcionarios.filter(f => String(f.id) !== String(idParaRemover));

        if (dados.funcionarios.length === totalOriginal) {
            return res.status(404).json({ sucesso: false, erro: "Funcionário não encontrado" });
        }

        salvarFuncionarios(dados);
        commitInteligente('FUNCIONARIO', `Demitiu ID: ${idParaRemover}`, idParaRemover);

        res.json({ sucesso: true });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao excluir" });
    }
});

// ==========================================
//  ENDPOINT PUT PARA EDITAR FUNCIONÁRIO
// ==========================================
app.put('/editar-funcionario/:id', (req, res) => {
    try {
        const idParaEditar = req.params.id;
        const novosDados = req.body;
        let dados = lerFuncionarios();

        const index = dados.funcionarios.findIndex(f => String(f.id) === String(idParaEditar));

        if (index !== -1) {
            dados.funcionarios[index] = {
                ...dados.funcionarios[index],
                ...novosDados,
                id: idParaEditar
            };
            salvarFuncionarios(dados);

            commitInteligente('FUNCIONARIO', `Editou: ${dados.funcionarios[index].nome}`, idParaEditar);

            res.json({ sucesso: true });
        } else {
            res.status(404).json({ sucesso: false, erro: "Funcionário não encontrado para edição" });
        }
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao editar" });
    }
});

// ==========================================
//  ENDPOINT GET PARA LISTAR VENDAS DO PDV
// ==========================================
app.get('/vendas-pdv-lista', (req, res) => {
    const dados = lerPdv();
    res.json(dados.vendas || []);
});

// ==========================================
//  ENDPOINT GET PARA LISTAR PEDIDOS (APENAS ARRAY DE PEDIDOS)
// ==========================================
app.get('/pedidos-lista', (req, res) => {
    const dados = lerPedidos();
    res.json(dados.pedidos || []);
});

// ==========================================
//  CAMINHOS E FUNÇÕES AUXILIARES PARA METAS E KPIs
// ==========================================
const metasPath = path.join(__dirname, 'json', 'metas.json');

// ==========================================
//  FUNÇÃO AUXILIAR PARA LER METAS E KPIs
// ==========================================
function lerMetas() {
    try {
        if (!fs.existsSync(metasPath)) {
            const dadosIniciais = {
                "estatisticas": {
                    "totalMetas": 5,
                    "metasAtingidas": 1,
                    "performanceMedia": 87.3,
                    "diasRestantes": 4
                },
                "metas": [
                    {
                        "id": "1",
                        "icone": "bi-currency-dollar",
                        "titulo": "Meta de Receita Janeiro",
                        "periodo": "Mensal",
                        "equipe": "Equipe de Vendas",
                        "progresso": 68.5,
                        "cor": "var(--orange)",
                        "realizado": "R$ 68.500",
                        "meta": "R$ 100.000"
                    },
                    {
                        "id": "2",
                        "icone": "bi-cart",
                        "titulo": "Vendas do Trimestre",
                        "periodo": "Trimestral",
                        "equipe": "Todos",
                        "progresso": 71.2,
                        "cor": "var(--orange)",
                        "realizado": "356",
                        "meta": "500"
                    },
                    {
                        "id": "3",
                        "icone": "bi-person-plus",
                        "titulo": "Novos Clientes Janeiro",
                        "periodo": "Mensal",
                        "equipe": "Marketing",
                        "progresso": 76.0,
                        "cor": "var(--orange)",
                        "realizado": "38",
                        "meta": "50"
                    }
                ],
                "ranking": [
                    {
                        "posicao": 1,
                        "nome": "Carlos Santos",
                        "performance": 129.7,
                        "vendas": 76,
                        "receita": "R$ 38.900"
                    },
                    {
                        "posicao": 2,
                        "nome": "Ana Silva",
                        "performance": 91.2,
                        "vendas": 89,
                        "receita": "R$ 45.600"
                    },
                    {
                        "posicao": 3,
                        "nome": "Maria Costa",
                        "performance": 108.3,
                        "vendas": 65,
                        "receita": "R$ 32.500"
                    }
                ],
                "premioMes": {
                    "percentual": 120,
                    "valor": "R$ 1.000 em Bônus",
                    "adicional": "+ Certificado de Destaque"
                }
            };
            fs.writeFileSync(metasPath, JSON.stringify(dadosIniciais, null, 2));
            return dadosIniciais;
        }
        const data = fs.readFileSync(metasPath, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error('Erro ao ler metas.json:', err);
        return {
            estatisticas: { totalMetas: 0, metasAtingidas: 0, performanceMedia: 0, diasRestantes: 0 },
            metas: [],
            ranking: [],
            premioMes: { percentual: 0, valor: "", adicional: "" }
        };
    }
}

// ==========================================
//  FUNÇÃO AUXILIAR PARA SALVAR METAS E KPIs
// ==========================================
function salvarMetas(dados) {
    try {
        if (fs.existsSync(metasPath)) {
            fs.copyFileSync(metasPath, metasPath + '.bak');
        }
        fs.writeFileSync(metasPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar metas.json:', err);
    }
}
// ==========================================
//  ENDPOINT GET PARA LISTAR METAS E KPIs
// ==========================================
app.get('/metas', (req, res) => {
    const dados = lerMetas();
    res.json(dados);
});

// ==========================================
//  ENDPOINT POST PARA ADICIONAR NOVA META
// ==========================================
app.post('/adicionar-meta', (req, res) => {
    try {
        const dados = lerMetas();
        const novaMeta = req.body;
        const proximoId = String(dados.metas.length + 1);

        const metaCompleta = {
            id: proximoId,
            icone: novaMeta.icone || "bi-target",
            titulo: novaMeta.titulo || "Nova Meta",
            periodo: novaMeta.periodo || "Mensal",
            equipe: novaMeta.equipe || "Equipe",
            progresso: parseFloat(novaMeta.progresso) || 0,
            cor: novaMeta.cor || "var(--blue)",
            realizado: novaMeta.realizado || "R$ 0",
            meta: novaMeta.meta || "R$ 0"
        };

        dados.metas.unshift(metaCompleta); 
        dados.estatisticas.totalMetas += 1;
        dados.estatisticas.performanceMedia = dados.metas.reduce((sum, m) => sum + m.progresso, 0) / dados.metas.length || 0;

        salvarMetas(dados);
        commitInteligente('META', `Nova meta: ${metaCompleta.titulo}`, metaCompleta.id);

        res.json({ sucesso: true, meta: metaCompleta });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao adicionar meta" });
    }
});

// ==========================================
//  ENDPOINT PUT PARA EDITAR META EXISTENTE
// ==========================================
app.put('/editar-meta/:id', (req, res) => {
    try {
        const id = req.params.id;
        const dadosAtualizados = req.body;
        const dados = lerMetas();

        const index = dados.metas.findIndex(m => String(m.id) === String(id));
        if (index !== -1) {
            dados.metas[index] = {
                ...dados.metas[index],
                ...dadosAtualizados
            };

            dados.estatisticas.performanceMedia = dados.metas.reduce((sum, m) => sum + m.progresso, 0) / dados.metas.length || 0;

            salvarMetas(dados);
            commitInteligente('META', `Editou meta ID: ${id}`, id);

            res.json({ sucesso: true });
        } else {
            res.status(404).json({ sucesso: false, erro: "Meta não encontrada" });
        }
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao editar meta" });
    }
});

// ==========================================
//  ENDPOINT DELETE PARA EXCLUIR META
// ==========================================
app.delete('/excluir-meta/:id', (req, res) => {
    try {
        const id = req.params.id;
        let dados = lerMetas();

        const totalOriginal = dados.metas.length;
        dados.metas = dados.metas.filter(m => String(m.id) !== String(id));

        if (dados.metas.length === totalOriginal) {
            return res.status(404).json({ sucesso: false, erro: "Meta não encontrada" });
        }

        dados.estatisticas.totalMetas = dados.metas.length;
        dados.estatisticas.performanceMedia = dados.metas.reduce((sum, m) => sum + m.progresso, 0) / dados.metas.length || 0;

        salvarMetas(dados);
        commitInteligente('META', `Removeu meta ID: ${id}`, id);

        res.json({ sucesso: true });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: "Erro ao excluir meta" });
    }
});

// ==========================================
//  ENDPOINT GET PARA ESTATÍSTICAS INTEGRADAS DE FUNCIONÁRIOS (RANKING, PERFORMANCE, ETC)
// ==========================================
app.get('/stats-funcionarios-integrado', (req, res) => {
    try {
        const dadosMetas = lerMetas();
        const dadosFuncionarios = lerFuncionarios();
        const ranking = dadosFuncionarios.funcionarios
            ?.filter(f => f.status === 'ativo')
            .sort((a, b) => (b.performancePercentual || 0) - (a.performancePercentual || 0))
            .slice(0, 10)
            .map((f, index) => ({
                posicao: index + 1,
                nome: f.nome,
                performance: f.performancePercentual || 0,
                vendas: f.vendas || 0, 
                receita: `R$ ${(f.performanceAtual || 0).toLocaleString('pt-BR')}`
            })) || [];

        res.json({
            ranking,
            totalFuncionarios: dadosFuncionarios.funcionarios?.length || 0,
            topPerformer: ranking[0]
        });
    } catch (err) {
        res.status(500).json({ erro: "Erro ao integrar estatísticas" });
    }
});

// =======================================================
//  ENDPOINT POST PARA PROCESSAR TROCA COM TRAVA DE DATA
// =======================================================

app.post('/processar-troca-pdv', (req, res) => {
    try {
        const dadosPdv = lerPdv();
        const dadosProdutos = lerProdutos();
        const { 
            produtoRetorno, 
            produtosNovos, 
            totalNovos, 
            diferencaCaixa, 
            valorRecebido, 
            troco, 
            vendaOriginalId,
            prazoUltrapassado,
            senhaGerente 
        } = req.body;

        // --- CONFIGURAÇÃO DA SENHA DE LIBERAÇÃO ---
        const SENHA_GERENTE_MASTER = "ER1234"; // Altere aqui para a senha que desejar
        // -------------------------------------------

        if (!produtoRetorno || !produtosNovos || produtosNovos.length === 0) {
            return res.status(400).json({ sucesso: false, erro: "Dados de troca incompletos." });
        }

        // Validação estrita da senha no lado do servidor
        if (prazoUltrapassado) {
            if (!senhaGerente || senhaGerente !== SENHA_GERENTE_MASTER) {
                console.warn(`[SEGURANÇA] Tentativa de troca fora do prazo com senha inválida para a venda ID: ${vendaOriginalId}`);
                return res.status(403).json({ sucesso: false, erro: "Senha de gerente incorreta ou não fornecida!" });
            }
        }

        // 1. DEVOLVER O PRODUTO RETORNADO AO ESTOQUE
        const produtoAntigo = dadosProdutos.produtos.find(p => String(p.id) === String(produtoRetorno.produtoId));
        if (produtoAntigo && produtoAntigo.variacoes) {
            const vIdx = produtoAntigo.variacoes.findIndex(v => String(v.sku_variacao) === String(produtoRetorno.sku_variacao));
            if (vIdx !== -1) {
                produtoAntigo.variacoes[vIdx].estoque = (parseInt(produtoAntigo.variacoes[vIdx].estoque) || 0) + 1;
                console.log(`[ESTOQUE] +1 Unidade devolvida para SKU: ${produtoRetorno.sku_variacao}`);
            }
            produtoAntigo.atualizado_em = new Date().toISOString();
        }

        // 2. RETIRAR OS NOVOS PRODUTOS DO ESTOQUE
        produtosNovos.forEach(itemNovo => {
            const produtoNovo = dadosProdutos.produtos.find(p => String(p.id) === String(itemNovo.produtoId));
            if (produtoNovo && produtoNovo.variacoes) {
                const vIdx = produtoNovo.variacoes.findIndex(v => String(v.sku_variacao) === String(itemNovo.sku_variacao));
                if (vIdx !== -1) {
                    produtoNovo.variacoes[vIdx].estoque = (parseInt(produtoNovo.variacoes[vIdx].estoque) || 0) - parseInt(itemNovo.quantidade);
                    console.log(`[ESTOQUE] -${itemNovo.quantidade} Unidade(s) retirada(s) para SKU: ${itemNovo.sku_variacao}`);
                }
                produtoNovo.atualizado_em = new Date().toISOString();
            }
        });

        // 3. REGISTRAR A MOVIMENTAÇÃO DE ENTRADA FINANCEIRA NO CAIXA (SE HOUVER DIFERENÇA)
        if (diferencaCaixa > 0) {
            const novaVendaTroca = {
                id: uuidv4(),
                data: new Date().toISOString(),
                itens: produtosNovos.map(p => ({
                    produtoId: p.produtoId,
                    nome: `[TROCA] ${p.nome}`,
                    sku_variacao: p.sku_variacao,
                    variacaoInfo: p.variacaoInfo,
                    preco: p.preco,
                    quantidade: p.quantidade
                })),
                subtotal: totalNovos,
                desconto: 0,
                total: diferencaCaixa, 
                formaPagamento: "dinheiro", 
                valor_recebido: valorRecebido,
                troco: troco,
                observacao: `Diferença recebida referente à troca da venda idx #${vendaOriginalId ? vendaOriginalId.slice(-6).toUpperCase() : 'N/A'}.${prazoUltrapassado ? ' Liberado com senha de gerente.' : ''}`
            };
            dadosPdv.vendas.push(novaVendaTroca);
        }

        salvarPdv(dadosPdv);
        salvarProdutos(dadosProdutos);

        res.json({ sucesso: true });

        const idCurtoVenda = vendaOriginalId ? vendaOriginalId.slice(-6).toUpperCase() : 'TROCA';
        const sufixoMsg = prazoUltrapassado ? " (Fora do prazo - Aut. por Gerente)" : "";
        commitInteligente('VENDA', `Troca realizada Ref Venda #${idCurtoVenda} - Caixa: +R$ ${diferencaCaixa.toFixed(2)}${sufixoMsg}`, vendaOriginalId || 'TROCA');

    } catch (err) {
        console.error("Erro crítico ao processar troca no servidor:", err);
        res.status(500).json({ sucesso: false, erro: "Erro interno ao processar troca no banco de dados." });
    }
});

// ==========================================
//  ENDPOINT PARA ATUALIZAÇÃO REMOTA DO CAIXA
// ==========================================
const { exec } = require('child_process');

app.get('/api/atualizar-sistema', (req, res) => {
    console.log("🔄 Solicitação de atualização recebida pelo PDV...");
    
    // Executa o git pull para buscar atualizações do GitHub
    exec('git pull', (error, stdout, stderr) => {
        if (error) {
            console.error(`❌ Erro ao rodar git pull: ${error}`);
            return res.status(500).json({ sucesso: false, erro: error.message });
        }
        
        console.log(`✅ Git Pull executado:\n${stdout}`);
        
        // Verifica se o terminal retornou que o repositório já está atualizado
        const jaAtualizado = stdout.includes('Already up to date.') || stderr.includes('Already up to date.');
        
        res.json({ 
            sucesso: true, 
            jaAtualizado: jaAtualizado,
            mensagem: jaAtualizado ? "O sistema já está na versão mais recente!" : "Novas atualizações foram baixadas com sucesso!" 
        });
    });
});

// ==========================================
//  ROTAS PARA LISTA DE REPOSIÇÃO DE ESTOQUE
// ==========================================
const reposicaoPath = path.join(__dirname, 'json', 'reposicao.json');

function lerReposicao() {
    try {
        if (!fs.existsSync(reposicaoPath)) {
            const inicial = { itens: [], contatos: {} };
            fs.writeFileSync(reposicaoPath, JSON.stringify(inicial, null, 2));
            return inicial;
        }
        const parsed = JSON.parse(fs.readFileSync(reposicaoPath, 'utf8'));
        return {
            ...parsed,
            itens: Array.isArray(parsed.itens) ? parsed.itens : [],
            contatos: parsed.contatos && typeof parsed.contatos === 'object' ? parsed.contatos : {}
        };
    } catch (err) {
        console.error('Erro ao ler reposicao.json:', err);
        return { itens: [], contatos: {} };
    }
}

function salvarReposicao(dados) {
    try {
        fs.writeFileSync(reposicaoPath, JSON.stringify(dados, null, 2));
    } catch (err) {
        console.error('Erro ao salvar reposicao.json:', err);
    }
}

app.get('/api/reposicao', (req, res) => {
    res.json(lerReposicao());
});

app.post('/api/reposicao', (req, res) => {
    try {
        const dados = lerReposicao();
        const item = req.body;

        const existe = dados.itens.some(i => i.sku_variacao === item.sku_variacao);
        if (existe) {
            return res.json({ sucesso: true, jaExistia: true, itens: dados.itens, contatos: dados.contatos });
        }

        dados.itens.unshift({
            id: uuidv4(),
            produtoId: item.produtoId,
            nome: item.nome,
            sku: item.sku,
            sku_variacao: item.sku_variacao,
            cor: item.cor,
            tamanho: item.tamanho,
            fornecedor: item.fornecedor || 'Não informado',
            preco_compra: parseFloat(item.preco_compra || 0),
            imagem: item.imagem || '',
            qtd_repor: parseInt(item.qtd_repor, 10) || 1,
            adicionado_em: new Date().toISOString()
        });

        salvarReposicao(dados);
        res.json({ sucesso: true, itens: dados.itens, contatos: dados.contatos });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

app.post('/api/reposicao/salvar', async (req, res) => {
    try {
        const atual = lerReposicao();
        const itensRecebidos = Array.isArray(req.body?.itens) ? req.body.itens : atual.itens;
        const contatosRecebidos =
            req.body?.contatos && typeof req.body.contatos === 'object'
                ? req.body.contatos
                : atual.contatos;

        const payload = {
            ...atual,
            itens: itensRecebidos,
            contatos: contatosRecebidos,
            atualizado_em: new Date().toISOString()
        };

        salvarReposicao(payload);

        const totalItens = payload.itens.length;
        const totalUnidades = payload.itens.reduce(
            (acc, i) => acc + (parseInt(i.qtd_repor, 10) || 1),
            0
        );

        await commitInteligente(
            'REPOSICAO',
            `Salvou lista (${totalItens} var. / ${totalUnidades} un.)`,
            'LISTA-REP'
        );

        res.json({
            sucesso: true,
            itens: payload.itens,
            contatos: payload.contatos
        });
    } catch (err) {
        console.error('Erro ao salvar lista de reposição:', err);
        res.status(500).json({ sucesso: false, erro: err.message || 'Erro ao salvar lista' });
    }
});

app.put('/api/reposicao/:sku_variacao', (req, res) => {
    try {
        const dados = lerReposicao();
        const item = dados.itens.find(i => i.sku_variacao === req.params.sku_variacao);
        if (item && req.body.qtd_repor !== undefined) {
            item.qtd_repor = Math.max(1, parseInt(req.body.qtd_repor, 10) || 1);
            salvarReposicao(dados);
        }
        res.json({ sucesso: true, itens: dados.itens, contatos: dados.contatos });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

app.delete('/api/reposicao/:sku_variacao', (req, res) => {
    try {
        const dados = lerReposicao();
        dados.itens = dados.itens.filter(i => i.sku_variacao !== req.params.sku_variacao);
        salvarReposicao(dados);
        res.json({ sucesso: true, itens: dados.itens, contatos: dados.contatos });
    } catch (err) {
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

app.delete('/api/reposicao', (req, res) => {
    salvarReposicao({ itens: [], contatos: {} });
    res.json({ sucesso: true });
});

// ==========================================
//  ROTAS DE METAS INTELIGENTES (JSON + GIT)
// ==========================================
const metasInteligentesPath = path.join(__dirname, 'json', 'metas.json');

function lerMetasInteligentes() {
    try {
        if (!fs.existsSync(metasInteligentesPath)) {
            const inicial = {
                config: {
                    mesAno: '2026-12',
                    metaMensal: 44000,
                    metasPorMes: { '2026-12': 44000 },
                    diasSemanaAbertos: [0, 1, 2, 3, 4, 5, 6],
                    diasFechadosManual: [],
                    diasAbertosManual: [],
                    feriadosManual: [],
                    feriadosStatus: {},
                    diaCorte: new Date().getDate(),
                    lancamentosManuais: {}
                },
                simulacao: {}
            };
            fs.writeFileSync(metasInteligentesPath, JSON.stringify(inicial, null, 2));
            return inicial;
        }
        return JSON.parse(fs.readFileSync(metasInteligentesPath, 'utf8'));
    } catch (err) {
        console.error('Erro ao ler json/metas.json:', err);
        return { config: {}, simulacao: {} };
    }
}

function salvarMetasInteligentes(dados) {
    if (fs.existsSync(metasInteligentesPath)) {
        fs.copyFileSync(metasInteligentesPath, metasInteligentesPath + '.bak');
    }
    fs.writeFileSync(metasInteligentesPath, JSON.stringify(dados, null, 2));
}

app.get('/api/metas-inteligentes', (req, res) => {
    const dados = lerMetasInteligentes();
    res.json(dados);
});

app.post('/api/metas-inteligentes/salvar', async (req, res) => {
    try {
        const atual = lerMetasInteligentes();
        const { config, simulacao, syncGit } = req.body || {};

        const novoEstado = {
            ...atual,
            config: {
                ...(atual.config || {}),
                ...(config || {})
            },
            simulacao: simulacao && typeof simulacao === 'object' ? simulacao : (atual.simulacao || {}),
            atualizado_em: new Date().toISOString()
        };

        salvarMetasInteligentes(novoEstado);

        let gitOk = false;
        if (syncGit) {
            const mesRef = novoEstado.config?.mesAno || 'MES';
            const metaRef = Number(novoEstado.config?.metaMensal || 0).toLocaleString('pt-BR');
            await commitInteligente('META', `${mesRef} -> R$ ${metaRef} (dias/feriados atualizados)`, mesRef);
            gitOk = true;
        }

        res.json({ sucesso: true, git: { ok: gitOk }, dados: novoEstado });
    } catch (err) {
        console.error('Erro ao salvar /api/metas-inteligentes/salvar:', err);
        res.status(500).json({ sucesso: false, erro: err.message });
    }
});

// ==========================================
//  INICIALIZAÇÃO DO SERVIDOR
// ==========================================
app.listen(PORT, () => {
    console.log(`=========================================`);
    console.log(`🚀 SERVIDOR RODANDO COM SUCESSO!`);
    console.log(` 📍 Link: http://localhost:${PORT}`);
    console.log(` 📂 Arquivos estáticos em: http://localhost:${PORT}/admin`);
    console.log(`=========================================`);
});