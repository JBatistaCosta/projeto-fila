import { auth } from '../core/firebaseConfig.js';
import { verifyPasswordResetCode, confirmPasswordReset } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

document.addEventListener('DOMContentLoaded', async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const oobCode = urlParams.get('oobCode');

    const form = document.getElementById('reset-password-form');
    const statusMsg = document.getElementById('status-message');
    const successContainer = document.getElementById('success-container');
    const errorContainer = document.getElementById('error-container');
    const passwordInput = document.getElementById('new-password');
    const confirmInput = document.getElementById('confirm-password');
    const errorMsg = document.getElementById('password-error');
    const btnSubmit = document.getElementById('btn-submit');

    if (!oobCode) {
        statusMsg.classList.add('hidden');
        errorContainer.classList.remove('hidden');
        errorContainer.querySelector('p').textContent = "Código de redefinição não encontrado na URL.";
        return;
    }

    try {
        // Verifica se o código é válido e obtém o e-mail (opcional mostrar)
        const email = await verifyPasswordResetCode(auth, oobCode);
        statusMsg.textContent = `Redefinindo senha para: ${email}`;
        
        // Exibe o formulário
        form.classList.remove('hidden');

    } catch (error) {
        console.error("Invalid or expired code:", error);
        statusMsg.classList.add('hidden');
        errorContainer.classList.remove('hidden');
    }

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const newPassword = passwordInput.value;
        const confirmPassword = confirmInput.value;

        if (newPassword !== confirmPassword) {
            errorMsg.classList.remove('hidden');
            errorMsg.textContent = "As senhas não coincidem.";
            return;
        }

        if (newPassword.length < 6) {
            errorMsg.classList.remove('hidden');
            errorMsg.textContent = "A senha deve ter pelo menos 6 caracteres.";
            return;
        }

        errorMsg.classList.add('hidden');
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';

        try {
            await confirmPasswordReset(auth, oobCode, newPassword);
            form.classList.add('hidden');
            statusMsg.classList.add('hidden');
            successContainer.classList.remove('hidden');
        } catch (error) {
            console.error("Erro ao salvar senha:", error);
            errorMsg.classList.remove('hidden');
            errorMsg.textContent = "Ocorreu um erro ao redefinir. O link pode ter expirado.";
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = 'Salvar Nova Senha';
        }
    });

    // Remove erro ao digitar
    [passwordInput, confirmInput].forEach(el => {
        el.addEventListener('input', () => {
            errorMsg.classList.add('hidden');
        });
    });
});
