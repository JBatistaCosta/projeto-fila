// src/pair.js — Página dedicada de pareamento admin (pair.html)
// Fluxo: autenticação → verifica role ADM → carrega instituições/painéis → vincula TV

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
    getAuth, onAuthStateChanged, signInWithEmailAndPassword,
    signOut, GoogleAuthProvider, signInWithPopup,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import {
    getFirestore, doc, getDoc, getDocs, collection, query,
    where, limit, updateDoc, serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';
import { firebaseConfig } from './config/firebase.js';

const app = initializeApp(firebaseConfig, 'pair-page');
const auth = getAuth(app);
const db   = getFirestore(app);

// ── UI helpers ──────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
function showView(name) {
    ['loading', 'login', 'denied', 'pair', 'success'].forEach(v => {
        const el = $(`view-${v}`);
        if (el) el.classList.toggle('hidden', v !== name);
    });
}
function showError(elId, msg) {
    const el = $(elId);
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
}
function hideError(elId) {
    $(elId)?.classList.add('hidden');
}

// ── Pre-fill code from URL ──────────────────────────────────────────────────
const urlCode = new URLSearchParams(location.search).get('code') || '';
if ($('pair-code') && urlCode) $('pair-code').value = urlCode;

// ── Auth helpers ─────────────────────────────────────────────────────────────
async function getAdminInstitutions(uid) {
    try {
        // Check user_profiles for isSuperAdmin
        const profileSnap = await getDoc(doc(db, 'user_profiles', uid));
        const isSuperAdmin = profileSnap.exists() && profileSnap.data().isSuperAdmin === true;

        if (isSuperAdmin) {
            // Load all institutions
            const instSnap = await getDocs(collection(db, 'institutions'));
            return instSnap.docs.map(d => ({ id: d.id, name: d.data().name || d.id }));
        }

        // Load activeInstitutionId from profile to reduce reads
        const activeInstId = profileSnap.data()?.activeInstitutionId;
        const results = [];

        // Check institutions where user has ADM role
        // Strategy: if we have activeInstitutionId, check that first.
        // For a complete list, query all institution user sub-collections is expensive;
        // instead we use user_profiles.institutions array if present, else fallback to activeInstitutionId.
        const instIds = profileSnap.data()?.institutions || (activeInstId ? [activeInstId] : []);

        for (const instId of instIds) {
            try {
                const userRef = doc(db, `institutions/${instId}/users`, uid);
                const userSnap = await getDoc(userRef);
                if (userSnap.exists()) {
                    const roles = userSnap.data().roles || [];
                    if (roles.includes('ADM') || roles.includes('admin') || roles.includes('SYS_ADMIN')) {
                        const instSnap = await getDoc(doc(db, 'institutions', instId));
                        results.push({ id: instId, name: instSnap.data()?.name || instId });
                    }
                }
            } catch (_) { /* skip */ }
        }
        return results;
    } catch (e) {
        console.warn('[pair] getAdminInstitutions:', e);
        return [];
    }
}

async function loadPanels(instId) {
    const panelSel = $('pair-panel');
    if (!panelSel) return;
    panelSel.innerHTML = '<option value="">A carregar…</option>';
    try {
        const snap = await getDocs(collection(db, `institutions/${instId}/panels`));
        const opts = ['<option value="">— sem painel (legado) —</option>'];
        snap.forEach(d => {
            const data = d.data();
            opts.push(`<option value="${d.id}">${data.name || d.id}</option>`);
        });
        panelSel.innerHTML = opts.join('');
    } catch (e) {
        panelSel.innerHTML = '<option value="">Erro ao carregar painéis</option>';
    }
}

async function loadRooms(instId) {
    const roomsEl = $('pair-rooms');
    if (!roomsEl) return;
    roomsEl.innerHTML = '<p class="text-slate-600 text-xs">A carregar…</p>';
    try {
        const snap = await getDocs(query(
            collection(db, 'hospital_locations'),
            where('institution_id', '==', instId),
        ));
        if (snap.empty) {
            roomsEl.innerHTML = '<p class="text-slate-600 text-xs">Nenhuma sala encontrada.</p>';
            return;
        }
        roomsEl.innerHTML = snap.docs.map(d => {
            const name = d.data().name || d.id;
            return `<label class="flex items-center gap-2 hover:bg-slate-800 rounded px-1 py-0.5 cursor-pointer">
                <input type="checkbox" name="room" value="${d.id}" class="accent-emerald-500">
                <span class="text-slate-300">${name}</span>
            </label>`;
        }).join('');
    } catch (e) {
        roomsEl.innerHTML = '<p class="text-red-400 text-xs">Erro ao carregar salas.</p>';
    }
}

const CODE_TTL_MS = 5 * 60 * 1000;

async function doPair(instId, code, panelId, roomIds) {
    if (!code || !/^\d{6}$/.test(code)) throw new Error('Código inválido — deve ter 6 dígitos.');
    if (!instId) throw new Error('Selecione uma instituição.');

    const snap = await getDocs(query(
        collection(db, 'tv_pairings'),
        where('code', '==', code),
        where('status', '==', 'PENDING'),
        limit(1),
    ));
    // Além de existir e estar PENDING, o código precisa ter sido gerado/renovado
    // dentro da janela de 5 min (CODE_TTL_MS). Sem isso, uma TV que ficou PENDING
    // sem nunca ser pareada (ex.: alguém desistiu no meio do processo e a TV foi
    // desligada antes de rotacionar) deixaria o código antigo "válido para sempre",
    // já que nada mais o invalida.
    const fresh = !snap.empty
        && (Date.now() - (snap.docs[0].data().updatedAt?.toMillis?.() ?? 0)) < CODE_TTL_MS;
    if (!fresh) {
        // Diagnóstico mais preciso: existe algum dispositivo com este código, só que
        // não está mais PENDING (ou está PENDING mas velho demais)? Normalmente
        // significa que o código já rotacionou — a TV gera um novo automaticamente
        // a cada 5 minutos (contador na tela) — diferente de um código digitado errado.
        const anySnap = await getDocs(query(
            collection(db, 'tv_pairings'),
            where('code', '==', code),
            limit(1),
        ));
        throw new Error(
            anySnap.empty
                ? 'Código não encontrado. Confira se digitou certo.'
                : 'Este código expirou (a TV renova automaticamente a cada 5 min). Veja o código atual na tela da TV.'
        );
    }

    const pairingDoc = snap.docs[0];
    const instSnap = await getDoc(doc(db, 'institutions', instId));
    const instName = instSnap.data()?.name || 'Clínica';
    const locationName = roomIds.length > 0 ? `${roomIds.length} salas` : 'Geral';

    // Busca logos da instituição para exibir no painel TV
    let logo1_url = '';
    let logo2_url = '';
    try {
        const cfgSnap = await getDoc(doc(db, `institutions/${instId}/configurations/main`));
        if (cfgSnap.exists()) {
            logo1_url = cfgSnap.data().logo1_url || '';
            logo2_url = cfgSnap.data().logo2_url || '';
        }
    } catch (_) { /* logos opcionais — não bloqueia o pareamento */ }

    await updateDoc(pairingDoc.ref, {
        status:              'LINKED',
        institution_id:      instId,
        panelId:             panelId || null,
        linked_location_ids: roomIds,
        locationName,
        instName,
        logo1_url,
        logo2_url,
        linkedBy:            auth.currentUser.uid,
        linkedAt:            serverTimestamp(),
        updatedAt:           serverTimestamp(),
    });

    return { instId, instName, panelId };
}

// ── Auth flow ───────────────────────────────────────────────────────────────
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        showView('login');
        return;
    }

    showView('loading');
    const adminInsts = await getAdminInstitutions(user.uid);

    if (adminInsts.length === 0) {
        showView('denied');
        return;
    }

    // Populate institution select
    const instSel = $('pair-inst');
    if (instSel) {
        instSel.innerHTML = adminInsts.map(i =>
            `<option value="${i.id}">${i.name}</option>`
        ).join('');
        const firstId = adminInsts[0].id;
        await loadPanels(firstId);
        await loadRooms(firstId);
        instSel.addEventListener('change', async () => {
            await loadPanels(instSel.value);
            await loadRooms(instSel.value);
        });
    }

    // Pre-fill code from URL (also re-apply after possible re-render)
    if ($('pair-code') && urlCode) $('pair-code').value = urlCode;

    showView('pair');
});

// ── Login form ───────────────────────────────────────────────────────────────
$('btn-login')?.addEventListener('click', async () => {
    hideError('login-error');
    const email = $('login-email')?.value.trim();
    const password = $('login-password')?.value;
    if (!email || !password) { showError('login-error', 'Preencha e-mail e senha.'); return; }
    try {
        await signInWithEmailAndPassword(auth, email, password);
    } catch (e) {
        showError('login-error', e.code === 'auth/invalid-credential'
            ? 'E-mail ou senha incorretos.'
            : e.message);
    }
});

$('btn-google')?.addEventListener('click', async () => {
    hideError('login-error');
    try {
        await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (e) {
        showError('login-error', 'Falha ao entrar com Google: ' + e.message);
    }
});

// ── Sign out ─────────────────────────────────────────────────────────────────
const signOutFn = () => signOut(auth);
$('btn-signout')?.addEventListener('click', signOutFn);
$('btn-signout2')?.addEventListener('click', signOutFn);

// ── Pair button ───────────────────────────────────────────────────────────────
$('btn-pair')?.addEventListener('click', async () => {
    hideError('pair-error');
    const code    = ($('pair-code')?.value || '').trim();
    const instId  = $('pair-inst')?.value || '';
    const panelId = $('pair-panel')?.value || '';
    const roomIds = [...document.querySelectorAll('#pair-rooms input[name="room"]:checked')].map(cb => cb.value);

    const btn = $('btn-pair');
    btn.disabled = true;
    btn.textContent = 'A vincular…';

    try {
        const { instName } = await doPair(instId, code, panelId, roomIds);
        $('success-inst')?.setAttribute('data-inst', instId);
        const successInst = $('success-inst');
        if (successInst) successInst.textContent = instName;
        const dashLink = $('link-dashboard');
        if (dashLink) dashLink.href = `institution_dashboard.html?id=${instId}&tab=devices`;
        showView('success');
    } catch (e) {
        showError('pair-error', e.message);
        btn.disabled = false;
        btn.innerHTML = `<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244"/></svg> Vincular Dispositivo`;
    }
});
