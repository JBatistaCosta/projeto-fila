// src/utils/versionChecker.js
// Detecta novas versões via polling de /version.json e notifica o usuário.
//
// Comportamento:
//   - Poll a cada 5 min enquanto a aba está visível → SweetAlert dispensável
//   - visibilitychange (usuário volta para a aba) → reload silencioso + Toast
//   - "Mais tarde" → suprime por 10 min, volta a verificar automaticamente

import { Toast } from '../ui/toast.js';

const POLL_MS     = 5 * 60 * 1000;   // 5 min
const RETRY_MS    = 10 * 60 * 1000;  // snooze após "Mais tarde"
const VERSION_URL = '/version.json';

let _current      = null;
let _snoozedUntil = 0;
let _checking     = false; // evita chamadas simultâneas

/**
 * Inicializa o verificador de versão.
 * @param {{ onBeforeReload: () => void }} opts - callback chamado antes de qualquer reload
 */
export async function initVersionChecker({ onBeforeReload } = {}) {
    // Captura versão inicial sem mostrar nada
    _current = await _fetchVersion();

    // Poll periódico (apenas quando a aba está visível)
    setInterval(() => {
        if (!document.hidden) _check({ silent: false, onBeforeReload });
    }, POLL_MS);

    // Ao voltar para a aba → reload silencioso
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) _check({ silent: true, onBeforeReload });
    });
}

async function _fetchVersion() {
    try {
        const r = await fetch(`${VERSION_URL}?_=${Date.now()}`);
        if (!r.ok) return null;
        return (await r.json()).version ?? null;
    } catch {
        return null;
    }
}

async function _check({ silent, onBeforeReload }) {
    if (_checking) return;
    _checking = true;
    try {
        const v = await _fetchVersion();
        if (!v || !_current || v === _current) return;

        if (silent) {
            // Volta para a aba → reload imediato sem confirmação
            onBeforeReload?.();
            Toast.info('Atualizando sistema…');
            setTimeout(() => location.reload(), 1200);
            return;
        }

        // Poll → SweetAlert dispensável (respeita snooze)
        if (Date.now() < _snoozedUntil) return;

        const { isConfirmed } = await Swal.fire({
            title: '🔄 Nova versão disponível',
            text: 'Uma atualização do sistema está pronta.',
            icon: 'info',
            confirmButtonText: 'Atualizar agora',
            cancelButtonText: 'Mais tarde',
            showCancelButton: true,
            confirmButtonColor: '#1a56a0',
            allowOutsideClick: true,
            allowEscapeKey: true,
            timer: undefined,
        });

        if (isConfirmed) {
            onBeforeReload?.();
            location.reload();
        } else {
            _snoozedUntil = Date.now() + RETRY_MS;
        }
    } finally {
        _checking = false;
    }
}
