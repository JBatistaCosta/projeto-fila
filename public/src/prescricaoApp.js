// src/prescricaoApp.js — página prescricao.html: módulo de prescrição exclusivo do médico, sem vínculo de unidade.
// Os "locais de atendimento" cadastrados aqui só personalizam o cabeçalho da receita (nome, endereço, telefone).
import { extrasDoPedido } from './utils/examesImagemRegras.js';
import { auth } from './config/firebase.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { state } from './core/firebaseConfig.js';
import { escapeHtml as esc } from './utils/escapeHtml.js';
import { Toast } from './ui/toast.js';
import { PrintUtils } from './ui/PrintUtils.js';
import { abrirEnvioDigital } from './ui/EnviarDocumentoDialog.js';
import { registroEnvio, rotuloCanal, normalizarEmail, situacaoEnvio, rotuloSituacaoEnvio, filtrarEnvios } from './utils/envioDigital.js';
import { revogarLinkDocumento, statusLinksDocumento } from './services/envioLinkService.js';
import { PrescriptionModal } from './ui/PrescriptionModal.js';
import { CertificateModal } from './ui/CertificateModal.js';
import { ExamModal } from './ui/ExamModal.js';
import { LabExamModal } from './ui/LabExamModal.js';
import {
    carregarProfissional, salvarProfissional, carregarLocalAtivo, salvarLocalAtivo, listarLocais, salvarLocal, excluirLocal,
    listarPacientes, carregarPaciente, buscarCandidatosPacientes, garantirIndicePacientes, salvarPaciente, excluirPaciente, registrarReceita, listarReceitasDoPaciente, listarReceitasRecentes,
    enviarImagemLocal, apagarImagem, registrarAtestado, listarAtestadosDoPaciente, listarAtestadosRecentes, registrarDocumento, listarDocumentosRecentes, registrarLaudoUs, listarLaudosUsRecentes, listarModelosLaudoUs, salvarModeloLaudoUs, excluirModeloLaudoUs, listarModelosDocumento, salvarModeloDocumento, excluirModeloDocumento,
    listarColetas, salvarColeta, excluirColeta, registrarExame, listarExamesDoPaciente, listarExamesRecentes, idsPacientesComHistorico, registrarEnvioDocumento, listarEnviosDoPaciente, listarEnviosRecentes, marcarEnvioRevogado,
} from './services/medicoSoloService.js';
import { validarLocal, validarProfissional, localParaConfig, escolherLocal, normalizarLocal, dadosParaReceita, logoEfetivo } from './utils/locaisMedico.js';
import { validarImagem, reduzirImagem } from './utils/imagemLogo.js';
import { abrirLogoDialog } from './ui/LogoDialog.js';
import { ligarBuscaAlergia } from './ui/AlergiaPicker.js';
import { botaoOlho } from './ui/olhoRevelar.js';
import { ligarBuscaPacienteNoCampo } from './ui/PacienteLookup.js';
import { abrirPainelPaciente } from './ui/PainelPaciente.js';
import { aprimorarCampoData, primeiraDataInvalida } from './ui/CampoData.js';
import { ligarCalculadorasComuns } from './ui/calculadorasLiga.js';
import { validarPaciente, normalizarPaciente, buscarPacientes, buscaPacienteValida, acharPorNome, idadeTexto, dataBR, registroReceita, registroAtestado, registroExame, nomesDosExames, resumoItens, incluirUsoContinuo, resolverUsoContinuo, editarUsoContinuo, acharDuplicatas, buscarGruposDuplicatas, MOTIVOS_DUPLICATA, atualizarDatasMedidas, avisoPesoAntigo, MINIMOS_ABA, detalhePaciente, cpfParaExibir, formatarNomePessoa, modoNomeImpressao, nomeParaImpressao } from './utils/pacientesMedico.js';
import { htmlCamposEndereco, htmlCamposContato, ligarCamposEndereco, lerEnderecoDosCampos, lerContatoDosCampos } from './ui/CamposEndereco.js';
import { ligarMascara } from './ui/MascaraCampo.js';
import { mascaraCep } from './utils/enderecoMedico.js';
import { paginar } from './utils/paginacao.js';
import { acharTipo, valoresPadrao, normalizarValores, validarValores, htmlDocumento, textoDocumento, registroDocumento } from './utils/documentosPersonalizados.js';
import { MODELOS_LAUDO_US, acharModeloLaudo } from './data/laudosUs.js';
import { MODALIDADES_LAUDO, ESPECIALIDADES_LAUDO, acharModalidade, modalidadeDe, especialidadeDe, nomeEspecialidade } from './data/modalidadesLaudo.js';
import { eixoPorDerivacoes } from './utils/ecgEixo.js';
import { resultadosFrequencia } from './utils/ecgFrequencia.js';
import { aplicarSugestoes, trocarUnidade, normalizarEcg } from './utils/ecgCriterios.js';
import { normalizarEstado, aplicarLateralidade, tituloLaudo, validarLaudo, sugerirImpressao, textoLaudo, htmlLaudo, identificacaoLaudo, textoOrgao, semLesoesVazias, registroLaudo, estadoInicial as estadoLaudoInicial } from './utils/laudoUs.js';
import { normalizarModeloPessoal, validarModeloPessoal, copiaPessoal, modeloVazioPessoal, exportarModelo, lerModeloJson, nomeArquivoModelo } from './utils/modelosLaudoUs.js';
import { htmlLinhasModelosLaudo, htmlEditorModeloLaudo } from './ui/ModelosLaudoUsView.js';
import { htmlListaModelosLaudo, htmlFormularioLaudo, htmlCalculo, htmlComparacao, htmlAnaliseEcg, htmlResultadoEixo, htmlResultadoFc } from './ui/LaudoUsView.js';
import { compararLaudos, anterioresDoPaciente } from './utils/compararLaudoUs.js';
import { htmlListaTipos, htmlFormulario, htmlLinhasModelos, htmlEditorModelo, htmlFormularioModelo, htmlModelosIniciais } from './ui/DocumentosView.js';
import { MODELOS_INICIAIS } from './data/modelosDocumentoIniciais.js';
import { normalizarModelo, validarModelo, valoresIniciais, normalizarValoresModelo, htmlModelo, textoModelo, registroModelo, duplicarModelo, idDeRotulo } from './utils/modelosDocumento.js';
import { CertificateView } from './ui/CertificateView.js';
import { idadeParaTexto } from './utils/idade.js';
import { normalizarMedida, registrarMedida, removerMedida, imc } from './utils/medidasPaciente.js';
import { TIPOS_DADO, SITUACOES, sincronizarDadosClinicos, registrarDado, mudarSituacao, removerDado, alergiasEmTexto, normalizarDado } from './utils/dadosClinicos.js';
import { perguntar, avisarErro } from './ui/dialogos.js';
import { criarRoteador, lerRota } from './utils/rotaUrl.js';
import { comporResposta } from './data/respostasResultado.js';
import { buscarTussLab, nomeTuss } from './data/examesResultadoTuss.js';
import { htmlAbaResultados, htmlSugestoes, examesDoFiltro } from './ui/ResultadosView.js';
import { situacaoDosPedidos, ultimoResultadoDoExame, textoUltimoResultado } from './utils/pedidosResultados.js';
import { filtrarParaImpressao, htmlImpressaoHistorico, resumoDoFiltro } from './utils/impressaoResultados.js';
import { ligarDitado, ligarDitadoValor, pararDitado, ouvirUmaFrase } from './ui/DitadoVoz.js';
import { htmlCalibracao } from './ui/CalibrarVozView.js';
import { FRASES_CALIBRACAO, avaliarFrase, apelidosDasFrases, exportarCalibracao } from './utils/calibrarVoz.js';
import { passoDitadoValor, itemDitavel } from './utils/ditadoValor.js';
import { sugerirApelidos, contarDitado } from './utils/aprenderCorrecao.js';
import { respostasDoExame } from './data/respostasResultado.js';
import { pdfParaTexto } from './utils/pdfTexto.js';
import { lerImagem, liberarOcr } from './utils/ocrImagem.js';
import { prepararTextoLaudo, textoDaPaginaComEspacos, mesmoPaciente } from './utils/resultadosPdf.js';
import { carregarApelidos, salvarApelidos, validarApelidos, semAcentoVoz } from './utils/apelidosVoz.js';
import { textoColeta, validarColeta, buscarExamesResultado, textoIdadeCompleta, montarTabela as montarTabelaRes } from './utils/resultadosLab.js';
import { formVazio, formDeColeta, adicionarItem, adicionarPainel, removerItem, coletaDoForm, aplicarTextoNoForm, itemDeLeitura } from './utils/resultadosForm.js';
import { lerTextoResultados } from './utils/resultadosTexto.js';
import { carregarConfigClinica } from './services/configClinicaService.js';
import { carregarRevisoes } from './services/revisaoCalculadorasService.js';
import { ligarCamposNumericos } from './ui/padroesCampos.js';
import { htmlListaCalculadoras, htmlCalculadora, estadoCalcInicial } from './ui/CalculadorasView.js';
import { calculadoraPorId } from './data/calculadoras/index.js';
import { valoresDoPaciente } from './utils/calculadoras.js';

const calibracao = { passo: -1, resultados: [], sugestoes: [], marcados: new Set(), ouvindo: false, msg: '' };   // estado da calibração do ditado (sobrevive a redesenhos)

const CHAVE_LOCAL = 'prescricao_local_id';
const el = (id) => document.getElementById(id);
const lerStorage = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
// O local em uso fica na conta (Firestore) e, por garantia, neste navegador: assim não some ao limpar o navegador nem ao trocar de computador
const lembrarLocal = () => {
    gravarStorage(CHAVE_LOCAL, app.localId);
    if (app.user) salvarLocalAtivo(app.user.uid, app.localId).catch((e) => console.warn('[Prescrição] local em uso não gravado:', e));
};
const gravarStorage = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento: segue sem lembrar */ } };

const LADOS = [['esquerda', 'logoEsquerda', 'Canto esquerdo'], ['direita', 'logoDireita', 'Canto direito']];
const imgForm = () => ({ esquerda: { file: null, remover: false, codigo: '', removerCodigo: false, link: '' }, direita: { file: null, remover: false, codigo: '', removerCodigo: false, link: '' } });   // `codigo` = logo em código (data:), sem Storage; o do Storage (`file`/`remover`) e o em código são independentes
const LIMITE_HISTORICO = 500;   // receitas carregadas por vez; a tela mostra 10 por página
const app = {
    user: null, profissional: {}, locais: [], localId: '', editandoId: null,
    aba: 'receita', imgForm: imgForm(), pacientes: [], busca: '', buscaAplicada: '', revelar: false, verArquivados: false, dup: null, resultados: null, buscando: false, pacienteSel: null, ucEditando: null, historico: [], recentes: [], pag: { pacientes: 1, recentes: 1, historico: 1, atestados: 1, atestadosPac: 1, docs: 1, modelosDoc: 1, laudos: 1, modelosUs: 1, exames: 1, examesPac: 1, envios: 1, enviosPac: 1, medidas: 1, clinicos: 1, resCol: 1, resLin: 1, resImp: 1, resPed: 1, resColetas: 1, resRef: 1, resApl: 1, calc: 1, locais: 1, uc: 1, dup: 1 },
    docs: [], doc: null, laudos: [], modLaudo: 'us', espLaudo: '', us: null, modelosUs: [], edLaudo: null, modelosDoc: [], verExemplos: false, edModelo: null, errosModelo: [],
    res: resVazio(),   // aba Resultados: só na memória; fecha por inatividade e ao trocar de aba
    atestados: [], atestadosPac: [], exames: [], examesPac: [], enviosPac: [], envios: [], envStatus: {}, envFiltro: 'todos', envBusca: '', envCarregando: false,
    calc: estadoCalcInicial(),   // aba Calculadoras: só na memória, nada é gravado
};
window.__prescricao = app;   // alça de depuração e de teste; não é usada pela página
const ABAS = [['receita', 'Receita'], ['atestado', 'Atestado'], ['exames', 'Exames'], ['resultados', 'Resultados'], ['laudos', 'Laudos de exames'], ['documentos', 'Documentos'], ['calculadoras', 'Calculadoras'], ['envios', 'Envios'], ['pacientes', 'Pacientes'], ['locais', 'Locais'], ['cadastro', 'Meu cadastro']];

/** O motor de receita lê o profissional de "doctorSettings"; aqui ele vem do perfil do médico (vale em qualquer computador). */
function sincronizarDoctorSettings(p) {
    let atual = {};
    try { atual = JSON.parse(localStorage.getItem('doctorSettings') || '{}'); } catch { /* recomeça */ }
    gravarStorage('doctorSettings', JSON.stringify({ ...atual, ...dadosParaReceita(p) }));   // sem e-mail nem telefone pessoal
}

const campo = (id, rotulo, valor = '', extra = '') =>
    `<label class="campo">${rotulo}<input id="${id}" value="${esc(valor)}" ${extra}></label>`;

function htmlProfissional() {
    const p = app.profissional;
    const completo = validarProfissional(p).length === 0;
    return `<section class="card">
        <h2>Meu cadastro</h2>
        <p class="ajuda">Nome, conselho e UF aparecem como emitente na receita. E-mail e telefone pessoal são só para o sistema falar com você: <b>nunca</b> saem na receita. ${completo ? '' : 'Preencha para liberar a prescrição.'}</p>
        <div class="grade">
            ${campo('p-name', 'Nome completo', p.name)}
            ${campo('p-crm', 'Número do CRM', p.crm)}
            ${campo('p-uf', 'UF do CRM', p.uf, 'maxlength="2"')}
            ${campo('p-council', 'Conselho (se não for CRM)', p.councilCustomAcronym, 'placeholder="CRM"')}
            ${campo('p-cpf', 'CPF (opcional)', p.cpf)}
            ${campo('p-email', 'E-mail de contato', p.email, 'type="email"')}
            ${campo('p-tel', 'Telefone pessoal (não vai na receita)', p.telefone_contato, 'type="tel"')}
            <label class="campo">Nome do paciente na impressão<select id="p-nome-impressao">${[['maiusculas', 'MAIÚSCULAS (MARIA DA SILVA)'], ['capitalizado', 'Capitalizado (Maria da Silva)'], ['digitado', 'Como digitado']].map(([v, r]) => `<option value="${v}" ${modoNomeImpressao(p) === v ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        </div>
        <p class="ajuda">Vale para receita, atestado e pedidos de exames impressos. O sistema guarda o nome como foi digitado, e "Copiar texto" também sai como digitado.</p>
        <div class="linhas"><button class="btn prim" id="btn-salvar-prof">Salvar dados</button></div>
    </section>`;
}

function htmlLocais() {
    const pgLocais = paginar(app.locais, app.pag.locais);
    const lista = pgLocais.itens.map(l => `
        <div class="local ${l.id === app.localId ? 'ativo' : ''}">
            <div><b>${esc(l.nome)}</b>
                <span>${esc(l.endereco)}${l.cidade ? ' — ' + esc(l.cidade) : ''}${l.uf ? '/' + esc(l.uf) : ''}</span>
                <span>${l.cep ? 'CEP ' + esc(mascaraCep(l.cep)) + ' · ' : ''}Tel.: ${esc(l.contato1)}${l.contato1Whats ? ' (WhatsApp)' : ''}${l.contato2 ? ' · ' + esc(l.contato2) + (l.contato2Whats ? ' (WhatsApp)' : '') : ''}${l.cnes ? ' · CNES ' + esc(l.cnes) : ''}</span>
                ${logoEfetivo(l, 'Esquerda') || logoEfetivo(l, 'Direita') ? `<span class="miniaturas">${[logoEfetivo(l, 'Esquerda'), logoEfetivo(l, 'Direita')].filter(Boolean).map(u => `<img src="${esc(u)}" alt="Imagem do cabeçalho">`).join('')}</span>` : ''}</div>
            <div class="linhas" style="margin:0">
                ${l.id === app.localId ? '<b style="color:#1d4ed8;font-size:12px">Em uso</b>' : `<button class="btn" data-usar="${esc(l.id)}">Usar</button>`}
                <button class="btn" data-editar="${esc(l.id)}">Editar</button>
                <button class="btn perigo" data-excluir="${esc(l.id)}">Excluir</button>
            </div>
        </div>`).join('');
    const e = app.editandoId === 'novo' ? {} : (app.locais.find(l => l.id === app.editandoId) || null);
    const form = e ? `<div style="margin-top:12px">
        <div class="grade">
            ${campo('l-nome', 'Nome do local *', e.nome, 'placeholder="Ex.: Consultório Centro"')}
            ${campo('l-cnes', 'CNES (7 números, se houver)', e.cnes, 'inputmode="numeric" data-num="int" maxlength="7"')}
            ${htmlCamposEndereco('lc', { cep: e.cep, logradouro: e.logradouro, numero: e.numero, complemento: e.complemento, bairro: e.bairro, cidade: e.cidade, uf: e.uf }, e.endereco)}
            ${campo('l-contato1', 'Telefone *', e.contato1, 'type="tel" placeholder="(00) 00000-0000"')}
            <label style="display:flex;gap:6px;align-items:center;font-size:12px;color:#334155;align-self:end;padding-bottom:8px"><input type="checkbox" class="sw" id="l-contato1-whats" ${e.contato1Whats ? 'checked' : ''}> Tem WhatsApp</label>
            ${campo('l-contato2', 'Outro telefone (opcional)', e.contato2, 'type="tel" placeholder="(00) 00000-0000"')}
            <label style="display:flex;gap:6px;align-items:center;font-size:12px;color:#334155;align-self:end;padding-bottom:8px"><input type="checkbox" class="sw" id="l-contato2-whats" ${e.contato2Whats ? 'checked' : ''}> Tem WhatsApp</label>
            ${campo('l-mantenedora', 'Linha superior do cabeçalho (opcional)', e.mantenedora)}
            ${campo('l-secundaria', 'Segunda linha do cabeçalho (opcional)', e.secundaria)}
        </div>
        <h2 style="margin:16px 0 4px">Imagens do cabeçalho</h2>
        <p class="ajuda">Até 2 imagens por local, uma em cada canto do cabeçalho da receita (logotipo, brasão...). PNG, JPEG ou WEBP; o sistema reduz o tamanho sozinho.</p>
        <div class="grade">${LADOS.map(([lado, campoUrl, rotulo]) => `
            <div class="img-slot" data-lado="${lado}">
                <b>${rotulo}</b>
                <div class="grade" style="gap:8px;margin-top:4px">
                    <div><span class="ajuda">Imagem (Storage ou link)</span><div class="img-prev" id="prev-${lado}">${e[campoUrl] ? `<img src="${esc(e[campoUrl])}" alt="${rotulo}">` : '<span>Sem imagem</span>'}</div></div>
                    <div><span class="ajuda">Logo em código</span><div class="img-prev" id="prevc-${lado}">${e[`${campoUrl}Codigo`] ? `<img src="${esc(e[`${campoUrl}Codigo`])}" alt="${rotulo} em código">` : '<span>Sem logo</span>'}</div></div>
                </div>
                <div class="linhas" style="margin-top:6px">
                    <button class="btn prim" type="button" data-logo-codigo="${lado}" title="Converte a imagem em código (SVG) ou cria um logo com texto; não usa o Storage">🎨 Logo em código</button>
                    <button class="btn perigo" type="button" data-rem-cod="${lado}">Remover o logo em código</button>
                </div>
                <div class="linhas" style="margin-top:6px">
                    <label class="btn" style="cursor:pointer">Escolher (Storage)<input type="file" id="img-${lado}" accept="image/png,image/jpeg,image/webp" class="oculto"></label>
                    <button class="btn perigo" type="button" data-rem-img="${lado}">Remover a imagem</button>
                </div>
                <div class="linhas" style="margin-top:6px;align-items:center">
                    <input type="text" id="link-${lado}" inputmode="url" maxlength="500" placeholder="ou cole o link da imagem: https://…" aria-label="Link da imagem, ${rotulo}" style="flex:1;min-width:180px">
                    <button class="btn" type="button" data-usar-link="${lado}">🔗 Usar link</button>
                </div>
                <p class="ajuda" style="margin:2px 0 0">O link precisa abrir a imagem sem login (https) e continuar no ar: se sair do ar, o cabeçalho fica sem o logo.</p>
                <div class="linhas" style="margin-top:8px" id="uso-${lado}">
                    <span class="ajuda">Usar na receita:</span>
                    <label style="display:flex;gap:4px;align-items:center"><input type="radio" name="usar-${lado}" value="codigo" ${e[`${campoUrl}Usar`] === 'codigo' ? 'checked' : ''}> Logo em código</label>
                    <label style="display:flex;gap:4px;align-items:center"><input type="radio" name="usar-${lado}" value="storage" ${e[`${campoUrl}Usar`] !== 'codigo' ? 'checked' : ''}> Imagem (Storage ou link)</label>
                </div>
            </div>`).join('')}
        </div>
        <div class="linhas"><button class="btn prim" id="btn-salvar-local">Salvar local</button><button class="btn" id="btn-cancelar-local">Cancelar</button></div>
    </div>` : `<div class="linhas"><button class="btn" id="btn-novo-local">+ Novo local</button></div>`;
    return `<section class="card">
        <h2>Meus locais de atendimento</h2>
        <p class="ajuda">Servem só para personalizar o cabeçalho da receita (nome, endereço e telefone). Não dão acesso a nenhuma unidade.</p>
        ${lista || '<p class="ajuda">Nenhum local cadastrado ainda.</p>'}
        ${navPaginas('locais', pgLocais)}
        ${form}
    </section>`;
}

function htmlReceita() {
    const pronto = validarProfissional(app.profissional).length === 0 && !!escolherLocal(app.locais, app.localId);
    return `<section class="card">
        <h2>Receita</h2>
        <p class="ajuda">Monte a receita, imprima ou copie o texto para o prontuário. A receita não fica ligada a nenhum atendimento de unidade.</p>
        <div class="linhas"><button class="btn prim" id="btn-nova-receita" ${pronto ? '' : 'disabled'}>Nova receita</button></div>
        ${pronto ? '' : '<div class="aviso">Para prescrever, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="aviso">Sem unidade não há QR de verificação nem vínculo com prontuário: a receita sai para assinatura manuscrita.</div>
        <h2 style="margin-top:18px">Últimas receitas</h2>
        ${htmlHistorico(app.recentes, true, 'recentes')}
    </section>`;
}

/** Navegação "‹ Anterior · de–até de total · Próxima ›" de uma lista paginada (os botões `data-pag="chave:página"` são tratados em ligar()). */
const navPaginas = (chave, pg) => (pg.paginas > 1 ? `<div class="linhas" data-pager="${chave}">
        <button class="btn" data-pag="${chave}:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
        <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
        <button class="btn" data-pag="${chave}:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button>
    </div>` : '');

const dataHora = (ms) => (ms ? new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '');
const rotuloAcao = (a) => (a === 'copiada' ? 'Copiada em texto' : a === 'enviada' ? 'Enviada ao paciente' : 'Impressa');

/** Lista de receitas emitidas (histórico do paciente ou todas), 10 por página. */
function htmlHistorico(lista, mostrarPaciente, chave) {
    if (!lista.length) return '<p class="ajuda">Nenhuma receita emitida ainda.</p>';
    const pg = paginar(lista, app.pag[chave]);
    const itens = pg.itens.map(r => `
        <details class="hist">
            <summary><b>${esc(dataHora(r.emitida_em_ms))}</b> · ${esc(rotuloAcao(r.acao))}${mostrarPaciente ? ' · ' + esc(r.pacienteNome || 'Sem paciente') : ''}${r.tipos?.length ? ' · ' + esc(r.tipos.join(', ')) : ''}
                <span>${esc(resumoItens(r.itens))}${r.localNome ? ' — ' + esc(r.localNome) : ''}</span></summary>
            <pre>${esc(r.texto || '')}</pre>
            <div class="linhas" style="margin:6px 0 0"><button class="btn" data-copiar-hist="${esc(r.id)}">Copiar texto</button>
                <button class="btn prim" data-reimprimir="${esc(r.id)}" title="Abre esta receita pronta para imprimir de novo (com a data de hoje)" ${prontoParaReceita() ? '' : 'disabled'}>🖨 Reimprimir</button>
                ${mostrarPaciente ? '' : (r.itens || []).map((i, n) => (i.isObs || !i.name ? '' : `<button class="btn" data-uso-continuo="${esc(r.id)}:${n}" title="Guardar na lista de uso contínuo do paciente">＋ Uso contínuo: ${esc(i.name)}</button>`)).join('')}</div>
        </details>`).join('');
    const nav = pg.paginas > 1 ? `<div class="linhas" data-pager="${chave}">
            <button class="btn" data-pag="${chave}:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
            <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
            <button class="btn" data-pag="${chave}:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button>
        </div>` : '';
    return itens + nav;
}

const textoSimples = (html) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

const rotuloTipoEnvio = (t) => ({ receita: 'Receita', atestado: 'Atestado/declaração', exame: 'Pedido de exames', esquema: 'Esquema do tratamento' }[t] || t);

/** Envios de documentos ao paciente (só quando, tipo, canal e contato mascarado; nunca o conteúdo). */
function htmlEnvios(lista) {
    if (!lista.length) return '';
    return `<h2 style="margin-top:18px">Envios ao paciente</h2><p class="ajuda">Registro de que o médico abriu o envio (o sistema não sabe se a mensagem foi entregue ou lida).</p>`
        + paginar(lista, app.pag.enviosPac).itens.map(e => `<div class="hist" style="padding:6px 0;font-size:13px"><b>${esc(dataHora(e.enviado_em_ms))}</b> · ${esc(rotuloTipoEnvio(e.tipo))} · ${esc(rotuloCanal(e.canal))}${e.contato ? ' · ' + esc(e.contato) : ''}${e.revogado ? ' · <i>link cancelado</i>' : (e.linkId && e.expiraEm_ms > Date.now() ? ` · vale até ${esc(new Date(e.expiraEm_ms).toLocaleDateString('pt-BR'))} <button class="btn" data-reenviar-envio="${esc(e.id)}" style="padding:2px 8px" title="Cria um link novo (com nova senha) a partir do mesmo PDF e envia de novo">🔁 Reenviar</button> <button class="btn" data-revogar-envio="${esc(e.id)}" style="padding:2px 8px">Revogar link</button>` : '')}</div>`).join('') + navPaginas('enviosPac', paginar(lista, app.pag.enviosPac));
}

/** Atestados emitidos (todos ou de um paciente), 10 por página. */
function htmlHistoricoAtestados(lista, mostrarPaciente, chave) {
    if (!lista.length) return '<p class="ajuda">Nenhum atestado emitido ainda.</p>';
    const pg = paginar(lista, app.pag[chave]);
    const itens = pg.itens.map(r => `
        <details class="hist">
            <summary><b>${esc(dataHora(r.emitida_em_ms))}</b> · ${esc(r.titulo || 'ATESTADO MÉDICO')}${mostrarPaciente ? ' · ' + esc(r.pacienteNome || 'Sem paciente') : ''}${r.dias ? ' · ' + esc(r.dias) + ' dia(s)' : ''}
                <span>${esc(textoSimples(r.texto).slice(0, 140))}${r.localNome ? ' — ' + esc(r.localNome) : ''}</span></summary>
            <pre>${esc(textoSimples(r.texto))}</pre>
            <div class="linhas" style="margin:6px 0 0"><button class="btn" data-copiar-atest="${esc(r.id)}">Copiar texto</button>
                <button class="btn prim" data-reimprimir-atest="${esc(r.id)}" title="Abre este atestado pronto para imprimir de novo (com a data de hoje)" ${prontoParaReceita() ? '' : 'disabled'}>🖨 Reimprimir</button></div>
        </details>`).join('');
    const nav = pg.paginas > 1 ? `<div class="linhas" data-pager="${chave}">
            <button class="btn" data-pag="${chave}:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
            <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
            <button class="btn" data-pag="${chave}:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button>
        </div>` : '';
    return itens + nav;
}

function htmlAtestado() {
    const pronto = prontoParaReceita();
    return `<section class="card">
        <h2>Atestado</h2>
        <p class="ajuda">Atestado, declaração, laudo ou relatório. Use o mesmo editor de texto da unidade, com o cabeçalho do seu local de atendimento. O período sai por extenso (ex.: 2 (dois) dias).</p>
        <div class="linhas"><div class="ac-wrap"><input id="at-paciente" class="busca" autocomplete="off" placeholder="Paciente (digite o nome; aparecem os parecidos)"></div>
            <button class="btn prim" id="btn-novo-atestado" ${pronto ? '' : 'disabled'}>Novo atestado</button></div>
        ${pronto ? '' : '<div class="aviso">Para emitir, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="aviso">Sem unidade não há QR de verificação nem vínculo com prontuário: o atestado sai para assinatura manuscrita. O CID é opcional e só deve ser incluído com autorização do paciente.</div>
        <h2 style="margin-top:18px">Últimos atestados</h2>
        ${htmlHistoricoAtestados(app.atestados, true, 'atestados')}
    </section>`;
}

/** Documentos personalizados emitidos, 10 por página. */
function htmlHistoricoDocumentos(lista, chave) {
    if (!lista.length) return '<p class="ajuda">Nenhum documento emitido ainda.</p>';
    const pg = paginar(lista, app.pag[chave]);
    return pg.itens.map(r => `
        <details class="hist">
            <summary><b>${esc(dataHora(r.emitida_em_ms))}</b> · ${esc(r.titulo || 'Documento')} · ${esc(r.pacienteNome || 'Sem paciente')}
                ${r.localNome ? `<span>${esc(r.localNome)}</span>` : ''}</summary>
            <pre>${esc(r.texto || '')}</pre>
            <div class="linhas" style="margin:6px 0 0"><button class="btn" data-copiar-doc="${esc(r.id)}">Copiar texto</button>
                <button class="btn prim" data-reimprimir-doc="${esc(r.id)}" title="Abre o formulário com os mesmos valores, para imprimir de novo" ${prontoParaReceita() ? '' : 'disabled'}>🖨 Reimprimir</button></div>
        </details>`).join('') + navPaginas(chave, pg);
}

/** Aba Documentos: lista de documentos personalizados (curva glicêmica, curva pressórica...) ou o formulário aberto. */
function htmlAbaDocumentos() {
    if (app.edModelo) return htmlEditorModelo(app.edModelo, app.errosModelo);
    if (app.doc?.modelo) return htmlFormularioModelo(app.doc.modelo, app.doc.valores, { paciente: app.doc.nome, pronto: prontoParaReceita() });
    if (app.doc) return htmlFormulario(app.doc.tipoId, app.doc.valores, { paciente: app.doc.nome, pronto: prontoParaReceita() });
    return `<section class="card">
        <h2>Documentos</h2>
        <p class="ajuda">Formulários personalizados que viram uma folha impressa, com o cabeçalho do seu local de atendimento. Escolha um e preencha. Sem unidade não há QR de verificação: a folha sai para assinatura manuscrita.</p>
        ${htmlListaTipos()}
        <div class="linhas" style="margin-top:18px"><h2 style="margin:0">Meus modelos</h2><button class="btn prim" id="btn-modelo-novo">+ Novo modelo</button><button class="btn" id="btn-modelo-exemplos">${app.verExemplos ? 'Esconder exemplos' : 'Modelos de exemplo'}</button></div>
        ${app.verExemplos ? `<p class="ajuda">Exemplos administrativos, sem texto clínico. Adicione à sua lista e edite como quiser; o texto é um ponto de partida.</p>${htmlModelosIniciais(MODELOS_INICIAIS, new Set(app.modelosDoc.map(m => m.nome)))}` : ''}
        <p class="ajuda">Crie seus próprios documentos e formulários: escreva o texto, defina os campos (texto, data, número, sim/não, lista) e use quando precisar.</p>
        ${htmlLinhasModelos(paginar(app.modelosDoc, app.pag.modelosDoc).itens, prontoParaReceita())}
        ${navPaginas('modelosDoc', paginar(app.modelosDoc, app.pag.modelosDoc))}
        <h2 style="margin-top:18px">Últimos documentos</h2>
        ${htmlHistoricoDocumentos(app.docs, 'docs')}
    </section>`;
}

/** Laudos de ultrassonografia emitidos, 10 por página. */
function htmlHistoricoLaudos(lista, chave) {
    if (!lista.length) return '<p class="ajuda">Nenhum laudo emitido ainda.</p>';
    const pg = paginar(lista, app.pag[chave]);
    return pg.itens.map(r => `
        <details class="hist">
            <summary><b>${esc(dataHora(r.emitida_em_ms))}</b> · ${esc(r.titulo || 'Laudo')} · ${esc(r.pacienteNome || 'Sem paciente')}
                ${r.localNome ? `<span>${esc(r.localNome)}</span>` : ''}</summary>
            <pre>${esc(r.texto || '')}</pre>
            <div class="linhas" style="margin:6px 0 0"><button class="btn" data-copiar-us="${esc(r.id)}">Copiar texto</button>
                <button class="btn prim" data-reimprimir-us="${esc(r.id)}" title="Abre o laudo com os mesmos dados, para conferir e imprimir de novo" ${prontoParaReceita() ? '' : 'disabled'}>🖨 Reimprimir</button></div>
        </details>`).join('') + navPaginas(chave, pg);
}

/** Modelo de um laudo aberto: o guardado nele (modelo pessoal) ou o pronto pelo id. */
const modeloDe = (u) => (u ? u.modelo || acharModeloLaudo(u.modeloId) : null);

/** Comparação do laudo aberto com os anteriores do mesmo paciente e do mesmo exame (só números; nada é gravado). */
function htmlComparacaoDoLaudo(m, u) {
    const nome = String(u.nome || '').trim();
    if (!nome) return '<p class="ajuda" style="margin:6px 0 0">Informe o paciente para ver os exames anteriores.</p>';
    const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const cad = app.pacientes.find(p => sem(p.name) === sem(nome));
    const ant = anterioresDoPaciente(app.laudos, { modeloId: u.modeloId, pacienteId: cad?.id || '', nome });
    return htmlComparacao(compararLaudos(m, u.estado, ant), { nAnteriores: ant.length });
}

/** Aba Laudos US: lista de exames e laudos emitidos, ou o formulário (ou editor de modelo) aberto. */
function htmlAbaLaudosUs() {
    if (app.edLaudo) return htmlEditorModeloLaudo(app.edLaudo, app.edLaudo.erros || []);
    const m = modeloDe(app.us);
    if (m) return htmlFormularioLaudo(m, app.us.estado, { paciente: app.us.nome, pronto: prontoParaReceita(), erros: app.us.erros || [], comparacao: htmlComparacaoDoLaudo(m, app.us) });
    const mod = acharModalidade(app.modLaudo);
    const prontosMod = MODELOS_LAUDO_US.filter(m => modalidadeDe(m) === mod.id);
    const meusMod = app.modelosUs.filter(m => modalidadeDe(m) === mod.id);
    const espIds = ESPECIALIDADES_LAUDO.map(e => e.id).filter(id => [...prontosMod, ...meusMod].some(m => especialidadeDe(m) === id));
    const esp = espIds.includes(app.espLaudo) ? app.espLaudo : '';   // filtro que não existe nesta categoria = todas
    const prontos = esp ? prontosMod.filter(m => especialidadeDe(m) === esp) : prontosMod;
    const meus = esp ? meusMod.filter(m => especialidadeDe(m) === esp) : meusMod;
    const hist = app.laudos.filter(r => modalidadeDe(r) === mod.id);
    return `<section class="card">
        <h2>Laudos de exames</h2>
        <nav class="abas" style="margin:6px 0 12px" aria-label="Categoria do laudo">${MODALIDADES_LAUDO.map(x => `<button class="aba ${x.id === mod.id ? 'ativa' : ''}" data-modlaudo="${x.id}" title="${esc(x.nome)} (${esc(x.sigla)})">${esc(x.rotulo)}</button>`).join('')}</nav>
        <h3 style="margin:0 0 6px">${esc(mod.nome)}${mod.sigla !== mod.rotulo && mod.id !== 'outros' ? ` (${esc(mod.sigla)})` : ''}</h3>
        <p class="ajuda">Ajuda a montar o laudo: cada estrutura já vem com a frase de "normal" e você muda só o que for diferente. As frases dos modelos prontos são <b>texto de partida a conferir</b>; a impressão diagnóstica é sua. Sai impresso com o cabeçalho do seu local de atendimento, para assinatura manuscrita.</p>
        ${espIds.length > 1 ? `<label class="campo" style="max-width:360px">Especialidade<select id="us-filtro-esp"><option value="">Todas as especialidades</option>${espIds.map(id => `<option value="${id}" ${id === esp ? 'selected' : ''}>${esc(nomeEspecialidade(id))}</option>`).join('')}</select></label>` : ''}
        ${prontos.length ? htmlListaModelosLaudo(prontos) : esp ? '<p class="ajuda">Nenhum modelo pronto desta especialidade nesta categoria.</p>' : `<p class="ajuda"><b>Ainda não há modelos prontos de ${esc(mod.plural)}.</b> Crie os seus abaixo ("+ Novo modelo" ou "Importar modelo"): a estrutura é a mesma da ultrassonografia (estruturas com frase de normal e opções de achado).</p>`}
        <div class="linhas" style="margin-top:18px"><h2 style="margin:0">Meus modelos</h2><button class="btn prim" id="btn-usm-novo">+ Novo modelo</button>
            <button class="btn" id="btn-usm-importar" title="Abre um arquivo .json exportado de outro modelo">Importar modelo</button><input type="file" id="usm-arquivo" accept=".json,application/json" hidden></div>
        <p class="ajuda">Seus próprios exames, com as suas frases.{prontos.length ? ' Comece por "Copiar para editar" em um exame pronto.' : ''}</p>
        ${htmlLinhasModelosLaudo(paginar(meus, app.pag.modelosUs).itens, prontoParaReceita())}
        ${navPaginas('modelosUs', paginar(meus, app.pag.modelosUs))}
        <h2 style="margin-top:18px">Últimos laudos de ${esc(mod.plural)}</h2>
        ${htmlHistoricoLaudos(hist, 'laudos')}
    </section>`;
}

const modeloVazio = () => ({ id: null, modelo: { nome: '', titulo: '', campos: [], corpo: '' } });

/** Lê o editor de modelo da tela para `app.edModelo` (antes de redesenhar ou salvar). */
function lerEditorModelo() {
    const ed = app.edModelo;
    if (!ed || !el('mod-nome')) return;
    ed.modelo.nome = el('mod-nome').value; ed.modelo.titulo = el('mod-titulo').value; ed.modelo.corpo = el('mod-corpo').value;
    ed.modelo.campos = [...document.querySelectorAll('[data-mod-campo]')].map((linha, i) => {
        const antigo = ed.modelo.campos[i] || {};
        const rotulo = linha.querySelector('[data-mod-rotulo]').value;
        const tipo = linha.querySelector('[data-mod-tipo]').value;
        const op = linha.querySelector('[data-mod-opcoes]');
        // o nome interno {{campo}} fica fixo depois que o campo existe (renomear o rótulo não quebra o texto); campo novo gera do rótulo ao salvar
        return { id: antigo.id || '', rotulo, tipo, opcoes: op ? op.value : (antigo.opcoes || '') };
    });
}

function ligarModelosDocumento() {
    el('btn-modelo-exemplos')?.addEventListener('click', () => { app.verExemplos = !app.verExemplos; desenhar(); });
    document.querySelectorAll('[data-modelo-inicial]').forEach(b => b.addEventListener('click', async () => {
        const m = MODELOS_INICIAIS[Number(b.dataset.modeloInicial)];
        if (!m || app.modelosDoc.some(x => x.nome === m.nome)) return;
        try { await salvarModeloDocumento(app.user.uid, normalizarModelo(m)); app.modelosDoc = await listarModelosDocumento(app.user.uid); Toast.success('Modelo adicionado à sua lista.'); desenhar(); }
        catch (e) { console.warn(e); Toast.error('Não foi possível adicionar o modelo.'); }
    }));
    el('btn-modelo-novo')?.addEventListener('click', () => { app.edModelo = modeloVazio(); app.errosModelo = []; desenhar(); });
    const achar = (id) => app.modelosDoc.find(m => m.id === id);
    document.querySelectorAll('[data-modelo-usar]').forEach(b => b.addEventListener('click', () => {
        const m = achar(b.dataset.modeloUsar);
        if (m) { app.doc = { modelo: normalizarModelo(m), valores: valoresIniciais(m), nome: '' }; desenhar(); }
    }));
    document.querySelectorAll('[data-modelo-editar]').forEach(b => b.addEventListener('click', () => {
        const m = achar(b.dataset.modeloEditar);
        if (m) { app.edModelo = { id: m.id, modelo: normalizarModelo(m) }; app.errosModelo = []; desenhar(); }
    }));
    document.querySelectorAll('[data-modelo-duplicar]').forEach(b => b.addEventListener('click', async () => {
        const m = achar(b.dataset.modeloDuplicar);
        if (!m) return;
        try { const id = await salvarModeloDocumento(app.user.uid, duplicarModelo(m)); app.modelosDoc = await listarModelosDocumento(app.user.uid); Toast.success('Modelo duplicado.'); void id; desenhar(); }
        catch (e) { console.warn(e); Toast.error('Não foi possível duplicar o modelo.'); }
    }));
    document.querySelectorAll('[data-modelo-excluir]').forEach(b => b.addEventListener('click', async () => {
        const m = achar(b.dataset.modeloExcluir);
        if (!m || !(await perguntar('Excluir modelo?', `Excluir o modelo "${m.nome}"? Os documentos já emitidos continuam no histórico.`, { confirmar: 'Excluir', perigo: true }))) return;
        try { await excluirModeloDocumento(app.user.uid, m.id); app.modelosDoc = app.modelosDoc.filter(x => x.id !== m.id); Toast.success('Modelo excluído.'); desenhar(); }
        catch (e) { console.warn(e); Toast.error('Não foi possível excluir o modelo.'); }
    }));
    if (!app.edModelo) return;
    const ed = app.edModelo;
    el('btn-mod-voltar')?.addEventListener('click', () => { app.edModelo = null; desenhar(); });
    el('btn-mod-add')?.addEventListener('click', () => { lerEditorModelo(); ed.modelo.campos.push({ id: '', rotulo: '', tipo: 'texto', opcoes: '' }); desenhar(); });
    document.querySelectorAll('[data-mod-remover]').forEach(b => b.addEventListener('click', () => { lerEditorModelo(); ed.modelo.campos.splice(Number(b.dataset.modRemover), 1); desenhar(); }));
    document.querySelectorAll('[data-mod-tipo]').forEach(s => s.addEventListener('change', () => { lerEditorModelo(); desenhar(); }));
    const inserir = (texto) => {
        const t = el('mod-corpo'); const a = t.selectionStart ?? t.value.length; const z = t.selectionEnd ?? a;
        t.value = t.value.slice(0, a) + texto + t.value.slice(z); t.focus(); t.selectionStart = t.selectionEnd = a + texto.length;
    };
    document.querySelectorAll('[data-mod-inserir]').forEach(b => b.addEventListener('click', () => {
        lerEditorModelo();
        const c = ed.modelo.campos[Number(b.dataset.modInserir)];
        const id = c.id || idDeRotulo(c.rotulo);
        if (!id) { Toast.error('Dê um nome ao campo primeiro.'); return; }
        c.id = id;   // fixa o nome interno: renomear o campo depois não quebra o {{campo}} já escrito
        inserir(`{{${id}}}`);
    }));
    el('mod-var')?.addEventListener('change', (ev) => { if (ev.target.value) { inserir(`@{${ev.target.value}}`); ev.target.value = ''; } });
    el('btn-mod-previa')?.addEventListener('click', () => {
        lerEditorModelo();
        const m = normalizarModelo(ed.modelo);
        el('mod-previa').innerHTML = `<div class="hist" style="margin-top:8px"><b>${esc(m.titulo)}</b>${htmlModelo(m, {}, { nome: 'NOME DO PACIENTE' })}</div>`;
    });
    el('btn-mod-salvar')?.addEventListener('click', async () => {
        lerEditorModelo();
        const m = normalizarModelo(ed.modelo);   // ids dos campos novos nascem do nome
        const erros = validarModelo(m);
        if (erros.length) { app.errosModelo = erros; ed.modelo = { ...m, campos: m.campos }; desenhar(); return; }
        try {
            const id = await salvarModeloDocumento(app.user.uid, m, ed.id);
            app.modelosDoc = await listarModelosDocumento(app.user.uid);
            app.edModelo = null; app.errosModelo = [];
            Toast.success('Modelo salvo.'); void id; desenhar();
        } catch (e) { console.warn(e); Toast.error('Não foi possível salvar o modelo.'); }
    });
}

/** Folha do documento aberto (HTML pronto para a janela de impressão) ou `null` com aviso. */
async function folhaDoDocumento() {
    const d = app.doc;
    const nome = (el('doc-paciente')?.value || '').trim();
    if (!nome) { el('doc-paciente')?.focus(); Toast.error('Informe o nome do paciente.'); return null; }
    const dataRuim = primeiraDataInvalida(document);
    if (dataRuim) { Toast.error(dataRuim); return null; }
    const erros = d.modelo ? [] : validarValores(d.tipoId, d.valores);
    if (erros.length) { Toast.error(erros[0]); return null; }
    if (!prepararEmitente()) { Toast.error('Preencha seus dados profissionais e cadastre um local de atendimento.'); return null; }
    const c = await acharCadastrado(nome);
    const nomeImpresso = nomeParaImpressao(nome, modoNomeImpressao(app.profissional));
    const idade = c?.birthdate ? idadeParaTexto(c.birthdate) : '';
    const dadosPac = { nome: nomeImpresso, idade, cpf: cpfParaExibir(c?.cpf), cns: c?.cns || '', hoje: new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) };
    const t = d.modelo ? { titulo: normalizarModelo(d.modelo).titulo } : acharTipo(d.tipoId);
    const corpo = d.modelo ? htmlModelo(d.modelo, d.valores, dadosPac) : htmlDocumento(d.tipoId, d.valores, dadosPac);
    const html = CertificateView.getPrintHTML({ patientName: nomeImpresso, text: corpo, title: t.titulo, institution: state.config, isHTML: true }, state.config, state.user);
    return { html, c, nome, texto: d.modelo ? textoModelo(d.modelo, d.valores, dadosPac) : textoDocumento(d.tipoId, d.valores, dadosPac) };
}

async function imprimirDocumento() {
    const f = await folhaDoDocumento();
    if (!f) return;
    PrintUtils.openPrintWindow(f.html, null);
    const pac = { id: f.c ? f.c.id : '', name: f.nome };
    const local = escolherLocal(app.locais, app.localId);
    const registro = app.doc.modelo
        ? registroModelo({ modelo: app.doc.modelo, valores: app.doc.valores, paciente: pac, local, textoImpresso: f.texto })
        : registroDocumento({ tipoId: app.doc.tipoId, valores: app.doc.valores, paciente: pac, local });
    const id = `dc_${registro.emitida_em_ms}_${Math.random().toString(36).slice(2, 8)}`;
    try { await registrarDocumento(app.user.uid, registro, id); app.docs = [{ id, ...registro }, ...app.docs]; Toast.success('Documento gravado no histórico.'); }
    catch (e) { console.warn('[Documentos] histórico não gravado:', e); }
}

/** Lê o editor de modelo pessoal da tela para `app.edLaudo.modelo` (antes de redesenhar ou salvar). */
function lerEditorModeloLaudo() {
    const ed = app.edLaudo; if (!ed || !el('ml-titulo')) return;
    ed.modelo.titulo = el('ml-titulo').value;
    if (el('ml-modalidade')) ed.modelo.modalidade = el('ml-modalidade').value;
    if (el('ml-especialidade')) ed.modelo.especialidade = el('ml-especialidade').value;
    document.querySelectorAll('[data-ml-orgao]').forEach(c => { const [i, campo] = c.dataset.mlOrgao.split(':'); ed.modelo.orgaos[+i][campo] = c.value; });
    document.querySelectorAll('[data-ml-op]').forEach(c => { const [i, j, campo] = c.dataset.mlOp.split(':'); ed.modelo.orgaos[+i].opcoes[+j][campo] = c.value; });
    document.querySelectorAll('[data-ml-les]').forEach(c => { ed.modelo.orgaos[+c.dataset.mlLes].lesoes = c.checked; });
    document.querySelectorAll('[data-ml-med]').forEach(c => { const [i, k, campo] = c.dataset.mlMed.split(':'); ed.modelo.orgaos[+i].medidas[+k][campo] = c.value; });
    document.querySelectorAll('[data-ml-med-dec]').forEach(c => { const [i, k] = c.dataset.mlMedDec.split(':'); ed.modelo.orgaos[+i].medidas[+k].dec = c.checked; });
    document.querySelectorAll('[data-ml-calc]').forEach(c => { const [i, k, campo] = c.dataset.mlCalc.split(':'); ed.modelo.orgaos[+i].calculos[+k][campo] = c.value; });
    document.querySelectorAll('[data-ml-calc-de]').forEach(c => { const [i, k, n] = c.dataset.mlCalcDe.split(':'); ed.modelo.orgaos[+i].calculos[+k].de[+n] = c.value; });
}

/** "Meus modelos" da aba Laudos US: copiar, criar, editar, duplicar, excluir, exportar e importar. */
function ligarModelosLaudoUs() {
    const abrirEditor = (id, modelo) => { app.edLaudo = { id, modelo, erros: [] }; desenhar(); };
    document.querySelectorAll('[data-usm-copiar]').forEach(b => b.addEventListener('click', () => {
        const base = acharModeloLaudo(b.dataset.usmCopiar); if (base) abrirEditor(null, copiaPessoal(base));
    }));
    el('btn-usm-novo')?.addEventListener('click', () => abrirEditor(null, modeloVazioPessoal(app.modLaudo)));
    document.querySelectorAll('[data-modlaudo]').forEach(b => b.addEventListener('click', () => { app.modLaudo = b.dataset.modlaudo; app.pag.modelosUs = 1; app.pag.laudos = 1; desenhar(); }));
    el('us-filtro-esp')?.addEventListener('change', (ev) => { app.espLaudo = ev.target.value; app.pag.modelosUs = 1; desenhar(); });
    document.querySelectorAll('[data-usm-editar]').forEach(b => b.addEventListener('click', () => {
        const m = app.modelosUs.find(x => x.id === b.dataset.usmEditar); if (m) abrirEditor(m.id, normalizarModeloPessoal(m));
    }));
    document.querySelectorAll('[data-usm-duplicar]').forEach(b => b.addEventListener('click', () => {
        const m = app.modelosUs.find(x => x.id === b.dataset.usmDuplicar); if (m) abrirEditor(null, copiaPessoal(m));
    }));
    document.querySelectorAll('[data-usm-usar]').forEach(b => b.addEventListener('click', () => {
        const m = app.modelosUs.find(x => x.id === b.dataset.usmUsar);
        if (m) { app.us = { modeloId: m.id, modelo: { ...normalizarModeloPessoal(m), id: m.id }, estado: estadoLaudoInicial(m), nome: '', erros: [] }; desenhar(); }
    }));
    document.querySelectorAll('[data-usm-excluir]').forEach(b => b.addEventListener('click', async () => {
        const m = app.modelosUs.find(x => x.id === b.dataset.usmExcluir);
        if (!m || !(await perguntar('Excluir modelo?', `Excluir o modelo "${m.titulo}"? Os laudos já emitidos continuam no histórico.`, { confirmar: 'Excluir', perigo: true }))) return;
        try { await excluirModeloLaudoUs(app.user.uid, m.id); app.modelosUs = app.modelosUs.filter(x => x.id !== m.id); Toast.success('Modelo excluído.'); desenhar(); }
        catch (e) { console.warn('[Laudos US] modelo não excluído:', e); Toast.error('Não foi possível excluir o modelo.'); }
    }));
    document.querySelectorAll('[data-usm-exportar]').forEach(b => b.addEventListener('click', () => {
        const m = app.modelosUs.find(x => x.id === b.dataset.usmExportar); if (!m) return;
        const url = URL.createObjectURL(new Blob([exportarModelo(m)], { type: 'application/json' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: nomeArquivoModelo(m) });
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    }));
    el('btn-usm-importar')?.addEventListener('click', () => el('usm-arquivo').click());
    el('usm-arquivo')?.addEventListener('change', async (ev) => {
        const arq = ev.target.files?.[0]; if (!arq) return;
        const { modelo, erros } = lerModeloJson(await arq.text());
        if (!modelo) { Toast.error(erros[0] || 'Arquivo inválido.'); return; }
        app.modLaudo = modelo.modalidade;   // o arquivo diz a categoria
        abrirEditor(null, modelo);   // abre no editor: o médico confere e salva
        Toast.info('Modelo importado. Confira e clique em Salvar.');
    });
    // Editor
    if (!app.edLaudo) return;
    const ed = app.edLaudo;
    el('btn-ml-voltar')?.addEventListener('click', () => { app.edLaudo = null; desenhar(); });
    el('btn-ml-orgao-add')?.addEventListener('click', () => { lerEditorModeloLaudo(); ed.modelo.orgaos.push({ id: `o${Date.now().toString(36)}`, nome: '', normal: '', opcoes: [] }); desenhar(); });
    document.querySelectorAll('[data-ml-orgao-rem]').forEach(b => b.addEventListener('click', () => { lerEditorModeloLaudo(); ed.modelo.orgaos.splice(+b.dataset.mlOrgaoRem, 1); desenhar(); }));
    document.querySelectorAll('[data-ml-op-add]').forEach(b => b.addEventListener('click', () => { lerEditorModeloLaudo(); ed.modelo.orgaos[+b.dataset.mlOpAdd].opcoes.push({ id: `op${Date.now().toString(36)}`, rotulo: '', achado: '', impressao: '' }); desenhar(); }));
    document.querySelectorAll('[data-ml-les]').forEach(b => b.addEventListener('change', () => { lerEditorModeloLaudo(); desenhar(); }));
    document.querySelectorAll('[data-ml-med-add]').forEach(b => b.addEventListener('click', () => { lerEditorModeloLaudo(); const o = ed.modelo.orgaos[+b.dataset.mlMedAdd]; o.medidas = o.medidas || []; o.medidas.push({ id: `m${Date.now().toString(36)}${o.medidas.length}`, rotulo: '', unid: 'mm', dec: false }); desenhar(); }));
    document.querySelectorAll('[data-ml-med-rem]').forEach(b => b.addEventListener('click', () => { lerEditorModeloLaudo(); const [i, k] = b.dataset.mlMedRem.split(':'); const o = ed.modelo.orgaos[+i]; const [x] = o.medidas.splice(+k, 1); o.calculos = (o.calculos || []).filter(c => !(c.de || []).includes(x.id)); desenhar(); }));
    document.querySelectorAll('[data-ml-calc-add]').forEach(b => b.addEventListener('click', () => { lerEditorModeloLaudo(); const [i, tipo] = b.dataset.mlCalcAdd.split(':'); const o = ed.modelo.orgaos[+i]; o.calculos = o.calculos || []; o.calculos.push({ id: `c${Date.now().toString(36)}${o.calculos.length}`, rotulo: tipo === 'elipsoide' ? 'Volume' : 'Razão', unid: tipo === 'elipsoide' ? 'mL' : '', tipo, de: tipo === 'elipsoide' ? ['', '', ''] : ['', ''] }); desenhar(); }));
    document.querySelectorAll('[data-ml-calc-rem]').forEach(b => b.addEventListener('click', () => { lerEditorModeloLaudo(); const [i, k] = b.dataset.mlCalcRem.split(':'); ed.modelo.orgaos[+i].calculos.splice(+k, 1); desenhar(); }));
    document.querySelectorAll('[data-ml-op-rem]').forEach(b => b.addEventListener('click', () => { lerEditorModeloLaudo(); const [i, j] = b.dataset.mlOpRem.split(':'); ed.modelo.orgaos[+i].opcoes.splice(+j, 1); desenhar(); }));
    el('btn-ml-salvar')?.addEventListener('click', async () => {
        lerEditorModeloLaudo();
        const limpo = normalizarModeloPessoal(ed.modelo);
        ed.erros = validarModeloPessoal(limpo);
        if (ed.erros.length) { Toast.error(ed.erros[0]); ed.modelo = limpo.orgaos.length ? limpo : ed.modelo; desenhar(); return; }
        try {
            const id = await salvarModeloLaudoUs(app.user.uid, limpo, ed.id);
            app.modelosUs = [{ ...limpo, id }, ...app.modelosUs.filter(x => x.id !== id)].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR'));
            app.edLaudo = null; app.modLaudo = modalidadeDe(limpo); Toast.success('Modelo salvo.'); desenhar();
        } catch (e) { console.warn('[Laudos US] modelo não salvo:', e); Toast.error('Não foi possível salvar o modelo.'); }
    });
}

/** Eventos da aba Laudos US. */
function ligarLaudosUs() {
    document.querySelectorAll('[data-us-novo]').forEach(b => b.addEventListener('click', () => {
        const m = acharModeloLaudo(b.dataset.usNovo);
        if (m) { app.us = { modeloId: m.id, modelo: null, estado: estadoLaudoInicial(m), nome: '', erros: [] }; desenhar(); }
    }));
    document.querySelectorAll('[data-copiar-us]').forEach(b => b.addEventListener('click', async () => {
        const r = app.laudos.find(x => x.id === b.dataset.copiarUs);
        try { await navigator.clipboard.writeText(r?.texto || ''); Toast.success('Laudo copiado em texto.'); }
        catch { Toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    }));
    document.querySelectorAll('[data-reimprimir-us]').forEach(b => b.addEventListener('click', () => {
        const r = app.laudos.find(x => x.id === b.dataset.reimprimirUs);
        const m = r && (r.modelo ? { ...r.modelo, id: r.modeloId } : acharModeloLaudo(r.modeloId));
        if (m) {
            const estado = normalizarEstado(m, r.estado);
            app.us = { modeloId: m.id, modelo: r.modelo ? m : null, estado, nome: r.pacienteNome || '', erros: [], origemId: r.id, origemEstado: JSON.stringify(semLesoesVazias(estado)), origemNome: r.pacienteNome || '' };
            desenhar();
        }
    }));
    ligarModelosLaudoUs();
    const u = app.us; const m = modeloDe(u);
    if (!m) return;
    aprimorarCampoData(el('us-data'));
    document.querySelectorAll('input[type=date][data-us-medida]').forEach(i => aprimorarCampoData(i));
    ligarBuscaPaciente('us-paciente');
    // Lê a tela para o estado (a cada mudança confirmada, não a cada tecla).
    const ler = () => {
        const e = u.estado;
        for (const o of m.orgaos) {
            const x = e.orgaos[o.id];
            const marcado = document.querySelector(`[data-us-estado="${o.id}"]:checked`);
            if (marcado) x.estado = marcado.value;
            const ops = [...document.querySelectorAll('[data-us-opcao]')].filter(c => c.dataset.usOpcao.startsWith(o.id + ':'));
            if (ops.length) x.opcoes = ops.filter(c => c.checked).map(c => c.dataset.usOpcao.slice(o.id.length + 1));
            const livre = document.querySelector(`[data-us-livre="${o.id}"]`); if (livre) x.livre = livre.value;
            document.querySelectorAll('[data-us-medida]').forEach(c => { const [oid, mid] = c.dataset.usMedida.split(':'); if (oid === o.id) x.medidas[mid] = c.value; });
            const tb = document.querySelector(`[data-us-tabela="${o.id}"]`); if (tb) x.tabela = tb.checked;
            const tx = document.querySelector(`[data-us-texto="${o.id}"]`);
            if (tx) { if (tx.dataset.editado === '1') { x.texto = tx.value; x.textoEditado = true; } else { delete x.texto; delete x.textoEditado; } }
            if (x.estado === 'alterado' && document.querySelector(`[data-us-lesoes="${o.id}"]`)) {
                const les = (x.lesoes || []).map(l => ({ ...l }));
                document.querySelectorAll('[data-us-les]').forEach(c => { const [oid, i, k] = c.dataset.usLes.split(':'); if (oid === o.id && les[Number(i)]) les[Number(i)][k] = c.value; });
                document.querySelectorAll('[data-us-lex]').forEach(c => { const [oid, i, k] = c.dataset.usLex.split(':'); if (oid === o.id && les[Number(i)]) { les[Number(i)].lexico = { ...(les[Number(i)].lexico || {}) }; if (c.value) les[Number(i)].lexico[k] = c.value; else delete les[Number(i)].lexico[k]; } });
                const margens = {};
                document.querySelectorAll('[data-us-lex-m]').forEach(c => { const [oid, i, v] = c.dataset.usLexM.split(':'); if (oid === o.id && c.checked) (margens[i] = margens[i] || []).push(v); });
                les.forEach((l, i) => { if (document.querySelector(`[data-us-lex-m^="${o.id}:${i}:"]`)) { l.lexico = { ...(l.lexico || {}) }; if (margens[i]) l.lexico.margem = margens[i]; else delete l.lexico.margem; } });
                x.lesoes = les;
            }
        }
        if (m.classificacoes?.length) {
            const cl = {};
            const t = {};
            document.querySelectorAll('[data-us-tirads]').forEach(c => { if (c.value) t[c.dataset.usTirads] = c.value; });
            document.querySelectorAll('[data-us-tirads-multi]').forEach(c => { if (c.checked) { const [k, v] = c.dataset.usTiradsMulti.split(':'); (t[k] = t[k] || []).push(v); } });
            if (Object.keys(t).length) cl.tirads = t;
            const b = document.querySelector('[data-us-birads]')?.value; if (b) cl.birads = b;
            e.classificacoes = cl;
        }
        if (m.tracado) {
            const g = e.ecg = e.ecg || normalizarEcg();
            document.querySelectorAll('[data-ecg]').forEach(c => { g.v[c.dataset.ecg] = c.value; });
            const vel = document.querySelector('[data-ecg-vel]'); if (vel) g.vel = vel.value;
            const gan = document.querySelector('[data-ecg-ganho]'); if (gan) g.ganho = gan.value;
            const sx = document.querySelector('[data-ecg-sexo]:checked'); if (sx) g.sexo = sx.value;
            const id = document.querySelector('[data-ecg-idade]'); if (id) g.idade = id.value; const idd = document.querySelector('[data-ecg-idadedias]'); if (idd) g.idadeDias = idd.value;
            const dl = document.querySelector('[data-ecg-delta]:checked'); if (dl) g.delta = dl.value;
            const pega = (sel) => document.querySelector(sel)?.value ?? '';
            g.aux = { eixo: { di: pega('[data-eixo="qdi"]'), avf: pega('[data-eixo="qavf"]') }, fc: { rrmm: pega('[data-fc="rrmm"]'), rrms: pega('[data-fc="rrms"]'), n: pega('[data-fc="n"]'), tira: pega('[data-fc="tira"]') } };
            const mf = [...document.querySelectorAll('[data-ecg-morf]')]; if (mf.length) g.morf = mf.filter(c => c.checked).map(c => c.dataset.ecgMorf);
        }
        e.indicacao = el('us-indicacao').value; e.dataExame = el('us-data').value; e.comentarios = el('us-comentarios').value; e.impressao = el('us-impressao').value;
        u.nome = el('us-paciente').value;
    };
    const redesenhar = () => { ler(); u.estado = normalizarEstado(m, u.estado); desenhar(); };
    document.querySelectorAll('[data-us-estado], [data-us-tabela]').forEach(c => c.addEventListener('change', redesenhar));
    document.querySelectorAll('[data-us-lado]').forEach(c => c.addEventListener('change', () => { ler(); u.estado = aplicarLateralidade(m, u.estado, c.value); desenhar(); }));
    document.querySelectorAll('[data-us-tirads], [data-us-tirads-multi], [data-us-birads]').forEach(c => c.addEventListener('change', redesenhar));
    // Medida: atualiza só o cálculo na tela (redesenhar tiraria o foco do campo seguinte). Datas (medidas e data do exame) também.
    const atualizarCalculos = () => {
        ler();
        const est = normalizarEstado(m, u.estado);
        document.querySelectorAll('[data-us-calc]').forEach(sp => {
            const [oid, cid] = sp.dataset.usCalc.split(':');
            const o = m.orgaos.find(x => x.id === oid);
            sp.innerHTML = htmlCalculo(o, est.orgaos[oid], o.calculos.find(x => x.id === cid), { dataExame: est.dataExame });
        });
        document.querySelectorAll('[data-us-texto]').forEach(t => {
            if (t.dataset.editado === '1') return;
            const o = m.orgaos.find(x => x.id === t.dataset.usTexto);
            if (o) t.value = textoOrgao(o, est.orgaos[o.id], { dataExame: est.dataExame, soProsa: true });
        });
        const an = el('ecg-analise'); if (an && est.ecg) { const marcados = new Set([...document.querySelectorAll('[data-ecg-sug]:not(:checked)')].map(c => c.dataset.ecgSug)); an.innerHTML = htmlAnaliseEcg(est.ecg); an.querySelectorAll('[data-ecg-sug]').forEach(c => { if (marcados.has(c.dataset.ecgSug)) c.checked = false; });
            const ct = el('ecg-contagem'); if (ct) ct.textContent = String(an.querySelectorAll('[data-ecg-sug]').length);
            document.querySelectorAll('[data-ecg-grupo]').forEach(sp => { const [n, t] = [...document.querySelectorAll('[data-ecg]')].reduce((acc, c) => { if (c.closest('details')?.contains(sp)) { acc[1]++; if (c.value.trim()) acc[0]++; } return acc; }, [0, 0]); sp.textContent = `${n}/${t}`; });
            const mc = el('ecg-morf-cont'); if (mc) mc.textContent = String(document.querySelectorAll('[data-ecg-morf]:checked').length); }
        const cmp = el('us-comparacao');
        if (cmp) cmp.innerHTML = htmlComparacaoDoLaudo(m, { ...u, estado: est });
    };
    document.querySelectorAll('[data-us-texto]').forEach(t => t.addEventListener('input', () => { t.dataset.editado = '1'; }));
    document.querySelectorAll('[data-us-texto-reset]').forEach(b => b.addEventListener('click', () => {
        ler(); const x = u.estado.orgaos[b.dataset.usTextoReset]; if (x) { delete x.texto; delete x.textoEditado; } desenhar();
    }));
    document.querySelectorAll('[data-us-les], [data-us-livre]').forEach(c => c.addEventListener('input', atualizarCalculos));
    document.querySelectorAll('[data-us-lex], [data-us-lex-m]').forEach(c => c.addEventListener('change', atualizarCalculos));
    el('us-paciente')?.addEventListener('input', atualizarCalculos);
    el('us-paciente')?.addEventListener('change', atualizarCalculos);
    document.querySelectorAll('[data-us-les-add]').forEach(b => b.addEventListener('click', () => {
        ler();
        const x = u.estado.orgaos[b.dataset.usLesAdd];
        if (x) { x.lesoes = [...(x.lesoes || []), { local: '', comp: '', larg: '', ap: '', carac: '' }]; redesenhar(); }
    }));
    document.querySelectorAll('[data-us-les-del]').forEach(b => b.addEventListener('click', () => {
        ler();
        const [oid, i] = b.dataset.usLesDel.split(':');
        const x = u.estado.orgaos[oid];
        if (x) { x.lesoes = (x.lesoes || []).filter((_, j) => j !== Number(i)); redesenhar(); }
    }));
    document.querySelectorAll('[data-ecg], [data-ecg-idade], [data-ecg-idadedias]').forEach(c => c.addEventListener('input', atualizarCalculos));
    document.querySelectorAll('[data-ecg-vel], [data-ecg-ganho], [data-ecg-sexo], [data-ecg-delta], [data-ecg-morf]').forEach(c => c.addEventListener('change', atualizarCalculos));
    document.querySelectorAll('[data-ecg-papel]').forEach(c => c.addEventListener('change', () => { ler(); u.estado.ecg = trocarUnidade(u.estado.ecg, c.value === '1'); u.estado = normalizarEstado(m, u.estado); desenhar(); }));
    const lerFc = () => ({ rrMm: document.querySelector('[data-fc="rrmm"]')?.value ?? '', rrMs: document.querySelector('[data-fc="rrms"]')?.value ?? '', n: document.querySelector('[data-fc="n"]')?.value ?? '', tiraMm: document.querySelector('[data-fc="tira"]')?.value ?? '', vel: document.querySelector('[data-ecg-vel]')?.value || '25' });
    const aplicarCampo = (sels, valor) => { for (const sel of sels) { const e = document.querySelector(sel); if (e && e.value !== String(valor)) { e.value = String(valor); e.dispatchEvent(new Event('input', { bubbles: true })); } } };
    const atualizarFc = (ev) => {
        const b = el('ecg-fc-box'); if (!b) return;
        const v = lerFc(); b.innerHTML = htmlResultadoFc(v);
        // o método digitado por último vai sozinho para a frequência cardíaca
        const id = { rrmm: 'rrmm', rrms: 'rrms', n: 'cont', tira: 'cont' }[ev?.target?.dataset?.fc];
        const r = resultadosFrequencia(v); const x = r.find((y) => y.id === id) || (ev?.type === 'input' ? null : r[0]);
        if (x) aplicarCampo(['[data-ecg="fc"]', '[data-us-medida="ritmo:fc"]'], x.bpm);
    };
    document.querySelectorAll('[data-fc]').forEach(c => c.addEventListener('input', atualizarFc));
    document.querySelector('[data-ecg-vel]')?.addEventListener('change', atualizarFc);
    el('ecg-fc-box')?.addEventListener('click', (ev) => { const b = ev.target.closest('[data-fc-usar]'); if (b) aplicarCampo(['[data-ecg="fc"]', '[data-us-medida="ritmo:fc"]'], b.dataset.fcUsar); });
    const lerEixo = () => Object.fromEntries([['qdi', 'qdi'], ['qavf', 'qavf']].map(([k, id]) => [k, document.querySelector(`[data-eixo="${id}"]`)?.value ?? '']));
    document.querySelectorAll('[data-eixo]').forEach(c => c.addEventListener('input', () => {
        const v = lerEixo(); const bx = el('ecg-eixo-box'); if (bx) bx.innerHTML = htmlResultadoEixo(v);
        const q = eixoPorDerivacoes(v.qdi, v.qavf);
        if (q && !q.indeterminado) aplicarCampo(['[data-ecg="eixo_qrs"]', '[data-us-medida="eixo:eixo_qrs"]'], q.graus);   // vale para os critérios e para o laudo
    }));
    el('btn-ecg-aplicar')?.addEventListener('click', () => {
        ler();
        const ids = [...document.querySelectorAll('[data-ecg-sug]:checked')].map(c => c.dataset.ecgSug);
        u.estado = aplicarSugestoes(m, normalizarEstado(m, u.estado), ids);
        desenhar();
        Toast.success('Medidas e achados escolhidos aplicados. Confira cada estrutura e escreva a impressão.');
    });
    document.querySelectorAll('[data-us-medida]').forEach(c => { c.addEventListener('input', atualizarCalculos); c.addEventListener('change', atualizarCalculos); });
    el('us-data')?.addEventListener('input', atualizarCalculos);
    el('us-data')?.addEventListener('change', atualizarCalculos);
    document.querySelectorAll('[data-us-opcao]').forEach(c => c.addEventListener('change', () => {
        // Opções do mesmo grupo se excluem: a última marcada vale.
        const [oid, opid] = c.dataset.usOpcao.split(':');
        const grupo = m.orgaos.find(o => o.id === oid)?.opcoes.find(x => x.id === opid)?.grupo;
        if (c.checked && grupo) {
            m.orgaos.find(o => o.id === oid).opcoes.filter(x => x.grupo === grupo && x.id !== opid)
                .forEach(x => { const o2 = document.querySelector(`[data-us-opcao="${oid}:${x.id}"]`); if (o2) o2.checked = false; });
        }
        redesenhar();
    }));
    el('btn-us-voltar')?.addEventListener('click', () => { app.us = null; desenhar(); });
    el('btn-us-sugerir')?.addEventListener('click', async () => {
        ler();
        const atual = el('us-impressao').value.trim();
        if (atual && !(await perguntar('Substituir a impressão?', 'O texto atual da impressão diagnóstica será trocado pela sugestão.', { confirmar: 'Substituir' }))) return;
        el('us-impressao').value = sugerirImpressao(m, u.estado).join('\n');
        redesenhar();
    });
    el('btn-us-imprimir')?.addEventListener('click', () => { ler(); imprimirLaudo(); });
    el('btn-us-revisar')?.addEventListener('click', () => { ler(); revisarLaudo(); });
    el('btn-us-copiar')?.addEventListener('click', async () => {
        ler();
        const f = await folhaDoLaudo();
        if (!f) return;
        try { await navigator.clipboard.writeText(f.texto); Toast.success('Laudo copiado em texto.'); }
        catch { Toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    });
}

/** Folha do laudo aberto (HTML pronto para a janela de impressão) ou `null` com aviso. */
async function folhaDoLaudo() {
    const u = app.us; const modelo = modeloDe(u);
    const nome = (el('us-paciente')?.value || '').trim();
    if (!nome) { el('us-paciente')?.focus(); Toast.error('Informe o nome do paciente.'); return null; }
    const dataRuim = primeiraDataInvalida(document);
    if (dataRuim) { Toast.error(dataRuim); return null; }
    u.erros = validarLaudo(modelo, u.estado);
    if (u.erros.length) { Toast.error(u.erros[0]); desenhar(); return null; }
    if (!prepararEmitente()) { Toast.error('Preencha seus dados profissionais e cadastre um local de atendimento.'); return null; }
    const c = await acharCadastrado(nome);
    const nomeImpresso = nomeParaImpressao(nome, modoNomeImpressao(app.profissional));
    const dadosPac = { nome: nomeImpresso, idade: c?.birthdate ? idadeParaTexto(c.birthdate) : '' };
    const ident = identificacaoLaudo(modelo, u.estado, dadosPac);
    const html = CertificateView.getPrintHTML({ patientName: nomeImpresso, pacienteExtra: ident.extra, pacienteLinha2: ident.linha2, fluxo: true, text: htmlLaudo(modelo, u.estado, { ...dadosPac, semIdent: true }), title: tituloLaudo(modelo, u.estado), institution: state.config, isHTML: true }, state.config, state.user);
    return { html, c, nome, modelo, texto: textoLaudo(modelo, u.estado, dadosPac) };
}

/** Abre a folha final numa janela sobreposta, com o texto editável; "Imprimir" usa exatamente o que estiver na folha. */
async function revisarLaudo() {
    const f = await folhaDoLaudo();
    if (!f) return;
    document.getElementById('us-revisao')?.remove();
    const caixa = document.createElement('div');
    caixa.id = 'us-revisao';
    caixa.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.75);display:flex;flex-direction:column;padding:10px;gap:8px';
    caixa.innerHTML = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:#fff;font-size:13px">
            <b>Revise a folha e edite o texto direto nela.</b> <span style="opacity:.8">O que estiver aqui é o que será impresso. Alterações feitas aqui valem só para esta impressão (o formulário não muda).</span>
            <span style="flex:1"></span><button class="btn" id="us-rev-cancelar">Cancelar</button><button class="btn prim" id="us-rev-imprimir">🖨 Imprimir esta folha</button></div>
        <iframe id="us-rev-frame" style="flex:1;border:0;background:#fff;border-radius:6px" title="Folha do laudo"></iframe>`;
    document.body.appendChild(caixa);
    const fr = caixa.querySelector('#us-rev-frame');
    fr.addEventListener('load', () => { const d = fr.contentDocument; d.body.contentEditable = 'true'; d.body.style.outline = 'none'; d.body.style.cursor = 'text'; });
    fr.srcdoc = f.html;
    caixa.querySelector('#us-rev-cancelar').addEventListener('click', () => caixa.remove());
    caixa.querySelector('#us-rev-imprimir').addEventListener('click', () => {
        const d = fr.contentDocument;
        d.body.removeAttribute('contenteditable'); d.body.style.cursor = ''; d.body.style.outline = '';
        const html = '<!DOCTYPE html>' + d.documentElement.outerHTML;
        const textoEditado = (d.querySelector('.content-text')?.innerText || '').trim();
        caixa.remove();
        imprimirLaudo({ html, texto: textoEditado });
    });
}

async function imprimirLaudo(editado = null) {
    const f = await folhaDoLaudo();
    if (!f) return;
    if (editado) { f.html = editado.html; f.texto = `${tituloLaudo(f.modelo, app.us.estado).toUpperCase()}\nPaciente: ${f.nome}\n\n${editado.texto}`; }
    PrintUtils.openPrintWindow(f.html, null);
    // Reimpressão de um laudo do histórico, sem nenhuma mudança: só imprime, não grava como exame novo.
    const u = app.us;
    if (!editado && u.origemId && JSON.stringify(semLesoesVazias(normalizarEstado(f.modelo, u.estado))) === u.origemEstado && f.nome === u.origemNome) {
        Toast.success('Reimpressão: nada novo foi gravado no histórico.');
        return;
    }
    const registro = registroLaudo({ modelo: f.modelo, estado: app.us.estado, paciente: { id: f.c ? f.c.id : '', name: f.nome }, local: escolherLocal(app.locais, app.localId) });
    registro.texto = f.texto;
    const id = `us_${registro.emitida_em_ms}_${Math.random().toString(36).slice(2, 8)}`;
    try { await registrarLaudoUs(app.user.uid, registro, id); app.laudos = [{ id, ...registro }, ...app.laudos]; Toast.success('Laudo gravado no histórico.'); }
    catch (e) { console.warn('[Laudos US] histórico não gravado:', e); }
}

/** Pedidos de exames emitidos (laboratório e imagem), 10 por página. */
function htmlHistoricoExames(lista, mostrarPaciente, chave) {
    if (!lista.length) return '<p class="ajuda">Nenhum pedido de exames emitido ainda.</p>';
    const pg = paginar(lista, app.pag[chave]);
    const itens = pg.itens.map(r => `
        <details class="hist">
            <summary><b>${esc(dataHora(r.emitida_em_ms))}</b> · ${r.tipo === 'imagem' ? '🩻 Imagem' : '🧪 Laboratório'}${mostrarPaciente ? ' · ' + esc(r.pacienteNome || 'Sem paciente') : ''} · ${esc(r.quantidade || 0)} exame(s)
                <span>${esc(String(r.resumo || '').slice(0, 140))}${r.localNome ? ' — ' + esc(r.localNome) : ''}</span></summary>
            <pre>${esc(nomesDosExames(r.tipo, r.pedido).map((n, i) => `${i + 1}. ${n}`).join('\n'))}${r.pedido?.justification ? '\nJustificativa: ' + esc(r.pedido.justification) : ''}${extrasDoPedido(r.pedido).map(l => '\n' + esc(l)).join('')}</pre>
            <div class="linhas" style="margin:6px 0 0"><button class="btn" data-copiar-exame="${esc(r.id)}">Copiar texto</button>
                <button class="btn prim" data-reimprimir-exame="${esc(r.id)}" title="Abre este pedido pronto para conferir e imprimir de novo" ${prontoParaReceita() ? '' : 'disabled'}>🖨 Reimprimir</button></div>
        </details>`).join('');
    const nav = pg.paginas > 1 ? `<div class="linhas" data-pager="${chave}">
            <button class="btn" data-pag="${chave}:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
            <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
            <button class="btn" data-pag="${chave}:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button>
        </div>` : '';
    return itens + nav;
}

function htmlExames() {
    const pronto = prontoParaReceita();
    return `<section class="card">
        <h2>Pedido de exames</h2>
        <p class="ajuda">Exames de laboratório (catálogo com código TUSS) ou de imagem e outros métodos diagnósticos (RX, tomografia, ressonância, USG, ECG, EEG, espirometria, teste ergométrico), com o cabeçalho do seu local de atendimento.</p>
        <div class="linhas"><div class="ac-wrap"><input id="ex-paciente" class="busca" autocomplete="off" placeholder="Paciente (digite o nome; aparecem os parecidos)"></div>
            <button class="btn prim" id="btn-novo-exame-lab" ${pronto ? '' : 'disabled'}>🧪 Exames de laboratório</button>
            <button class="btn prim" id="btn-novo-exame-img" ${pronto ? '' : 'disabled'}>🩻 Imagem e outros métodos</button></div>
        ${pronto ? '' : '<div class="aviso">Para emitir, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="aviso">Sem unidade não há QR de verificação nem vínculo com prontuário: o pedido sai para assinatura manuscrita. O nome do paciente é obrigatório (e, nos exames de imagem, a justificativa).</div>
        <h2 style="margin-top:18px">Últimos pedidos</h2>
        ${htmlHistoricoExames(app.exames, true, 'exames')}
    </section>`;
}

/** Aba "Envios": todos os links enviados pelo médico, com situação (ativo, expirado, cancelado, bloqueado), aberturas e revogação. */
function htmlAbaEnvios() {
    const FILTROS = [['todos', 'Todos'], ['ativo', 'Ativos'], ['expirado', 'Expirados'], ['revogado', 'Cancelados'], ['bloqueado', 'Bloqueados']];
    const lista = filtrarEnvios(app.envios, { situacao: app.envFiltro, busca: app.envBusca, status: app.envStatus });
    const pg = paginar(lista, app.pag.envios);
    const linhas = pg.itens.map(e => {
        const st = app.envStatus[e.linkId], sit = situacaoEnvio(e, st);
        const cor = { ativo: '#15803d', expirado: '#64748b', revogado: '#b45309', bloqueado: '#b91c1c' }[sit] || '#64748b';
        const abertura = st ? (st.acessos ? `aberto ${st.acessos}× (último: ${esc(dataHora(st.ultimoAcesso_ms))})` : 'ainda não aberto') : '';
        return `<div class="hist" style="padding:8px 0;font-size:13px"><b>${esc(dataHora(e.enviado_em_ms))}</b> · ${esc(e.pacienteNome || 'Sem paciente')} · ${esc(rotuloTipoEnvio(e.tipo))} · ${esc(rotuloCanal(e.canal))}${e.contato ? ' · ' + esc(e.contato) : ''}
            <br><span style="color:${cor};font-weight:700">${esc(rotuloSituacaoEnvio(sit))}</span>${e.expiraEm_ms ? ` · vale até ${esc(new Date(e.expiraEm_ms).toLocaleDateString('pt-BR'))}` : ''}${abertura ? ' · ' + abertura : ''}
            ${sit === 'ativo' || sit === 'bloqueado' ? `<button class="btn" data-reenviar-envio="${esc(e.id)}" style="padding:2px 8px;margin-left:6px" title="Cria um link novo (com nova senha) a partir do mesmo PDF e envia de novo">🔁 Reenviar</button> <button class="btn" data-revogar-envio-aba="${esc(e.id)}" style="padding:2px 8px">Revogar link</button>` : ''}</div>`;
    }).join('');
    const nav = pg.paginas > 1 ? `<div class="linhas" data-pager="envios">
            <button class="btn" data-pag="envios:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
            <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
            <button class="btn" data-pag="envios:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button>
        </div>` : '';
    return `<section class="card">
        <h2>Envios ao paciente</h2>
        <p class="ajuda">Links de receita, atestado e exames que você enviou. Mostra se o link ainda vale, se o paciente já abriu e permite cancelar. O sistema não sabe se a mensagem foi entregue ou lida, só se o link foi aberto. Nunca guardamos o conteúdo do documento aqui.</p>
        <div class="linhas">${FILTROS.map(([k, n]) => `<button class="btn ${app.envFiltro === k ? 'prim' : ''}" data-env-filtro="${k}">${n}</button>`).join('')}
            <input id="env-busca" class="busca" placeholder="Buscar por paciente (Enter)" value="${esc(app.envBusca)}" style="max-width:260px">
            <button class="btn" id="env-atualizar" ${app.envCarregando ? 'disabled' : ''}>↻ Atualizar</button></div>
        ${app.envCarregando ? '<p class="ajuda">Carregando…</p>' : (lista.length ? linhas + nav : '<p class="ajuda">Nenhum envio encontrado.</p>')}
    </section>`;
}

/** Carrega os envios recentes e a situação dos links no servidor (aberturas, bloqueio). */
async function carregarEnvios() {
    app.envCarregando = true; desenhar();
    try {
        app.envios = await listarEnviosRecentes(app.user.uid, 200);
        const ids = [...new Set(app.envios.filter(e => e.linkId && !e.revogado).map(e => e.linkId))].slice(0, 100);
        const r = ids.length ? await statusLinksDocumento(ids) : { ok: true, status: {} };
        app.envStatus = r.status || {};
        if (!r.ok) Toast.error('Não foi possível ler a situação dos links agora: ' + r.error);
    } catch (e) { console.warn('[Prescrição] envios não carregados:', e); Toast.error('Não foi possível carregar os envios.'); }
    app.envCarregando = false;
    if (app.aba === 'envios') desenhar();
}

/** Revoga o link de um registro de envio (aba Envios ou ficha do paciente). */
async function revogarEnvio(e) {
    if (!e?.linkId || !(await perguntar('Cancelar este link?', 'O paciente não conseguirá mais abrir o documento e o PDF será apagado do servidor.', { confirmar: 'Sim, cancelar link', perigo: true }))) return false;
    const r = await revogarLinkDocumento(e.linkId);
    if (!r.ok) { Toast.error('Não foi possível revogar: ' + r.error); return false; }
    await marcarEnvioRevogado(app.user.uid, e.linkId).catch(() => {});
    [...app.enviosPac, ...app.envios].filter(x => x.linkId === e.linkId).forEach(x => { x.revogado = true; });
    Toast.success('Link cancelado e PDF apagado.');
    return true;
}

/** Reenvia um link ainda válido: abre o diálogo de envio em modo reenvio (o servidor reaproveita o PDF e cria link e senha novos). */
async function reenviarEnvio(e) {
    if (!e?.linkId) return;
    const nome = String(e.pacienteNome || '').trim();
    const cad = app.pacientes.find(p => p.id === e.pacienteId) || (nome ? await acharCadastrado(nome) : null);
    const paciente = { id: cad?.id || e.pacienteId || '', name: nome || cad?.name || '', telefone: cad?.telefone || '', email: cad?.email || '', birthdate: cad?.birthdate || '' };
    let ds = {};
    try { ds = JSON.parse(localStorage.getItem('doctorSettings') || '{}'); } catch { /* sem nome do médico na mensagem */ }
    abrirEnvioDigital({
        tipo: e.tipo, paciente, medico: ds.name || '', reenvioDe: e.linkId,
        onEnviado: async ({ canal, contato, telefone, email, salvarContato, linkId, expiraEm_ms, cancelouAntigo }) => {
            await registrarEnvioDocumento(app.user.uid, registroEnvio({ paciente, tipo: e.tipo, canal, contato, linkId, expiraEm_ms }));
            if (cancelouAntigo) await marcarEnvioRevogado(app.user.uid, e.linkId).catch(() => {});
            if (salvarContato && cad) {
                const dados = normalizarPaciente({ ...cad, telefone: telefone || cad.telefone, email: normalizarEmail(email) || cad.email });
                await salvarPaciente(app.user.uid, dados, cad.id);
                Object.assign(cad, dados);
            }
            if (app.aba === 'envios') await carregarEnvios();
            else if (app.pacienteSel) { app.enviosPac = await listarEnviosDoPaciente(app.user.uid, app.pacienteSel).catch(() => app.enviosPac); desenhar(); }
        },
    });
}

/** Aba "Calculadoras": lista ou a calculadora aberta (apoio à decisão; nada é gravado). */
function htmlAbaCalculadoras() {
    const calc = app.calc.id && calculadoraPorId(app.calc.id);
    return calc ? htmlCalculadora(calc, app.calc, app.cfgClinica, app.revisoes?.[calc.id]) : htmlListaCalculadoras({ busca: app.calc.busca, pagina: app.pag.calc, esp: app.calc.esp, tema: app.calc.tema, agrupar: app.calc.agrupar });
}

/** Liga a aba Calculadoras (a ligação comum fica em ui/calculadorasLiga.js; aqui só a busca de paciente, que exige login). */
function ligarCalculadoras() {
    if (app.aba !== 'calculadoras') return;
    const calc = ligarCalculadorasComuns({ app, el, desenhar, toast: Toast });
    if (!calc) return;
    const campoPac = el('calc-paciente');
    if (campoPac) ligarBuscaPacienteNoCampo({
        input: campoPac,
        buscar: (t) => (app.user ? buscarParaLista(t) : []),
        aoEscolher: (p) => {
            const doPac = valoresDoPaciente(calc, p);
            app.calc.valores = { ...app.calc.valores, ...doPac };
            app.calc.doCadastro = Object.keys(doPac);
            app.calc.paciente = p; app.calc.nomePaciente = p.name;
            desenhar();
        },
        aoSoltar: () => { app.calc.paciente = null; app.calc.nomePaciente = ''; app.calc.doCadastro = []; document.querySelectorAll('.calc-cad').forEach(x => x.remove()); },
        aoCadastrar: cadastrarPacienteRapido,
        vinculadoA: app.calc.nomePaciente || null,
        revelado: () => app.revelar,
        definirRevelado: (v) => { app.revelar = v; },
    });
}


function htmlAbas() {
    return `<nav class="abas">${ABAS.map(([k, n]) => `<button class="aba ${app.aba === k ? 'ativa' : ''}" data-aba="${k}">${n}</button>`).join('')}</nav>`;
}

/**
 * Pacientes NÃO são mais lidos todos de uma vez: `app.pacientes` é só um cache dos que já apareceram
 * (busca, ficha aberta, receita). A busca consulta o índice no servidor (`buscaChaves`) e o resultado cai no cache.
 */
function mesclarNoCache(lista) {
    for (const p of lista) {
        const i = app.pacientes.findIndex(x => x.id === p.id);
        if (i >= 0) app.pacientes[i] = p; else app.pacientes.push(p);
    }
}

/** Candidatos do servidor para um termo + classificação no navegador. */
async function pesquisarPacientes(termo, opcoes = {}) {
    const { pacientes, truncado } = await buscarCandidatosPacientes(app.user.uid, termo);
    mesclarNoCache(pacientes);
    return { achados: buscarPacientes(pacientes, termo, opcoes), truncado };
}

/** Paciente cadastrado com exatamente esse nome (cache primeiro, depois servidor). */
async function acharCadastrado(nome) {
    const local = acharPorNome(app.pacientes, nome);
    if (local || !String(nome || '').trim()) return local;
    try { const { pacientes } = await buscarCandidatosPacientes(app.user.uid, nome); mesclarNoCache(pacientes); } catch (e) { console.warn('[Prescrição] busca de paciente:', e); }
    return acharPorNome(app.pacientes, nome);
}

/** Traz o paciente para o cache (se ainda não estiver) ou atualiza o que está; `null` se foi apagado. */
async function atualizarPacienteCache(id, { forcar = true } = {}) {
    if (!id) return null;
    if (!forcar && app.pacientes.some(p => p.id === id)) return app.pacientes.find(p => p.id === id);
    const p = await carregarPaciente(app.user.uid, id);
    app.pacientes = app.pacientes.filter(x => x.id !== id);
    if (p) app.pacientes.push(p);
    if (app.resultados) app.resultados.pacientes = app.resultados.pacientes.filter(x => x.id !== id).concat(p ? [p] : []);
    return p;
}

/** Pacientes que podem ser a mesma pessoa de `dados` (traz do servidor só os candidatos por nome, CPF e CNS). */
async function pacientesParecidos(dados, ignorarId = '') {
    try {
        for (const t of [dados.name, dados.cpf, dados.cns]) if (String(t || '').trim()) mesclarNoCache((await buscarCandidatosPacientes(app.user.uid, t)).pacientes);
    } catch (e) { console.warn('[Prescrição] conferência de duplicados:', e); }
    return acharDuplicatas(app.pacientes, dados, ignorarId);
}

/** Pergunta se salva mesmo havendo paciente parecido. `true` = pode salvar. */
async function confirmarSeDuplicado(iguais) {
    if (!iguais.length) return true;
    const lista = iguais.slice(0, 3).map(({ p, motivo }) => `• ${p.name}${p.arquivado ? ' (arquivado)' : ''}${p.birthdate ? ', nasc. ' + dataBR(p.birthdate) : ''}${p.nomeMae ? ', mãe ' + p.nomeMae : ''} (${motivo})`).join('\n');
    return perguntar('Já existe paciente parecido', `Pode ser a mesma pessoa:\n${lista}\n\nSalvar mesmo assim, como outro paciente?`, { confirmar: 'Salvar mesmo assim' });
}

/** Painel lateral de cadastro rápido (botão "Cadastrar paciente" do campo de paciente). Devolve o paciente salvo ou null se fechou. */
function cadastrarPacienteRapido(nome) {
    return new Promise((resolve) => {
        abrirPainelPaciente({
            nome: String(nome || '').trim(),
            salvar: async (dados) => {
                Object.assign(dados, atualizarDatasMedidas({}, dados));
                if (!(await confirmarSeDuplicado(await pacientesParecidos(dados)))) return null;
                const id = await salvarPaciente(app.user.uid, dados, null);
                const salvo = await atualizarPacienteCache(id);
                Toast.success('Paciente cadastrado.');
                return salvo ? { ...salvo, weightNote: avisoPesoAntigo(salvo) } : null;
            },
            aoSalvar: (p) => resolve(p),
            aoFechar: () => resolve(null),
        });
    });
}

/** Resultado da busca no formato das sugestões (nome, detalhe escondido/completo, alergia), igual em todos os campos de paciente. */
async function buscarParaLista(termo) {
    return (await pesquisarPacientes(termo)).achados.slice(0, 8).map(p => ({
        paciente: { ...p, weightNote: avisoPesoAntigo(p) },
        detalhe: detalhePaciente(p),
        detalheCompleto: detalhePaciente(p, new Date(), { revelar: true }),
    }));
}

/** Dá ao modal (receita, atestado) a busca de pacientes no campo Nome e o olho de revelar dados. */
function ligarBuscaNoModal(modal) {
    modal.patientSearch = buscarParaLista;
    modal.patientCreate = cadastrarPacienteRapido;
    modal.revealSensitive = app.revelar;
    modal.onRevealChange = (v) => { app.revelar = v; };
}

/** Campo de paciente das abas Atestado e Exames: o mesmo componente da receita (ui/PacienteLookup.js); escolher preenche o nome. */
function ligarBuscaPaciente(idCampo) {
    const input = el(idCampo);
    if (!input) return;
    ligarBuscaPacienteNoCampo({
        input,
        buscar: (t) => (app.user ? buscarParaLista(t) : []),
        aoEscolher: (p) => { input.value = p.name; },
        aoCadastrar: cadastrarPacienteRapido,
        revelado: () => app.revelar,
        definirRevelado: (v) => { app.revelar = v; },
    });
}

const linhaPaciente = (p) => `
        <div class="local" data-abrir-pac="${esc(p.id)}" style="cursor:pointer">
            <div><b>${esc(formatarNomePessoa(p.name))}</b>${p.arquivado ? ' <span class="ajuda">(arquivado)</span>' : ''}
                <span>${esc(detalhePaciente(p, new Date(), { revelar: app.revelar }))}</span>
                ${p.allergies ? `<span style="color:#b91c1c;font-weight:600">⚠ Alergia: ${esc(p.allergies)}</span>` : ''}</div>
        </div>`;

/** Resultado da busca explícita (só existe depois de Enter/Buscar), 10 por página. */
function htmlListaPacientes() {
    if (!app.buscaAplicada) return '<p class="ajuda">Digite ao menos 3 letras do nome (ou 6 números de CPF, CNS, telefone ou nascimento) e aperte Enter ou "Buscar". Dá para buscar também pelo nome da mãe. A busca encontra nomes parecidos.</p>';
    if (!buscaPacienteValida(app.buscaAplicada, MINIMOS_ABA)) return '<p class="ajuda">Busca curta demais: use ao menos 3 letras do nome ou 6 números.</p>';
    if (app.buscando || !app.resultados) return '<p class="ajuda">Buscando…</p>';
    const achados = buscarPacientes(app.resultados.pacientes, app.buscaAplicada, { arquivados: app.verArquivados, ...MINIMOS_ABA });
    if (!achados.length) return '<p class="ajuda">Nenhum paciente encontrado para essa busca.' + (app.verArquivados ? '' : ' Arquivados só aparecem com "Mostrar arquivados".') + '</p>';
    const pg = paginar(achados, app.pag.pacientes);
    const aviso = app.resultados.truncado ? '<div class="aviso">Muitos cadastros parecidos com essa busca. Refine: digite o nome completo, o nome da mãe ou outro dado.</div>' : '';
    const nav = pg.paginas > 1 ? `<div class="linhas" data-pager="pacientes">
            <button class="btn" data-pag="pacientes:${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
            <span style="font-size:12px;color:#475569">página ${pg.pagina}/${pg.paginas}</span>
            <button class="btn" data-pag="pacientes:${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button>
        </div>` : '';
    return aviso + `<div class="linhas" style="margin:0 0 6px;justify-content:space-between"><span class="ajuda" style="margin:0">${pg.total} encontrado${pg.total > 1 ? 's' : ''}${pg.paginas > 1 ? ` · mostrando ${pg.de}–${pg.ate}` : ''}</span>${botaoOlho(app.revelar, 'id="btn-olho-lista"')}</div>` + pg.itens.map(linhaPaciente).join('') + nav;
}

/** Painel "Buscar duplicados": filtros + grupos de cadastros que podem ser a mesma pessoa (só lista e abre; não junta). */
function htmlDuplicados() {
    const d = app.dup;
    const filtros = Object.entries(MOTIVOS_DUPLICATA).map(([k, rotulo]) => `<label class="ajuda" style="margin:0 10px 0 0"><input class="sw" type="checkbox" data-dup-motivo="${k}" ${d.motivos.includes(k) ? 'checked' : ''}> ${esc(rotulo)}</label>`).join('');
    const pgDup = paginar(d.grupos, app.pag.dup);
    const lista = d.grupos.length
        ? pgDup.itens.map((g) => `<div class="local" style="display:block"><div class="ajuda" style="margin:0 0 4px">${esc(g.motivos.join(' · '))}</div>${g.pacientes.map(linhaPaciente).join('')}</div>`).join('') + navPaginas('dup', pgDup)
        : '<p class="ajuda">Nenhum cadastro duplicado com esses filtros.</p>';
    return `<div class="card" style="margin:8px 0">
        <div class="linhas" style="justify-content:space-between;margin:0 0 6px"><b>Possíveis duplicados</b><button class="btn" id="btn-fechar-dup">Fechar</button></div>
        <p class="ajuda">Só aponta: abra cada ficha para conferir e apagar ou arquivar a repetida. Nada é junto automaticamente.</p>
        <div class="linhas" style="flex-wrap:wrap;margin:0 0 4px">${filtros}</div>
        <div class="linhas" style="flex-wrap:wrap;margin:0 0 8px">
            <label class="ajuda" style="margin:0 10px 0 0"><input class="sw" type="checkbox" class="sw" id="dup-arquivados" ${d.arquivados ? 'checked' : ''}> Incluir arquivados</label>
            <label class="ajuda" style="margin:0"><input type="checkbox" id="dup-historico" ${d.soComHistorico ? 'checked' : ''}> Só com receita, atestado ou exame emitido</label>
        </div>
        <p class="ajuda" style="margin:0 0 6px">${d.grupos.length} grupo${d.grupos.length === 1 ? '' : 's'} encontrado${d.grupos.length === 1 ? '' : 's'}.</p>
        ${lista}</div>`;
}

/**
 * Botão "Completar código IBGE": lê todos os pacientes (só sob este pedido), procura o código dos que têm CEP e não têm o código,
 * mostra o resumo e só grava depois do "sim". Consulta só o CEP; cadastro com cidade diferente da do CEP não é alterado.
 */
let ibgeRodando = false;
async function completarIbgeDosPacientes() {
    if (ibgeRodando) return;
    ibgeRodando = true;
    const botao = el('btn-ibge');
    const texto = botao?.textContent;
    try {
        const [{ pacientesSemIbge, buscarIbgeEmLote, comIbge }, { buscarCep }] = await Promise.all([import('./utils/completarIbge.js'), import('./utils/buscaCep.js')]);
        if (botao) botao.disabled = true;
        try { app.pacientes = await listarPacientes(app.user.uid); } catch (e) { console.error(e); Toast.error('Não foi possível ler os pacientes.'); return; }
        const alvo = pacientesSemIbge(app.pacientes);
        const semCep = app.pacientes.filter(p => !(p.enderecoDet?.cep || '').replace(/\D/g, '') && !(p.enderecoDet?.ibge)).length;
        if (!alvo.length) { await avisarErro('Nada a completar', `Nenhum cadastro tem CEP sem o código IBGE.${semCep ? `\n${semCep} cadastro(s) estão sem CEP: preencha o CEP na ficha para o código vir junto.` : ''}`); return; }
        const r = await buscarIbgeEmLote(alvo, { buscar: buscarCep, aoProgresso: (f, t) => { if (botao) botao.textContent = `Consultando CEPs… ${f}/${t}`; } });
        const exemplos = [...r.achados].sort((a, b) => !!b.cidadeAntes - !!a.cidadeAntes).slice(0, 5).map(({ paciente: p, ibge, cidade, cidadeAntes }) => `• ${formatarNomePessoa(p.name)}: ${cidadeAntes ? cidadeAntes + ' → ' : ''}${cidade} (${ibge})`).join('\n');
        const linhas = [
            `${r.achados.length} cadastro(s) com o código encontrado.`,
            r.divergentes.length ? `${r.divergentes.length} com cidade diferente da do CEP: a cidade será trocada pela do CEP (confira se o CEP está certo; aparece "antes → depois" abaixo).` : '',
            r.semResultado.length ? `${r.semResultado.length} com CEP não encontrado: ficam como estão.` : '',
            semCep ? `${semCep} sem CEP: preencha o CEP na ficha.` : '',
            exemplos ? `\nExemplos:\n${exemplos}` : '',
        ].filter(Boolean).join('\n');
        if (!r.achados.length) { await avisarErro('Nenhum código encontrado', linhas); return; }
        if (!await perguntar('Completar código IBGE?', `${linhas}\n\nSó o código do município e a cidade/UF do CEP são gravados. Gravar agora?`, { confirmar: 'Gravar códigos', cancelar: 'Cancelar' })) return;
        let gravados = 0;
        for (const { paciente, ibge, cidade, uf } of r.achados) {
            try { await salvarPaciente(app.user.uid, comIbge(paciente, { ibge, cidade, uf }), paciente.id); gravados++; } catch (e) { console.error(e); }
        }
        app.pacientes = await listarPacientes(app.user.uid).catch(() => app.pacientes);
        Toast[gravados === r.achados.length ? 'success' : 'error'](`${gravados} de ${r.achados.length} cadastro(s) completados com o código IBGE.`);
    } catch (e) { console.error(e); Toast.error('Não foi possível completar o código IBGE.'); }
    finally { ibgeRodando = false; if (botao) { botao.disabled = false; botao.textContent = texto; } }
}

const hojeISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Liga o quadro de medidas da ficha (campo de data, números, registrar e apagar). Chamada ao desenhar e ao atualizar só o quadro. */
function ligarMedidas() { ligarQuadroMedidas(); ligarQuadroClinicos(); }

/** Páginas do quadro: troca só o quadro (sem redesenhar a ficha) e liga de novo só ele. */
function ligarPaginasDoQuadro(caixa, desenharQuadro, religar) {
    caixa.querySelectorAll('[data-pag]').forEach(b => b.addEventListener('click', () => {
        const [chave, n] = b.dataset.pag.split(':');
        app.pag[chave] = Number(n);
        caixa.innerHTML = desenharQuadro(app.pacientes.find(p => p.id === app.pacienteSel)); caixa.querySelector('details').open = true; religar();
    }));
}
function ligarQuadroMedidas() {
    const caixa = el('quadro-medidas');
    if (!caixa) return;
    aprimorarCampoData(el('m-data'));
    el('btn-registrar-medida')?.addEventListener('click', registrarMedidaDaFicha);
    caixa.querySelectorAll('[data-del-medida]').forEach(b => b.addEventListener('click', () => apagarMedidaDaFicha(Number(b.dataset.delMedida))));
    ligarPaginasDoQuadro(caixa, htmlMedidas, ligarQuadroMedidas);
}
function ligarQuadroClinicos() {
    const caixa = el('quadro-clinicos');
    if (!caixa) return;
    aprimorarCampoData(el('d-data'));
    el('btn-registrar-dado')?.addEventListener('click', registrarDadoDaFicha);
    caixa.querySelectorAll('[data-del-dado]').forEach(b => b.addEventListener('click', () => apagarDadoDaFicha(Number(b.dataset.delDado))));
    caixa.querySelectorAll('[data-sit-dado]').forEach(x => x.addEventListener('change', () => mudarSituacaoDaFicha(Number(x.dataset.sitDado), x.value)));
    ligarPaginasDoQuadro(caixa, htmlClinicos, ligarQuadroClinicos);
}

/** Grava a lista de medidas do paciente aberto (peso e altura atuais passam a ser os da medida mais recente) e atualiza só o quadro, sem perder o que está digitado na ficha. */
async function gravarMedidas(medidas) {
    const sel = app.pacientes.find(p => p.id === app.pacienteSel);
    if (!sel) return;
    const dados = normalizarPaciente({ ...sel, medidas, weight: '', height: '', pesoData: '', alturaData: '' });   // atuais derivados do histórico
    await salvarPaciente(app.user.uid, dados, sel.id);
    Object.assign(sel, dados);
    const q = el('quadro-medidas');
    if (q) { q.innerHTML = htmlMedidas(sel); q.querySelector('details').open = true; ligarQuadroMedidas(); }
    if (el('pc-weight')) el('pc-weight').value = sel.weight;
    if (el('pc-height')) el('pc-height').value = sel.height;
}

/** Grava a lista de dados clínicos; o texto de alergias passa a ser o das ativas e latentes. Atualiza só o quadro e o campo "Alergias". */
async function gravarClinicos(lista) {
    const sel = app.pacientes.find(p => p.id === app.pacienteSel);
    if (!sel) return;
    const dados = normalizarPaciente({ ...sel, dadosClinicos: lista, allergies: alergiasEmTexto(lista) });
    await salvarPaciente(app.user.uid, dados, sel.id);
    Object.assign(sel, dados);
    const q = el('quadro-clinicos');
    if (q) { q.innerHTML = htmlClinicos(sel); q.querySelector('details').open = true; ligarQuadroClinicos(); }
    if (el('pc-allergies')) el('pc-allergies').value = sel.allergies;
}
const clinicosAtuais = () => sincronizarDadosClinicos(app.pacientes.find(p => p.id === app.pacienteSel) || {}).dadosClinicos;

async function registrarDadoDaFicha() {
    const dataRuim = primeiraDataInvalida(el('quadro-clinicos'));
    if (dataRuim) return Toast.error(dataRuim);
    const novo = { tipo: el('d-tipo').value, nome: el('d-nome').value, data: el('d-data').value, situacao: el('d-sit').value, obs: el('d-obs').value, fim: el('d-sit').value === 'resolvida' ? hojeISO() : '' };
    if (!normalizarDado(novo)) return Toast.error('Informe o nome.');
    try { await gravarClinicos(registrarDado(clinicosAtuais(), novo)); Toast.success('Registro salvo.'); }
    catch (e) { console.error(e); Toast.error('Não foi possível salvar o registro.'); }
}

async function mudarSituacaoDaFicha(indice, situacao) {
    try { await gravarClinicos(mudarSituacao(clinicosAtuais(), indice, situacao, hojeISO())); Toast.success('Situação atualizada.'); }
    catch (e) { console.error(e); Toast.error('Não foi possível atualizar a situação.'); }
}

async function apagarDadoDaFicha(indice) {
    if (!(await perguntar('Apagar este registro?', 'Ele sai da lista. Para só tirar do alerta de alergia, prefira mudar a situação para "resolvida", que mantém o histórico.', { confirmar: 'Apagar', perigo: true }))) return;
    try { await gravarClinicos(removerDado(clinicosAtuais(), indice)); Toast.success('Registro apagado.'); }
    catch (e) { console.error(e); Toast.error('Não foi possível apagar o registro.'); }
}

async function registrarMedidaDaFicha() {
    const dataRuim = primeiraDataInvalida(el('quadro-medidas'));
    if (dataRuim) return Toast.error(dataRuim);
    const sel = app.pacientes.find(p => p.id === app.pacienteSel);
    const v = (k) => el('m-' + k)?.value || '';
    const nova = { data: v('data'), peso: v('peso'), altura: v('altura'), pc: v('pc'), pa: v('pa'), fc: v('fc'), fr: v('fr'), temp: v('temp'), sat: v('sat'), glicemia: v('glicemia'), obs: v('obs') };
    if (!normalizarMedida(nova)) return Toast.error('Preencha pelo menos uma medida.');
    if (!nova.data) return Toast.error('Informe a data da medida.');
    try { await gravarMedidas(registrarMedida(sel.medidas, nova)); Toast.success('Medida registrada.'); }
    catch (e) { console.error(e); Toast.error('Não foi possível registrar a medida.'); }
}

async function apagarMedidaDaFicha(indice) {
    const sel = app.pacientes.find(p => p.id === app.pacienteSel);
    if (!sel || !(await perguntar('Apagar esta medida?', 'O registro sai do histórico. Se for a mais recente, o peso e a altura atuais voltam para a medida anterior.', { confirmar: 'Apagar', perigo: true }))) return;
    try { await gravarMedidas(removerMedida(sel.medidas, indice)); Toast.success('Medida apagada.'); }
    catch (e) { console.error(e); Toast.error('Não foi possível apagar a medida.'); }
}

async function recalcularDuplicados() {
    const d = app.dup;
    if (d.soComHistorico && !d.idsHist) {
        try { d.idsHist = await idsPacientesComHistorico(app.user.uid); } catch (e) { console.error(e); Toast.error('Não foi possível ler o histórico.'); d.soComHistorico = false; d.idsHist = new Set(); }
    }
    d.grupos = buscarGruposDuplicatas(app.pacientes, { arquivados: d.arquivados, motivos: d.motivos, soComHistorico: d.soComHistorico, idsComHistorico: d.idsHist || new Set() });
    desenhar();
}

/** Lista de medicações de uso contínuo do paciente (alimentada pelo histórico de receitas). */
function htmlUsoContinuo(p) {
    const lista = p.usoContinuo || [];
    const pgUc = paginar(lista.map((item, n) => ({ item, n })), app.pag.uc);
    return `<h2 style="margin-top:18px">Medicações de uso contínuo</h2>
        <p class="ajuda">Para guardar uma, abra uma receita emitida abaixo e use "＋ Uso contínuo". Se o nome já estiver na lista, você escolhe qual posologia continua valendo. Use "Editar" para corrigir nome, posologia ou quantidade.</p>
        ${lista.length ? pgUc.itens.map(({ item: i, n }) => (app.ucEditando === n
            ? `<div class="local" data-uc-form="${n}"><div style="flex:1;display:grid;gap:6px">
                <input id="uc-name" value="${esc(i.name)}" placeholder="Medicação">
                <input id="uc-usage" value="${esc(i.usage)}" placeholder="Posologia (ex.: 1 comprimido de 12 em 12 horas)">
                <input id="uc-total" value="${esc(i.total)}" placeholder="Quantidade (ex.: 60 comprimidos)"></div>
                <div class="linhas"><button class="btn prim" data-salvar-uc="${n}">Salvar</button><button class="btn" data-cancelar-uc>Cancelar</button></div></div>`
            : `<div class="local"><div><b>${esc(i.name)}</b><span>${esc(i.usage)}${i.total ? ' — ' + esc(i.total) : ''}</span></div>
            <div class="linhas"><button class="btn" data-editar-uc="${n}">Editar</button><button class="btn perigo" data-remover-uc="${n}">Remover</button></div></div>`)).join('') + navPaginas('uc', pgUc) : '<p class="ajuda">Nenhuma medicação de uso contínuo guardada.</p>'}
        ${lista.length ? `<div class="linhas"><button class="btn prim" id="btn-receita-uc" ${prontoParaReceita() ? '' : 'disabled'}>Nova receita com o uso contínuo</button></div>` : ''}`;
}

/** Dados clínicos: alergias e comorbidades, cada uma com data e situação (ativa, latente, resolvida). O campo "Alergias" acima é o texto das ativas e latentes. */
function htmlClinicos(sel) {
    const lista = sincronizarDadosClinicos(sel).dadosClinicos.map((d, i) => ({ d, i }));
    const pg = paginar(lista, app.pag.clinicos);
    const cel = (v, extra = '') => `<td style="padding:3px 6px;${extra}">${esc(v || '–')}</td>`;
    const linhas = pg.itens.map(({ d, i }) => `<tr${d.situacao === 'resolvida' ? ' style="color:#64748b"' : ''}>${cel(TIPOS_DADO[d.tipo])}<td style="padding:3px 6px;font-weight:600;${d.tipo === 'alergia' && d.situacao !== 'resolvida' ? 'color:#b91c1c' : ''}">${esc(d.nome)}</td>${cel(d.data ? dataBR(d.data) : '')}<td style="padding:3px 6px"><select data-sit-dado="${i}" aria-label="Situação de ${esc(d.nome)}">${Object.entries(SITUACOES).map(([k, r]) => `<option value="${k}" ${d.situacao === k ? 'selected' : ''}>${r}</option>`).join('')}</select></td>${cel(d.fim ? dataBR(d.fim) : '')}${cel(d.obs)}<td><button class="btn perigo" style="padding:1px 7px" data-del-dado="${i}" title="Apagar este registro">✕</button></td></tr>`).join('');
    return `<details style="margin-top:6px"><summary style="cursor:pointer;font-size:12px;font-weight:700;color:#1d4ed8">Dados clínicos: alergias e comorbidades (${lista.length})</summary>
        <p class="ajuda">Cada item tem data e situação. Alergia <b>ativa</b> ou <b>latente</b> entra no alerta vermelho e no aviso ao prescrever; <b>resolvida</b> sai do alerta, mas fica guardada. Se você tirar um nome do campo "Alergias" e salvar, ele passa para resolvida (nada se perde).</p>
        ${lista.length ? `<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:12px;width:100%"><thead><tr style="text-align:left;color:#475569">${['Tipo', 'Nome', 'Início', 'Situação', 'Resolvida em', 'Obs.', ''].map((t) => `<th style="padding:3px 6px;white-space:nowrap">${t}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table></div>${navPaginas('clinicos', pg)}` : '<p class="ajuda">Nenhum registro.</p>'}
        <div class="grade" style="margin-top:8px">
            <label class="campo">Tipo<select id="d-tipo">${Object.entries(TIPOS_DADO).map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select></label>
            ${campo('d-nome', 'Nome (ex.: dipirona, hipertensão)', '', 'maxlength="120"')}
            <label class="campo">Início ou diagnóstico (opcional)<input type="date" id="d-data"></label>
            <label class="campo">Situação<select id="d-sit">${Object.entries(SITUACOES).map(([k, r]) => `<option value="${k}">${r}</option>`).join('')}</select></label>
            <div class="largo">${campo('d-obs', 'Observação (opcional)', '', 'maxlength="200"')}</div>
        </div>
        <div class="linhas"><button class="btn prim" type="button" id="btn-registrar-dado">Registrar</button></div>
    </details>`;
}

/** Histórico de medidas (sinais vitais e antropometria): tabela paginada e formulário para registrar uma nova medida. Peso e altura atuais = a mais recente. */
function htmlMedidas(sel) {
    const lista = (sel.medidas || []).map((m, i) => ({ m, i }));
    const pg = paginar(lista, app.pag.medidas);
    const cel = (v) => `<td style="padding:3px 6px;white-space:nowrap">${esc(v || '–')}</td>`;
    const linhas = pg.itens.map(({ m, i }) => `<tr>${cel(m.data ? dataBR(m.data) : 'sem data')}${cel(m.peso)}${cel(m.altura)}${cel(imc(m.peso, m.altura))}${cel(m.pc)}${cel(m.pa)}${cel(m.fc)}${cel(m.fr)}${cel(m.temp)}${cel(m.sat)}${cel(m.glicemia)}${cel(m.obs)}<td><button class="btn perigo" style="padding:1px 7px" data-del-medida="${i}" title="Apagar esta medida">✕</button></td></tr>`).join('');
    return `<details style="margin-top:6px" ${lista.length ? '' : ''}><summary style="cursor:pointer;font-size:12px;font-weight:700;color:#1d4ed8">Medidas e sinais vitais (${lista.length} registro${lista.length === 1 ? '' : 's'})</summary>
        <p class="ajuda">O peso e a altura acima são sempre a medida mais recente deste histórico. Registre uma nova medida abaixo; ao mudar o peso ou a altura lá em cima e salvar, o valor também entra aqui.</p>
        ${lista.length ? `<div style="overflow-x:auto"><table style="border-collapse:collapse;font-size:12px;width:100%"><thead><tr style="text-align:left;color:#475569">${['Data', 'Peso kg', 'Alt. cm', 'IMC', 'PC cm', 'PA', 'FC', 'FR', 'T °C', 'Sat %', 'Glic.', 'Obs.', ''].map((t) => `<th style="padding:3px 6px;white-space:nowrap">${t}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table></div>${navPaginas('medidas', pg)}` : '<p class="ajuda">Nenhuma medida registrada.</p>'}
        <div class="grade" style="margin-top:8px">
            <label class="campo">Data<input type="date" id="m-data" value="${hojeISO()}"></label>
            ${campo('m-peso', 'Peso (kg)', '', 'inputmode="decimal" data-num="dec"')}${campo('m-altura', 'Altura (cm)', '', 'inputmode="decimal" data-num="dec"')}${campo('m-pc', 'Perímetro cefálico (cm)', '', 'inputmode="decimal" data-num="dec"')}
            ${campo('m-pa', 'PA (mmHg)', '', 'placeholder="120/80" maxlength="9"')}${campo('m-fc', 'FC (bpm)', '', 'inputmode="numeric" data-num="int"')}${campo('m-fr', 'FR (irpm)', '', 'inputmode="numeric" data-num="int"')}
            ${campo('m-temp', 'Temperatura (°C)', '', 'inputmode="decimal" data-num="dec"')}${campo('m-sat', 'SatO₂ (%)', '', 'inputmode="numeric" data-num="int"')}${campo('m-glicemia', 'Glicemia (mg/dL)', '', 'inputmode="numeric" data-num="int"')}
            <div class="largo">${campo('m-obs', 'Observação (opcional)', '', 'maxlength="200"')}</div>
        </div>
        <div class="linhas"><button class="btn prim" type="button" id="btn-registrar-medida">Registrar medida</button></div>
    </details>`;
}

function htmlPacientes() {
    const sel = app.pacienteSel === 'novo' ? {} : app.pacientes.find(p => p.id === app.pacienteSel);
    const form = sel ? `<section class="card">
        <div class="linhas" style="margin:0 0 8px"><button class="btn" id="btn-fechar-pac">← Voltar à busca</button></div>
        <h2>${app.pacienteSel === 'novo' ? 'Novo paciente' : esc(formatarNomePessoa(sel.name))}</h2>
        ${app.pacienteSel === 'novo' ? '' : `<p class="ajuda">${[idadeTexto(sel.birthdate), dataBR(sel.birthdate) && 'nasc. ' + dataBR(sel.birthdate)].filter(Boolean).map(esc).join(' · ')}</p>`}
        <div class="grade">
            <div class="largo">${campo('pc-name', 'Nome completo *', sel.name)}</div>
            <label class="campo">Nascimento<input id="pc-birth" type="date" value="${esc(sel.birthdate || '')}"></label>
            <label class="campo">Sexo<select id="pc-gender">${['', 'Masculino', 'Feminino', 'Indeterminado'].map(g => `<option value="${g}" ${sel.gender === g ? 'selected' : ''}>${g || 'Selecione'}</option>`).join('')}</select></label>
            <div class="largo">${campo('pc-mae', 'Nome da mãe (ajuda a separar homônimos)', sel.nomeMae)}</div>
            ${campo('pc-cpf', 'CPF', cpfParaExibir(sel.cpf), 'inputmode="numeric" placeholder="000.000.000-00"')}
            ${campo('pc-cns', 'CNS (cartão SUS)', sel.cns, 'inputmode="numeric"')}
            ${campo('pc-passaporte', 'Passaporte (estrangeiro)', sel.passaporte)}
            ${campo('pc-passaporte-pais', 'País do passaporte', sel.passaportePais)}
            ${campo('pc-weight', 'Peso (kg)', sel.weight, 'inputmode="decimal" data-num="dec"')}
            ${campo('pc-height', 'Altura (cm)', sel.height, 'inputmode="decimal" data-num="dec"')}
            <div class="largo">${[sel.pesoData && sel.weight ? `Peso de ${dataBR(sel.pesoData)}` : '', sel.alturaData && sel.height ? `altura de ${dataBR(sel.alturaData)}` : ''].filter(Boolean).length ? `<p class="ajuda">${[sel.pesoData && sel.weight ? `Peso de ${dataBR(sel.pesoData)}` : '', sel.alturaData && sel.height ? `altura de ${dataBR(sel.alturaData)}` : ''].filter(Boolean).join(' · ')}.</p>` : ''}
                ${avisoPesoAntigo(sel) ? `<div class="aviso">⚠ ${esc(avisoPesoAntigo(sel))}</div>` : ''}</div>
            ${app.pacienteSel === 'novo' ? '' : `<div class="largo" id="quadro-medidas">${htmlMedidas(sel)}</div>`}
            <div class="largo">${campo('pc-allergies', 'Alergias (ativas e latentes)', sel.allergies, 'placeholder="Ex.: dipirona, penicilina" style="color:#b91c1c;font-weight:600"')}</div>
            ${app.pacienteSel === 'novo' ? '' : `<div class="largo" id="quadro-clinicos">${htmlClinicos(sel)}</div>`}
            ${htmlCamposContato('pc', sel)}
            <div class="largo" style="margin-top:4px"><b style="font-size:12px">Endereço</b></div>
            ${htmlCamposEndereco('pc', sel.enderecoDet, sel.address)}
            ${campo('pc-email', 'E-mail (para enviar documentos)', sel.email, 'type="email" placeholder="paciente@exemplo.com" autocomplete="off"')}
        </div>
        <div class="linhas">
            <button class="btn prim" id="btn-salvar-pac">Salvar paciente</button>
            ${app.pacienteSel === 'novo' ? '' : `<button class="btn prim" id="btn-receita-pac" ${prontoParaReceita() ? '' : 'disabled'}>Nova receita para este paciente</button><button class="btn" id="btn-resultados-pac">Resultados de exames</button>`}
            ${app.pacienteSel === 'novo' ? '' : '<button class="btn" id="btn-exportar-pac" title="Baixa um arquivo com a ficha e o histórico deste paciente">⬇ Exportar dados</button>'}
            ${app.pacienteSel === 'novo' ? '' : (sel.arquivado
                ? '<button class="btn" id="btn-arquivar-pac" data-arq="0">Reativar</button><button class="btn perigo" id="btn-excluir-pac">Excluir de vez</button>'
                : '<button class="btn" id="btn-arquivar-pac" data-arq="1">Arquivar</button>')}
        </div>
        ${app.pacienteSel === 'novo' ? '' : htmlUsoContinuo(sel)}
        ${app.pacienteSel === 'novo' ? '' : `<h2 style="margin-top:18px">Receitas emitidas</h2>${htmlHistorico(app.historico, false, 'historico')}<h2 style="margin-top:18px">Atestados emitidos</h2>${htmlHistoricoAtestados(app.atestadosPac, false, 'atestadosPac')}<h2 style="margin-top:18px">Pedidos de exames</h2>${htmlHistoricoExames(app.examesPac, false, 'examesPac')}${htmlEnvios(app.enviosPac)}`}
    </section>` : '';
    if (form) return form;   // telas separadas: com a ficha aberta, a busca some
    return `<section class="card">
        <h2>Pacientes</h2>
        <p class="ajuda">Só você vê estes pacientes. Eles não estão ligados a nenhuma unidade. A lista só aparece depois de uma busca.</p>
        <form id="form-busca" class="linhas" style="margin:0 0 8px"><input id="busca-pac" class="busca" placeholder="Nome, nome da mãe, nascimento, CPF, CNS ou telefone" value="${esc(app.busca)}" autocomplete="off"><button class="btn prim" type="submit" id="btn-buscar-pac">Buscar</button><button class="btn" type="button" id="btn-novo-pac">+ Novo paciente</button><button class="btn" type="button" id="btn-duplicados" title="Procura cadastros que podem ser da mesma pessoa">Buscar duplicados</button><button class="btn" type="button" id="btn-ibge" title="Procura o código IBGE do município dos cadastros que têm CEP e ainda não têm o código">Completar código IBGE</button></form>
        ${app.dup ? htmlDuplicados() : ''}
        <label class="ajuda"><input type="checkbox" class="sw" id="ver-arquivados" ${app.verArquivados ? 'checked' : ''}> Mostrar arquivados</label>
        <div id="lista-pac">${htmlListaPacientes()}</div>
    </section>`;
}

const prontoParaReceita = () => validarProfissional(app.profissional).length === 0 && !!escolherLocal(app.locais, app.localId);

function desenhar() {
    pararDitado();   // qualquer redesenho troca a tela: o microfone nunca fica aberto sem a barra na tela
    const corpo = {
        receita: htmlReceita,
        atestado: htmlAtestado,
        exames: htmlExames,
        documentos: htmlAbaDocumentos,
        laudos: htmlAbaLaudosUs,
        resultados: () => htmlAbaResultados({ ...app.res, pag: { col: app.pag.resCol, lin: app.pag.resLin, coletas: app.pag.resColetas, ref: app.pag.resRef, apl: app.pag.resApl, imp: app.pag.resImp, ped: app.pag.resPed }, apelidos: carregarApelidos() }),
        calculadoras: htmlAbaCalculadoras,
        envios: htmlAbaEnvios,
        pacientes: htmlPacientes,
        locais: htmlLocais,
        cadastro: htmlProfissional,
    }[app.aba]();
    el('conteudo').innerHTML = htmlAbas() + corpo;
    app.sujo = false;   // tela nova: nada digitado ainda
    ligar();
    sincronizarUrl();
}

// ── Navegação por endereço (docs/navegacao-url.md) ──
// #receita, #pacientes, #pacientes/<id>, #resultados/<id>… Só ids internos: o nome do paciente nunca vai para o endereço (LGPD).
let rota = null;
function rotaDaTela() {
    if (app.aba === 'pacientes' && app.pacienteSel) return ['pacientes', app.pacienteSel];
    if (app.aba === 'resultados' && app.res.pacienteId) return ['resultados', app.res.pacienteId];
    return [app.aba];
}
function sincronizarUrl() {
    if (!rota || app.aplicandoRota) return;
    rota.ir(rotaDaTela());
}
/** Abre a tela do endereço. Aba desconhecida ou paciente inacessível: cai na aba (ou na inicial). */
async function aplicarRota(partes) {
    partes = [...partes];
    app.aplicandoRota = true;
    try {
        if (partes[0] === 'laudosus') partes = ['laudos', ...partes.slice(1)];   // endereço antigo da aba
        const aba = ABAS.some(([k]) => k === partes[0]) ? partes[0] : 'receita';
        const id = partes[1] || '';
        await abrirAba(aba);
        if (id && aba === 'pacientes') {
            if (id === 'novo') await abrirPaciente('novo');
            else if (await atualizarPacienteCache(id).catch(() => null)) await abrirPaciente(id);
        } else if (id && aba === 'resultados') {
            const p = await atualizarPacienteCache(id).catch(() => null);   // sem acesso ao id: fica na aba, sem paciente
            if (p) await escolherPacienteResultados(p);
        }
    } finally {
        app.aplicandoRota = false;
        rota?.ir(rotaDaTela(), { substituir: true });
    }
}
async function trocarAba(aba) {
    if (!(await rota?.podeSair())) return;
    await abrirAba(aba);
}

async function abrirAba(aba) {
    app.aba = aba;
    app.pag.recentes = 1;
    app.pag.atestados = 1;
    app.pag.exames = 1;
    app.pag.docs = 1;
    app.pag.modelosDoc = 1;
    app.doc = null;
    app.us = null;
    app.edLaudo = null;
    app.pag.laudos = 1;
    app.pag.modelosUs = 1;
    app.edModelo = null;
    app.res = resVazio();
    app.pag.resCol = 1; app.pag.resLin = 1; app.pag.resColetas = 1;
    app.pag.envios = 1;
    app.pag.calc = 1;
    app.calc = estadoCalcInicial();   // cada abertura começa limpa: nenhum paciente ou valor anterior fica
    desenhar();
    try {
        if (aba === 'calculadoras') { app.cfgClinica = await carregarConfigClinica(); app.revisoes = await carregarRevisoes(); if (app.aba === 'calculadoras' && !app.calc.id) desenhar(); }
        if (aba === 'atestado') { app.atestados = await listarAtestadosRecentes(app.user.uid, LIMITE_HISTORICO); if (app.aba === 'atestado') desenhar(); }
        if (aba === 'documentos') { app.docs = await listarDocumentosRecentes(app.user.uid, LIMITE_HISTORICO); app.modelosDoc = await listarModelosDocumento(app.user.uid).catch(() => []); if (app.aba === 'documentos') desenhar(); }
        if (aba === 'laudos') { app.laudos = await listarLaudosUsRecentes(app.user.uid, LIMITE_HISTORICO); app.modelosUs = await listarModelosLaudoUs(app.user.uid).catch(() => []); if (app.aba === 'laudos') desenhar(); }
        if (aba === 'exames') { app.exames = await listarExamesRecentes(app.user.uid, LIMITE_HISTORICO); if (app.aba === 'exames') desenhar(); }
        if (aba === 'envios') { await carregarEnvios(); }
        if (aba === 'receita') { app.recentes = await listarReceitasRecentes(app.user.uid, LIMITE_HISTORICO); if (app.aba === 'receita') desenhar(); }
    } catch (e) { console.warn('[Prescrição] histórico não carregado:', e); }
}

async function abrirPaciente(id) {
    app.pacienteSel = id; app.ucEditando = null;
    app.historico = [];
    app.atestadosPac = [];
    app.examesPac = [];
    app.enviosPac = [];
    app.pag.historico = 1;
    app.pag.atestadosPac = 1;
    app.pag.examesPac = 1;
    desenhar();
    if (id === 'novo') return;
    try {
        app.historico = await listarReceitasDoPaciente(app.user.uid, id);
        app.atestadosPac = await listarAtestadosDoPaciente(app.user.uid, id);
        app.examesPac = await listarExamesDoPaciente(app.user.uid, id);
        app.enviosPac = await listarEnviosDoPaciente(app.user.uid, id).catch(() => []);   // complemento: não impede abrir a ficha
        if (app.pacienteSel === id) desenhar();
    } catch (e) { console.warn('[Prescrição] histórico não carregado:', e); Toast.error('Não foi possível carregar as receitas deste paciente.'); }
}

function lerPaciente() {
    return normalizarPaciente({
        name: el('pc-name').value, birthdate: el('pc-birth').value, gender: el('pc-gender').value, cpf: el('pc-cpf').value,
        cns: el('pc-cns').value, weight: el('pc-weight').value, height: el('pc-height').value, allergies: el('pc-allergies').value,
        ...lerContatoDosCampos(document, 'pc'), enderecoDet: lerEnderecoDosCampos(document, 'pc'), email: el('pc-email').value,
        nomeMae: el('pc-mae').value, passaporte: el('pc-passaporte').value, passaportePais: el('pc-passaporte-pais').value,
        arquivado: app.pacientes.find(x => x.id === app.pacienteSel)?.arquivado === true,
        pesoData: app.pacientes.find(x => x.id === app.pacienteSel)?.pesoData, alturaData: app.pacientes.find(x => x.id === app.pacienteSel)?.alturaData,
        usoContinuo: app.pacientes.find(x => x.id === app.pacienteSel)?.usoContinuo,   // não vem do formulário: preserva
        medidas: app.pacientes.find(x => x.id === app.pacienteSel)?.medidas,           // idem: o histórico não pode ser perdido ao salvar a ficha
        dadosClinicos: app.pacientes.find(x => x.id === app.pacienteSel)?.dadosClinicos,
    });
}

const vinculos = new Map();      // id da receita -> paciente cadastrado a partir dela
const perguntados = new Set();   // receitas em que já se perguntou "cadastrar paciente?"

/** Receita para nome avulso: oferece criar o cadastro só com o nome (o resto se completa na aba Pacientes). Uma vez por receita. */
async function oferecerCadastro(prescricaoId, nome) {
    const limpo = String(nome || '').trim();
    if (!limpo || perguntados.has(prescricaoId) || await acharCadastrado(limpo)) return null;
    perguntados.add(prescricaoId);
    await new Promise(r => setTimeout(r, 700));   // deixa a janela de impressão abrir antes da pergunta
    if (!(await perguntar('Cadastrar paciente?', `Cadastrar "${limpo}" como paciente? Fica só com o nome; você completa os dados depois na aba Pacientes.`, { confirmar: 'Cadastrar' }))) return null;
    const id = await salvarPaciente(app.user.uid, { name: limpo });
    await atualizarPacienteCache(id);
    vinculos.set(prescricaoId, id);
    Toast.success('Paciente cadastrado só com o nome.');
    return id;
}

/** Cada receita impressa ou copiada vira uma linha no histórico; peso, altura e alergias da receita atualizam o paciente. */
async function aoEmitir({ acao, prescricaoId, items, paciente, tipos }) {
    const uid = app.user.uid;
    let cadastrado = app.pacientes.find(p => p.id === (vinculos.get(prescricaoId) || paciente.id));
    if (!cadastrado) {
        const novoId = await oferecerCadastro(prescricaoId, paciente.name);
        cadastrado = app.pacientes.find(p => p.id === novoId);
    }
    const registro = registroReceita({
        paciente: { id: cadastrado ? cadastrado.id : '', name: paciente.name }, items, local: escolherLocal(app.locais, app.localId), tipos, acao,
    });
    await registrarReceita(uid, registro, `${prescricaoId}_${registro.acao}`);
    if (cadastrado) {
        const novo = { ...cadastrado, weight: paciente.weight, height: paciente.height, allergies: paciente.allergies };
        if (['weight', 'height', 'allergies'].some(k => novo[k] !== cadastrado[k])) {
            const dados = normalizarPaciente({ ...novo, ...atualizarDatasMedidas(cadastrado, novo) });
            await salvarPaciente(uid, dados, cadastrado.id);
            Object.assign(cadastrado, dados);
        }
    }
}

async function gravarUsoContinuo(paciente, lista) {
    try {
        const dados = normalizarPaciente({ ...paciente, usoContinuo: lista });
        await salvarPaciente(app.user.uid, dados, paciente.id);
        Object.assign(paciente, dados);
        desenhar();
    } catch (e) { console.error(e); Toast.error('Não foi possível salvar o uso contínuo.'); }
}

/** Guarda uma medicação do histórico como uso contínuo; com nome igual, o médico escolhe qual fica. */
async function guardarUsoContinuo(ref) {
    const [recId, n] = ref.split(':');
    const paciente = app.pacientes.find(x => x.id === app.pacienteSel);
    const item = app.historico.find(r => r.id === recId)?.itens?.[Number(n)];
    if (!paciente || !item) return;
    const r = incluirUsoContinuo(paciente.usoContinuo, item);
    if (!r.conflito) { await gravarUsoContinuo(paciente, r.lista); return Toast.success('Guardado como uso contínuo.'); }
    const iguais = r.conflito.usage === r.novo.usage && r.conflito.total === r.novo.total;
    if (iguais) return Toast.info('Essa medicação já está no uso contínuo, com a mesma posologia.');
    const trocar = await perguntar('Já está no uso contínuo', `"${r.novo.name}" já está no uso contínuo.\n\nNA LISTA: ${r.conflito.usage || '(sem posologia)'}${r.conflito.total ? ' — ' + r.conflito.total : ''}\nNOVA: ${r.novo.usage || '(sem posologia)'}${r.novo.total ? ' — ' + r.novo.total : ''}\n\nQual posologia deve continuar valendo?`, { confirmar: 'Usar a NOVA', cancelar: 'Manter a da lista' });
    await gravarUsoContinuo(paciente, resolverUsoContinuo(paciente.usoContinuo, r.novo, trocar ? 'substituir' : 'manter'));
    Toast.success(trocar ? 'Posologia atualizada para a nova.' : 'Mantida a posologia da lista.');
}


// ----- Aba Resultados (resultados laboratoriais; docs/resultados-laboratoriais-plano.md) -----
const lerTesteReferencias = () => { try { return localStorage.getItem('res_ref_teste') === '1'; } catch { return false; } };
function resVazio() { return { pacienteId: '', nome: '', paciente: {}, coletas: [], form: null, importar: null, linhaSel: '', carregando: false }; }
const hojeISOres = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

async function escolherPacienteResultados(p) {
    app.res = { ...resVazio(), pacienteId: p.id, nome: p.name, paciente: { sexo: p.gender || '', nascimento: p.birthdate || '', incluirAConferir: lerTesteReferencias() }, carregando: true };
    app.pag.resCol = 1; app.pag.resLin = 1; app.pag.resColetas = 1;
    desenhar();
    const id = p.id;
    listarExamesDoPaciente(app.user.uid, id).then((ps) => { if (app.res.pacienteId === id) { app.res.pedidos = ps; desenhar(); } }).catch((e) => console.warn('[Resultados] pedidos não carregados:', e));
    try { const coletas = await listarColetas(app.user.uid, id); if (app.res.pacienteId === id) { app.res.coletas = coletas; app.res.carregando = false; desenhar(); } }
    catch (e) { console.warn('[Resultados] coletas não carregadas:', e); if (app.res.pacienteId === id) { app.res.carregando = false; desenhar(); } Toast.error('Não foi possível carregar os resultados deste paciente.'); }
}

function ligarResultados() {
    const campo = el('res-paciente');
    if (!campo) return;
    const r = app.res;
    ligarBuscaPacienteNoCampo({
        input: campo,
        buscar: (t) => (app.user ? buscarParaLista(t) : []),
        aoEscolher: (p) => { escolherPacienteResultados(p); },
        aoSoltar: () => { if (!app.res.pacienteId) return; app.res = resVazio(); desenhar(); el('res-paciente')?.focus(); },
        aoCadastrar: cadastrarPacienteRapido,
        revelado: () => app.revelar,
        definirRevelado: (v) => { app.revelar = v; },
        vinculadoA: r.pacienteId ? r.nome : null,
    });
    if (el('res-nasc')) {
        aprimorarCampoData(el('res-nasc'), { nascimento: true });
        el('res-nasc').addEventListener('change', async (e) => {
            const valor = e.target.value, id = app.res.pacienteId;
            if (valor && !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return;   // data incompleta ou inválida: o campo já avisa, nada é gravado
            try {
                const p = await carregarPaciente(app.user.uid, id);
                if (!p) { Toast.error('Paciente não encontrado.'); return; }
                const dados = normalizarPaciente({ ...p, birthdate: valor });
                await salvarPaciente(app.user.uid, dados, id);
                if (app.res.pacienteId !== id) return;
                app.res.paciente = { ...app.res.paciente, nascimento: valor };
                const cache = app.pacientes.find(x => x.id === id); if (cache) Object.assign(cache, { birthdate: valor });
                desenhar(); Toast.success(valor ? 'Nascimento salvo no cadastro.' : 'Nascimento removido do cadastro.');
            } catch (err) { console.warn('[Resultados] nascimento não salvo:', err); Toast.error('Não foi possível salvar o nascimento.'); }
        });
    }
    el('res-ref-teste')?.addEventListener('change', (e) => {
        try { localStorage.setItem('res_ref_teste', e.target.checked ? '1' : '0'); } catch { /* sem armazenamento: vale só nesta tela */ }
        app.res.paciente = { ...app.res.paciente, incluirAConferir: e.target.checked };
        desenhar();
    });
    el('btn-res-nova')?.addEventListener('click', () => { app.res.form = formVazio(hojeISOres()); desenhar(); });
    el('btn-res-importar')?.addEventListener('click', () => { app.res.importar = { texto: '', coletas: null, avisos: [], ignorados: [] }; desenhar(); el('imp-texto')?.focus(); });
    el('btn-res-importar-pdf')?.addEventListener('click', () => { app.res.importar = { texto: '', coletas: null, avisos: [], ignorados: [] }; desenhar(); el('imp-pdf')?.click(); });
    ligarImportacaoTexto();
    // imprimir histórico: intervalo de datas + exames escolhidos
    el('btn-res-imprimir')?.addEventListener('click', () => { app.res.imp = app.res.imp ? null : { de: '', ate: '', escolhidos: null, busca: '', referencia: true, refInterna: false }; app.pag.resImp = 1; desenhar(); });
    if (app.res.imp) {
        const imp = app.res.imp, tabelaImp = () => montarTabelaRes(app.res.coletas, { ...(app.res.paciente || {}), incluirAConferir: !!imp.refInterna });
        const chavesTodas = () => tabelaImp().linhas.map((l) => l.chave);
        el('btn-res-imp-fechar')?.addEventListener('click', () => { app.res.imp = null; desenhar(); });
        for (const [id, campo] of [['res-imp-de', 'de'], ['res-imp-ate', 'ate']]) {
            aprimorarCampoData(el(id));
            el(id)?.addEventListener('change', (e) => { imp[campo] = e.target.value; desenhar(); });
        }
        document.querySelectorAll('[data-imp-per]').forEach(b => b.addEventListener('click', () => {
            const dias = Number(b.dataset.impPer);
            imp.ate = ''; imp.de = dias ? new Date(Date.now() - dias * 86400000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : '';
            desenhar();
        }));
        el('res-imp-busca')?.addEventListener('change', (e) => { imp.busca = e.target.value; app.pag.resImp = 1; desenhar(); });
        el('btn-imp-todos')?.addEventListener('click', () => { imp.escolhidos = null; desenhar(); });
        el('btn-imp-nenhum')?.addEventListener('click', () => { imp.escolhidos = new Set(); desenhar(); });
        document.querySelectorAll('[data-imp-exame]').forEach(c => c.addEventListener('change', () => {
            if (!imp.escolhidos) imp.escolhidos = new Set(chavesTodas());
            if (c.checked) imp.escolhidos.add(c.dataset.impExame); else imp.escolhidos.delete(c.dataset.impExame);
            if (imp.escolhidos.size === chavesTodas().length) imp.escolhidos = null;
            desenhar();
        }));
        document.querySelectorAll('[data-imp-grupo]').forEach(b => b.addEventListener('click', () => {
            const doGrupo = examesDoFiltro(tabelaImp(), '').filter((o) => o.grupo === b.dataset.impGrupo).map((o) => o.chave);
            const atual = imp.escolhidos || new Set(chavesTodas());
            const todosMarcados = doGrupo.every((k) => atual.has(k));
            // 1º clique escolhe SÓ o grupo; se o grupo já é o único marcado, volta para "todos"
            const novo = todosMarcados && atual.size === doGrupo.length ? null : new Set(doGrupo);
            imp.escolhidos = novo; app.pag.resImp = 1; desenhar();
        }));
        el('res-imp-ref')?.addEventListener('change', (e) => { imp.referencia = e.target.checked; });
        el('res-imp-interna')?.addEventListener('change', (e) => { imp.refInterna = e.target.checked; desenhar(); });
        el('btn-res-imp-imprimir')?.addEventListener('click', () => {
            const f = filtrarParaImpressao(tabelaImp(), { chaves: imp.escolhidos, de: imp.de, ate: imp.ate });
            if (!f.linhas.length) return Toast.error('Nenhum resultado no filtro escolhido.');
            const html = htmlImpressaoHistorico({ paciente: { nome: app.res.nome, nascimento: app.res.paciente?.nascimento || '', sexo: /^(masculino|feminino)$/i.test(app.res.paciente?.sexo || '') ? app.res.paciente.sexo.toLowerCase() : '' }, tabela: f, referencia: imp.referencia !== false, refInterna: !!imp.refInterna, emitidoEm: new Date().toLocaleDateString('pt-BR'), filtro: resumoDoFiltro(f, { de: imp.de, ate: imp.ate, todosExames: !imp.escolhidos }) });
            const w = window.open('', '_blank', 'width=1100,height=800');
            if (!w) return Toast.error('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.');
            w.document.write(html); w.document.close(); w.onload = () => { w.focus(); w.print(); };
        });
    }
    document.querySelectorAll('[data-res-lancar]').forEach(b => b.addEventListener('click', () => {
        const sit = situacaoDosPedidos(app.res.pedidos || [], app.res.coletas || []).find((x) => x.id === b.dataset.resLancar);
        if (!sit) return;
        const form = formVazio(hojeISOres());
        for (const e of sit.exames.filter((x) => x.estado !== 'resultado')) {
            if (/hemograma/i.test(e.nome)) adicionarPainel(form, 'hemograma');
            else if (e.ids.length) e.ids.forEach((id) => adicionarItem(form, { exameId: id }));
            else adicionarItem(form, { nome: e.nome, tuss: e.tuss });
        }
        app.res.form = form; desenhar();
        Toast.info('Exames pendentes do pedido já estão nos cartões: preencha os resultados e salve.', 6000);
    }));
    document.querySelectorAll('[data-res-grafico]').forEach(b => b.addEventListener('click', () => { app.res.linhaSel = b.dataset.resGrafico; desenhar(); }));
    document.querySelectorAll('[data-res-copiar]').forEach(b => b.addEventListener('click', async () => {
        const c = app.res.coletas.find(x => x.id === b.dataset.resCopiar);
        try { await navigator.clipboard.writeText(textoColeta(c, app.res.paciente)); Toast.success('Resultados copiados em texto.'); }
        catch { Toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    }));
    document.querySelectorAll('[data-res-editar]').forEach(b => b.addEventListener('click', () => {
        const c = app.res.coletas.find(x => x.id === b.dataset.resEditar);
        if (c) { app.res.form = formDeColeta(c); desenhar(); }
    }));
    document.querySelectorAll('[data-res-excluir]').forEach(b => b.addEventListener('click', async () => {
        const c = app.res.coletas.find(x => x.id === b.dataset.resExcluir);
        if (!c || !(await perguntar('Excluir esta coleta?', `Os resultados de ${c.data.split('-').reverse().join('/')} saem do histórico. Não dá para desfazer.`, { confirmar: 'Excluir', perigo: true }))) return;
        try { await excluirColeta(app.user.uid, app.res.pacienteId, c.id); app.res.coletas = app.res.coletas.filter(x => x.id !== c.id); desenhar(); Toast.success('Coleta excluída.'); }
        catch (e) { console.warn('[Resultados] exclusão falhou:', e); Toast.error('Não foi possível excluir a coleta.'); }
    }));
    const f = app.res.form;
    if (!f) return;
    aprimorarCampoData(el('res-data'));
    el('res-data').addEventListener('change', (e) => {
        f.data = e.target.value;
        const t = textoIdadeCompleta(app.res.paciente?.nascimento || '', f.data);
        if (el('res-data-idade')) el('res-data-idade').textContent = t ? `Idade na coleta: ${t}` : '';
    });
    el('res-lab').addEventListener('input', (e) => { f.laboratorio = e.target.value; });
    el('res-ident').addEventListener('input', (e) => { f.identificacao = e.target.value; });
    el('res-obs').addEventListener('input', (e) => { f.observacao = e.target.value; });
    document.querySelectorAll('[data-res-i]').forEach(inp => inp.addEventListener('input', () => {
        const it = f.itens[Number(inp.dataset.resI)], campoF = inp.dataset.resF;
        if (!it) return;
        if (campoF === 'valorTxt' && it.tipo !== 'qual' && it.tipo !== 'texto' && it.tipo !== 'livre') { const limpo = inp.value.replace(/[^0-9.,<>]/g, ''); if (limpo !== inp.value) inp.value = limpo; }
        if (['refMin', 'refMax', 'tempoH'].includes(campoF)) { const limpo = inp.value.replace(/[^0-9.,-]/g, ''); if (limpo !== inp.value) inp.value = limpo; }
        it[campoF] = inp.value;
    }));
    document.querySelectorAll('[data-res-tit],[data-res-pad]').forEach(b => b.addEventListener('click', () => {
        const i = b.dataset.resTit ?? b.dataset.resPad;
        const it = f.itens[Number(i)];
        if (!it) return;
        it.valorTxt = comporResposta(it.valorTxt, b.dataset.resTit !== undefined ? { titulo: b.dataset.v } : { padrao: b.dataset.v });
        desenhar();
        document.querySelector(`[data-res-i="${i}"][data-res-f="valorTxt"]`)?.focus();
    }));
    // Enter no resultado vai para o resultado do exame logo abaixo (o último vai para a busca de exame)
    document.querySelectorAll('[data-res-f="valorTxt"]').forEach(inp => inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
        e.preventDefault();
        const prox = document.querySelector(`[data-res-i="${Number(inp.dataset.resI) + 1}"][data-res-f="valorTxt"]`);
        const alvo = prox || el('res-busca');
        if (alvo) { alvo.focus(); if (alvo.select) alvo.select(); }
    }));
    document.querySelectorAll('[data-res-resp]').forEach(b => b.addEventListener('click', () => {
        const it = f.itens[Number(b.dataset.resResp)];
        if (!it) return;
        it.valorTxt = b.dataset.v;
        const campo = document.querySelector(`[data-res-i="${b.dataset.resResp}"][data-res-f="valorTxt"]`);
        if (campo) campo.value = b.dataset.v;
        b.parentElement.querySelectorAll('[data-res-resp]').forEach(x => x.classList.toggle('prim', x === b));
    }));
let ditadoNaBarra = '';   // o que o ditado colocou na barra desde a última aplicação (para aprender com a correção)
    const aplicarBarra = () => {
        const texto = el('res-barra').value.trim();
        if (!texto) return;
        const r = aplicarTextoNoForm(f, texto);
        if (r.bloqueado) { Toast.info(r.bloqueado, 7000); return; }
        f.barra = { lidos: r.lidos, ignorados: r.ignorados, avisos: r.avisos };
        pararDitado();   // a tela é redesenhada: o microfone fecha (o médico toca em Ditar para continuar)
        // Aprender com a correção (etapa 2): o que o ditado pôs na barra x o que o médico deixou. Só palavras trocadas viram sugestão de apelido.
        const sugestoes = ditadoNaBarra ? sugerirApelidos(ditadoNaBarra, texto, carregarApelidos()) : [];
        if (ditadoNaBarra) contarDitado(sugestoes.length > 0);
        ditadoNaBarra = '';
        desenhar();
        el('res-barra')?.focus();
        if (sugestoes.length) (async () => {
            let salvou = false;
            for (const s of sugestoes) {
                if (await perguntar('Aprender com a sua correção?', `O microfone ouviu "${s.fala}" e você escreveu "${s.escrito}". Salvar como apelido para as próximas vezes? (fica só neste navegador)`, { confirmar: 'Salvar apelido', cancelar: 'Agora não' })) {
                    salvarApelidos([...carregarApelidos().filter((x) => x.fala !== semAcentoVoz(s.fala)), { fala: s.fala, escrito: s.escrito }]); salvou = true;
                }
            }
            if (salvou) { Toast.success('Apelido salvo em "Apelidos do ditado".'); desenhar(); }
        })();
    };
    el('res-barra').addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.shiftKey) return;
        e.preventDefault();
        aplicarBarra();
    });
    el('btn-apl-add')?.addEventListener('click', () => {
        const fala = el('apl-fala').value, escrito = el('apl-escrito').value;
        if (!validarApelidos([{ fala, escrito }]).length) { Toast.info('Preencha os dois campos: como você fala e o que entra na barra.', 5000); return; }
        const depois = salvarApelidos([...carregarApelidos().filter(a => a.fala !== semAcentoVoz(fala)), { fala, escrito }]);
        app.pag.resApl = Math.max(1, Math.ceil(depois.length / 8)); desenhar();
    });
    document.querySelectorAll('[data-apl-del]').forEach(b => b.addEventListener('click', () => { salvarApelidos(carregarApelidos().filter(a => a.fala !== b.dataset.aplDel)); desenhar(); }));
    ligarDitado({ apelidos: carregarApelidos, botao: el('btn-res-ditar'), barra: el('res-barra'), estado: el('res-ditado-estado'), aoAplicar: aplicarBarra, aoTexto: (t) => { ditadoNaBarra = `${ditadoNaBarra} ${t}`.trim(); }, aoLimpar: () => { ditadoNaBarra = ''; }, aoErro: (m) => Toast.error(m, 7000) });
    // Ditar só o valor (etapa 1 do projeto de melhoria do ditado): o cartão marcado recebe o número falado e o foco avança.
    {
        let idxFoco = -1;
        const campoDe = (i) => document.querySelector(`[data-res-i="${i}"][data-res-f="valorTxt"]`);
        const marcar = (i) => {
            idxFoco = i;
            document.querySelectorAll('[data-res-f="valorTxt"]').forEach((x) => { x.style.outline = ''; });
            const c = campoDe(i);
            if (c) { c.style.outline = '3px solid #1f6feb'; c.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); }
        };
        document.querySelectorAll('[data-res-f="valorTxt"]').forEach((inp) => inp.addEventListener('focus', () => { if (idxFoco >= 0) marcar(Number(inp.dataset.resI)); }));
        const estadoV = el('res-valor-estado');
        ligarDitadoValor({
            botao: el('btn-res-ditar-valor'), estado: el('res-valor-estado'), aoErro: (m) => Toast.error(m, 7000),
            aoParar: () => { idxFoco = -1; document.querySelectorAll('[data-res-f="valorTxt"]').forEach((x) => { x.style.outline = ''; }); },
            aoFala: (texto) => {
                if (idxFoco < 0) {
                    const foco = document.activeElement;
                    const doFoco = foco?.dataset?.resF === 'valorTxt' ? Number(foco.dataset.resI) : -1;
                    const primeiroVazio = f.itens.findIndex((it) => itemDitavel(it) && !String(it.valorTxt || '').trim());
                    idxFoco = doFoco >= 0 ? doFoco : (primeiroVazio >= 0 ? primeiroVazio : f.itens.findIndex(itemDitavel));
                }
                const p = passoDitadoValor(f.itens, idxFoco, texto, respostasDoExame);
                if (p.ajuste) {
                    const it = f.itens[p.ajuste.i]; it.valorTxt = p.ajuste.valor;
                    const c = campoDe(p.ajuste.i); if (c) c.value = p.ajuste.valor;
                    document.querySelectorAll(`[data-res-resp]`).forEach((b) => { if (Number(b.dataset.resResp) === p.ajuste.i) b.classList.toggle('prim', b.dataset.v === p.ajuste.valor); });
                }
                marcar(p.idx);
                if (estadoV) estadoV.textContent = p.msg;
                if (p.parar) { pararDitado(); if (estadoV) estadoV.textContent = p.msg; }
            },
        });
    }
    // Calibrar o ditado (etapa 3): 6 frases estratégicas; só texto, nada de áudio. O arquivo exportado alimenta o padrão do sistema.
    {
        const alvo = el('res-calib');
        const est = calibracao;
        let ouvindo = null;
        const ajustes = el('res-ajustes');
        ajustes?.addEventListener('toggle', () => { f.ajustesAberto = ajustes.open; });
        const marcarVisto = () => { try { localStorage.setItem('res_calib_convite', '1'); } catch { /* sem armazenamento */ } };
        el('btn-calib-depois')?.addEventListener('click', () => { marcarVisto(); el('btn-calib-depois').closest('.res-convite')?.remove(); });
        el('btn-calib-convite')?.addEventListener('click', () => { marcarVisto(); f.ajustesAberto = true; if (ajustes) ajustes.open = true; calibracao.passo = 0; calibracao.resultados = []; calibracao.msg = ''; el('btn-calib-convite').closest('.res-convite')?.remove(); pinta(); alvo?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); });
        const pinta = () => {
            if (!alvo) return;
            alvo.innerHTML = htmlCalibracao(est);
            const on = (id, fn) => alvo.querySelector(`#${id}`)?.addEventListener('click', fn);
            on('btn-calib-ini', () => { est.passo = 0; est.resultados = []; est.msg = ''; pinta(); });
            on('btn-calib-pular', () => { est.passo += 1; est.msg = ''; if (est.passo >= FRASES_CALIBRACAO.length) { est.sugestoes = apelidosDasFrases(est.resultados.filter(Boolean)); est.marcados = new Set(est.sugestoes.map((x) => x.fala)); } pinta(); });
            on('btn-calib-reiniciar', () => { est.passo = -1; est.resultados = []; est.sugestoes = []; pinta(); });
            on('btn-calib-baixar', () => {
                marcarVisto();
                const url = URL.createObjectURL(new Blob([exportarCalibracao(est.resultados)], { type: 'application/json' }));
                const a = document.createElement('a'); a.href = url; a.download = 'calibracao-ditado.json'; a.click(); URL.revokeObjectURL(url);
            });
            alvo.querySelectorAll('[data-calib-sug]').forEach((c) => c.addEventListener('change', () => { const x = est.sugestoes[Number(c.dataset.calibSug)]; if (c.checked) est.marcados.add(x.fala); else est.marcados.delete(x.fala); }));
            on('btn-calib-salvar', () => {
                const novos = est.sugestoes.filter((x) => est.marcados.has(x.fala));
                const depois = salvarApelidos([...carregarApelidos().filter((a) => !novos.some((x) => semAcentoVoz(x.fala) === a.fala)), ...novos.map((x) => ({ fala: x.fala, escrito: x.escrito }))]);
                Toast.success(`${novos.length} apelido(s) guardado(s).`); desenhar();
            });
            on('btn-calib-ouvir', async () => {
                est.ouvindo = true; est.msg = ''; pinta();
                try {
                    ouvindo = ouvirUmaFrase(carregarApelidos());
                    const ouvido = await ouvindo.promessa;
                    est.resultados[est.passo] = avaliarFrase(FRASES_CALIBRACAO[est.passo], ouvido, carregarApelidos());
                } catch (e) { est.msg = e?.message || 'Não consegui usar o microfone.'; Toast.error(est.msg, 7000); }
                est.ouvindo = false; ouvindo = null; pinta();
            });
        };
        pinta();
    }
    const sug = el('res-sug');
    const busca = el('res-busca');
    const ligarSug = () => {
        sug.querySelectorAll('[data-res-add]').forEach(b => b.addEventListener('click', () => acrescentar({ exameId: b.dataset.resAdd })));
        sug.querySelectorAll('[data-res-tuss]').forEach(b => b.addEventListener('click', () => acrescentar({ nome: nomeTuss(b.dataset.resTuss), tuss: b.dataset.resTuss })));
        sug.querySelectorAll('[data-res-livre]').forEach(b => b.addEventListener('click', () => acrescentar({ nome: b.dataset.resLivre })));
    };
    function acrescentar(o) {
        if (!adicionarItem(f, o)) Toast.info('Esse exame já está na coleta. Use ⧉ para repetir em outro horário.');
        desenhar();
        const ult = [...document.querySelectorAll('[data-res-f="valorTxt"]')].pop();
        (o.exameId && f.itens.length ? document.querySelector(`[data-res-i="${f.itens.findIndex(i => i.exameId === o.exameId)}"][data-res-f="valorTxt"]`) : ult)?.focus();
    }
    busca.addEventListener('input', () => { sug.innerHTML = htmlSugestoes(busca.value); ligarSug(); });
    busca.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const t = busca.value.trim();
        if (!t) return;
        const [primeiro] = buscarExamesResultado(t, 1);
        const [tuss] = primeiro ? [] : buscarTussLab(t, 1);
        acrescentar(primeiro ? { exameId: primeiro.id } : (tuss ? { nome: tuss.nome, tuss: tuss.codigo } : { nome: t }));
    });
    document.querySelectorAll('[data-res-painel]').forEach(b => b.addEventListener('click', () => {
        const n = adicionarPainel(f, b.dataset.resPainel);
        if (!n) Toast.info('Todos os exames deste painel já estão na coleta.');
        desenhar();
    }));
    document.querySelectorAll('[data-res-rem]').forEach(b => b.addEventListener('click', () => { removerItem(f, Number(b.dataset.resRem)); desenhar(); }));
    document.querySelectorAll('[data-res-dup]').forEach(b => b.addEventListener('click', () => {
        const i = Number(b.dataset.resDup), o = f.itens[i];
        if (!o) return;
        adicionarItem(f, o.exameId ? { exameId: o.exameId } : { nome: o.nome }, true);
        const novo = f.itens.pop(); novo.unidade = o.unidade; f.itens.splice(i + 1, 0, novo);
        desenhar();
    }));
    const fechar = async () => {
        if (f.itens.some(i => i.valorTxt) && !(await perguntar('Descartar esta coleta?', 'Os resultados digitados e ainda não salvos serão perdidos.', { confirmar: 'Descartar', perigo: true }))) return;
        app.res.form = null; desenhar();
    };
    el('btn-res-voltar').addEventListener('click', fechar);
    el('btn-res-cancelar').addEventListener('click', fechar);
    el('btn-res-salvar').addEventListener('click', async () => {
        const invalida = primeiraDataInvalida(); if (invalida) return Toast.error(invalida);
        const coleta = coletaDoForm(f);
        const erros = validarColeta(coleta, hojeISOres());
        if (erros.length) return Toast.error(erros[0]);
        try {
            await salvarColeta(app.user.uid, app.res.pacienteId, coleta, f.id);
            app.res.coletas = await listarColetas(app.user.uid, app.res.pacienteId);
            app.res.form = null; app.pag.resCol = 1; desenhar();
            Toast.success('Coleta salva.');
        } catch (e) { console.warn('[Resultados] coleta não gravada:', e); Toast.error('Não foi possível salvar a coleta.'); }
    });
}


/** Importar texto: ler → prévia editável → importar (uma coleta por data). Nada é gravado antes de confirmar. */
function ligarImportacaoTexto() {
    const imp = app.res.importar;
    if (!imp) return;
    el('imp-texto')?.addEventListener('input', (e) => { imp.texto = e.target.value; });
    el('btn-imp-voltar')?.addEventListener('click', () => { app.res.importar = null; liberarOcr(); desenhar(); });
    el('btn-imp-cancelar')?.addEventListener('click', () => { app.res.importar = null; liberarOcr(); desenhar(); });
    el('imp-lab')?.addEventListener('input', (e) => { imp.laboratorio = e.target.value; });
    const lerImportacao = (avisoInicial = []) => {
        const r = lerTextoResultados(imp.texto);
        imp.coletas = r.coletas.map(c => ({ data: c.data, observacao: c.observacao, incluir: true, itens: c.itens.map(i => ({ ...itemDeLeitura(i), incluir: true })) }));
        imp.avisos = [...avisoInicial, ...r.avisos]; imp.ignorados = r.ignorados;
        desenhar();
    };
    el('btn-imp-ler')?.addEventListener('click', () => { imp.texto = el('imp-texto').value; imp.conferencia = null; imp.laboratorio = ''; imp.labOrigem = ''; imp.paginas = []; lerImportacao(); });
    el('btn-imp-pdf')?.addEventListener('click', () => el('imp-pdf')?.click());
    el('imp-pdf')?.addEventListener('change', async (e) => {
        const arq = e.target.files?.[0];
        if (!arq) return;
        if (!/\.pdf$/i.test(arq.name) && arq.type !== 'application/pdf') { Toast.error('Escolha um arquivo PDF.'); return; }
        if (arq.size > 15 * 1024 * 1024) { Toast.error('PDF grande demais (máximo 15 MB).'); return; }
        Toast.info('Lendo o PDF…', 3000);
        try {
            const bruto = await pdfParaTexto(await arq.arrayBuffer(), null, { paginaParaTexto: textoDaPaginaComEspacos });
            imp.paginas = [];
            aplicarLaudoBruto(bruto, `do PDF "${arq.name}"`, 'PDF');
        } catch (err) {
            console.warn('[Resultados] PDF não lido:', err);
            Toast.error(/sem texto/i.test(err?.message || '') ? 'Este PDF parece escaneado (imagem): use "📷 Importar imagem" para ler como foto, ou digite/cole o texto.' : 'Não foi possível ler este PDF.', 8000);
        }
    });
    // texto bruto (PDF ou OCR de imagens) → conferência do paciente, laboratório, avisos e prévia
    function aplicarLaudoBruto(bruto, rotulo, tipo, avisosExtra = []) {
        const { texto, data, paciente: nomePdf, laboratorio } = prepararTextoLaudo(bruto, { sexo: app.res.paciente?.sexo || '' });
        const avisos = [`Texto lido ${rotulo}. Confira cada valor na prévia: ${tipo === 'imagem' ? 'a leitura de imagem (OCR) erra mais que a de PDF, ' : ''}o arquivo não é enviado e não há IA.`, ...avisosExtra];
        if (texto.length > 30000) avisos.push('O texto é longo: só os primeiros 30.000 caracteres foram lidos.');
        // conferência do paciente: sempre mostrada na prévia (confere / diferente / não achei)
        imp.conferencia = { nomePdf: nomePdf || '', nomeTela: app.res.nome || '', ok: mesmoPaciente(nomePdf, app.res.nome), origem: tipo };
        // laboratório: texto do laudo, ou sugestão pelo site/e-mail (editável na prévia)
        imp.laboratorio = laboratorio?.nome || ''; imp.labOrigem = laboratorio?.origem || '';
        if (!imp.laboratorio) avisos.push(`Não achei o nome do laboratório no ${tipo} (costuma ser só a logo): digite no campo "Laboratório" da prévia.`);
        else if (imp.labOrigem !== 'texto') avisos.push(`O nome do laboratório não está escrito no ${tipo}; sugeri "${imp.laboratorio}" pelo ${imp.labOrigem === 'site' ? 'site' : 'e-mail'} do laudo. Confira e corrija no campo "Laboratório".`);
        if (!data) avisos.push('Não achei "Data da coleta": informe a data de cada coleta abaixo.');
        imp.texto = texto.slice(0, 30000);
        lerImportacao(avisos);
    }
    // várias imagens (páginas do laudo): OCR no navegador, uma por vez; as páginas se acumulam e se juntam num só texto
    const textoDasPaginas = () => imp.paginas.map(pg => pg.texto).join('\n\f\n');
    const avisosDasPaginas = () => imp.paginas.filter(pg => pg.conf < 70).map(pg => `A página "${pg.nome}" saiu com confiança baixa (${pg.conf}%): refaça a foto (reta, sem sombra, mais perto) ou confira cada valor.`);
    el('btn-imp-img')?.addEventListener('click', () => el('imp-img')?.click());
    el('imp-img')?.addEventListener('change', async (e) => {
        const arqs = [...(e.target.files || [])];
        e.target.value = '';
        if (!arqs.length) return;
        imp.paginas = imp.paginas || [];
        if (arqs.some(a => !/^image\//.test(a.type))) { Toast.error('Escolha só imagens (JPG, PNG, WEBP...).'); return; }
        if (arqs.some(a => a.size > 25 * 1024 * 1024)) { Toast.error('Imagem grande demais (máximo 25 MB cada).'); return; }
        if (imp.paginas.length + arqs.length > 30) { Toast.error('No máximo 30 páginas por importação.'); return; }
        const estado = el('imp-ocr-estado');
        const dizer = (t) => { const x = el('imp-ocr-estado'); if (x) x.textContent = t; };
        document.querySelectorAll('#btn-imp-img, #btn-imp-pdf, #btn-imp-ler').forEach(b => { b.disabled = true; });
        try {
            for (let i = 0; i < arqs.length; i++) {
                dizer(`Lendo a imagem ${i + 1} de ${arqs.length} (${arqs[i].name})… a primeira vez demora mais (carrega o leitor).`);
                const r = await lerImagem(arqs[i], (pr) => dizer(`Lendo a imagem ${i + 1} de ${arqs.length}: ${Math.round(pr * 100)}%`));
                imp.paginas.push({ nome: arqs[i].name, texto: r.texto, conf: r.confianca });
            }
            const bruto = textoDasPaginas();
            if (bruto.replace(/\s+/g, '').length < 20) { Toast.error('Não consegui ler texto nessa(s) imagem(ns). Tente uma foto reta, com boa luz e legível.', 8000); dizer(''); document.querySelectorAll('#btn-imp-img, #btn-imp-pdf, #btn-imp-ler').forEach(b => { b.disabled = false; }); return; }
            aplicarLaudoBruto(bruto, `de ${imp.paginas.length} imagem(ns)`, 'imagem', avisosDasPaginas());
        } catch (err) {
            console.warn('[Resultados] imagem não lida:', err);
            Toast.error('Não foi possível ler a imagem. Tente outra foto ou digite o texto.', 8000);
            if (estado) estado.textContent = '';
            document.querySelectorAll('#btn-imp-img, #btn-imp-pdf, #btn-imp-ler').forEach(b => { b.disabled = false; });
        }
    });
    document.querySelectorAll('[data-imp-pag-rem]').forEach(b => b.addEventListener('click', () => {
        imp.paginas.splice(Number(b.dataset.impPagRem), 1);
        if (!imp.paginas.length) { imp.coletas = null; imp.conferencia = null; imp.texto = ''; desenhar(); return; }
        aplicarLaudoBruto(textoDasPaginas(), `de ${imp.paginas.length} imagem(ns)`, 'imagem', avisosDasPaginas());
    }));
    (imp.coletas || []).forEach((_, ci) => aprimorarCampoData(el(`imp-data-${ci}`)));
    document.querySelectorAll('[data-imp-c]').forEach(inp => {
        const ci = Number(inp.dataset.impC), ii = inp.dataset.impI, campoF = inp.dataset.impF;
        const alvo = () => (ii === undefined ? imp.coletas[ci] : imp.coletas[ci].itens[Number(ii)]);
        if (campoF === 'incluir') inp.addEventListener('change', () => { alvo().incluir = inp.checked; desenhar(); });
        else if (campoF === 'data') inp.addEventListener('change', () => { alvo().data = inp.value; desenhar(); });
        else inp.addEventListener('input', () => { alvo()[campoF] = inp.value; if (campoF === 'unidade') alvo().assumida = false; });
    });
    el('btn-imp-confirmar')?.addEventListener('click', async () => {
        const invalida = primeiraDataInvalida(); if (invalida) return Toast.error(invalida);
        if (imp.conferencia?.ok === false && !(await perguntar('Nome diferente do paciente', `O nome no PDF (${imp.conferencia.nomePdf}) não parece ser o do paciente escolhido (${imp.conferencia.nomeTela}). Importar mesmo assim?`, { confirmar: 'Importar mesmo assim', perigo: true }))) return;
        const hoje = hojeISOres();
        const prontas = [];
        for (const c of imp.coletas.filter(x => x.incluir)) {
            const coleta = coletaDoForm({ data: c.data, laboratorio: (imp.laboratorio || '').trim().slice(0, 80), observacao: c.observacao, origem: 'texto', itens: c.itens.filter(i => i.incluir) });
            const erros = validarColeta(coleta, hoje);
            if (erros.length) return Toast.error(`${c.data ? c.data.split('-').reverse().join('/') : 'Coleta sem data'}: ${erros[0]}`);
            prontas.push(coleta);
        }
        if (!prontas.length) return;
        try {
            for (const coleta of prontas) await salvarColeta(app.user.uid, app.res.pacienteId, coleta, '');
            app.res.coletas = await listarColetas(app.user.uid, app.res.pacienteId);
            app.res.importar = null; app.pag.resCol = 1; desenhar();
            Toast.success(`${prontas.length} coleta(s) importada(s).`);
        } catch (e) { console.warn('[Resultados] importação falhou:', e); Toast.error('Não foi possível importar. Nada ou só parte foi gravado: confira a lista de coletas.'); }
    });
}

function ligar() {
    ligarCamposNumericos();
    ligarCalculadoras();
    document.querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => trocarAba(b.dataset.aba)));
    [...document.querySelectorAll('[data-pag]')].filter(b => !b.closest('#quadro-medidas, #quadro-clinicos')).forEach(b => b.addEventListener('click', () => {
        const [chave, n] = b.dataset.pag.split(':');
        app.pag[chave] = Number(n);
        desenhar();
    }));
    document.querySelectorAll('[data-copiar-hist]').forEach(b => b.addEventListener('click', async () => {
        const r = [...app.recentes, ...app.historico].find(x => x.id === b.dataset.copiarHist);
        try { await navigator.clipboard.writeText(r?.texto || ''); Toast.success('Receita copiada em texto.'); }
        catch { Toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    }));
    document.querySelectorAll('[data-revogar-envio]').forEach(b => b.addEventListener('click', async () => {
        if (await revogarEnvio(app.enviosPac.find(x => x.id === b.dataset.revogarEnvio))) desenhar();
    }));
    document.querySelectorAll('[data-reenviar-envio]').forEach(b => b.addEventListener('click', () => reenviarEnvio([...app.envios, ...app.enviosPac].find(x => x.id === b.dataset.reenviarEnvio))));
    document.querySelectorAll('[data-revogar-envio-aba]').forEach(b => b.addEventListener('click', async () => {
        if (await revogarEnvio(app.envios.find(x => x.id === b.dataset.revogarEnvioAba))) desenhar();
    }));
    document.querySelectorAll('[data-env-filtro]').forEach(b => b.addEventListener('click', () => { app.envFiltro = b.dataset.envFiltro; app.pag.envios = 1; desenhar(); }));
    el('env-atualizar')?.addEventListener('click', carregarEnvios);
    el('env-busca')?.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { app.envBusca = ev.target.value; app.pag.envios = 1; desenhar(); } });
    document.querySelectorAll('[data-reimprimir]').forEach(b => b.addEventListener('click', () => {
        const r = [...app.recentes, ...app.historico].find(x => x.id === b.dataset.reimprimir);
        if (r) reimprimirReceita(r);
    }));
    document.querySelectorAll('[data-copiar-atest]').forEach(b => b.addEventListener('click', async () => {
        const r = [...app.atestados, ...app.atestadosPac].find(x => x.id === b.dataset.copiarAtest);
        try { await navigator.clipboard.writeText(textoSimples(r?.texto)); Toast.success('Atestado copiado em texto.'); }
        catch { Toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    }));
    document.querySelectorAll('[data-reimprimir-atest]').forEach(b => b.addEventListener('click', () => {
        const r = [...app.atestados, ...app.atestadosPac].find(x => x.id === b.dataset.reimprimirAtest);
        if (r) reimprimirAtestado(r);
    }));
    document.querySelectorAll('[data-copiar-exame]').forEach(b => b.addEventListener('click', async () => {
        const r = [...app.exames, ...app.examesPac].find(x => x.id === b.dataset.copiarExame);
        const linhas = nomesDosExames(r?.tipo, r?.pedido).map((n, i) => `${i + 1}. ${n}`);
        if (r?.pedido?.justification) linhas.push(`Justificativa: ${r.pedido.justification}`);
        linhas.push(...extrasDoPedido(r?.pedido));
        try { await navigator.clipboard.writeText(linhas.join('\n')); Toast.success('Pedido copiado em texto.'); }
        catch { Toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    }));
    document.querySelectorAll('[data-reimprimir-exame]').forEach(b => b.addEventListener('click', async () => {
        const r = [...app.exames, ...app.examesPac].find(x => x.id === b.dataset.reimprimirExame);
        if (r) novoExame({ tipo: r.tipo, cadastrado: await atualizarPacienteCache(r.pacienteId, { forcar: false }).catch(() => null), nome: r.pacienteNome || '', pedido: r.pedido });
    }));
    ['lab', 'img'].forEach(t => el('btn-novo-exame-' + t)?.addEventListener('click', async () => {
        const nome = el('ex-paciente').value.trim();
        novoExame({ tipo: t === 'img' ? 'imagem' : 'lab', cadastrado: await acharCadastrado(nome), nome });
    }));
    ligarBuscaAlergia(el('pc-allergies'));
    aprimorarCampoData(el('pc-birth'), { nascimento: true, mostrarIdade: true });
    ligarBuscaPaciente('ex-paciente');
    ligarBuscaPaciente('at-paciente');
    // Meus modelos de documento
    ligarModelosDocumento();
    ligarResultados();
    ligarLaudosUs();
    // Documentos personalizados
    document.querySelectorAll('[data-doc-novo]').forEach(b => b.addEventListener('click', () => {
        app.doc = { tipoId: b.dataset.docNovo, valores: valoresPadrao(b.dataset.docNovo), nome: '' };
        desenhar();
    }));
    if (app.doc) {
        if (app.doc.modelo) document.querySelectorAll('input[type=date][data-doc-campo]').forEach(i => aprimorarCampoData(i));
        ligarBuscaPaciente('doc-paciente');
        const lerCampos = () => {
            const v = { ...app.doc.valores };
            document.querySelectorAll('[data-doc-campo]').forEach(c => { v[c.dataset.docCampo] = c.type === 'checkbox' ? c.checked : c.value; });
            const multi = {};
            document.querySelectorAll('[data-doc-multi]').forEach(c => { (multi[c.dataset.docMulti] ||= []); if (c.checked) multi[c.dataset.docMulti].push(c.value); });
            app.doc.valores = { ...v, ...multi };
        };
        document.querySelectorAll('[data-doc-campo],[data-doc-multi]').forEach(c => c.addEventListener('change', () => {
            const mudouModelo = c.dataset.docCampo === 'modelo';
            lerCampos();
            if (mudouModelo) { app.doc.nome = el('doc-paciente').value; desenhar(); }   // os campos do outro modelo aparecem
        }));
        el('btn-doc-voltar')?.addEventListener('click', () => { app.doc = null; desenhar(); });
        el('btn-doc-imprimir')?.addEventListener('click', () => { lerCampos(); imprimirDocumento(); });
        el('btn-doc-copiar')?.addEventListener('click', async () => {
            lerCampos();
            const f = await folhaDoDocumento();
            if (!f) return;
            try { await navigator.clipboard.writeText(f.texto); Toast.success('Documento copiado em texto.'); }
            catch { Toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
        });
    }
    document.querySelectorAll('[data-copiar-doc]').forEach(b => b.addEventListener('click', async () => {
        const r = app.docs.find(x => x.id === b.dataset.copiarDoc);
        try { await navigator.clipboard.writeText(r?.texto || ''); Toast.success('Documento copiado em texto.'); }
        catch { Toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    }));
    document.querySelectorAll('[data-reimprimir-doc]').forEach(b => b.addEventListener('click', () => {
        const r = app.docs.find(x => x.id === b.dataset.reimprimirDoc);
        if (r?.modelo) { app.doc = { modelo: normalizarModelo(r.modelo), valores: normalizarValoresModelo(r.modelo, r.valores), nome: r.pacienteNome || '' }; desenhar(); }
        else if (r && acharTipo(r.tipoId)) { app.doc = { tipoId: r.tipoId, valores: normalizarValores(r.tipoId, r.valores), nome: r.pacienteNome || '' }; desenhar(); }
    }));
    el('btn-novo-atestado')?.addEventListener('click', async () => {
        const nome = el('at-paciente').value.trim();
        novoAtestado({ cadastrado: await acharCadastrado(nome), nome });
    });
    // Pacientes
    el('busca-pac')?.addEventListener('input', (ev) => { app.busca = ev.target.value; });
    el('form-busca')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        app.busca = el('busca-pac').value;
        app.buscaAplicada = app.busca.trim();
        app.pag.pacientes = 1;
        app.resultados = null;
        const termo = app.buscaAplicada;
        if (buscaPacienteValida(termo, MINIMOS_ABA)) {
            app.buscando = true;
            desenhar();
            try {
                const r = await buscarCandidatosPacientes(app.user.uid, termo);
                mesclarNoCache(r.pacientes);
                if (app.buscaAplicada === termo) app.resultados = r;
            } catch (e) { console.error(e); Toast.error('Não foi possível buscar os pacientes.'); app.resultados = { pacientes: [], truncado: false }; }
            app.buscando = false;
        }
        desenhar();
        el('busca-pac')?.focus();
    });
    ligarListaPacientes();
    el('btn-duplicados')?.addEventListener('click', async () => { app.dup = { motivos: Object.keys(MOTIVOS_DUPLICATA), arquivados: false, soComHistorico: false, idsHist: null, grupos: [] };
        try { app.pacientes = await listarPacientes(app.user.uid); } catch (e) { console.error(e); Toast.error('Não foi possível ler os pacientes.'); app.dup = null; return desenhar(); }   // leitura inteira, só sob pedido explícito
        recalcularDuplicados();
    });
    el('btn-fechar-dup')?.addEventListener('click', () => { app.dup = null; desenhar(); });
    el('btn-ibge')?.addEventListener('click', completarIbgeDosPacientes);
    document.querySelectorAll('[data-dup-motivo]').forEach(c => c.addEventListener('change', () => {
        app.dup.motivos = [...document.querySelectorAll('[data-dup-motivo]')].filter(x => x.checked).map(x => x.dataset.dupMotivo);
        if (!app.dup.motivos.length) app.dup.motivos = Object.keys(MOTIVOS_DUPLICATA);
        recalcularDuplicados();
    }));
    el('dup-arquivados')?.addEventListener('change', (ev) => { app.dup.arquivados = ev.target.checked; recalcularDuplicados(); });
    el('dup-historico')?.addEventListener('change', (ev) => { app.dup.soComHistorico = ev.target.checked; recalcularDuplicados(); });
    el('btn-novo-pac')?.addEventListener('click', () => abrirPaciente('novo'));
    el('btn-fechar-pac')?.addEventListener('click', async () => { if (!(await rota?.podeSair())) return; app.pacienteSel = null; desenhar(); });
    ligarMedidas();
    el('btn-salvar-pac')?.addEventListener('click', async () => {
        const dataRuim = primeiraDataInvalida(el('conteudo'));
        if (dataRuim) return Toast.error(dataRuim);
        const dados = lerPaciente();
        Object.assign(dados, atualizarDatasMedidas(app.pacientes.find(x => x.id === app.pacienteSel) || {}, dados));
        const problemas = validarPaciente(dados);
        if (problemas.length) return Toast.error(problemas[0]);
        if (!(await confirmarSeDuplicado(await pacientesParecidos(dados, app.pacienteSel === 'novo' ? '' : app.pacienteSel)))) return;
        try {
            const novo = app.pacienteSel === 'novo';
            const id = await salvarPaciente(app.user.uid, dados, novo ? null : app.pacienteSel);
            await atualizarPacienteCache(id);
            Toast.success('Paciente salvo.');
            await abrirPaciente(id);
        } catch (e) { console.error(e); Toast.error('Não foi possível salvar o paciente.'); }
    });
    el('btn-olho-lista')?.addEventListener('click', () => { app.revelar = !app.revelar; desenhar(); });
    el('ver-arquivados')?.addEventListener('change', (ev) => { app.verArquivados = ev.target.checked; app.pag.pacientes = 1; desenhar(); });
    el('btn-exportar-pac')?.addEventListener('click', () => {
        const p = app.pacientes.find(x => x.id === app.pacienteSel);
        if (p) exportarPaciente(p);
    });
    [['pc-cpf', 'cpf'], ['pc-cns', 'cns']].forEach(([id, tipo]) => ligarMascara(el(id), tipo));
    ligarCamposEndereco(document, 'pc');
    el('btn-arquivar-pac')?.addEventListener('click', async (ev) => {
        const p = app.pacientes.find(x => x.id === app.pacienteSel);
        if (!p) return;
        const arquivar = ev.currentTarget.dataset.arq === '1';
        if (arquivar && !(await perguntar('Arquivar paciente?', `Arquivar "${p.name}"? Ele some da busca e das sugestões, mas as receitas, atestados e exames ficam guardados. Você pode reativar depois.`, { confirmar: 'Arquivar' }))) return;
        try {
            await salvarPaciente(app.user.uid, { ...p, arquivado: arquivar }, p.id);
            await atualizarPacienteCache(p.id);
            Toast.success(arquivar ? 'Paciente arquivado.' : 'Paciente reativado.');
            if (arquivar && !app.verArquivados) app.pacienteSel = null;
            desenhar();
        } catch (e) { console.error(e); Toast.error('Não foi possível arquivar.'); }
    });
    el('btn-excluir-pac')?.addEventListener('click', async () => {
        const p = app.pacientes.find(x => x.id === app.pacienteSel);
        if (!p || !(await perguntar('Excluir paciente?', `Excluir "${p.name}" e todas as receitas dele do histórico? Não dá para desfazer.`, { confirmar: 'Sim, excluir', perigo: true }))) return;
        try {
            await excluirPaciente(app.user.uid, p.id);
            await atualizarPacienteCache(p.id);
            app.pacienteSel = null;
            desenhar();
        } catch (e) { console.error(e); Toast.error('Não foi possível excluir.'); }
    });
    document.querySelectorAll('[data-uso-continuo]').forEach(b => b.addEventListener('click', () => guardarUsoContinuo(b.dataset.usoContinuo)));
    document.querySelectorAll('[data-editar-uc]').forEach(b => b.addEventListener('click', () => { app.ucEditando = Number(b.dataset.editarUc); desenhar(); }));
    document.querySelectorAll('[data-cancelar-uc]').forEach(b => b.addEventListener('click', () => { app.ucEditando = null; desenhar(); }));
    document.querySelectorAll('[data-salvar-uc]').forEach(b => b.addEventListener('click', async () => {
        const p = app.pacientes.find(x => x.id === app.pacienteSel);
        if (!p) return;
        const r = editarUsoContinuo(p.usoContinuo, Number(b.dataset.salvarUc), { name: el('uc-name').value, usage: el('uc-usage').value, total: el('uc-total').value });
        if (r.erro) return Toast.error(r.erro);
        app.ucEditando = null;
        await gravarUsoContinuo(p, r.lista);
        Toast.success('Uso contínuo atualizado.');
    }));
    document.querySelectorAll('[data-remover-uc]').forEach(b => b.addEventListener('click', async () => {
        const p = app.pacientes.find(x => x.id === app.pacienteSel);
        if (!p) return;
        await gravarUsoContinuo(p, p.usoContinuo.filter((_, n) => n !== Number(b.dataset.removerUc)));
    }));
    el('btn-receita-uc')?.addEventListener('click', () => {
        const p = app.pacientes.find(x => x.id === app.pacienteSel);
        if (p) novaReceita(p, p.usoContinuo);
    });
    el('btn-receita-pac')?.addEventListener('click', () => {
        const p = app.pacientes.find(x => x.id === app.pacienteSel);
        if (p) novaReceita(p);
    });
    el('btn-resultados-pac')?.addEventListener('click', async () => {
        const p = app.pacientes.find(x => x.id === app.pacienteSel);
        if (!p) return;
        app.aplicandoRota = true;   // um só passo no histórico: #resultados/<id>
        try { await abrirAba('resultados'); } finally { app.aplicandoRota = false; }
        await escolherPacienteResultados(p);
    });
    el('btn-nova-receita')?.addEventListener('click', () => novaReceita());
    el('btn-salvar-prof')?.addEventListener('click', async () => {
        const dados = { name: el('p-name').value, crm: el('p-crm').value, uf: el('p-uf').value, councilCustomAcronym: el('p-council').value, cpf: el('p-cpf').value, email: el('p-email').value, telefone_contato: el('p-tel').value, nomeImpressao: el('p-nome-impressao').value };
        const problemas = validarProfissional(dados);
        if (problemas.length) return Toast.error(problemas[0]);
        try {
            app.profissional = await salvarProfissional(app.user.uid, dados);
            sincronizarDoctorSettings(app.profissional);
            Toast.success('Dados salvos.');
            desenhar();
        } catch (e) { console.error(e); Toast.error('Não foi possível salvar. Tente de novo.'); }
    });
    el('btn-novo-local')?.addEventListener('click', () => { app.editandoId = 'novo'; app.imgForm = imgForm(); desenhar(); });
    el('btn-cancelar-local')?.addEventListener('click', () => { app.editandoId = null; app.imgForm = imgForm(); desenhar(); });
    LADOS.forEach(([lado]) => {
        el(`img-${lado}`)?.addEventListener('change', (ev) => {
            const arquivo = ev.target.files?.[0];
            if (!arquivo) return;
            const erro = validarImagem(arquivo);
            if (erro) { ev.target.value = ''; return Toast.error(erro); }
            Object.assign(app.imgForm[lado], { file: arquivo, remover: false, link: '' });
            mostrarPrevia(lado, URL.createObjectURL(arquivo)); atualizarUso(lado);
        });
    });
    document.querySelectorAll('[data-logo-codigo]').forEach(b => b.addEventListener('click', async () => {
        const lado = b.dataset.logoCodigo;
        const codigo = await abrirLogoDialog();
        if (!codigo) return;
        Object.assign(app.imgForm[lado], { codigo, removerCodigo: false });
        mostrarPrevia(lado, codigo, 'c'); atualizarUso(lado, 'codigo');
    }));
    document.querySelectorAll('[data-usar-link]').forEach(b => b.addEventListener('click', () => {
        const lado = b.dataset.usarLink;
        const url = String(el(`link-${lado}`)?.value ?? '').trim();
        if (!/^https:\/\/[^\s"'<>]+$/.test(url) || url.length > 500) return Toast.error('Cole um link completo que comece com https:// (sem espaços).');
        Object.assign(app.imgForm[lado], { link: url, file: null, remover: false });
        const entrada = el(`img-${lado}`); if (entrada) entrada.value = '';
        mostrarPrevia(lado, url); atualizarUso(lado, 'storage');
    }));
    document.querySelectorAll('[data-rem-cod]').forEach(b => b.addEventListener('click', () => {
        const lado = b.dataset.remCod;
        Object.assign(app.imgForm[lado], { codigo: '', removerCodigo: true });
        mostrarPrevia(lado, '', 'c'); atualizarUso(lado);
    }));
    LADOS.forEach(([lado]) => atualizarUso(lado));
    document.querySelectorAll('[data-rem-img]').forEach(b => b.addEventListener('click', () => {
        const lado = b.dataset.remImg;
        Object.assign(app.imgForm[lado], { file: null, remover: true, link: '' });
        if (el(`link-${lado}`)) el(`link-${lado}`).value = '';
        const entrada = el(`img-${lado}`); if (entrada) entrada.value = '';
        mostrarPrevia(lado, ''); atualizarUso(lado);
    }));
    if (el('l-nome')) {   // formulário do local aberto: máscaras de CEP/telefones e CNES só com números
        ligarCamposEndereco(document, 'lc');
        ligarMascara(el('l-contato1'), 'telefone');
        ligarMascara(el('l-contato2'), 'telefone');
        el('l-cnes').addEventListener('input', () => { el('l-cnes').value = el('l-cnes').value.replace(/\D/g, '').slice(0, 7); });
    }
    el('btn-salvar-local')?.addEventListener('click', salvarLocalDoForm);
    document.querySelectorAll('[data-usar]').forEach(b => b.addEventListener('click', () => { app.localId = b.dataset.usar; lembrarLocal(); desenhar(); }));
    document.querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => { app.editandoId = b.dataset.editar; app.imgForm = imgForm(); desenhar(); }));
    document.querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', async () => {
        const l = app.locais.find(x => x.id === b.dataset.excluir);
        if (!l || !(await perguntar('Excluir local?', `Excluir o local "${l.nome}"?`, { confirmar: 'Sim, excluir', perigo: true }))) return;
        try {
            await excluirLocal(app.user.uid, l.id, [l.logoEsquerdaPath, l.logoDireitaPath]);
            app.locais = await listarLocais(app.user.uid);
            if (app.localId === l.id) { app.localId = escolherLocal(app.locais)?.id || ''; lembrarLocal(); }
            desenhar();
        } catch (e) { console.error(e); Toast.error('Não foi possível excluir.'); }
    }));
}

/** Troca só a prévia da imagem (sem redesenhar a página, para não perder o que já foi digitado no formulário). `tipo` 'c' = logo em código. */
function mostrarPrevia(lado, url, tipo = '') {
    const caixa = el(`prev${tipo}-${lado}`);
    if (caixa) caixa.innerHTML = url ? `<img src="${esc(url)}" alt="Prévia">` : `<span>${tipo ? 'Sem logo' : 'Sem imagem'}</span>`;
}

/** Quais fontes de logo o canto tem agora (já com o que foi escolhido/removido na tela, ainda sem salvar). */
function fontesDoCanto(lado) {
    const [, campoUrl] = LADOS.find(([l]) => l === lado);
    const atual = app.editandoId === 'novo' ? {} : (app.locais.find(l => l.id === app.editandoId) || {});
    const f = app.imgForm[lado];
    return { storage: !!(f.file || f.link || (atual[campoUrl] && !f.remover)), codigo: !!(f.codigo || (atual[`${campoUrl}Codigo`] && !f.removerCodigo)) };
}

/** Liga os botões "Usar na receita": só há escolha quando existem os dois; com um só, ele vale. `forcar` marca uma opção (ao criar um logo em código). */
function atualizarUso(lado, forcar = '') {
    const { storage, codigo } = fontesDoCanto(lado);
    const [, campoUrl] = LADOS.find(([l]) => l === lado);
    const atual = app.locais.find(l => l.id === app.editandoId) || {};
    const radios = document.querySelectorAll(`input[name="usar-${lado}"]`);
    if (!radios.length) return;
    const escolhido = forcar || [...radios].find(r => r.checked)?.value || atual[`${campoUrl}Usar`] || 'codigo';
    radios.forEach(r => {
        r.disabled = !(storage && codigo);
        r.checked = (storage && codigo) ? r.value === escolhido : r.value === (codigo ? 'codigo' : 'storage');
    });
}

/** Salva os campos do local e, depois, envia/remove as imagens dos cantos (o id do local só existe depois do primeiro salvamento). */
async function salvarLocalDoForm() {
    const dados = normalizarLocal({
        nome: el('l-nome').value, ...lerEnderecoDosCampos(document, 'lc'), endereco: '',
        contato1: el('l-contato1').value, contato2: el('l-contato2').value, cnes: el('l-cnes').value,
        contato1Whats: el('l-contato1-whats').checked, contato2Whats: el('l-contato2-whats').checked,
        mantenedora: el('l-mantenedora').value, secundaria: el('l-secundaria').value,
    });
    const problemas = validarLocal(dados);
    if (problemas.length) return Toast.error(problemas[0]);
    const uid = app.user.uid;
    const novo = app.editandoId === 'novo';
    const atual = novo ? {} : (app.locais.find(l => l.id === app.editandoId) || {});
    // As imagens já gravadas não vêm do formulário: levam-se junto para o salvamento não apagá-las
    const imagens = {};
    for (const [, campoUrl] of LADOS) for (const sufixo of ['', 'Path', 'Codigo', 'Usar']) imagens[campoUrl + sufixo] = atual[campoUrl + sufixo] || '';
    const botao = el('btn-salvar-local'); botao.disabled = true; botao.textContent = 'Salvando...';
    const antigosParaApagar = [];
    for (const [lado, campoUrl] of LADOS) {   // logo em código: vai direto no documento do local, junto dos outros campos (sem Storage)
        const f = app.imgForm[lado];
        if (f.codigo) imagens[`${campoUrl}Codigo`] = f.codigo;
        else if (f.removerCodigo) imagens[`${campoUrl}Codigo`] = '';
        const marcado = document.querySelector(`input[name="usar-${lado}"]:checked`)?.value;
        if (marcado) imagens[`${campoUrl}Usar`] = marcado;
        if (f.link) {   // link https escolhido: vale no lugar da imagem do Storage (que, se havia, é apagada depois de salvar)
            if (imagens[`${campoUrl}Path`]) antigosParaApagar.push(imagens[`${campoUrl}Path`]);
            imagens[campoUrl] = f.link; imagens[`${campoUrl}Path`] = '';
        }
    }
    try {
        const id = await salvarLocal(uid, { ...dados, ...imagens }, novo ? null : app.editandoId);
        await Promise.all(antigosParaApagar.map(apagarImagem));   // não trava se o Storage estiver fora do ar
        let mudou = false;
        const falhas = [];
        for (const [lado, campoUrl] of LADOS) {
            const estado = app.imgForm[lado];
            const campoPath = `${campoUrl}Path`;
            try {
                if (estado.file) {
                    const enviada = await enviarImagemLocal(uid, id, lado, await reduzirImagem(estado.file));
                    if (imagens[campoPath]) await apagarImagem(imagens[campoPath]);
                    imagens[campoUrl] = enviada.url; imagens[campoPath] = enviada.path; mudou = true;
                } else if (estado.remover && imagens[campoUrl]) {
                    if (imagens[campoPath]) await apagarImagem(imagens[campoPath]);
                    imagens[campoUrl] = ''; imagens[campoPath] = ''; mudou = true;
                }
            } catch (e) { console.error(e); falhas.push(lado); }
        }
        if (mudou) await salvarLocal(uid, { ...dados, ...imagens }, id);   // (o Storage só entra aqui; o logo em código já foi no primeiro salvamento)
        app.locais = await listarLocais(uid);
        if (!app.localId) { app.localId = id; lembrarLocal(); }
        app.editandoId = null; app.imgForm = imgForm();
        if (falhas.length) Toast.warning('Local salvo, mas não foi possível enviar a imagem do canto ' + falhas.join(' e ') + '. Use o botão "🎨 Logo em código", que não depende do Storage.', 9000);
        else Toast.success('Local salvo.');
        desenhar();
    } catch (e) { console.error(e); Toast.error('Não foi possível salvar o local.'); botao.disabled = false; botao.textContent = 'Salvar local'; }
}

/** LGPD: baixa um arquivo com a ficha do paciente e o histórico que o sistema guarda dele. */
function exportarPaciente(p) {
    const { id, atualizadoMs, ...ficha } = p;
    const dados = { exportado_em: new Date().toISOString(), paciente: ficha, receitas: app.historico, atestados: app.atestadosPac, exames: app.examesPac };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
    a.download = `paciente-${String(p.name || 'sem-nome').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Privacidade: parado por 10 minutos, a busca e a ficha aberta somem da tela. Um minuto antes aparece um aviso; qualquer toque cancela. */
app.inativoMs = 10 * 60 * 1000;
app.avisoInativoMs = 60 * 1000;   // quanto tempo antes de fechar o aviso aparece (o teste de navegador encurta os dois)
let _tempoInativo = null;
let _tempoAviso = null;
const haAlgoAberto = () => !!(app.buscaAplicada || app.busca || app.pacienteSel || app.res.pacienteId || app.us || app.edLaudo);
function tirarAvisoInatividade() { document.getElementById('aviso-inatividade')?.remove(); }
function reiniciarInatividade() {
    clearTimeout(_tempoInativo); clearTimeout(_tempoAviso);
    tirarAvisoInatividade();
    _tempoAviso = setTimeout(() => {
        if (!haAlgoAberto() || (app.aba !== 'pacientes' && app.aba !== 'resultados' && app.aba !== 'laudos')) return;
        const caixa = document.createElement('div');
        caixa.id = 'aviso-inatividade';
        caixa.setAttribute('role', 'alert');
        caixa.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:9999;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;border-radius:10px;padding:10px 14px;box-shadow:0 6px 18px rgba(0,0,0,.2);font-size:14px;max-width:92vw';
        caixa.innerHTML = `⏳ Esta tela fecha em ${Math.round(app.avisoInativoMs / 1000)} segundos por inatividade, para proteger os dados dos pacientes. Alterações não salvas se perdem. <button class="btn prim" type="button" id="btn-continuar-inativo" style="margin-left:8px">Continuar</button>`;
        document.body.appendChild(caixa);
    }, Math.max(0, app.inativoMs - app.avisoInativoMs));
    _tempoInativo = setTimeout(() => {
        tirarAvisoInatividade();
        if (!haAlgoAberto()) return;
        app.us = null; app.edLaudo = null; app.busca = ''; app.buscaAplicada = ''; app.resultados = null; app.dup = null; app.revelar = false; app.pacienteSel = null; app.historico = []; app.atestadosPac = []; app.examesPac = []; app.enviosPac = []; app.envios = []; app.envStatus = {}; app.doc = null; app.docs = []; app.edModelo = null; app.modelosDoc = []; app.edModelo = null; app.modelosDoc = [];
        if (app.aba === 'resultados') { desenhar(); Toast.info('Tela encerrada por inatividade, para proteger os dados dos pacientes.', 6000); }
        if (app.aba === 'laudos') { desenhar(); Toast.info('Laudo encerrado por inatividade, para proteger os dados dos pacientes.', 6000); }
        if (app.aba === 'pacientes') { desenhar(); Toast.info('Busca encerrada por inatividade, para proteger os dados dos pacientes.', 6000); }
    }, app.inativoMs);
}
app.reiniciarInatividade = reiniciarInatividade;   // alça de teste
['pointerdown', 'keydown', 'scroll'].forEach(ev => document.addEventListener(ev, reiniciarInatividade, { passive: true, capture: true }));
reiniciarInatividade();

function ligarListaPacientes() {
    document.querySelectorAll('[data-abrir-pac]').forEach(d => d.addEventListener('click', () => abrirPaciente(d.dataset.abrirPac)));
}

/** Reimprimir: abre a receita já emitida, pronta para imprimir (e editar, se precisar), com a data de hoje. */
async function reimprimirReceita(r) {
    const cadastrado = await atualizarPacienteCache(r.pacienteId, { forcar: false }).catch(() => null) || undefined;
    const paciente = cadastrado || { id: 'novo', name: r.pacienteNome || '', gender: '', cpf: '', weight: '', height: '', allergies: '', birthdate: '' };
    const itens = (r.itens || []).map(i => ({ ...i, originalUsage: i.usage, originalTotal: i.total }));
    novaReceita(paciente, itens, { reimpressao: true, antiga: !(r.itens || []).some(i => i.catalog) });
}

/** Prepara o cabeçalho e o emitente (local escolhido, sem unidade) para receita ou atestado. `null` se faltar cadastro. */
function prepararEmitente() {
    const local = escolherLocal(app.locais, app.localId);
    if (!local || validarProfissional(app.profissional).length) return null;
    const config = localParaConfig(local);
    state.establishmentId = null;
    state.config = config;
    state.user = { uid: app.user.uid, displayName: app.profissional.name, email: app.user.email, crm: app.profissional.crm, uf: app.profissional.uf };
    state.userDisplayName = app.profissional.name;
    sincronizarDoctorSettings(app.profissional);
    return { local, config };
}

/** Cada atestado impresso vira uma linha no histórico (modo teste não grava). */
async function aoEmitirAtestado({ paciente, cert }) {
    const cadastrado = app.pacientes.find(p => p.id === paciente.id) || await acharCadastrado(paciente.name);
    const registro = registroAtestado({
        paciente: { id: cadastrado ? cadastrado.id : '', name: paciente.name }, cert, local: escolherLocal(app.locais, app.localId),
    });
    const id = `at_${registro.emitida_em_ms}_${Math.random().toString(36).slice(2, 8)}`;
    await registrarAtestado(app.user.uid, registro, id);
    app.atestados = [{ id, ...registro }, ...app.atestados];
    if (cadastrado && app.pacienteSel === cadastrado.id) app.atestadosPac = [{ id, ...registro }, ...app.atestadosPac];
    Toast.success('Atestado gravado no histórico.');
    if (app.aba === 'atestado' || app.aba === 'pacientes') desenhar();   // a lista aparece atrás da janela
}

// Clicar de novo enquanto a janela ainda carrega abria outra por cima (3 cliques = 3 receitas empilhadas, com ids repetidos e avisos em dobro): só uma abertura por vez
let _abrindoJanela = false;
async function semAbrirDuas(abrir) {
    if (_abrindoJanela) return;
    _abrindoJanela = true;
    try { await abrir(); } finally { _abrindoJanela = false; }
}

/**
 * Abre o atestado em página inteira, com o cabeçalho do local escolhido. `initial` reabre um atestado já emitido.
 * `snapshot` vem da receita aberta (paciente atendido, modo teste): a receita fica guardada por trás e volta ao fechar.
 */
function novoAtestado(...args) { return semAbrirDuas(() => novoAtestadoImpl(...args)); }
async function novoAtestadoImpl({ cadastrado = null, nome = '', initial = null, snapshot = null } = {}) {
    if (!prepararEmitente()) return;
    const modal = new CertificateModal(app.user.uid);
    modal.soloMode = true;
    modal.printNameMode = modoNomeImpressao(app.profissional);
    ligarBuscaNoModal(modal);
    modal.initial = initial;
    modal.onIssued = aoEmitirAtestado;
    modal.onClose = () => { if (!document.body.classList.contains('presc-page-on')) desenhar(); };   // volta à lista; com receita por trás, só ela reaparece
    app.certModal = modal;   // guardado para o teste de navegador
    const c = snapshot ? (app.pacientes.find(p => p.id === snapshot.id) || await acharCadastrado(snapshot.name)) : cadastrado;
    const s = snapshot || {};
    const paciente = {
        id: c ? c.id : 'novo',
        name: snapshot ? s.name : (c ? c.name : nome),
        birthdate: s.birthdate || c?.birthdate || '',
        cpf: s.cpf || c?.cpf || '',
        cns: c?.cns || '',
        weight: s.weight || c?.weight || '',
        height: s.height || c?.height || '',
        allergies: s.allergies || c?.allergies || '',
    };
    modal.testModeInitial = !!s.testMode;
    try { await modal.open(paciente); } catch (e) { console.error(e); Toast.error('Não foi possível abrir o atestado.'); }
}

/** Cada pedido de exames salvo vira uma linha no histórico (o mesmo id enquanto a janela estiver aberta: salvar duas vezes não duplica). */
async function aoSalvarExame(tipo, request, paciente, idLinha) {
    const cadastrado = app.pacientes.find(p => p.id === paciente.id) || await acharCadastrado(paciente.name);
    const registro = registroExame({
        tipo, request, paciente: { id: cadastrado ? cadastrado.id : '', name: paciente.name }, local: escolherLocal(app.locais, app.localId),
    });
    await registrarExame(app.user.uid, registro, idLinha);
    const sem = (l) => l.filter(x => x.id !== idLinha);
    app.exames = [{ id: idLinha, ...registro }, ...sem(app.exames)];
    if (cadastrado && app.pacienteSel === cadastrado.id) app.examesPac = [{ id: idLinha, ...registro }, ...sem(app.examesPac)];
    if (app.aba === 'exames' || app.aba === 'pacientes') desenhar();
}

/**
 * Abre o pedido de exames (laboratório ou imagem) com o cabeçalho do local escolhido. `pedido` reabre um já emitido.
 * Os editores são os mesmos da unidade (`LabExamModal`, `ExamModal`), sem modelos da unidade.
 */
function novoExame(...args) { return semAbrirDuas(() => novoExameImpl(...args)); }
async function novoExameImpl({ tipo = 'lab', cadastrado = null, nome = '', pedido = null } = {}) {
    if (!prepararEmitente()) return;
    const nomePac = (cadastrado ? cadastrado.name : nome).trim();
    if (!nomePac) { Toast.error('Informe o nome do paciente para pedir exames.'); return; }
    const paciente = {
        id: cadastrado ? cadastrado.id : 'novo', name: nomePac,
        birthdate: cadastrado?.birthdate || '', gender: cadastrado?.gender || '', cpf: cadastrado?.cpf || '',
        cns: cadastrado?.cns || '', address: cadastrado?.address || '', allergies: cadastrado?.allergies || '',   // alergias: só para o aviso de contraste
        // para o laudo APAC (mãe, telefones e endereço em campos)
        nomeMae: cadastrado?.nomeMae || '', telefone: cadastrado?.telefone || '', enderecoDet: cadastrado?.enderecoDet || null,
        contatoNome: cadastrado?.contatoNome || '', contatoParentesco: cadastrado?.contatoParentesco || '', contatoTelefone: cadastrado?.contatoTelefone || '',
    };
    const idLinha = `ex_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const modal = tipo === 'imagem' ? new ExamModal(app.user.uid) : new LabExamModal(app.user.uid);
    modal.soloMode = true;
    modal.printNameMode = modoNomeImpressao(app.profissional);
    if (tipo !== 'imagem' && cadastrado?.id) {
        // "pedir de novo": mostra o último resultado do exame (só informa)
        try {
            const coletas = await listarColetas(app.user.uid, cadastrado.id);
            modal.ultimoResultado = (e) => textoUltimoResultado(ultimoResultadoDoExame({ name: e.name, tuss: e.tuss }, coletas));
        } catch (e) { console.warn('Sem resultados anteriores:', e); }
    }
    modal.onSave = (request) => aoSalvarExame(tipo, request, paciente, idLinha)
        .catch(e => { console.error(e); Toast.error('Salvei o pedido, mas não consegui gravar no histórico.'); });
    app.examModal = modal;   // guardado para o teste de navegador
    try {
        await modal.init();
        if (pedido) modal.open(paciente, pedido, -1); else modal.open(paciente);
    } catch (e) { console.error(e); Toast.error('Não foi possível abrir o pedido de exames.'); }
}

/** Reimprimir atestado: reabre o texto do editor (com as variáveis) e os parâmetros; sai com a data de hoje. */
async function reimprimirAtestado(r) {
    const cadastrado = await atualizarPacienteCache(r.pacienteId, { forcar: false }).catch(() => null);
    novoAtestado({
        cadastrado, nome: r.pacienteNome || '',
        initial: { html: r.html, cid: r.cid, days: r.dias, date: r.inicio, companion: r.acompanhante, title: r.titulo },
    });
}

/** LME (alto custo, SUS): janela de conferência pré-preenchida com a receita aberta, o cadastro do paciente e o local. Nada é gravado. */
async function abrirLme(snapshot = {}) {
    if (!prepararEmitente()) return;
    const [{ abrirLmeDialog }, { linhasDeMedicamentos }, { altoCustoLmeDoItem }] = await Promise.all([
        import('./ui/LmeDialog.js'), import('./utils/lme.js'), import('./utils/altoCusto.js'),
    ]);
    const c = app.pacientes.find(p => p.id === snapshot.id) || await acharCadastrado(snapshot.name);
    const info = PrintUtils.resolveDoctorInfo(state.user || {});
    abrirLmeDialog({
        paciente: {
            nome: nomeParaImpressao(snapshot.name || c?.name || '', modoNomeImpressao(app.profissional)), mae: c?.nomeMae || '', peso: snapshot.weight || c?.weight || '', altura: snapshot.height || c?.height || '',
            telefone: c?.telefone || '', telefone2: c?.contatoTelefone || '', email: c?.email || '', cpf: snapshot.cpf || c?.cpf || '', cns: c?.cns || '',
        },
        medicamentos: linhasDeMedicamentos(snapshot.items || [], (i) => !!altoCustoLmeDoItem(i), (i) => altoCustoLmeDoItem(i) || ''),
        config: state.config || {},
        medico: { nome: info.doctorName },
    });
}

/** Abre a receita com o cabeçalho do local escolhido, sem unidade (state.establishmentId = null). */
function novaReceita(...args) { return semAbrirDuas(() => novaReceitaImpl(...args)); }
async function novaReceitaImpl(paciente = null, itensIniciais = null, opcoes = {}) {
    const emitente = prepararEmitente();
    if (!emitente) return;
    const { config } = emitente;

    const modal = new PrescriptionModal(app.user.uid);
    modal.printNameMode = modoNomeImpressao(app.profissional);
    modal.soloMode = true;
    modal.pageMode = true;   // receita em página inteira (barra fina ao rolar), não em janela
    modal.onClose = () => desenhar();   // ao voltar, a lista de receitas e pacientes é redesenhada
    modal.institutionOverride = config;
    modal.locaisOpcoes = app.locais.map(l => ({ id: l.id, nome: l.nome }));   // seletor de local na janela de impressão
    modal.localAtualId = escolherLocal(app.locais, app.localId)?.id || '';
    modal.onTrocarLocal = (id) => {   // devolve o cabeçalho novo; vira o local "Em uso" (histórico e próximas receitas)
        if (!app.locais.some(l => l.id === id)) return null;
        app.localId = id; lembrarLocal();
        return prepararEmitente()?.config || null;
    };
    modal.onIssued = aoEmitir;
    modal.onOpenCertificate = (snapshot) => novoAtestado({ snapshot });   // botão Atestado da receita
    modal.onOpenLme = (snapshot) => abrirLme(snapshot);   // botão LME da receita (medicamento de alto custo)
    ligarBuscaNoModal(modal);
    app.modal = modal;   // guardado para o teste de navegador (tests/browser/prescricaoMedico.e2e.mjs)
    try {
        await modal.init();
        modal.open(paciente
            ? { ...paciente, id: paciente.id, weightNote: avisoPesoAntigo(paciente) }
            : { id: 'novo', name: '', gender: '', cpf: '', weight: '', height: '', allergies: '', birthdate: '' });
        if (itensIniciais?.length) {
            modal.items = opcoes.reimpressao ? itensIniciais : itensIniciais.map(i => ({ name: i.name, usage: i.usage, total: i.total }));
            modal.refreshList();
            if (opcoes.reimpressao) Toast.info(opcoes.antiga
                ? 'Receita reaberta. Esta é antiga: o tipo de receita (comum, controle especial) não foi guardado, confira na tela de impressão.'
                : 'Receita reaberta. Confira e clique em Imprimir.', 7000);
        }
    } catch (e) { console.error(e); Toast.error('Não foi possível abrir a receita.'); }
}

/** "📤 Enviar ao paciente" na janela de impressão: PDF + compartilhar/WhatsApp/e-mail. Etapa 1: nada passa pelo servidor. */
PrintUtils.envioHandler = async (html, ctx) => {
    const nome = String(ctx.paciente?.name || '').trim();
    let cad = app.pacientes.find(p => p.id === ctx.paciente?.id) || (nome ? await acharCadastrado(nome) : null);
    const paciente = { id: cad?.id || '', name: nome || cad?.name || '', telefone: cad?.telefone || '', email: cad?.email || '', birthdate: cad?.birthdate || '' };
    let ds = {};
    try { ds = JSON.parse(localStorage.getItem('doctorSettings') || '{}'); } catch { /* sem nome do médico na mensagem */ }
    abrirEnvioDigital({
        html, tipo: ctx.tipo, paciente, medico: ds.name || '', controleEspecial: !!ctx.controleEspecial, resumo: ctx.resumo || null,
        onEnviado: async ({ canal, contato, telefone, email, salvarContato, linkId, expiraEm_ms }) => {
            await registrarEnvioDocumento(app.user.uid, registroEnvio({ paciente, tipo: ctx.tipo, canal, contato, linkId, expiraEm_ms }));
            if (salvarContato && cad) {
                const dados = normalizarPaciente({ ...cad, telefone: telefone || cad.telefone, email: normalizarEmail(email) || cad.email });
                await salvarPaciente(app.user.uid, dados, cad.id);
                Object.assign(cad, dados);
            }
        },
    });
};

// Dado digitado e ainda não salvo (ficha do paciente, Meu cadastro): sair da tela pede confirmação.
el('conteudo').addEventListener('input', () => { if (el('btn-salvar-pac') || el('btn-salvar-prof')) app.sujo = true; });
window.addEventListener('beforeunload', (e) => { if (app.sujo) { e.preventDefault(); e.returnValue = ''; } });

el('btn-sair').addEventListener('click', async () => { await signOut(auth); window.location.href = 'index.html'; });

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = 'index.html'; return; }
    app.user = user;
    el('usuario').textContent = user.displayName || user.email || '';
    try {
        const [prof, locais, pacientes, recentes, localSalvo] = await Promise.all([
            carregarProfissional(user.uid), listarLocais(user.uid), garantirIndicePacientes(user.uid).then(() => [], (e) => { console.warn('[Prescrição] índice de busca:', e); return []; }),
            listarReceitasRecentes(user.uid, LIMITE_HISTORICO).catch(() => []),   // histórico é complemento: não impede abrir a página
            carregarLocalAtivo(user.uid).catch(() => ''),
        ]);
        app.profissional = prof;
        app.locais = locais;
        app.pacientes = [];   // cache: só os que aparecem em busca/ficha
        app.recentes = recentes;
        app.localId = escolherLocal(locais, localSalvo || lerStorage(CHAVE_LOCAL))?.id || '';
        if (validarProfissional(prof).length === 0) sincronizarDoctorSettings(prof);
        rota = criarRoteador({
            aoMudar: (partes) => aplicarRota(partes),
            precisaConfirmar: () => app.sujo === true,
            confirmar: () => perguntar('Sair sem salvar?', 'Há dados digitados que ainda não foram salvos. Se sair agora, eles se perdem.', { confirmar: 'Sair sem salvar', cancelar: 'Ficar aqui', perigo: true }),
        });
        const inicial = lerRota(location.hash);
        if (inicial.length) await aplicarRota(inicial); else desenhar();
    } catch (e) {
        console.error(e);
        el('conteudo').innerHTML = '<div class="card"><div class="aviso">Não foi possível carregar seus dados. Verifique a conexão e recarregue a página.</div></div>';
    }
});
