// src/clinicaApp.js — página clinica.html: equipe da clínica particular (etapa 1b). Ver docs/clinica-particular-plano.md.
import { auth } from './config/firebase.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { Toast } from './ui/toast.js';
import { perguntar, avisarErro } from './ui/dialogos.js';
import { ligarCamposNumericos } from './ui/padroesCampos.js';
import { carregarPerfilClinica, carregarClinica, criarClinica, gerenciarMembro } from './services/clinicaService.js';
import { htmlEquipe, htmlFormMembro, lerFormMembro, ajustarFormMembro, htmlSemClinica } from './ui/EquipeClinicaView.js';
import { montarPedido, validarPedido, ehAdmin } from './utils/clinicaEquipe.js';

const el = (id) => document.getElementById(id);
const app = { user: null, perfil: null, clinica: null, pagina: 1 };
ligarCamposNumericos();

const msgErro = (e) => (e && e.message ? String(e.message).replace(/^.*?:\s*/, '') : 'Não foi possível concluir. Tente de novo.');

async function recarregar() {
    app.clinica = await carregarClinica(app.perfil.clinicaId, app.user.uid);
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
    raiz.innerHTML = htmlEquipe({ clinica: app.clinica, membros: app.clinica.membros, euUid: app.user.uid, souAdmin, pagina: app.pagina });
    raiz.querySelectorAll('[data-pag]').forEach((b) => b.addEventListener('click', () => { app.pagina = Number(b.dataset.pag); desenhar(); }));
    el('btn-add-membro')?.addEventListener('click', () => abrirFormulario());
    raiz.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => abrirFormulario(app.clinica.membros.find((m) => m.uid === b.dataset.editar))));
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
