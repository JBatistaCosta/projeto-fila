// src/painelClinicaApp.js — painel de TV da clínica (painel-clinica.html). Entra com uma conta da equipe (ex.: recepção) e só LÊ.
import { auth } from './config/firebase.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { carregarPerfilClinica, carregarClinica, listarSalas, listarAgendamentos } from './services/clinicaService.js';
import { dadosPainel } from './utils/painelClinica.js';
import { htmlPainel } from './ui/PainelClinicaView.js';

const raiz = document.getElementById('pn-raiz');
const hojeISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const msg = (t) => { raiz.innerHTML = `<p id="pn-msg">${t}</p>`; };
let somLigado = false, jaChamados = new Set(), primeira = true;

function bip() {
    if (!somLigado) return;
    try {
        const c = new (window.AudioContext || window.webkitAudioContext)();
        [880, 1100].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(0.25, c.currentTime + i * 0.25); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + i * 0.25 + 0.22); o.start(c.currentTime + i * 0.25); o.stop(c.currentTime + i * 0.25 + 0.25); });
    } catch (e) { /* sem áudio: só o destaque visual */ }
}
const botaoSom = document.getElementById('pn-som');
botaoSom.hidden = false;
botaoSom.addEventListener('click', () => { somLigado = !somLigado; botaoSom.textContent = somLigado ? '🔔 Som ligado' : '🔕 Som desligado'; if (somLigado) bip(); });

async function ciclo(clinica, salas) {
    let ags = [];
    try { ags = await listarAgendamentos(clinica.id, hojeISO()); } catch (e) { console.warn('[Painel] agenda:', e); return; }
    const d = dadosPainel({ agendamentos: ags, salas });
    const novos = d.chamando.filter((c) => !jaChamados.has(c.id));
    if (!primeira && novos.some((c) => c.recente)) bip();
    jaChamados = new Set(d.chamando.map((c) => c.id)); primeira = false;
    raiz.innerHTML = htmlPainel(d, { clinicaNome: clinica.nome || 'Clínica', hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) });
}

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = 'index.html'; return; }
    try {
        const perfil = await carregarPerfilClinica(user.uid);
        const clinica = await carregarClinica(perfil.clinicaId, user.uid);
        if (!clinica) { msg('Esta conta não faz parte de uma clínica.'); return; }
        const lista = await listarSalas(clinica.id).catch(() => []);
        const salas = Object.fromEntries(lista.map((s) => [s.id, s.nome]));
        await ciclo(clinica, salas);
        setInterval(() => { if (!document.hidden) ciclo(clinica, salas); }, 10000);
    } catch (e) { console.error(e); msg('Não foi possível carregar. Verifique a conexão.'); }
});
