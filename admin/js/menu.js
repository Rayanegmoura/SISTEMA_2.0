async function carregarMenu() {
    const container = document.getElementById('container-menu');
    if (!container) return;

    try {
        const response = await fetch('darkside.html');
        const text = await response.text();
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'text/html');

        const btn = doc.querySelector('.hamburger-btn');
        const sidebar = doc.querySelector('.sidebar');

        if (btn && sidebar) {
            container.appendChild(btn);
            container.appendChild(sidebar);

            // Ativa o clique no botão injetado
            btn.addEventListener('click', function() {
                sidebar.classList.toggle('active');
                this.classList.toggle('open');
                document.body.classList.toggle('menu-open');
            });
        }
    } catch (error) {
        console.error("Erro ao carregar menu:", error);
    }
}

// Inicia a carga
document.addEventListener('DOMContentLoaded', carregarMenu); 