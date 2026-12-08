// src/clinicaApp.js — página clinica.html: equipe da clínica particular (etapa 1b). Ver docs/clinica-particular-plano.md.
import { auth } from './config/firebase.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { Toast } from './ui/toast.js';
import { perguntar, avisarErro } from './ui/dialogos.js';
import { ligarCamposNumericos } from './ui/padroesCampos.js';
import { carregarPerfilClinica, carregarClinica, criarClinica, gerenciarMembro, listarSalas, criarSala, atualizarSala, alternarSala, buscarPacientesClinica, duplicadosClinica, salvarPacienteClinica, arquivarPacienteClinica, lerPacienteClinica, registrarAbertura, listarAcessos, lerDadosClinicos, salvarDadosClinicos } from './services/clinicaService.js';
import { htmlDadosClinicos, htmlHistoricoMedidas, htmlLinhaAlergia, lerDadosClinicos as lerFormClinico, podeLerClinico, podeEditarClinico } from './ui/DadosClinicosView.js';
import { aprimorarCampoData } from './ui/CampoData.js';
import { htmlPacientes, htmlFicha, htmlAcessos } from './ui/PacientesClinicaView.js';
import { abrirPainelPaciente } from './ui/PainelPaciente.js';
import { buscaPacienteValida, MINIMOS_ABA, validarPaciente } from './utils/pacientesMedico.js';
import { htmlEquipe, htmlFormMembro, lerFormMembro, ajustarFormMembro, htmlSemClinica } from './ui/EquipeClinicaView.js';
import { montarPedido, validarPedido, ehAdmin } from './utils/clinicaEquipe.js';
import { htmlSalas, htmlFormSala, lerFormSala, ajustarFormSala } from './ui/SalasClinicaView.js';
import { normalizarSala, validarSala } from './utils/clinicaSalas.js';

const el = (id) => document.getElementById(id);
const app = { user: null, perfil: null, clinica: null, pagina: 1, salas: [], paginaSalas: 1, termo: '', resultado: null, truncado: false, erroBusca: '', paginaPac: 1, acessos: [], paginaAcessos: 1 };
ligarCamposNumericos();

const msgErro = (e) => (e && e.message ? String(e.message).replace(/^.*?:\s*/, '') : 'Não foi possível concluir. Tente de novo.');

async function recarregar() {
    app.clinica = await carregarClinica(app.perfil.clinicaId, app.user.uid);
    app.salas = app.clinica ? await listarSalas(app.clinica.id).catch((e) => { console.warn('[Clínica] salas:', e); return []; }) : [];
    app.acessos = [];
    if (app.clinica && (ehAdmin(app.clinica.eu) || app.perfil.superAdmin)) app.acessos = await listarAcessos(app.clinica.id).catch((e) => { console.warn('[Clínica] acessos:', e); return []; });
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
        + htmlPacientes({ resultado: app.resultado, termo: app.termo, pagina: app.paginaPac, truncado: app.truncado, erro: app.erroBusca })
        + (souAdmin ? htmlAcessos({ linhas: app.acessos, nomes: Object.fromEntries(app.clinica.membros.map((m) => [m.uid, m.nome || m.email])), pagina: app.paginaAcessos }) : '')
        + htmlSalas({ salas: app.salas, souAdmin, pagina: app.paginaSalas });
    const caixa = el('busca-paciente');
    caixa?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') buscar(caixa.value); });
    el('btn-buscar-paciente')?.addEventListener('click', () => buscar(caixa.value));
    el('btn-novo-paciente')?.addEventListener('click', () => cadastrarPaciente(caixa?.value || ''));
    raiz.querySelectorAll('[data-abrir-paciente]').forEach((b) => b.addEventListener('click', () => abrirFicha(b.dataset.abrirPaciente)));
    raiz.querySelectorAll('[data-pag-pac]').forEach((b) => b.addEventListener('click', () => { app.paginaPac = Number(b.dataset.pagPac); desenhar(); }));
    raiz.querySelectorAll('[data-pag-acessos]').forEach((b) => b.addEventListener('click', () => { app.paginaAcessos = Number(b.dataset.pagAcessos); desenhar(); }));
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

async function buscar(termo) {
    app.termo = termo; app.paginaPac = 1; app.erroBusca = '';
    if (!buscaPacienteValida(termo, MINIMOS_ABA)) { app.resultado = null; app.erroBusca = 'Digite pelo menos 3 letras, 6 números (CPF/CNS) ou uma data de nascimento.'; desenhar(); return; }
    try {
        const r = await buscarPacientesClinica(app.clinica.id, termo, MINIMOS_ABA);
        app.resultado = r.pacientes; app.truncado = r.truncado;
    } catch (e) { console.error(e); app.resultado = null; app.erroBusca = 'Não foi possível buscar agora. Tente de novo.'; }
    desenhar();
    el('busca-paciente')?.focus();
}

/** Grava (cria ou atualiza). Antes de criar, avisa de possível duplicado e o usuário decide. */
async function gravarPaciente(dados, existente) {
    const problemas = validarPaciente(dados);
    if (problemas.length) throw new Error(problemas[0]);
    const completo = existente ? { ...existente, ...dados } : dados;   // campos que o painel não mostra (passaporte etc.) ficam como estavam
    if (!existente) {
        const iguais = await duplicadosClinica(app.clinica.id, completo).catch(() => []);
        if (iguais.length) {
            const nomes = iguais.slice(0, 3).map((x) => `${x.p.name} (${x.motivo})`).join('; ');
            const ok = await perguntar('Possível paciente repetido', `Já existe cadastro parecido (${nomes}). Cadastrar mesmo assim?`, { confirmar: 'Cadastrar mesmo assim' });
            if (!ok) return null;
        }
    }
    const id = await salvarPacienteClinica(app.clinica.id, app.user.uid, completo, existente?.id || null);
    return { id, ...completo };
}

function cadastrarPaciente(nome) {
    abrirPainelPaciente({
        nome, clinico: false, textoSalvar: 'Salvar',
        salvar: (dados) => gravarPaciente(dados, null),
        aoSalvar: (p) => { Toast.show('Paciente cadastrado.', 'success'); app.termo = p.name; buscar(p.name); },
    });
}

async function abrirFicha(id) {
    let p;
    try { p = await lerPacienteClinica(app.clinica.id, id); } catch (e) { avisarErro('Não foi possível abrir', msgErro(e)); return; }
    if (!p) { avisarErro('Paciente não encontrado', 'O cadastro pode ter sido removido.'); return; }
    registrarAbertura(app.clinica.id, id);   // entra no log de acessos (falha não impede a leitura)
    const r = await window.Swal.fire({
        title: 'Ficha do paciente', html: htmlFicha(p) + (podeLerClinico(app.clinica.eu?.papeis) ? '<div style="margin-top:10px"><button type="button" class="btn" id="btn-dados-clinicos">Dados clínicos (alergias e medidas)</button></div>' : ''),
        didOpen: (d) => d.querySelector('#btn-dados-clinicos')?.addEventListener('click', () => { window.Swal.close(); abrirClinico(p); }),
        showCancelButton: true, showDenyButton: true, width: 560,
        confirmButtonText: 'Editar', denyButtonText: p.arquivado ? 'Reativar' : 'Arquivar', cancelButtonText: 'Fechar',
    });
    if (r.isConfirmed) {
        abrirPainelPaciente({
            inicial: p, clinico: false, titulo: 'Editar paciente', textoSalvar: 'Salvar alterações',
            salvar: (dados) => gravarPaciente(dados, p),
            aoSalvar: () => { Toast.show('Cadastro salvo.', 'success'); if (app.termo) buscar(app.termo); },
        });
    } else if (r.isDenied) {
        const ok = await perguntar(p.arquivado ? 'Reativar cadastro?' : 'Arquivar cadastro?', p.arquivado ? 'O paciente volta a aparecer nas buscas.' : 'O paciente deixa de aparecer nas buscas comuns. Nada é apagado.', { confirmar: p.arquivado ? 'Reativar' : 'Arquivar', perigo: !p.arquivado });
        if (!ok) return;
        try { await arquivarPacienteClinica(app.clinica.id, app.user.uid, id, !p.arquivado); Toast.show('Cadastro atualizado.', 'success'); if (app.termo) await buscar(app.termo); }
        catch (e) { avisarErro('Não foi possível alterar', msgErro(e)); }
    }
}

/** Alergias e medidas: leitura e gravação só por Function (com log). */
async function abrirClinico(p) {
    let d;
    try { d = await lerDadosClinicos(app.clinica.id, p.id); } catch (e) { avisarErro('Não foi possível abrir os dados clínicos', msgErro(e)); return; }
    const podeEditar = podeEditarClinico(app.clinica.eu?.papeis);
    const medidas = d.medidas || [];
    const r = await window.Swal.fire({
        title: `Dados clínicos · ${p.name}`, html: htmlDadosClinicos({ alergias: d.alergias || [], medidas, podeEditar }), width: 560,
        showCancelButton: podeEditar, showConfirmButton: podeEditar, confirmButtonText: 'Salvar', cancelButtonText: 'Cancelar', showDenyButton: !podeEditar, denyButtonText: 'Fechar',
        didOpen: (c) => {
            ligarCamposNumericos();
            const data = c.querySelector('#cl-m-data'); if (data) aprimorarCampoData(data, {});
            const lista = c.querySelector('#cl-alergias');
            const ligarRemover = (raiz) => raiz.querySelectorAll('[data-al-remover]').forEach((b) => { b.onclick = () => b.closest('[data-linha-alergia]').remove(); });
            ligarRemover(c);
            c.querySelector('#cl-add-alergia')?.addEventListener('click', () => { lista.insertAdjacentHTML('beforeend', htmlLinhaAlergia({})); ligarRemover(lista); lista.lastElementChild.querySelector('input').focus(); });
            const hist = c.querySelector('#cl-hist');
            hist.addEventListener('click', (ev) => { const b = ev.target.closest('[data-pag-med]'); if (b) hist.innerHTML = htmlHistoricoMedidas(medidas, Number(b.dataset.pagMed)); });
        },
        preConfirm: () => lerFormClinico(window.Swal.getHtmlContainer(), medidas),
    });
    if (!r.isConfirmed) return;
    try { await salvarDadosClinicos(app.clinica.id, p.id, r.value); Toast.show('Dados clínicos salvos.', 'success'); }
    catch (e) { avisarErro('Não foi possível salvar', msgErro(e)); }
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
