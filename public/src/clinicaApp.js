// src/clinicaApp.js — página clinica.html: equipe da clínica particular (etapa 1b). Ver docs/clinica-particular-plano.md.
import { auth } from './config/firebase.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { Toast } from './ui/toast.js';
import { perguntar, avisarErro } from './ui/dialogos.js';
import { ligarCamposNumericos } from './ui/padroesCampos.js';
import { carregarPerfilClinica, carregarClinica, criarClinica, gerenciarMembro, listarSalas, criarSala, atualizarSala, alternarSala, buscarPacientesClinica, duplicadosClinica, salvarPacienteClinica, arquivarPacienteClinica, lerPacienteClinica, registrarAbertura, listarAcessos, lerDadosClinicos, salvarDadosClinicos, listarAgendamentos, listarAgendamentosPeriodo, marcarAgendamento, mudarSituacaoAgendamento, salvarConfigClinica, listarBloqueios, criarBloqueio, alternarBloqueio, emitirRecibo, listarRecibos, cancelarRecibo, anotarNotaFiscal, lancarDespesa, listarDespesas, cancelarDespesa } from './services/clinicaService.js';
import { htmlCaixa, htmlFormDespesa, htmlFormRecibo, htmlReciboImpressao, htmlCaixaImpressao } from './ui/CaixaClinicaView.js';
import { validarRecibo, validarDespesa, csvDespesas, csvCaixa, notaFiscalValida, PAPEIS_FINANCEIRO, diaBR as diaBRCaixa } from './utils/clinicaFinanceiro.js';
import { htmlAbas, abasVisiveis, abaValida } from './ui/AbasClinicaView.js';
import { criarRoteador, lerRota } from './utils/rotaUrl.js';
import { htmlAtendimento } from './ui/AtendimentoClinicaView.js';
import { htmlRelatorio } from './ui/RelatorioClinicaView.js';
import { resumoPeriodo, inicioPeriodo } from './utils/relatorioClinica.js';
import { perfisDisponiveis, perfilValido, atendimentoDoPerfil, opcoesSalaChamada } from './utils/clinicaAtendimento.js';
import { ROTULO_PAPEL } from './utils/clinicaEquipe.js';
import { ordenarFila } from './utils/clinicaAgenda.js';
import { htmlAgenda, htmlFormMarcar } from './ui/AgendaClinicaView.js';
import { htmlAgendaSemana } from './ui/AgendaSemanaView.js';
import { diasDaSemana } from './utils/clinicaSemana.js';
import { htmlAgendaImpressao, imprimirHtml } from './utils/agendaImpressao.js';
import { especialidadesDisponiveis, profissionaisDaEspecialidade } from './utils/clinicaAgenda.js';
import { minutosDeHora, somarDias, visiveisPara, hhmm } from './utils/clinicaAgenda.js';
import { textoAlvo } from './ui/ExpedienteClinicaView.js';
import { bloqueiosDoDia } from './utils/clinicaExpediente.js';
import { htmlConfigAgenda, htmlFormConfig, lerFormConfig, htmlBloqueios, htmlFormBloqueio, ajustarFormBloqueio, lerFormBloqueio } from './ui/ExpedienteClinicaView.js';
import { montarExpediente, validarBloqueio } from './utils/clinicaExpediente.js';
import { htmlDadosClinicos, htmlHistoricoMedidas, htmlLinhaAlergia, lerDadosClinicos as lerFormClinico, podeLerClinico, podeEditarClinico } from './ui/DadosClinicosView.js';
import { aprimorarCampoData } from './ui/CampoData.js';
import { htmlPacientes, htmlFicha, htmlAcessos } from './ui/PacientesClinicaView.js';
import { abrirPainelPaciente } from './ui/PainelPaciente.js';
import { buscaPacienteValida, MINIMOS_ABA, validarPaciente } from './utils/pacientesMedico.js';
import { htmlEquipe, htmlFormMembro, lerFormMembro, ajustarFormMembro, htmlSemClinica } from './ui/EquipeClinicaView.js';
import { montarPedido, validarPedido, ehAdmin } from './utils/clinicaEquipe.js';
import { htmlSalas, htmlFormSala, lerFormSala, ajustarFormSala } from './ui/SalasClinicaView.js';
import { normalizarSala, validarSala } from './utils/clinicaSalas.js';

function hojeISO() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const el = (id) => document.getElementById(id);
const app = { user: null, perfil: null, clinica: null, pagina: 1, salas: [], paginaSalas: 1, termo: '', resultado: null, truncado: false, erroBusca: '', paginaPac: 1, acessos: [], paginaAcessos: 1, dia: hojeISO(), agendamentos: [], paginaAgenda: 1, bloqueios: [], paginaBloq: 1, visao: 'dia', agSemana: [], filtroProf: '', aba: (location.hash || '').slice(1) };
ligarCamposNumericos();

const msgErro = (e) => (e && e.message ? String(e.message).replace(/^.*?:\s*/, '') : 'Não foi possível concluir. Tente de novo.');

async function recarregar() {
    app.clinica = await carregarClinica(app.perfil.clinicaId, app.user.uid);
    app.salas = app.clinica ? await listarSalas(app.clinica.id).catch((e) => { console.warn('[Clínica] salas:', e); return []; }) : [];
    app.agendamentos = app.clinica ? await listarAgendamentos(app.clinica.id, app.dia).catch((e) => { console.warn('[Clínica] agenda:', e); return []; }) : [];
    app.bloqueios = app.clinica ? await listarBloqueios(app.clinica.id).catch((e) => { console.warn('[Clínica] bloqueios:', e); return []; }) : [];
    app.acessos = [];
    if (app.clinica && (ehAdmin(app.clinica.eu) || app.perfil.superAdmin)) app.acessos = await listarAcessos(app.clinica.id).catch((e) => { console.warn('[Clínica] acessos:', e); return []; });
    desenhar();
}

// Cada aba é uma entrada do histórico (#agenda, #pacientes…): Voltar, Avançar, F5 e link aberto levam à mesma aba (docs/navegacao-url.md).
const rota = criarRoteador({ aoMudar: (partes) => irParaAba(partes[0] || 'agenda', { daUrl: true }) });

function irParaAba(id, { daUrl = false } = {}) {
    if (id === app.aba) return;
    app.aba = id;
    if (id === 'atendimento' && app.dia !== hojeISO()) { app.dia = hojeISO(); atualizarAgenda(true); }   // a fila é sempre a de hoje
    if (!daUrl) rota.ir([id]);
    desenhar();
    if (daUrl) rota.ir([app.aba], { substituir: true });   // aba não permitida cai na Agenda: corrige o endereço sem empilhar
    window.scrollTo({ top: 0 });
}

function desenhar() {
    const raiz = el('conteudo');
    if (!app.clinica) {
        el('abas').innerHTML = '';
        raiz.innerHTML = htmlSemClinica({ superAdmin: app.perfil.superAdmin });
        el('btn-criar-clinica')?.addEventListener('click', aoCriarClinica);
        return;
    }
    const souAdmin = ehAdmin(app.clinica.eu) || app.perfil.superAdmin;
    const souProfissional = perfisDisponiveis(papeisEu()).length > 0;
    const souFinanceiro = papeisEu().some((p) => PAPEIS_FINANCEIRO.includes(p));
    app.aba = abaValida(app.aba, { souAdmin, souProfissional, souFinanceiro });
    rota.ir([app.aba], { substituir: true });   // endereço sempre igual à aba mostrada (aba inválida ou sem permissão vira Agenda)
    el('titulo-clinica').textContent = app.clinica.nome || 'Clínica';
    el('subtitulo-clinica').textContent = (app.clinica.eu?.papeis || []).map((p) => ROTULO_PAPEL[p] || p).join(' · ') || (app.perfil.superAdmin ? 'Super administrador' : '');
    const filaHoje = ordenarFila(visiveisPara(app.agendamentos, papeisEu(), app.user.uid)).length;
    const filaPerfil = souProfissional ? atendimentoAtual().dados.fila.length : 0;
    el('abas').innerHTML = htmlAbas({ ativa: app.aba, souAdmin, souProfissional, souFinanceiro, contagens: { agenda: filaHoje, atendimento: filaPerfil } });
    el('abas').querySelectorAll('[data-aba]').forEach((b) => {
        b.addEventListener('click', () => irParaAba(b.dataset.aba));
        b.addEventListener('keydown', (ev) => {   // setas ← → trocam de aba (padrão de acessibilidade)
            if (!['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
            const ids = abasVisiveis({ souAdmin, souProfissional, souFinanceiro }).map((a) => a.id), i = ids.indexOf(app.aba);
            irParaAba(ids[(i + (ev.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]); el('ab-' + app.aba)?.focus();
        });
    });
    const nomesAcesso = Object.fromEntries(app.clinica.membros.map((m) => [m.uid, m.nome || m.email]));
    const secoes = {
        atendimento: () => `<div id="at-raiz">${htmlAtendimentoAtual()}</div>`,
        agenda: () => `<div id="ag-raiz">${htmlAgendaAtual()}</div>`,
        caixa: () => htmlCaixaAtual(),
        pacientes: () => htmlPacientes({ resultado: app.resultado, termo: app.termo, pagina: app.paginaPac, truncado: app.truncado, erro: app.erroBusca }),
        equipe: () => htmlEquipe({ clinica: app.clinica, membros: app.clinica.membros, euUid: app.user.uid, souAdmin, pagina: app.pagina }),
        salas: () => htmlSalas({ salas: app.salas, souAdmin, pagina: app.paginaSalas }),
        horarios: () => htmlConfigAgenda({ config: app.clinica.config || {}, souAdmin })
            + htmlBloqueios({ bloqueios: app.bloqueios, salas: Object.fromEntries(app.salas.map((x) => [x.id, x.nome])), nomes: nomesEquipe(), souAdmin, pagina: app.paginaBloq }),
        relatorios: () => htmlRelatorioAtual(),
        acessos: () => htmlAcessos({ linhas: app.acessos, nomes: nomesAcesso, pagina: app.paginaAcessos }),
    };
    raiz.innerHTML = secoes[app.aba]();
    ligarAgenda();
    ligarAtendimento();
    ligarRelatorio();
    ligarCaixa();
    el('btn-config-agenda')?.addEventListener('click', abrirConfigAgenda);
    el('btn-add-bloq')?.addEventListener('click', abrirBloqueio);
    raiz.querySelectorAll('[data-pag-bloq]').forEach((b) => b.addEventListener('click', () => { app.paginaBloq = Number(b.dataset.pagBloq); desenhar(); }));
    raiz.querySelectorAll('[data-desativar-bloq]').forEach((b) => b.addEventListener('click', () => mudarBloqueio(b.dataset.desativarBloq, false)));
    raiz.querySelectorAll('[data-reativar-bloq]').forEach((b) => b.addEventListener('click', () => mudarBloqueio(b.dataset.reativarBloq, true)));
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

// ── Agenda e fila ──
const nomesEquipe = () => Object.fromEntries(app.clinica.membros.map((m) => [m.uid, m.nome || m.email || m.uid]));
const papeisEu = () => app.clinica.eu?.papeis || [];
function htmlAgendaAtual() {
    if (app.visao === 'semana') {
        const papeis = papeisEu();
        return htmlAgendaSemana({ dia: app.dia, agendamentos: visiveisPara(app.agSemana, papeis, app.user.uid), nomes: nomesEquipe(), expediente: app.clinica.config?.expediente || {},
            profissionais: papeis.some((p) => ['admin', 'atendente'].includes(p)) ? app.clinica.membros.filter((m) => m.ativo !== false && (m.papeis || []).some((p) => ['medico', 'odonto', 'enfermeiro', 'tecnico_enf'].includes(p))) : [],
            filtroProf: app.filtroProf, rec: papeis.some((p) => ['admin', 'atendente'].includes(p)) });
    }
    const ctx = { papeis: papeisEu(), uid: app.user.uid };
    return htmlAgenda({ dia: app.dia, agendamentos: visiveisPara(app.agendamentos, ctx.papeis, ctx.uid), nomes: nomesEquipe(), salas: Object.fromEntries(app.salas.map((s) => [s.id, s.nome])), ctx, pagina: app.paginaAgenda, salasLista: app.salas, todosAgendamentos: app.agendamentos,
        bloqueios: bloqueiosDoDia(app.bloqueios, app.dia).map((b) => `${b.inicioMin === 0 && b.fimMin === 1440 ? 'dia inteiro' : hhmm(b.inicioMin) + '–' + hhmm(b.fimMin)} ${textoAlvo(b, { salas: Object.fromEntries(app.salas.map((x) => [x.id, x.nome])), nomes: nomesEquipe() })}${b.motivo ? ' (' + b.motivo + ')' : ''}`) });
}
// ── Caixa simples (admin e atendente): recibos e fechamento do dia ──
const caixa = { dia: hojeISO(), modo: 'dia', recibos: null, despesas: null, pagDesp: 1, carregando: false, erro: false, pag: 1 };
function periodoCaixa() {
    if (caixa.modo === 'dia') return { de: caixa.dia, ate: caixa.dia };
    const ate = hojeISO();
    return { de: somarDias(ate, caixa.modo === '7' ? -6 : -29), ate };
}
function htmlCaixaAtual() {
    const { de, ate } = periodoCaixa();
    if (!caixa.recibos && !caixa.erro) carregarCaixa();
    return htmlCaixa({ recibos: caixa.recibos || [], modo: caixa.modo, dia: caixa.dia, de, ate, souAdmin: ehAdmin(app.clinica.eu), pagina: caixa.pag, despesas: caixa.despesas, paginaDesp: caixa.pagDesp, carregando: !caixa.recibos && !caixa.erro, erro: caixa.erro });
}
async function carregarCaixa() {
    if (caixa.carregando) return;
    caixa.carregando = true; caixa.erro = false;
    const { de, ate } = periodoCaixa();
    try {
        caixa.despesas = ehAdmin(app.clinica.eu) ? await listarDespesas(app.clinica.id, de, ate) : null;
        caixa.recibos = await listarRecibos(app.clinica.id, de, ate);
    }
    catch (e) { console.warn('[Clínica] caixa:', e); caixa.erro = true; }
    caixa.carregando = false;
    if (app.aba === 'caixa') desenhar();
}
const recarregarCaixa = () => { caixa.recibos = null; caixa.despesas = null; caixa.pagDesp = 1; caixa.erro = false; caixa.pag = 1; if (app.aba === 'caixa') desenhar(); };
function rotuloPeriodoCaixa() { const { de, ate } = periodoCaixa(); return de === ate ? diaBRCaixa(de) : `${diaBRCaixa(de)} a ${diaBRCaixa(ate)}`; }
function ligarCaixa() {
    const raiz = el('conteudo'); if (!raiz || app.aba !== 'caixa') return;
    const campoDia = el('cx-dia');
    if (campoDia) { aprimorarCampoData(campoDia, {}); campoDia.addEventListener('change', () => { if (campoDia.value) { caixa.dia = campoDia.value; recarregarCaixa(); } }); }
    el('cx-ontem')?.addEventListener('click', () => { caixa.dia = somarDias(caixa.dia, -1); recarregarCaixa(); });
    el('cx-amanha')?.addEventListener('click', () => { caixa.dia = somarDias(caixa.dia, 1); recarregarCaixa(); });
    el('cx-hoje')?.addEventListener('click', () => { caixa.dia = hojeISO(); recarregarCaixa(); });
    raiz.querySelectorAll('[data-cx-modo]').forEach((b) => b.addEventListener('click', () => { if (caixa.modo !== b.dataset.cxModo) { caixa.modo = b.dataset.cxModo; recarregarCaixa(); } }));
    raiz.querySelectorAll('[data-cx-pag]').forEach((b) => b.addEventListener('click', () => { caixa.pag = Number(b.dataset.cxPag); desenhar(); }));
    el('cx-novo')?.addEventListener('click', () => abrirRecibo());
    el('cx-imprimir-caixa')?.addEventListener('click', () => imprimirHtml(htmlCaixaImpressao({ clinicaNome: app.clinica.nome, logo: app.clinica.config?.logo || '', recibos: caixa.recibos || [], rotuloPeriodo: rotuloPeriodoCaixa(), emitidoPor: nomesEquipe()[app.user.uid] || '' })));
    raiz.querySelectorAll('[data-cx-imprimir]').forEach((b) => b.addEventListener('click', () => imprimirRecibo(b.dataset.cxImprimir)));
    el('cx-csv')?.addEventListener('click', baixarCsvCaixa);
    el('dp-novo')?.addEventListener('click', abrirDespesa);
    el('dp-csv')?.addEventListener('click', () => baixarCsv(csvDespesas(caixa.despesas || []), 'despesas'));
    raiz.querySelectorAll('[data-dp-pag]').forEach((b) => b.addEventListener('click', () => { caixa.pagDesp = Number(b.dataset.dpPag); desenhar(); }));
    raiz.querySelectorAll('[data-dp-cancelar]').forEach((b) => b.addEventListener('click', () => cancelarDespesaTela(b.dataset.dpCancelar)));
    raiz.querySelectorAll('[data-cx-nota]').forEach((b) => b.addEventListener('click', () => anotarNotaTela(b.dataset.cxNota)));
    raiz.querySelectorAll('[data-cx-cancelar]').forEach((b) => b.addEventListener('click', () => cancelarReciboTela(b.dataset.cxCancelar)));
}
function baixarCsv(texto, prefixo) {
    const { de, ate } = periodoCaixa();
    const blob = new Blob([texto], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${prefixo}-${de}${de === ate ? '' : '_a_' + ate}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const baixarCsvCaixa = () => baixarCsv(csvCaixa(caixa.recibos || []), 'caixa');
async function abrirDespesa() {
    const r = await window.Swal.fire({
        title: 'Lançar despesa', html: htmlFormDespesa({ hoje: hojeISO() }), showCancelButton: true, confirmButtonText: 'Lançar', cancelButtonText: 'Voltar', focusConfirm: false, width: 520,
        didOpen: (d) => { const dia = d.querySelector('#dp-dia'); if (dia) aprimorarCampoData(dia, {}); d.querySelector('#dp-valor')?.focus(); },
        preConfirm: () => {
            const c = window.Swal.getHtmlContainer(), v = (id) => c.querySelector('#' + id)?.value ?? '';
            const entrada = { valor: v('dp-valor'), categoria: v('dp-cat'), descricao: v('dp-desc'), dia: v('dp-dia') };
            const chk = validarDespesa(entrada);
            if (!chk.ok) { window.Swal.showValidationMessage(Object.values(chk.erros)[0]); return false; }
            return entrada;
        },
    });
    if (!r.isConfirmed) return;
    try { await lancarDespesa(app.clinica.id, app.user.uid, r.value); Toast.show('Despesa lançada.', 'success'); recarregarCaixa(); }
    catch (e) { console.error(e); Toast.show('Não foi possível lançar agora.', 'error'); }
}
async function cancelarDespesaTela(id) {
    const d = (caixa.despesas || []).find((x) => x.id === id); if (!d) return;
    const res = await window.Swal.fire({
        title: 'Cancelar esta despesa?', text: 'Ela continua na lista, marcada como cancelada, e sai do total. Isto não pode ser desfeito.',
        input: 'text', inputLabel: 'Motivo (obrigatório)', inputAttributes: { maxlength: 200 }, showCancelButton: true, confirmButtonText: 'Cancelar despesa', cancelButtonText: 'Voltar', confirmButtonColor: '#b91c1c',
        inputValidator: (v) => (String(v || '').trim().length >= 3 ? undefined : 'Escreva o motivo (mínimo 3 letras).'),
    });
    if (!res.isConfirmed) return;
    try { await cancelarDespesa(app.clinica.id, app.user.uid, id, res.value); Toast.show('Despesa cancelada.', 'success'); recarregarCaixa(); }
    catch (e) { console.error(e); Toast.show('Não foi possível cancelar agora.', 'error'); }
}
async function anotarNotaTela(id) {
    const r = (caixa.recibos || []).find((x) => x.id === id); if (!r) return;
    const res = await window.Swal.fire({
        title: `Nº da nota fiscal do recibo ${r.numero}`, text: 'Anote o número da nota emitida no portal da prefeitura ou pelo contador. Depois de salvo, não muda.',
        input: 'text', inputAttributes: { maxlength: 30 }, showCancelButton: true, confirmButtonText: 'Salvar', cancelButtonText: 'Voltar',
        inputValidator: (v) => (notaFiscalValida(v) ? undefined : 'Use letras, números, ponto, barra ou traço (até 30).'),
    });
    if (!res.isConfirmed) return;
    try { await anotarNotaFiscal(app.clinica.id, id, res.value); Toast.show('Nota fiscal anotada.', 'success'); recarregarCaixa(); }
    catch (e) { console.error(e); Toast.show('Não foi possível salvar agora.', 'error'); }
}
function imprimirRecibo(id) {
    const r = (caixa.recibos || []).find((x) => x.id === id); if (!r) return;
    imprimirHtml(htmlReciboImpressao({ clinica: app.clinica, recibo: r, emitidoPor: nomesEquipe()[r.criadoPor] || '' }));
}
async function cancelarReciboTela(id) {
    const r = (caixa.recibos || []).find((x) => x.id === id); if (!r) return;
    const res = await window.Swal.fire({
        title: `Cancelar o recibo nº ${r.numero}?`, text: 'O recibo continua no caixa, marcado como cancelado, e não conta no total. Isto não pode ser desfeito.',
        input: 'text', inputLabel: 'Motivo (obrigatório)', inputAttributes: { maxlength: 200 }, showCancelButton: true, confirmButtonText: 'Cancelar recibo', cancelButtonText: 'Voltar', confirmButtonColor: '#b91c1c',
        inputValidator: (v) => (String(v || '').trim().length < 3 ? 'Escreva o motivo (pelo menos 3 letras).' : undefined),
    });
    if (!res.isConfirmed) return;
    try { await cancelarRecibo(app.clinica.id, app.user.uid, id, res.value); Toast.show('Recibo cancelado.', 'success'); recarregarCaixa(); }
    catch (e) { avisarErro('Não foi possível cancelar', msgErro(e)); }
}
async function abrirRecibo(inicial = {}) {
    const profissionais = app.clinica.membros.filter((m) => m.ativo !== false && (m.papeis || []).some((p) => ['medico', 'odonto', 'enfermeiro', 'tecnico_enf'].includes(p)));
    const r = await window.Swal.fire({
        title: 'Emitir recibo', html: htmlFormRecibo({ profissionais, inicial }), showCancelButton: true, confirmButtonText: 'Emitir recibo', cancelButtonText: 'Voltar', focusConfirm: false, width: 560,
        didOpen: (d) => {
            const busca = d.querySelector('#cx-busca');
            if (busca) {
                const msg = d.querySelector('#cx-busca-msg'), lista = d.querySelector('#cx-paciente');
                const opcao = (p) => `<option value="${p.id}" data-nome="${escHtml(p.name)}">${escHtml(p.name)}</option>`;
                const procurar = async () => {
                    if (!buscaPacienteValida(busca.value, MINIMOS_ABA)) { msg.textContent = 'Digite pelo menos 3 letras, 6 números ou uma data de nascimento.'; return; }
                    msg.textContent = 'Buscando…';
                    try {
                        const res = await buscarPacientesClinica(app.clinica.id, busca.value, MINIMOS_ABA);
                        const ativos = res.pacientes.filter((p) => !p.arquivado);
                        lista.innerHTML = ativos.map(opcao).join('');
                        msg.textContent = ativos.length ? 'Clique no paciente para escolher.' : 'Ninguém encontrado. Use "+ Cadastrar paciente".';
                        if (ativos.length === 1) lista.value = ativos[0].id;
                    } catch (e) { console.error(e); msg.textContent = 'Não foi possível buscar agora.'; }
                };
                busca.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); procurar(); } });
                d.querySelector('#cx-buscar').addEventListener('click', procurar);
                d.querySelector('#cx-novo-pac').addEventListener('click', () => abrirPainelPaciente({
                    nome: busca.value.trim(), clinico: false, textoSalvar: 'Salvar e usar',
                    salvar: (dados) => gravarPaciente(dados, null),
                    aoSalvar: (p) => { lista.innerHTML = opcao(p); lista.value = p.id; msg.textContent = 'Paciente cadastrado e escolhido.'; },
                }));
                busca.focus();
            } else d.querySelector('#cx-valor')?.focus();
        },
        preConfirm: () => {
            const c = window.Swal.getHtmlContainer(), v = (id) => c.querySelector('#' + id)?.value ?? '';
            const sel = c.querySelector('#cx-paciente');
            const pacienteId = sel?.value || '', pacienteNome = sel?.tagName === 'SELECT' ? (sel.selectedOptions?.[0]?.dataset.nome || '') : (sel?.dataset.nome || '');
            const prof = c.querySelector('#cx-prof');
            const entrada = { pacienteId, pacienteNome, valor: v('cx-valor'), forma: v('cx-forma'), descricao: v('cx-desc'), pagadorNome: v('cx-pagador'), pagadorCpf: v('cx-cpf'), notaFiscal: v('cx-nota'),
                profissionalUid: v('cx-prof'), profissionalNome: prof?.selectedOptions?.[0]?.dataset.nome || '', agendamentoId: inicial.agendamentoId || '' };
            const chk = validarRecibo(entrada);
            if (!chk.ok) { window.Swal.showValidationMessage(Object.values(chk.erros)[0]); return false; }
            return entrada;
        },
    });
    if (!r.isConfirmed) return;
    try {
        const novo = await emitirRecibo(app.clinica.id, app.user.uid, r.value, hojeISO());
        Toast.show(`Recibo nº ${novo.numero} emitido.`, 'success');
        if (caixa.modo === 'dia' && caixa.dia !== hojeISO()) caixa.dia = hojeISO();
        caixa.recibos = null; caixa.pag = 1;
        if (app.aba === 'caixa') desenhar();
        const imp = await perguntar('Imprimir o recibo?', `Recibo nº ${novo.numero} emitido. Deseja imprimir agora?`, { confirmar: 'Imprimir' });
        if (imp) imprimirHtml(htmlReciboImpressao({ clinica: app.clinica, recibo: novo, emitidoPor: nomesEquipe()[app.user.uid] || '' }));
    } catch (e) { avisarErro('Não foi possível emitir', msgErro(e)); }
}

// ── Relatórios (só administrador): números agregados do período, sem nome de paciente ──
const relatorio = { dias: 30, ags: null, carregando: false, erro: false, pag: {} };
function htmlRelatorioAtual() {
    if (relatorio.erro) return '<div class="card"><div class="aviso">Não foi possível carregar o relatório. Tente de novo em instantes.</div></div>';
    if (!relatorio.ags) { carregarRelatorio(); return '<div class="card"><h2>Relatórios</h2><p class="ajuda">Carregando…</p></div>'; }
    const ate = hojeISO(), de = inicioPeriodo(ate, relatorio.dias);
    return htmlRelatorio({ resumo: resumoPeriodo(relatorio.ags, { nomes: nomesEquipe() }), dias: relatorio.dias, de, ate, paginas: relatorio.pag });
}
async function carregarRelatorio() {
    if (relatorio.carregando) return;
    relatorio.carregando = true; relatorio.erro = false;
    const ate = hojeISO();
    try { relatorio.ags = await listarAgendamentosPeriodo(app.clinica.id, inicioPeriodo(ate, relatorio.dias), ate); }
    catch (e) { console.warn('[Clínica] relatório:', e); relatorio.erro = true; }
    relatorio.carregando = false;
    if (app.aba === 'relatorios') desenhar();
}
function ligarRelatorio() {
    document.querySelectorAll('[data-periodo]').forEach((b) => b.addEventListener('click', () => { relatorio.dias = Number(b.dataset.periodo); relatorio.ags = null; relatorio.pag = {}; desenhar(); }));
    document.querySelectorAll('[data-pag-rel]').forEach((b) => b.addEventListener('click', () => { const [k, n] = b.dataset.pagRel.split(':'); relatorio.pag[k] = Number(n); desenhar(); }));
}

// ── Atendimento (perfil + fila por sala) ──
const chavePerfil = () => `clinica:perfil:${app.clinica.id}:${app.user.uid}`;
function atendimentoAtual() {
    let guardado = ''; try { guardado = localStorage.getItem(chavePerfil()) || ''; } catch (e) { /* sem armazenamento: usa o primeiro perfil */ }
    const perfil = perfilValido(guardado, papeisEu());
    const membro = app.clinica.eu || {};
    return { perfil, membro, dados: atendimentoDoPerfil({ agendamentos: app.dia === hojeISO() ? app.agendamentos : [], uid: app.user.uid, perfil, membro, salas: app.salas }) };
}
function htmlAtendimentoAtual() {
    const { perfil, membro, dados } = atendimentoAtual();
    return htmlAtendimento({ perfil, papeis: papeisEu(), membro, dados, agendamentos: app.dia === hojeISO() ? app.agendamentos : [], salasPorId: Object.fromEntries(app.salas.map((x) => [x.id, x])), nomes: nomesEquipe(), uid: app.user.uid, podeClinico: podeLerClinico(papeisEu()) });
}
function ligarAtendimento() {
    const raiz = el('at-raiz'); if (!raiz) return;
    raiz.querySelectorAll('[data-perfil]').forEach((b) => b.addEventListener('click', () => {
        try { localStorage.setItem(chavePerfil(), b.dataset.perfil); } catch (e) { /* ignora */ }
        raiz.innerHTML = htmlAtendimentoAtual(); ligarAtendimento();
    }));
    raiz.querySelectorAll('[data-situacao]').forEach((b) => b.addEventListener('click', () => mudarSituacao(b.dataset.id, b.dataset.situacao)));
    el('at-chamar-proximo')?.addEventListener('click', (ev) => mudarSituacao(ev.currentTarget.dataset.id, 'em_atendimento'));
    raiz.querySelectorAll('[data-trocar-sala]').forEach((b) => b.addEventListener('click', () => trocarSala(b.dataset.trocarSala)));
    raiz.querySelectorAll('[data-abrir-paciente]').forEach((b) => b.addEventListener('click', () => abrirFicha(b.dataset.abrirPaciente)));
    raiz.querySelectorAll('[data-clinico-paciente]').forEach((b) => b.addEventListener('click', async () => {
        try { const p = await lerPacienteClinica(app.clinica.id, b.dataset.clinicoPaciente); if (p) abrirClinico(p); } catch (e) { avisarErro('Não foi possível abrir', msgErro(e)); }
    }));
}
async function atualizarAgenda(trocouDia = false) {
    if (!app.clinica) return;
    if (trocouDia) app.paginaAgenda = 1;
    try { app.agendamentos = await listarAgendamentos(app.clinica.id, app.dia); } catch (e) { console.warn('[Clínica] agenda:', e); }
    if (app.visao === 'semana') { const sem = diasDaSemana(app.dia); try { app.agSemana = await listarAgendamentosPeriodo(app.clinica.id, sem[0], sem[6]); } catch (e) { console.warn('[Clínica] semana:', e); } }
    const raiz = el('ag-raiz');
    if (raiz) { raiz.innerHTML = htmlAgendaAtual(); ligarAgenda(); }
    const at = el('at-raiz');
    if (at) { at.innerHTML = htmlAtendimentoAtual(); ligarAtendimento(); }
}
function imprimirAgendaDoDia() {
    const lista = visiveisPara(app.agendamentos, papeisEu(), app.user.uid);
    if (!lista.length) { Toast.show('Não há atendimentos neste dia para imprimir.', 'info'); return; }
    imprimirHtml(htmlAgendaImpressao({
        clinicaNome: app.clinica.nome, logo: app.clinica.config?.logo || '', dia: app.dia, agendamentos: lista, nomes: nomesEquipe(), salas: Object.fromEntries(app.salas.map((s) => [s.id, s.nome])),
        emitidoPor: nomesEquipe()[app.user.uid] || '', emitidoEm: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
    }));
}
function ligarAgenda() {
    const raiz = el('ag-raiz'); if (!raiz) return;
    const campoDia = el('ag-dia');
    if (campoDia) { aprimorarCampoData(campoDia, {}); campoDia.addEventListener('change', () => { if (campoDia.value) { app.dia = campoDia.value; atualizarAgenda(true); } }); }
    const passo = app.visao === 'semana' ? 7 : 1;
    el('ag-ontem')?.addEventListener('click', () => { app.dia = somarDias(app.dia, -passo); atualizarAgenda(true); });
    el('ag-amanha')?.addEventListener('click', () => { app.dia = somarDias(app.dia, passo); atualizarAgenda(true); });
    raiz.querySelectorAll('[data-visao]').forEach((b) => b.addEventListener('click', () => { if (app.visao !== b.dataset.visao) { app.visao = b.dataset.visao; atualizarAgenda(true); } }));
    raiz.querySelectorAll('[data-ir-dia]').forEach((b) => b.addEventListener('click', () => { app.dia = b.dataset.irDia; app.visao = 'dia'; atualizarAgenda(true); }));
    el('sm-prof')?.addEventListener('change', (ev) => { app.filtroProf = ev.target.value; atualizarAgenda(); });
    el('ag-hoje')?.addEventListener('click', () => { app.dia = hojeISO(); atualizarAgenda(true); });
    el('ag-imprimir')?.addEventListener('click', imprimirAgendaDoDia);
    el('ag-marcar')?.addEventListener('click', () => abrirMarcacao({}));
    el('ag-encaixe')?.addEventListener('click', () => abrirMarcacao({ encaixe: true }));
    raiz.querySelectorAll('[data-pag-agenda]').forEach((b) => b.addEventListener('click', () => { app.paginaAgenda = Number(b.dataset.pagAgenda); atualizarAgenda(); }));
    raiz.querySelectorAll('[data-situacao]').forEach((b) => b.addEventListener('click', () => mudarSituacao(b.dataset.id, b.dataset.situacao)));
    raiz.querySelectorAll('[data-prioridade]').forEach((b) => b.addEventListener('click', () => chamarAgenda(() => mudarSituacaoAgendamento(app.clinica.id, b.dataset.prioridade, { prioridade: b.dataset.valor === '1' }), 'Prioridade atualizada.')));
    raiz.querySelectorAll('[data-lembrar]').forEach((b) => b.addEventListener('click', () => abrirLembrete(b.dataset.lembrar)));
    raiz.querySelectorAll('[data-remarcar]').forEach((b) => b.addEventListener('click', () => abrirMarcacao({ remarcando: app.agendamentos.find((a) => a.id === b.dataset.remarcar) })));
}
async function chamarAgenda(fazer, ok) {
    try { await fazer(); if (ok) Toast.show(ok, 'success'); } catch (e) { avisarErro('Não foi possível concluir', msgErro(e)); }
    await atualizarAgenda();
}
/** Lembrete manual: a recepção confere o texto e escolhe e-mail (enviado pelo servidor) ou WhatsApp (abre o wa.me; o envio é registrado). */
async function abrirLembrete(id) {
    const a = app.agendamentos.find((x) => x.id === id);
    if (!a) return;
    let p;
    try { p = await lerPacienteClinica(app.clinica.id, a.pacienteId); } catch (e) { avisarErro('Não foi possível abrir o cadastro', msgErro(e)); return; }
    const texto = textoLembrete({ clinicaNome: app.clinica.nome, pacienteNome: a.pacienteNome, dia: a.dia, inicioMin: a.inicioMin, profissionalNome: nomesEquipe()[a.profissionalUid] || '', telefoneClinica: app.clinica.telefone || '' });
    const zap = linkWhatsapp(p?.telefone, texto), email = emailValido(p?.email) ? p.email.trim() : '';
    if (!zap && !email) { avisarErro('Sem contato cadastrado', 'Este paciente não tem e-mail válido nem telefone. Complete o cadastro em "Pacientes".'); return; }
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const r = await window.Swal.fire({
        title: 'Enviar lembrete', width: 520,
        html: `<div style="text-align:left;font-size:13px"><p style="margin:0 0 6px"><b>${esc(a.pacienteNome)}</b> · ${esc(diaBR(a.dia))}</p>
            <pre style="white-space:pre-wrap;font:inherit;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin:0">${esc(texto)}</pre>
            <p class="ajuda" style="margin-top:8px">A mensagem não traz o tipo de atendimento nem dado clínico. Confira o contato antes de enviar.</p></div>`,
        showConfirmButton: !!email, confirmButtonText: `✉ Enviar e-mail para ${mascararEmail(email)}`,
        showDenyButton: !!zap, denyButtonText: `💬 WhatsApp ${mascararTelefone(p?.telefone)}`, showCancelButton: true, cancelButtonText: 'Fechar',
    });
    if (r.isConfirmed) await chamarAgenda(() => enviarLembrete(app.clinica.id, id, 'email'), 'Lembrete enviado por e-mail.');
    else if (r.isDenied) {
        window.open(zap, '_blank', 'noopener');
        await chamarAgenda(() => enviarLembrete(app.clinica.id, id, 'whatsapp'), 'Envio por WhatsApp registrado.');
    }
}

async function mudarSituacao(id, para) {
    const a = app.agendamentos.find((x) => x.id === id);
    if (['cancelado', 'faltou'].includes(para)) {
        const ok = await perguntar(para === 'faltou' ? 'Registrar falta?' : 'Cancelar horário?', `${a?.pacienteNome || 'O paciente'}: o horário fica livre e o histórico é mantido.`, { confirmar: para === 'faltou' ? 'Registrar falta' : 'Cancelar horário', perigo: true });
        if (!ok) return;
    }
    const dados = { situacao: para };
    if (para === 'em_atendimento' && app.salas.some((s) => s.ativa !== false)) {
        const sala = await escolherSala(a, 'Chamar paciente', 'Chamar');
        if (sala === null) return;
        if (sala) dados.salaId = sala;
    }
    await chamarAgenda(() => mudarSituacaoAgendamento(app.clinica.id, id, dados), para === 'em_atendimento' ? 'Paciente chamado.' : (para === 'chegou' ? 'Presença confirmada: paciente na fila.' : 'Situação atualizada.'));
}
/** Pergunta em qual sala atender: mostra quais estão livres agora (a lotação muda); devolve o id, '' (sem sala) ou null (cancelou). */
const escHtml = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
async function escolherSala(a, titulo, botao, atual = '') {
    const hoje = app.dia === hojeISO() ? app.agendamentos : [];
    const { opcoes, sugerida, semSalaLivre } = opcoesSalaChamada({ a: a || {}, membro: app.clinica.eu || {}, salas: app.salas, agendamentos: hoje });
    const linhas = opcoes.map((o) => `<label class="eq-opcao ${o.livre ? '' : 'at-opc-ocupada'}"><input type="radio" name="sala" value="${o.id}" ${o.livre ? '' : 'disabled'} ${o.id === sugerida ? 'checked' : ''}><span><b>${escHtml(o.nome)}</b><small>${o.livre ? (o.minha ? 'livre · sua sala' : 'livre') : 'em uso · ' + escHtml(o.ocupadaPor || 'atendimento')}</small></span></label>`).join('');
    const r = await window.Swal.fire({
        title: titulo, confirmButtonText: botao, cancelButtonText: 'Voltar', showCancelButton: true, focusConfirm: true, width: 520,
        html: `<div class="eq-form"><p class="ajuda" style="margin:0">${a?.pacienteNome ? '<b>' + String(a.pacienteNome).replace(/</g, '&lt;') + '</b> · ' : ''}Em qual sala vai atender agora?${semSalaLivre ? ' <b style="color:#b45309">Nenhuma sala livre no momento.</b>' : ''}</p>
            <div class="eq-grade">${linhas}<label class="eq-opcao"><input type="radio" name="sala" value="" ${sugerida ? '' : 'checked'}><span><b>Sem sala definida</b><small>não ocupa sala</small></span></label></div></div>`,
        preConfirm: () => window.Swal.getHtmlContainer().querySelector('input[name="sala"]:checked')?.value ?? '',
    });
    return r.isConfirmed ? r.value : null;
}
async function trocarSala(id) {
    const a = app.agendamentos.find((x) => x.id === id); if (!a) return;
    const sala = await escolherSala(a, 'Trocar de sala', 'Trocar');
    if (!sala) return;
    await chamarAgenda(() => mudarSituacaoAgendamento(app.clinica.id, id, { trocarSala: true, salaId: sala }), 'Sala trocada.');
}
async function abrirMarcacao({ encaixe = false, remarcando = null }) {
    const membros = app.clinica.membros.filter((m) => m.ativo !== false);
    const salas = app.salas.filter((s) => s.ativa !== false);
    const duracaoPadrao = app.clinica.config?.duracaoPadraoMin || 20;
    let pacienteId = remarcando?.pacienteId || '';
    const r = await window.Swal.fire({
        title: remarcando ? 'Remarcar horário' : (encaixe ? 'Colocar na fila' : 'Marcar horário'),
        html: htmlFormMarcar({ encaixe, dia: app.dia, profissionais: membros, salas, duracaoPadrao, remarcando }),
        showCancelButton: true, confirmButtonText: remarcando ? 'Remarcar' : (encaixe ? 'Colocar na fila' : 'Marcar'), cancelButtonText: 'Voltar', focusConfirm: false, width: 620,
        didOpen: (d) => {
            ligarCamposNumericos();
            const diaForm = d.querySelector('#ag-form-dia'); if (diaForm) aprimorarCampoData(diaForm, {});
            const tipo = d.querySelector('#ag-tipo'), esp = d.querySelector('#ag-esp'), prof = d.querySelector('#ag-prof'), espAjuda = d.querySelector('#ag-esp-ajuda');
            // 1º a especialidade (só as de quem está habilitado para o tipo); 2º o profissional dessa especialidade.
            const refazerProfissionais = () => {
                const atual = prof.value;
                const lista = esp.value ? profissionaisDaEspecialidade(membros, tipo.value, esp.value) : [];
                prof.disabled = !lista.length;
                prof.innerHTML = lista.length ? lista.map((m) => `<option value="${m.uid}">${escHtml(m.nome || m.email || m.uid)}${(m.registros || [])[0]?.numero ? ' · ' + escHtml(m.registros[0].conselho + ' ' + m.registros[0].numero) : ''}</option>`).join('') : `<option value="">${esp.value ? 'Ninguém habilitado' : 'Escolha a especialidade primeiro'}</option>`;
                if (lista.some((m) => m.uid === atual)) prof.value = atual; else if (remarcando && lista.some((m) => m.uid === remarcando.profissionalUid)) prof.value = remarcando.profissionalUid;
            };
            const refazerEspecialidades = () => {
                const atual = esp.value;
                const lista = especialidadesDisponiveis(membros, tipo.value);
                esp.innerHTML = '<option value="">Escolha a especialidade</option>' + lista.map((x) => `<option value="${escHtml(x.chave)}" data-nome="${escHtml(x.nome)}">${escHtml(x.nome)} (${x.total})</option>`).join('');
                espAjuda.textContent = lista.length ? 'O número é quantos profissionais atendem.' : 'Ninguém está habilitado para este tipo. Confira a aba Equipe.';
                const volta = lista.find((x) => x.chave === atual) || (remarcando?.especialidade && lista.find((x) => x.nome === remarcando.especialidade))
                    || (remarcando && lista.find((x) => profissionaisDaEspecialidade(membros, tipo.value, x.chave).some((m) => m.uid === remarcando.profissionalUid)))
                    || (lista.length === 1 ? lista[0] : null);
                if (volta) esp.value = volta.chave;
                refazerProfissionais();
            };
            tipo.addEventListener('change', refazerEspecialidades);
            esp.addEventListener('change', refazerProfissionais);
            refazerEspecialidades();
            const busca = d.querySelector('#ag-busca');
            if (busca) {
                const msg = d.querySelector('#ag-busca-msg'), lista = d.querySelector('#ag-paciente');
                const procurar = async () => {
                    if (!buscaPacienteValida(busca.value, MINIMOS_ABA)) { msg.textContent = 'Digite pelo menos 3 letras, 6 números ou uma data de nascimento.'; return; }
                    msg.textContent = 'Buscando…';
                    try {
                        const res = await buscarPacientesClinica(app.clinica.id, busca.value, MINIMOS_ABA);
                        const ativos = res.pacientes.filter((p) => !p.arquivado);
                        lista.innerHTML = ativos.map((p) => `<option value="${p.id}" data-nome="${String(p.name).replace(/"/g, '&quot;')}">${String(p.name).replace(/</g, '&lt;')}</option>`).join('');
                        msg.textContent = ativos.length ? 'Clique no paciente para escolher.' : 'Ninguém encontrado. Use "+ Cadastrar paciente".';
                        if (ativos.length === 1) { lista.value = ativos[0].id; }
                    } catch (e) { console.error(e); msg.textContent = 'Não foi possível buscar agora.'; }
                };
                busca.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); procurar(); } });
                d.querySelector('#ag-buscar').addEventListener('click', procurar);
                d.querySelector('#ag-novo-pac').addEventListener('click', () => abrirPainelPaciente({
                    nome: busca.value.trim(), clinico: false, textoSalvar: 'Salvar e usar',
                    salvar: (dados) => gravarPaciente(dados, null),
                    aoSalvar: (p) => {
                        lista.innerHTML = `<option value="${p.id}" data-nome="${String(p.name).replace(/"/g, '&quot;')}">${String(p.name).replace(/</g, '&lt;')}</option>`;
                        lista.value = p.id; msg.textContent = 'Paciente cadastrado e escolhido.';
                    },
                }));
                busca.focus();
            }
        },
        preConfirm: () => {
            const c = window.Swal.getHtmlContainer(), v = (id) => c.querySelector('#' + id)?.value ?? '';
            const escolhido = c.querySelector('#ag-paciente')?.value || pacienteId;
            if (!escolhido) { window.Swal.showValidationMessage('Escolha o paciente na lista (busque pelo nome e clique nele).'); return false; }
            if (!v('ag-esp')) { window.Swal.showValidationMessage('Escolha a especialidade.'); return false; }
            if (!v('ag-prof')) { window.Swal.showValidationMessage('Escolha o profissional habilitado.'); return false; }
            const pedido = { tipo: v('ag-tipo'), pacienteId: escolhido, profissionalUid: v('ag-prof'), especialidade: v('ag-esp') === '__sem' ? '' : (c.querySelector('#ag-esp')?.selectedOptions?.[0]?.dataset.nome || ''), observacao: v('ag-obs'), dia: encaixe ? hojeISO() : v('ag-form-dia') };
            if (!encaixe) {
                const min = minutosDeHora(v('ag-hora'));
                if (Number.isNaN(min)) { window.Swal.showValidationMessage('Informe a hora do atendimento.'); return false; }
                pedido.inicioMin = min; pedido.salaId = v('ag-sala');
                if (v('ag-dur')) pedido.duracaoMin = Number(v('ag-dur'));
            }
            if (remarcando) pedido.remarcarDe = remarcando.id;
            return pedido;
        },
    });
    if (!r.isConfirmed) return;
    try {
        await marcarAgendamento(app.clinica.id, r.value);
        Toast.show(encaixe ? 'Paciente na fila.' : (remarcando ? 'Horário remarcado.' : 'Horário marcado.'), 'success');
        if (r.value.dia !== app.dia) app.dia = r.value.dia;
        await atualizarAgenda(true);
    } catch (e) { avisarErro('Não foi possível marcar', msgErro(e)); }
}

// ── Expediente, duração e bloqueios ──
async function abrirConfigAgenda() {
    let logo = app.clinica.config?.logo || '';   // logo em código (data:) ou link https, guardado em config.logo
    const r = await window.Swal.fire({
        title: 'Expediente e duração', html: htmlFormConfig({ config: app.clinica.config || {} }), showCancelButton: true, confirmButtonText: 'Salvar', cancelButtonText: 'Cancelar', focusConfirm: false, width: 760,
        didOpen: (d) => {
            ligarCamposNumericos();
            const mostrarLogo = () => { d.querySelector('#cfg-logo-prev').innerHTML = logo ? `<img src="${logo.replace(/"/g, '%22')}" alt="Logo da clínica" style="max-height:56px;max-width:200px">` : '<span class="ajuda">Sem logo</span>'; };
            mostrarLogo();
            d.querySelector('#cfg-logo-btn').addEventListener('click', async () => {
                const { abrirLogoDialog } = await import('./ui/LogoDialog.js');
                const novo = await abrirLogoDialog();
                if (novo) { logo = novo; mostrarLogo(); }
            });
            d.querySelector('#cfg-logo-rem').addEventListener('click', () => { logo = ''; d.querySelector('#cfg-logo-link').value = ''; mostrarLogo(); });
            d.querySelector('#cfg-logo-usar-link').addEventListener('click', () => {
                const url = d.querySelector('#cfg-logo-link').value.trim();
                if (!/^https:\/\/[^\s"'<>]+$/.test(url) || url.length > 500) { window.Swal.showValidationMessage('Cole um link que comece com https:// (até 500 caracteres, sem espaços).'); return; }
                logo = url; mostrarLogo();
            });
            const campo = (dia, n, lado) => d.querySelector(`[data-exp="${dia}-${n}-${lado}"]`);
            d.querySelector('#cfg-copiar').addEventListener('click', () => {
                for (const dia of ['2', '3', '4', '5']) for (const n of [0, 1]) for (const lado of ['i', 'f']) campo(dia, n, lado).value = campo('1', n, lado).value;
            });
            d.querySelector('#cfg-limpar').addEventListener('click', () => d.querySelectorAll('[data-exp]').forEach((c) => { c.value = ''; }));
        },
        preConfirm: () => {
            const f = lerFormConfig(window.Swal.getHtmlContainer());
            if (f.duracaoPadraoMin != null && (!Number.isInteger(f.duracaoPadraoMin) || f.duracaoPadraoMin < 5 || f.duracaoPadraoMin > 480)) { window.Swal.showValidationMessage('A duração padrão deve ficar entre 5 e 480 minutos.'); return false; }
            const { expediente, erros } = montarExpediente(f.dados);
            if (erros.length) { window.Swal.showValidationMessage(erros[0]); return false; }
            return { duracaoPadraoMin: f.duracaoPadraoMin, expediente, logo };
        },
    });
    if (!r.isConfirmed) return;
    const config = {};
    if (r.value.duracaoPadraoMin != null) config.duracaoPadraoMin = r.value.duracaoPadraoMin;
    if (Object.keys(r.value.expediente).length) config.expediente = r.value.expediente;
    const { logoValido } = await import('./utils/logoVetor.js');
    const logoOk = logoValido(r.value.logo);
    if (logoOk) config.logo = logoOk;   // logo em código (data:) ou link https
    try { await salvarConfigClinica(app.clinica.id, config); Toast.show('Expediente salvo.', 'success'); await recarregar(); }
    catch (e) { avisarErro('Não foi possível salvar', msgErro(e)); }
}

async function abrirBloqueio() {
    const salas = app.salas.filter((x) => x.ativa !== false);
    const profissionais = app.clinica.membros.filter((m) => m.ativo !== false && (m.papeis || []).some((p) => ['medico', 'odonto', 'enfermeiro', 'tecnico_enf'].includes(p)));
    const r = await window.Swal.fire({
        title: 'Bloquear horário', html: htmlFormBloqueio({ dia: app.dia, salas, profissionais }), showCancelButton: true, confirmButtonText: 'Bloquear', cancelButtonText: 'Cancelar', focusConfirm: false, width: 560,
        didOpen: (d) => {
            const diaCampo = d.querySelector('#bl-dia'); if (diaCampo) aprimorarCampoData(diaCampo, {});
            ajustarFormBloqueio(d);
            d.querySelector('#bl-alvo').addEventListener('change', () => ajustarFormBloqueio(d));
            d.querySelector('#bl-inteiro').addEventListener('change', () => ajustarFormBloqueio(d));
        },
        preConfirm: () => {
            const b = lerFormBloqueio(window.Swal.getHtmlContainer());
            const erros = validarBloqueio(b);
            if (erros.length) { window.Swal.showValidationMessage(erros[0]); return false; }
            return b;
        },
    });
    if (!r.isConfirmed) return;
    try { await criarBloqueio(app.clinica.id, app.user.uid, r.value); Toast.show('Horário bloqueado.', 'success'); await recarregar(); }
    catch (e) { avisarErro('Não foi possível bloquear', msgErro(e)); }
}

async function mudarBloqueio(id, ativo) {
    const ok = await perguntar(ativo ? 'Reativar bloqueio?' : 'Desativar bloqueio?', ativo ? 'O horário volta a ficar bloqueado na agenda.' : 'O horário volta a poder ser marcado. O registro é mantido.', { confirmar: ativo ? 'Reativar' : 'Desativar', perigo: !ativo });
    if (!ok) return;
    try { await alternarBloqueio(app.clinica.id, id, ativo); Toast.show(ativo ? 'Bloqueio reativado.' : 'Bloqueio desativado.', 'success'); await recarregar(); }
    catch (e) { avisarErro('Não foi possível alterar', msgErro(e)); }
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
        title: novo ? 'Adicionar pessoa' : 'Editar pessoa', html: htmlFormMembro(membro || {}, { novo, salas: app.salas.filter((x) => x.ativa !== false) }), showCancelButton: true,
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

// A fila muda sozinha (outra pessoa marca "chegou"): atualiza só o cartão da agenda a cada 30 s, sem mexer em janelas abertas.
setInterval(() => { if (!document.hidden && !window.Swal?.isVisible?.() && app.clinica && ['agenda', 'atendimento'].includes(app.aba)) atualizarAgenda(); }, 30000);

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
