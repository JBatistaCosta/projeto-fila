// src/modules/securityModule.js
import { signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { auth, functions } from '../core/firebaseConfig.js';
import { httpsCallable } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-functions.js";

// STATE INTERNO DE SEGURANÇA
let inactivityTimer = null;
let activityInterval = null;
let pinIdleTimer = null;
let currentPinInput = "";
let failedAttempts = 0;
let isLocked = false;
let isInputBlocked = false; // Debounce do teclado/botoes

const TIMEOUT_LIMIT = 3 * 60 * 60 * 1000; // 3 Horas SEM interação (mouse/teclado/toque) — timeout por inatividade
const PING_INTERVAL = 60 * 1000; // Checa 1 vez por minuto
const PIN_IDLE_LIMIT = 20 * 1000; // 20 Segundos parado apaga a digitação do PIN do modal

/**
 * Inicializa a orquestração do módulo de Segurança.
 * Deve ser chamado logo após o _completeLogin com o DOM do app já injetado.
 *
 * Ordem importa: startSessionTimers() roda ANTES de setupActivityListeners()
 * para poder checar o `last_activity_timestamp` de ANTES deste boot (ex: aba
 * ficou parada em segundo plano e recarregou) — setupActivityListeners()
 * sobrescreve esse valor para "agora" assim que é chamado.
 */
export function initSecurityModule() {
    startSessionTimers();
    setupActivityListeners();
    checkPinRegistration();
}

/**
 * Zera o tempo sempre que há interação de mouse ou telcado pela aplicação.
 */
function setupActivityListeners() {
    const updateTime = () => {
        if (!isLocked) {
            sessionStorage.setItem('last_activity_timestamp', Date.now().toString());
        }
    };
    
    // Throttle básico para não sobrecarregar
    window.addEventListener('mousemove', () => {
        if (!window._throttleMouseMove) {
            window._throttleMouseMove = setTimeout(() => {
                updateTime();
                window._throttleMouseMove = null;
            }, 5000);
        }
    });

    window.addEventListener('keydown', updateTime);
    window.addEventListener('click', updateTime);
    window.addEventListener('touchstart', updateTime);

    // Initial log
    updateTime();
}

/**
 * Inicia cronómetro mestre. Executa de minuto a minuto.
 * Timeout é por INATIVIDADE: baseado em last_activity_timestamp (última
 * interação de mouse/teclado/toque), não em quando o login aconteceu — usuário
 * ativo continuamente nunca é derrubado por essa checagem.
 * Inclui verificação síncrona imediata para cobrir o caso de F5 após o limite
 * de inatividade já ter estourado com a aba em segundo plano.
 */
function startSessionTimers() {
    if (!sessionStorage.getItem('session_start_time')) {
        sessionStorage.setItem('session_start_time', Date.now().toString());
    }

    // [FIX-1] Verificação imediata: se o limite de inatividade já foi
    // ultrapassado ao carregar/recarregar a página (F5, aba reativada após
    // ficar em segundo plano), bloqueia antes de montar qualquer UI.
    const _lastActivity = parseInt(sessionStorage.getItem('last_activity_timestamp'));
    if (_lastActivity && (Date.now() - _lastActivity) >= TIMEOUT_LIMIT) {
        handleHardTimeout();
        return; // Não instala o interval — a sessão está encerrada.
    }

    if (activityInterval) clearInterval(activityInterval);

    activityInterval = setInterval(() => {
        if (isLocked) return;

        const lastActivity = parseInt(sessionStorage.getItem('last_activity_timestamp'));
        const now = Date.now();
        if (!lastActivity) return; // ainda sem nenhuma interação registrada nesta sessão

        // Checar timeout de inatividade
        if (now - lastActivity >= TIMEOUT_LIMIT) {
            handleHardTimeout();
            return;
        }

        // Warning de 5 Minutos Finais (de inatividade)
        if (now - lastActivity >= (TIMEOUT_LIMIT - (5 * 60 * 1000))) {
            const warned = sessionStorage.getItem('timeout_warned');
            if (warned !== 'true') {
                if (window.Toastify) {
                    Toastify({
                        text: "Por inatividade, sua sessão expira em 5 minutos. Mova o mouse ou toque na tela para continuar.",
                        duration: 8000,
                        close: true,
                        gravity: "top",
                        position: "center",
                        style: { background: "#ea580c" }
                    }).showToast();
                }
                sessionStorage.setItem('timeout_warned', 'true');
            }
        } else if (sessionStorage.getItem('timeout_warned') === 'true') {
            // Usuário voltou a interagir antes do timeout final — permite avisar
            // de novo caso fique inativo outra vez mais adiante.
            sessionStorage.setItem('timeout_warned', 'false');
        }

    }, PING_INTERVAL);
}

/**
 * Tratamento exclusivo para Refresh (F5).
 * Se a última interação registrada for mais antiga que o limite de inatividade
 * (aba minimizada/em segundo plano por horas), invalida a sessão em cache.
 * Retorna true se deve matar.
 */
export function validateSessionOnRefresh() {
    const lastActivity = parseInt(sessionStorage.getItem('last_activity_timestamp'));
    const now = Date.now();

    // Mesmo limite de inatividade (3h) do timeout principal — antes era 1h e
    // causava logout silencioso no F5, apagando contextSettings e derrubando
    // o acesso do usuário sem aviso.
    if (lastActivity && (now - lastActivity > TIMEOUT_LIMIT)) {
        return false;
    }
    return true;
}

/**
 * Lança o timeout de inatividade da sessão. Bloqueia a UI e limpa variáveis de criptografia.
 */
function handleHardTimeout() {
    isLocked = true;
    sessionStorage.setItem('timeout_warned', 'false'); // Reseta para próxima sessão se destravado
    sessionStorage.setItem('session_start_time', Date.now().toString()); // Reloga novo turno se sucesso

    // EXÍLIO DA CHAVE DE CRIPTOGRAFIA
    // Chamamos a função designada no window. Para _unitEncryptionKey nula.
    if (typeof window.purgeUnitEncryptionKey === 'function') {
        window.purgeUnitEncryptionKey();
    }

    // Toggle por instituição: se a unidade não exige PIN, apenas expira a sessão.
    if (!window._requirePin) {
        if (window.Toastify) {
            Toastify({
                text: "Sessão expirada por inatividade (3h sem uso). Faça login novamente.",
                duration: 4000,
                gravity: "top",
                position: "center",
                style: { background: "#ea580c" }
            }).showToast();
        }
        setTimeout(() => globalLogout(), 1200);
        return;
    }

    showLockScreen();
}

/**
 * Analisa se há Hash de PIN já cadastrado. Se não tiver, exibe prompt visual nativo / SWAL.
 */
function checkPinRegistration() {
    // Toggle por instituição. Se a unidade não exige PIN, nunca prompta.
    if (!window._requirePin) return;

    const existingHash = sessionStorage.getItem('security_pin_hash');
    if (!existingHash) {
        promptForNewPin();
    }
}

/**
 * Cria ou recupera a modal de inserção de novo PIN
 */
function promptForNewPin() {
    if (!window.Swal) return;

    Swal.fire({
        title: 'Crie seu PIN de Segurança',
        html: `
            <p class="text-sm text-slate-500 mb-4">Escolha 4 números para retomar rápido sua sessão caso ela bloqueie.</p>
            <input type="password" id="initial-pin-input" class="w-1/2 text-center text-2xl tracking-[0.5em] font-bold py-3 border-2 border-indigo-200 rounded-xl focus:border-indigo-500 focus:outline-none" inputmode="numeric" maxlength="4" autocomplete="off" />
        `,
        allowOutsideClick: false,
        allowEscapeKey: false,
        confirmButtonText: 'Salvar PIN',
        confirmButtonColor: '#4f46e5',
        didOpen: () => {
            const inp = document.getElementById('initial-pin-input');
            inp.focus();
            inp.addEventListener('input', (e) => {
                e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
            });
            inp.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && inp.value.length === 4) Swal.clickConfirm();
            });
        },
        preConfirm: () => {
            const val = document.getElementById('initial-pin-input').value;
            if (!val || val.length !== 4) {
                Swal.showValidationMessage('O PIN deve conter exatamente 4 números.');
                return false;
            }
            return encodePin(val);
        }
    }).then((result) => {
        if (result.isConfirmed) {
            sessionStorage.setItem('security_pin_hash', result.value);
            if (window.Toastify) {
                Toastify({
                    text: "PIN cadastrado com sucesso.",
                    duration: 2000,
                    style: { background: "#10b981" }
                }).showToast();
            }
        }
    });
}

/**
 * [FIX-2] Hash do PIN usando Web Crypto API (SHA-256 nativo do browser).
 * Substituí o fallback btoa() — Base64 é reversível e não é um hash real.
 * A função é assíncrona; os dois call sites já suportam await/Promise.
 */
async function encodePin(pinText) {
    const encoder = new TextEncoder();
    const data = encoder.encode(pinText);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * UI HTML DO LOCKSCREEN + TECLADO NUMÉRICO E BLUR (GLASSMORPHISM)
 */
function buildLockScreenUI() {
    let container = document.getElementById('security-lock-screen');
    if (!container) {
        container = document.createElement('div');
        container.id = 'security-lock-screen';
        
        // Z-Index extremo. Backdrop Filter Blur agressivo.
        // Fixo, cobrindo tudo, background com leve transparencia negra
        container.className = 'fixed inset-0 flex items-center justify-center opacity-0 transition-opacity duration-400 z-[10000] pointer-events-none hidden';
        container.style.backgroundColor = 'rgba(15, 23, 42, 0.4)';
        container.style.backdropFilter = 'blur(20px)';
        container.style.webkitBackdropFilter = 'blur(20px)';
        
        const docName = sessionStorage.getItem('userName') || 'Usuário';

        container.innerHTML = `
            <div class="bg-white/80 backdrop-blur-md border border-white/50 p-8 rounded-3xl shadow-2xl w-full max-w-sm flex flex-col items-center pointer-events-auto transform scale-95 transition-transform duration-400" id="lock-screen-panel">
                <div class="w-16 h-16 rounded-full bg-slate-200 border-2 border-white shadow-inner mb-4 overflow-hidden flex items-center justify-center text-slate-400 text-2xl font-bold">
                    <i class="fa-solid fa-user-lock"></i>
                </div>
                <h2 class="text-xl font-bold text-slate-800 mb-1">Sessão Expirada</h2>
                <p class="text-xs font-semibold text-slate-500 mb-6 uppercase tracking-wider">${docName}</p>
                
                <!-- Display Dots -->
                <div class="flex gap-4 mb-8" id="pin-dots">
                    <div class="w-4 h-4 rounded-full bg-slate-300 transition-colors duration-200"></div>
                    <div class="w-4 h-4 rounded-full bg-slate-300 transition-colors duration-200"></div>
                    <div class="w-4 h-4 rounded-full bg-slate-300 transition-colors duration-200"></div>
                    <div class="w-4 h-4 rounded-full bg-slate-300 transition-colors duration-200"></div>
                </div>

                <!-- Teclado Numérico Visível -->
                <div class="grid grid-cols-3 gap-4 w-full mb-6">
                    ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `
                        <button type="button" class="pin-btn w-full aspect-square rounded-2xl bg-white/50 hover:bg-white text-xl font-medium text-slate-700 shadow-sm border border-slate-100 transition-all hover:-translate-y-0.5 active:translate-y-0 active:bg-slate-50" aria-label="Número ${n}" data-num="${n}">${n}</button>
                    `).join('')}
                    
                    <button type="button" class="pin-btn-clear w-full aspect-square rounded-2xl bg-slate-100 hover:bg-slate-200 text-sm font-bold text-slate-500 shadow-sm transition-all" aria-label="Limpar">LIMPAR</button>
                    <button type="button" class="pin-btn w-full aspect-square rounded-2xl bg-white/50 hover:bg-white text-xl font-medium text-slate-700 shadow-sm border border-slate-100 transition-all hover:-translate-y-0.5 active:translate-y-0" aria-label="Número 0" data-num="0">0</button>
                    <button type="button" class="pin-btn-logout w-full aspect-square rounded-2xl bg-red-50 hover:bg-red-100 text-sm font-bold text-red-500 shadow-sm transition-all" title="Trocar Conta / Sair Geral"><i class="fa-solid fa-power-off"></i></button>
                </div>
                
                <div id="pin-feedbackMsg" class="text-xs text-rose-500 font-bold opacity-0 transition-opacity min-h-[16px]"></div>
            </div>
        `;
        document.body.appendChild(container);
    }
}

/**
 * Exibe a UI do Bloqueio de Segurança e levanta trap de teclado
 */
function showLockScreen() {
    isLocked = true;
    currentPinInput = "";
    failedAttempts = 0;
    isInputBlocked = false;

    buildLockScreenUI();
    const container = document.getElementById('security-lock-screen');
    const panel = document.getElementById('lock-screen-panel');
    
    updatePinDots();

    // Attach local DOM Listeners just when shown
    container.querySelectorAll('.pin-btn').forEach(btn => {
        btn.onclick = (e) => {
            e.preventDefault();
            handlePinInput(btn.dataset.num);
        };
    });
    container.querySelector('.pin-btn-clear').onclick = clearPinInput;
    container.querySelector('.pin-btn-logout').onclick = () => {
        clearPinTimers();
        globalLogout();
    };

    container.classList.remove('hidden');
    
    // Animate In via requestAnimationFrame for smooth CSS calc
    // "container" transitions class change opacity-0 -> opacity-100
    // "panel" transitions class change scale-95 -> scale-100
    requestAnimationFrame(() => {
        container.classList.remove('opacity-0', 'pointer-events-none');
        panel.classList.remove('scale-95');
    });

    window.addEventListener('keydown', handleGlobalKeydown, { capture: true }); // Agressivo capture
    
    resetPinIdleTimer();
}

/**
 * Remove a tela de bloqueio e desliga trap de teclado
 */
function hideLockScreen() {
    isLocked = false;
    currentPinInput = "";
    clearPinTimers();

    // Reinicia o relógio de inatividade a partir de agora — sem isso, o próximo
    // tick do interval (até 60s depois) veria last_activity_timestamp ainda
    // parado no momento em que o timeout disparou (updateTime() não atualiza
    // enquanto isLocked=true) e re-bloquearia a tela imediatamente após o
    // usuário acabar de desbloquear com o PIN correto.
    sessionStorage.setItem('last_activity_timestamp', Date.now().toString());
    sessionStorage.setItem('timeout_warned', 'false');

    const container = document.getElementById('security-lock-screen');
    const panel = document.getElementById('lock-screen-panel');
    if (!container) return;

    window.removeEventListener('keydown', handleGlobalKeydown, { capture: true });

    // Animate Out
    container.classList.add('opacity-0', 'pointer-events-none');
    panel.classList.add('scale-95');
    
    setTimeout(() => {
        container.classList.add('hidden');
        // Reset feedack
        const fmsg = document.getElementById('pin-feedbackMsg');
        if(fmsg) fmsg.style.opacity = '0';
    }, 400); // 0.4s Fade out duration da regra
}

/**
 * Engine Reativo Híbrido (Teclado Mestre) p/ interceptar Focus
 */
function handleGlobalKeydown(e) {
    if (!isLocked) return;

    // Focus trap - prevent TAB from messing backgrounds elements
    if (e.key === 'Tab') {
        e.preventDefault();
        return;
    }

    if (isInputBlocked) {
        e.preventDefault();
        e.stopPropagation();
        return;
    }

    // Number digits mapping
    if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        handlePinInput(e.key);
    } else if (e.key === 'Backspace') {
        e.preventDefault();
        e.stopPropagation();
        if (currentPinInput.length > 0) {
            currentPinInput = currentPinInput.slice(0, -1);
            updatePinDots();
            resetPinIdleTimer();
        }
    }
}

/**
 * Processo lógico individual no PINPad
 */
function handlePinInput(numChar) {
    if (isInputBlocked || currentPinInput.length >= 4) return;

    resetPinIdleTimer();
    
    currentPinInput += numChar;
    updatePinDots();

    // Auto submit rules
    if (currentPinInput.length === 4) {
        isInputBlocked = true; // Lock while evaluating
        validatePinMatch();
    }
}

/**
 * Pintas as bolinhas conforme chars na string
 */
function updatePinDots() {
    const dots = document.querySelectorAll('#pin-dots > div');
    dots.forEach((dot, index) => {
        if (index < currentPinInput.length) {
            dot.classList.remove('bg-slate-300');
            dot.classList.add('bg-indigo-600', 'shadow-md', 'shadow-indigo-600/30');
            dot.style.transform = 'scale(1.2)';
            setTimeout(() => { dot.style.transform = 'scale(1)'; }, 150); // micro pulse
        } else {
            dot.classList.remove('bg-indigo-600', 'shadow-md', 'shadow-indigo-600/30');
            dot.classList.add('bg-slate-300');
            dot.style.transform = 'scale(1)';
        }
    });
}

/**
 * Engine de Validação
 */
async function validatePinMatch() {
    const typedHash = await encodePin(currentPinInput);
    const storedHash = sessionStorage.getItem('security_pin_hash');

    if (typedHash === storedHash) {
        // MATCH: Reload unit secret via Cloud Functions and Unlock UI
        showPinFeedback("Autorizado. Reconectando chaves...", "#10b981", true);
        
        try {
            if (typeof window.requestUnitSecretReauth === 'function') {
                await window.requestUnitSecretReauth(); 
            } else {
                // Fallback direct call se window proxy fallback for limpo
                const instId = sessionStorage.getItem('institutionId') || localStorage.getItem('institutionId');
                const getUnitSecretFn = httpsCallable(functions, 'getUnitSecret');
                const result = await getUnitSecretFn({ unitId: instId });
                if (result.data?.secret) {
                    if (window._unitEncryptionKey !== undefined) {
                        window._unitEncryptionKey = result.data.secret;
                    }
                }
            }
            
            // Sucesso. Retira LockScreen.
            hideLockScreen();

        } catch (err) {
            console.error("Falha ao recuperar chave da unidade pós-PIN", err);
            // Erro trágico de API de rede. Destranca mas perde criptografia.
            showPinFeedback("Erro de conexão. Algumas funções falharão.", "#ea580c", true);
            setTimeout(() => hideLockScreen(), 1500);
        }

    } else {
        // NO MATCH: Treme container, clear inputs e marca error.
        failedAttempts++;
        const targetPanel = document.getElementById('lock-screen-panel');
        
        if (failedAttempts >= 3) {
            showPinFeedback("3 falhas consecutivas. Encerrando sessão por segurança...", "#e11d48", true);
            targetPanel.classList.add('animate-shake'); // Tailwind ou CSS custom fallback
            targetPanel.style.transform = "translateX(5px)";
            setTimeout(() => targetPanel.style.transform = "translateX(-5px)", 50);
            setTimeout(() => targetPanel.style.transform = "translateX(5px)", 100);
            setTimeout(() => targetPanel.style.transform = "translateX(0)", 150);
            
            setTimeout(() => {
                globalLogout();
            }, 1000);
            return;
        }

        // Apply shake manually if Tailwind util doesn't exist
        targetPanel.animate([
            { transform: 'translateX(0)' },
            { transform: 'translateX(-10px)' },
            { transform: 'translateX(10px)' },
            { transform: 'translateX(-10px)' },
            { transform: 'translateX(10px)' },
            { transform: 'translateX(0)' }
        ], { duration: 400, delay: 0, easing: 'ease-in-out' });

        showPinFeedback(`PIN incorreto. Tentativas: ${3 - failedAttempts}`, "#e11d48");
        
        // Debounce 1.5s delay
        setTimeout(() => {
            clearPinInput();
            isInputBlocked = false;
        }, 1500);
    }
}

/**
 * Mensageria de Erro logo abaixo do teclado numérico
 */
function showPinFeedback(msg, color, persistent=false) {
    const el = document.getElementById('pin-feedbackMsg');
    if (!el) return;
    el.textContent = msg;
    el.style.color = color;
    el.style.opacity = '1';

    if (!persistent) {
        setTimeout(() => {
            el.style.opacity = '0';
        }, 1400); // Antes de acabar o blocker do bounce de 1.5
    }
}

/**
 * Idle Tracker do Painel do PIN (Não da Aplicação). Se o cara bate 3 numeros e sai p o banheiro.
 */
function resetPinIdleTimer() {
    clearTimeout(pinIdleTimer);
    pinIdleTimer = setTimeout(() => {
        if (isLocked && currentPinInput.length > 0 && !isInputBlocked) {
            clearPinInput();
            showPinFeedback("PIN resetado por inatividade.", "#94a3b8");
        }
    }, PIN_IDLE_LIMIT);
}

function clearPinTimers() {
    clearTimeout(pinIdleTimer);
}

/**
 * Helper de limpeza.
 */
function clearPinInput() {
    currentPinInput = "";
    updatePinDots();
}

/**
 * Expurgar todos os rastros. Redirecionar. Limpar LocalStorage de sessão ativa.
 */
export async function globalLogout() {
    try {
        clearPinTimers();
        if(activityInterval) clearInterval(activityInterval);

        // Apenas preserva uiPreferences ("DarkMode", "KanbanFilters", etc) e info visual de boa-vindas.
        const uiPrefs = localStorage.getItem('uiPreferences');
        const instName = localStorage.getItem('institutionName');
        const userName = localStorage.getItem('userName');
        
        // Wipe local
        localStorage.clear();
        if (uiPrefs) localStorage.setItem('uiPreferences', uiPrefs);
        if (instName) localStorage.setItem('institutionName', instName);
        if (userName) localStorage.setItem('userName', userName);

        // Wipe session
        sessionStorage.clear();

        // Limpar var global sensivel
        if (typeof window.purgeUnitEncryptionKey === 'function') {
            window.purgeUnitEncryptionKey();
        }

        // Firebase Signout Master + reload forçado.
        // Recarregar garante estado JS completamente limpo — sem state.user stale,
        // sem listeners duplicados, sem módulos meio-inicializados. O onAuthStateChanged
        // do próximo boot mostra automaticamente os cards de portal (user=null).
        await signOut(auth);
        window.location.reload();

    } catch (err) {
        console.error("Logout Failure: ", err);
        // Em caso de falha no signOut, ainda recarrega para não deixar sessão suja
        window.location.reload();
    }
}

// Injetar wrapper p/ main.js ter acesso restrito se necessário
window.fireSecurityHardLogout = globalLogout;
window.fireSecurityLock = handleHardTimeout;
