// src/clinicaApp.js — página clinica.html: equipe da clínica particular (etapa 1b). Ver docs/clinica-particular-plano.md.
import { auth } from './config/firebase.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { Toast } from './ui/toast.js';
import { perguntar, avisarErro } from './ui/dialogos.js';
import { ligarCamposNumericos } from './ui/padroesCampos.js';
import { carregarPerfilClinica, carregarClinica, criarClinica, gerenciarMembro, listarSalas, criarSala, atualizarSala, alternarSala } from './services/clinicaService.js';
import { htmlEquipe, htmlFormMembro, lerFormMembro, ajustarFormMembro, htmlSemClinica } from './ui/EquipeClinicaView.js';
import { montarPedido, validarPedido, ehAdmin } from './utils/clinicaEquipe.js';
import { htmlSalas, htmlFormSala, lerFormSala, ajustarFormSala } from './ui/SalasClinicaView.js';
import { normalizarSala, validarSala } from './utils/clinicaSalas.js';

const el = (id) => document.getElementById(id);
const app = { user: null, perfil: null, clinica: null, pagina: 1, salas: [], paginaSalas: 1 };
ligarCamposNumericos();

const msgErro = (e) => (e && e.message ? String(e.message).replace(/^.*?:\s*/, '') : 'Não foi possível concluir. Tente de novo.');

async function recarregar() {
    app.clinica = await carregarClinica(app.perfil.clinicaId, app.user.uid);
    app.salas = app.clinica ? await listarSalas(app.clinica.id).catch((e) => { console.warn('[Clínica] salas:', e); return []; }) : [];
    desenhar();
}

function desenhar() {
    const raiz = el('conteudo');
    if (!app.clinica) {
        raiz.innerHTML = htmlSemClinica({ superAdmin: app.perfil.superAdmin });
        el('btn-criar-clinica')?.addEventListener('click', aoCriarClinica);
        return;
    }
    const souAdmin = ehAdmin(app.clinica.eu) || app.perfil.superAdmin;
    raiz.innerHTML = htmlEquipe({ clinica: app.clinica, membros: app.clinica.membros, euUid: app.user.uid, souAdmin, pagina: app.pagina })
        + htmlSalas({ salas: app.salas, souAdmin, pagina: app.paginaSalas });
    raiz.querySelectorAll('[data-pag]').forEach((b) => b.addEventListener('click', () => { app.pagina = Number(b.dataset.pag); desenhar(); }));
    el('btn-add-membro')?.addEventListener('click', () => abrirFormulario());
    raiz.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => abrirFormulario(app.clinica.membros.find((m) => m.uid === b.dataset.editar))));
    raiz.querySelectorAll('[data-pag-salas]').forEach((b) => b.addEventListener('click', () => { app.paginaSalas = Number(b.dataset.pagSalas); desenhar(); }));
    el('btn-add-sala')?.addEventListener('click', () => abrirFormularioSala());
    raiz.querySelectorAll('[data-editar-sala]').forEach((b) => b.addEventListener('click', () => abrirFormularioSala(app.salas.find((s) => s.id === b.dataset.editarSala))));
    raiz.querySelectorAll('[data-desativar-sala]').forEach((b) => b.addEventListener('click', () => mudarSala(b.dataset.desativarSala, false)));
    raiz.querySelectorAll('[data-reativar-sala]').forEach((b) => b.addEventListener('click', () => mudarSala(b.dataset.reativarSala, true)));
    raiz.querySelectorAll('[data-desativar]').forEach((b) => b.addEventListener('click', () => mudarAtivo(b.dataset.desativar, false)));
    raiz.querySelectorAll('[data-reativar]').forEach((b) => b.addEventListener('click', () => mudarAtivo(b.dataset.reativar, true)));
}

async function aoCriarClinica() {
    const nome = el('nc-nome').value.trim(), emailAdmin = el('nc-email').value.trim();
    if (!nome || !emailAdmin) { Toast.show('Informe o nome da clínica e o e-mail do administrador.', 'warning'); return; }
    try {
        await criarClinica({ nome, emailAdmin, papeis: ['admin'] });
        Toast.show('Clínica criada.', 'success');
        app.perfil = await carregarPerfilClinica(app.user.uid);   // se o dono for você, o atalho já aponta para a nova clínica
        await recarregar();
    } catch (e) { avisarErro('Não foi possível criar a clínica', msgErro(e)); }
}

async function abrirFormulario(membro) {
    const novo = !membro;
    const r = await window.Swal.fire({
        title: novo ? 'Adicionar pessoa' : 'Editar pessoa', html: htmlFormMembro(membro || {}, { novo }), showCancelButton: true,
        confirmButtonText: 'Salvar', cancelButtonText: 'Cancelar', focusConfirm: false, width: 680,
        didOpen: (d) => {
            ajustarFormMembro(d);
            d.querySelectorAll('[data-papel]').forEach((c) => c.addEventListener('change', () => ajustarFormMembro(d)));
            d.querySelectorAll('[data-proc-todos]').forEach((b) => b.addEventListener('click', () => d.querySelectorAll('[data-proc]').forEach((c) => { c.checked = b.dataset.procTodos === '1'; })));
        },
        preConfirm: () => {
            const f = lerFormMembro(window.Swal.getHtmlContainer());
            const pedido = montarPedido(f);
            const erros = validarPedido(pedido, { novo, email: f.email });
            if (erros.length) { window.Swal.showValidationMessage(erros[0]); return false; }
            return { pedido, email: f.email.trim() };
        },
    });
    if (!r.isConfirmed) return;
    try {
        await gerenciarMembro({ clinicaId: app.clinica.id, acao: novo ? 'adicionar' : 'atualizar', uid: membro?.uid, email: r.value.email, ...r.value.pedido });
        Toast.show(novo ? 'Pessoa adicionada.' : 'Alterações salvas.', 'success');
        await recarregar();
    } catch (e) { avisarErro('Não foi possível salvar', msgErro(e)); }
}

async function mudarAtivo(uid, ativo) {
    const m = app.clinica.membros.find((x) => x.uid === uid);
    const ok = await perguntar(ativo ? 'Reativar acesso?' : 'Desativar acesso?', ativo ? `${m?.email || 'Esta pessoa'} volta a entrar na clínica.` : `${m?.email || 'Esta pessoa'} perde o acesso à clínica. O histórico dela é mantido.`, { confirmar: ativo ? 'Reativar' : 'Desativar', perigo: !ativo });
    if (!ok) return;
    try {
        await gerenciarMembro({ clinicaId: app.clinica.id, acao: ativo ? 'reativar' : 'desativar', uid });
        Toast.show(ativo ? 'Acesso reativado.' : 'Acesso desativado.', 'success');
        await recarregar();
    } catch (e) { avisarErro('Não foi possível alterar', msgErro(e)); }
}

async function abrirFormularioSala(sala) {
    const nova = !sala;
    const r = await window.Swal.fire({
        title: nova ? 'Adicionar sala' : 'Editar sala', html: htmlFormSala(sala || {}), showCancelButton: true,
        confirmButtonText: 'Salvar', cancelButtonText: 'Cancelar', focusConfirm: false, width: 680,
        didOpen: (d) => { ajustarFormSala(d); d.querySelector('#s-tipo').addEventListener('change', () => ajustarFormSala(d)); },
        preConfirm: () => {
            const s = normalizarSala({ ...lerFormSala(window.Swal.getHtmlContainer()), ativa: sala ? sala.ativa !== false : true });
            const erros = validarSala(s, app.salas.filter((x) => x.id !== sala?.id));
            if (erros.length) { window.Swal.showValidationMessage(erros[0]); return false; }
            return s;
        },
    });
    if (!r.isConfirmed) return;
    try {
        if (nova) await criarSala(app.clinica.id, r.value); else await atualizarSala(app.clinica.id, sala.id, r.value);
        Toast.show(nova ? 'Sala adicionada.' : 'Sala salva.', 'success');
        await recarregar();
    } catch (e) { avisarErro('Não foi possível salvar a sala', msgErro(e)); }
}

async function mudarSala(id, ativa) {
    const s = app.salas.find((x) => x.id === id);
    const ok = await perguntar(ativa ? 'Reativar sala?' : 'Desativar sala?', ativa ? `${s?.nome || 'A sala'} volta a aparecer na agenda.` : `${s?.nome || 'A sala'} deixa de aparecer na agenda. O histórico é mantido.`, { confirmar: ativa ? 'Reativar' : 'Desativar', perigo: !ativa });
    if (!ok) return;
    try { await alternarSala(app.clinica.id, id, ativa); Toast.show(ativa ? 'Sala reativada.' : 'Sala desativada.', 'success'); await recarregar(); }
    catch (e) { avisarErro('Não foi possível alterar a sala', msgErro(e)); }
}

el('btn-sair').addEventListener('click', async () => { await signOut(auth); window.location.href = 'index.html'; });

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = 'index.html'; return; }
    app.user = user;
    el('usuario').textContent = user.displayName || user.email || '';
    try {
        app.perfil = await carregarPerfilClinica(user.uid);
        await recarregar();
    } catch (e) {
        console.error(e);
        el('conteudo').innerHTML = '<div class="card"><div class="aviso">Não foi possível carregar. Verifique a conexão e recarregue a página.</div></div>';
    }
});
