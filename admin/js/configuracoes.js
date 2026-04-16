async function carregarConfiguracoes() {
    // Alterado de /produtos para /obter-configuracoes para buscar do arquivo correto
    const res = await fetch('http://localhost:3000/obter-configuracoes');
    const dados = await res.json();

    document.getElementById('site_em_manutencao').checked = dados.site_em_manutencao;
    document.getElementById('modo_vip').checked = dados.modo_vip;
    
    // Tratamento para inputs datetime-local (slice 0,16 garante o formato yyyy-MM-ddThh:mm)
    document.getElementById('vip_comeca_em').value = dados.vip_comeca_em ? dados.vip_comeca_em.slice(0, 16) : ""; 
    document.getElementById('vip_expira_em').value = dados.vip_expira_em ? dados.vip_expira_em.slice(0, 16) : "";
    
    document.getElementById('exibir_alerta').checked = dados.exibir_alerta;
    document.getElementById('mensagem_alerta').value = dados.mensagem_alerta || "";
    document.getElementById('senha_vip').value = dados.senha_vip || "";
}

async function salvarConfiguracoes() {
    const config = {
        site_em_manutencao: document.getElementById('site_em_manutencao').checked,
        modo_vip: document.getElementById('modo_vip').checked,
        vip_comeca_em: document.getElementById('vip_comeca_em').value,
        vip_expira_em: document.getElementById('vip_expira_em').value,
        exibir_alerta: document.getElementById('exibir_alerta').checked,
        mensagem_alerta: document.getElementById('mensagem_alerta').value,
        senha_vip: document.getElementById('senha_vip').value
    };

    // A rota /salvar-configuracoes no seu server.js agora deve salvar no configuracoes.json
    const res = await fetch('http://localhost:3000/salvar-configuracoes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
    });

    if (res.ok) {
        alert("Configurações aplicadas com sucesso!");
    } else {
        alert("Erro ao salvar configurações.");
    }
}

// Função para mostrar/ocultar senha
function toggleSenha() {
    const input = document.getElementById('senha_vip');
    const icon = document.querySelector('.toggle-senha');
    if (input.type === 'password') {
        input.type = 'text';
        icon.className = 'bi bi-eye-slash toggle-senha';
    } else {
        input.type = 'password';
        icon.className = 'bi bi-eye toggle-senha';
    }
}

window.onload = carregarConfiguracoes; 