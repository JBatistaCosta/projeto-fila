// src/ui/toast.js

export const Toast = {
    show(message, type = 'info') {
        if (!message) return;

        // Cores baseadas no Tailwind (aproximadas)
        const colors = {
            success: "linear-gradient(to right, #00b09b, #96c93d)", // Verde degradê
            error: "#ef4444",   // Vermelho (red-500)
            warning: "#f59e0b", // Laranja (amber-500)
            info: "#3b82f6"     // Azul (blue-500)
        };

        const bg = colors[type] || colors.info;

        if (window.Toastify) {
            window.Toastify({
                text: message,
                duration: 4000,
                close: true,
                gravity: "top", // `top` or `bottom`
                position: "right", // `left`, `center` or `right`
                style: {
                    background: bg,
                    borderRadius: "8px",
                    boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)"
                },
                stopOnFocus: true, // Impede que feche se passar o mouse
            }).showToast();
        } else {
            // Fallback caso a biblioteca não carregue
            console.log(`[${type.toUpperCase()}] ${message}`);
            if (type === 'error' && window.RegexUI) RegexUI.error('Erro', message);
            else if (type === 'error' && window.Swal) Swal.fire({ icon: 'error', title: 'Erro', text: message, ...RegexUI?.defaults });
            else if (type === 'error') console.error(message);
        }
    },

    // Atalhos rápidos
    success(msg) { this.show(msg, 'success'); },
    error(msg) { this.show(msg, 'error'); },
    warning(msg) { this.show(msg, 'warning'); },
    info(msg) { this.show(msg, 'info'); }
};