// src/ui/ExamModal.js
// Modal class for creating/editing imaging exam requests
// Follows the PrescriptionModal pattern: constructor → open → render → bindEvents

import { nomeCompletoExame, textoContraste } from '../utils/nomeExame.js';
import { nomeParaImpressao } from '../utils/pacientesMedico.js';
import { getInstitutionData } from '../services/prescriptionService.js';
import { idadeParaTexto } from '../utils/idade.js';
import { ExamView } from './ExamView.js';
import { BODY_PARTS, SIDES, RX_INCIDENCES, CONTRAST_TYPES, collectSingleExam } from './ExamRequestForm.js';
import { Toast } from './toast.js';
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { IMAGEM_CATALOGO } from '../data/examesImagemTuss.js';
import { catalogoParaTelas } from '../services/catalogoExamesService.js';
import { buscarPacotes } from '../utils/examesCatalogo.js';
import { searchCid10 } from '../services/cid10SearchService.js';
import { termoAtual, aplicarCid, sugerirJustificativa } from '../utils/cidPedido.js';
import { resumoDeExames } from '../utils/resumoDocumento.js';
import { expandirImagem, chaveBusca } from '../utils/examesVariantes.js';
import { gruposDeIncidencias, ajustarCodigoPorIncidencias, alertaContraste } from '../utils/examesImagemRegras.js';
import './examFormGlobals.js';   // funções globais do formulário (botões inline), as mesmas do main.js
import { perguntar, avisarErro } from './dialogos.js';
import { abrirModelosExame } from './ModelosExameDialog.js';
import { juntarItens } from '../utils/modelosExames.js';

export class ExamModal {
    constructor(firebaseUserId) {
        this.userId = firebaseUserId;
        this.container = null;
        this.patientData = null;
        this.institutionData = {};
        this.pendingExams = [];
        this.editingIndex = -1; // -1 = new request, >= 0 = editing existing
    }

    async init() {
        try {   // catálogo publicado pelo Super Admin (se não houver ou falhar, fica o embutido)
            const c = await catalogoParaTelas();
            ExamModal._catalogo = c.imagem || null;
            ExamModal._pacotes = (c.pacotes || []).filter(p => p.tp === 'imagem');
            ExamModal._indice = null;
        } catch (e) { console.warn('Catálogo de imagem embutido em uso:', e?.message); }
        try {
            const instData = await getInstitutionData(this.userId).catch(() => null);
            if (instData) this.institutionData = instData;
        } catch (e) { console.error('ExamModal init error:', e); }
    }

    /**
     * Opens the modal for a new request, editing, or view-only mode
     */
    open(patientData, editRequest = null, editIndex = -1, isViewOnly = false) {
        this.patientData = patientData;
        this.pendingExams = [];
        this.editingIndex = editIndex;
        this._isViewOnly = isViewOnly;

        // If editing, populate from existing
        if (editRequest && editRequest.exams) {
            this.pendingExams = [...editRequest.exams];
        }

        const ageDisplay = patientData.birthdate ? this.calculateDisplayAge(patientData.birthdate) : '';
        this.render(patientData, ageDisplay);

        // Populate edit fields
        if (editRequest) {
            const cidEl = this.container.querySelector('#exam-modal-cid');
            const justEl = this.container.querySelector('#exam-modal-justification');
            if (cidEl) cidEl.value = editRequest.cid || '';
            if (justEl) justEl.value = editRequest.justification || '';
            const urgEl = this.container.querySelector('#exam-modal-urgencia');
            const obsGeralEl = this.container.querySelector('#exam-modal-obs-geral');
            if (urgEl) urgEl.value = editRequest.urgencia === 'urgente' ? 'urgente' : 'rotina';
            if (obsGeralEl) obsGeralEl.value = editRequest.observacaoGeral || '';

            // Set type radio
            if (editRequest.type) {
                const radio = this.container.querySelector(`input[name="exam-type"][value="${editRequest.type}"]`);
                if (radio) radio.checked = true;
            }

            this.refreshPendingList();
        }

        // Restore draft when opening a new request (not editing an existing one)
        if (!editRequest && !this.soloMode) {   // médico sem unidade: sem rascunho (não misturar pacientes sem cadastro)
            const draftKey = `draft_exam_${this.patientData?.id || 'novo'}`;
            const draft = JSON.parse(localStorage.getItem(draftKey) || 'null');
            if (draft) {
                if (Array.isArray(draft.pendingExams) && draft.pendingExams.length > 0) {
                    this.pendingExams = draft.pendingExams;
                    this.refreshPendingList();
                }
                const cidEl  = this.container.querySelector('#exam-modal-cid');
                const justEl = this.container.querySelector('#exam-modal-justification');
                const typeEl = draft.type
                    ? this.container.querySelector(`input[name="exam-type"][value="${draft.type}"]`)
                    : null;
                if (cidEl  && draft.cid)         cidEl.value  = draft.cid;
                if (justEl && draft.justification) justEl.value = draft.justification;
                if (typeEl)                       typeEl.checked = true;
            }
        }

        if (isViewOnly) {
            // 1. Badge no título
            const titleEl = this.container.querySelector('h2, h3, [class*="modal-title"]');
            if (titleEl) {
                titleEl.innerHTML += ` <span class="ml-2 text-xs font-bold bg-blue-100 text-blue-700 border border-blue-300 px-2 py-0.5 rounded-full">[VISUALIZAÇÃO]</span>`;
            }
            // 2. Desabilita todos os campos de input
            this.container.querySelectorAll('input, select, textarea').forEach(el => {
                el.disabled = true;
                el.classList.add('opacity-60', 'cursor-not-allowed');
            });
            // 3. Oculta botões de adição/salvamento
            ['btn-add-exam', 'btn-save-exam', 'btn-submit-exam-request', 'exam-submit-btn'].forEach(id => {
                const el = this.container.querySelector(`#${id}, .${id}`);
                if (el) el.classList.add('hidden');
            });
        }
    }

    calculateDisplayAge(dateString) {
        return idadeParaTexto(dateString);
    }

    render(patient, ageDisplay) {
        const html = ExamView.getModalHTML(patient, ageDisplay);

        this.container = document.createElement('div');
        this.container.innerHTML = html;
        document.body.appendChild(this.container);

        this.bindEvents();
        this.setupIncidenceInput();
        if (this.soloMode) this.prepararModoMedico();
        if (this.soloMode) this._ligarModelosPessoais();

        // Set default modality
        window._examModality = window._examModality || {};
        window._examModality['modal'] = 'RX';
    }

    /** Médico sem unidade: botão "Modelos" ao lado do contador de exames (modelos pessoais: salvar, usar, renomear, excluir). */
    _ligarModelosPessoais() {
        const cont = this.container.querySelector('#exam-modal-pending-count');
        if (!cont || this.container.querySelector('#btn-modelos-exame')) return;
        const b = document.createElement('button');
        b.type = 'button'; b.id = 'btn-modelos-exame';
        b.className = 'ml-2 text-[11px] bg-purple-600 hover:bg-purple-700 text-white px-2 py-0.5 rounded-full font-bold';
        b.textContent = '📑 Modelos';
        cont.insertAdjacentElement('afterend', b);
        const v = (s) => this.container.querySelector(s)?.value.trim() || '';
        b.addEventListener('click', () => abrirModelosExame({
            uid: this.userId, tipo: 'imagem',
            obterEstado: () => ({ itens: this.pendingExams, cid: v('#exam-modal-cid'), justification: v('#exam-modal-justification') }),
            aplicar: (m) => {
                const r = juntarItens(this.pendingExams, (m.itens || []).map(i => ({ ...i, status: 'pendente' })));
                this.pendingExams.splice(0, this.pendingExams.length, ...r.lista);
                const cidEl = this.container.querySelector('#exam-modal-cid');
                const justEl = this.container.querySelector('#exam-modal-justification');
                if (cidEl && !cidEl.value.trim() && m.cid) cidEl.value = m.cid;
                if (justEl && !justEl.value.trim() && m.justification) justEl.value = m.justification;
                this.refreshPendingList();
                Toast.success(`Modelo "${m.name}": +${r.adicionados} exame(s)${r.repetidos ? ` (${r.repetidos} já estavam no pedido)` : ''}.`);
            },
        }));
    }

    bindEvents() {
        const fechar = () => { document.body.classList.remove('exam-page-on'); this.container.remove(); };
        // Médico sem unidade: não perde o pedido por um clique sem querer (fora da janela, X ou Cancelar)
        const close = async () => {
            if (this.soloMode && !this._isViewOnly && this.temAlgoPreenchido() && !(await perguntar('Descartar este pedido?', 'O que foi preenchido será perdido.', { confirmar: 'Sim, descartar', perigo: true }))) return;
            fechar();
        };

        this.container.querySelector('#btn-close-exam-modal').onclick = close;
        this.container.querySelector('#btn-cancel-exam').onclick = close;
        this.container.querySelector('#exam-modal-overlay').onclick = (e) => {
            if (e.target.id === 'exam-modal-overlay' && !this.soloMode) close();   // em página inteira, clicar ao lado não pode perder o pedido
        };

        this.setupCatalogSearch();

        // Add exam to pending
        this.container.querySelector('#btn-add-exam-to-pending').onclick = () => {
            const result = collectSingleExam('modal');
            if (result.error) { Toast.error(result.error); return; }
            this.pendingExams.push(result.exam);
            this.refreshPendingList();
            this.clearExamFields();
            if (!this.soloMode) Toast.success(`${result.exam.modality} ${result.exam.bodyPart} adicionado.`);
        };

        // Save
        this.container.querySelector('#btn-save-exam-request').onclick = () => {
            this.handleSave(false);
        };

        // Save & Print
        if (this.soloMode) import('./PrintUtils.js').then(({ PrintUtils }) => PrintUtils.inserirBotaoEnviar(this.container.querySelector('#btn-save-print-exam'), () => this.handleSave(true, true)));
        if (this.soloMode) {   // laudo APAC (SUS): só no módulo do médico; já vem preenchido com o pedido
            const btn = this.container.querySelector('#btn-apac-exam');
            if (btn) { btn.classList.remove('hidden'); btn.classList.add('flex'); btn.onclick = () => this.abrirApac(); }
        }
        this.container.querySelector('#btn-save-print-exam').onclick = () => {
            this.handleSave(true);
        };
    }

    /** Busca no catálogo TUSS (ANS) de imagem e métodos diagnósticos: nome, código TUSS ou código SUS (SIGTAP). */
    setupCatalogSearch() {
        const input = this.container.querySelector('#modal-tuss-search');
        const list = this.container.querySelector('#modal-tuss-results');
        if (!input || !list) return;
        const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        if (!ExamModal._indice) ExamModal._indice = expandirImagem(ExamModal._catalogo || IMAGEM_CATALOGO).map(e => ({ e, k: chaveBusca(e), kn: norm(e[1]) + ' ' + norm(nomeCompletoExame({ modality: e[4], bodyPart: String(e[1]).replace(/^(RX|US|TC|RM)\s*-\s*/, '') })) }));   // alternativas do nome viram itens com o mesmo código; a busca acha pelo nome completo
        const fechar = () => list.classList.add('hidden');
        input.addEventListener('input', () => {
            const palavras = norm(input.value).split(/\s+/).filter(Boolean);
            if (!palavras.length || norm(input.value).length < 2) return fechar();
            const pontos = (x) => palavras.filter(p => x.kn.includes(p)).length;   // o item cujo próprio nome tem mais das palavras vem primeiro (sela túrcica antes de crânio)
            const todos = ExamModal._indice.filter(x => palavras.every(p => x.k.includes(p))).map((x, i) => [x, pontos(x), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(a => a[0]);
            const achados = todos.slice(0, 60);
            const pacotes = buscarPacotes(ExamModal._pacotes || [], input.value, 'imagem');
            list._pacotes = pacotes;
            const htmlPacotes = pacotes.map((pk, i) => `<div class="px-3 py-1.5 hover:bg-amber-100 bg-amber-50 cursor-pointer border-b border-amber-200 text-xs" data-pk="${i}">
                        <b>${pk.k === 'modelo' ? '📋' : '📦'} ${esc(pk.n)}</b>${pk.k === 'modelo' && !pk.rev ? ' <span class="text-amber-700">(a conferir)</span>' : ''} <span class="text-gray-500">(${pk.t.length} exames — clique para adicionar todos)</span></div>`).join('');
            list.innerHTML = htmlPacotes + (achados.length
                ? achados.map((x, i) => `<div class="px-3 py-1.5 hover:bg-purple-50 cursor-pointer border-b border-gray-100 text-xs" data-i="${i}">
                        <span class="text-[10px] font-black px-1 rounded bg-purple-100 text-purple-800">${esc(x.e[4])}</span> ${esc(x.e[1])}
                        <span class="block text-[10px] text-gray-400 font-mono">TUSS ${x.e[0]}${x.e[2] ? ' · SUS ' + x.e[2] : ' · sem código SUS no mapeamento'}</span></div>`).join('')
                    + (todos.length > achados.length ? `<p class="px-3 py-1 text-[10px] text-gray-400 italic">Mostrando ${achados.length} de ${todos.length}. Digite mais para refinar.</p>` : '')
                : (pacotes.length ? '' : `<p class="px-3 py-2 text-xs text-gray-400 italic">Nenhum exame no catálogo. ${this.soloMode ? 'Use "Não achei o exame: montar à mão".' : 'Use o formulário abaixo.'}</p>`));
            list.classList.remove('hidden');
            list._achados = achados;
        });
        list.addEventListener('mousedown', (ev) => {
            const pk = ev.target.closest('[data-pk]');
            if (pk) {   // pacote: adiciona todos os exames dele que existem no catálogo
                ev.preventDefault();
                const pacote = list._pacotes[Number(pk.dataset.pk)];
                const porTuss = new Map((ExamModal._catalogo || IMAGEM_CATALOGO).map(e => [e[0], e]));
                let novos = 0;
                for (const c of pacote.t) {
                    const e = porTuss.get(c);
                    if (!e || this.pendingExams.some(x => x.tuss === c)) continue;
                    this.pendingExams.push({ modality: e[4], bodyPart: e[1].replace(/^(RX|US|TC|RM)\s*-\s*/, ''), side: 'N/A', status: 'pendente', tuss: c, sus: e[2], susNome: e[3] });
                    novos++;
                }
                this.refreshPendingList();
                if (pacote.k === 'modelo') {   // modelo de protocolo: preenche CID e justificativa se estiverem vazios (o médico pode editar)
                    const cidEl = this.container.querySelector('#exam-modal-cid');
                    const justEl = this.container.querySelector('#exam-modal-justification');
                    if (cidEl && !cidEl.value.trim() && pacote.cid?.length) cidEl.value = pacote.cid.join(', ');
                    if (justEl && !justEl.value.trim() && pacote.d) justEl.value = pacote.d;
                }
                input.value = '';
                fechar();
                Toast.success(novos ? `Pacote "${pacote.n}": ${novos} exame(s) adicionado(s).` : `Pacote "${pacote.n}": os exames já estavam na lista.`);
                return;
            }
            const row = ev.target.closest('[data-i]');
            if (!row) return;
            ev.preventDefault();
            const [tuss, nome, sus, susNome, modalidade] = list._achados[Number(row.dataset.i)].e;
            const regiao = nome.replace(/^(RX|US|TC|RM)\s*-\s*/, '');   // a modalidade já aparece na etiqueta
            if (this.pendingExams.some(x => x.tuss === tuss && x.bodyPart === regiao)) { Toast.info('Esse exame já está na lista.'); return; }   // mesmo código com nomes diferentes (ex.: crânio e órbitas) pode repetir
            this.pendingExams.push({ modality: modalidade, bodyPart: regiao, side: 'N/A', status: 'pendente', tuss, sus, susNome });
            this.refreshPendingList();
            input.value = '';
            fechar();
            if (!this.soloMode) Toast.success(`${nome} adicionado.`);
        });
        input.addEventListener('blur', () => setTimeout(fechar, 150));
    }

    temAlgoPreenchido() {
        const v = (id) => (this.container.querySelector(id)?.value || '').trim();
        return this.pendingExams.length > 0 || !!v('#exam-modal-cid') || !!v('#exam-modal-justification') || !!v('#exam-modal-obs-geral');
    }

    /** Ajustes só do médico sem unidade: sem "Externo/Interno", catálogo como caminho principal, CID-10 com busca. */
    prepararModoMedico() {
        this.container.querySelector('#exam-modal-destino')?.classList.add('hidden');   // não existe Radiologia local: o pedido é sempre externo

        // Exame pelo catálogo; o formulário manual só abre se o médico não achar
        const manual = this.container.querySelector('#exam-modal-manual');
        if (manual) {
            manual.classList.add('hidden');
            const botao = document.createElement('button');
            botao.type = 'button';
            botao.id = 'btn-manual-exam';
            botao.className = 'text-xs font-bold text-blue-700 hover:underline';
            const rotulo = (aberto) => (aberto ? '▾ Fechar o formulário manual' : '▸ Não achei o exame: montar à mão');
            botao.textContent = rotulo(false);
            botao.onclick = () => { const abre = manual.classList.toggle('hidden') === false; botao.textContent = rotulo(abre); };
            manual.parentElement.insertBefore(botao, manual);
        }

        // Parte do corpo em lista fechada (texto livre criava exames que não casam com nenhum código)
        const corpo = this.container.querySelector('#modal-exam-body');
        if (corpo) {
            const sel = document.createElement('select');
            sel.id = 'modal-exam-body';
            sel.className = corpo.className;
            sel.innerHTML = '<option value="">Escolha...</option>' + BODY_PARTS.map(b => `<option value="${esc(b)}">${esc(b)}</option>`).join('');
            corpo.replaceWith(sel);
            this.container.querySelector('#modal-bp-list')?.remove();
        }

        this.ligarCid();

        // Urgência e observação geral do pedido (impressas e guardadas no histórico)
        const justificativa = this.container.querySelector('#exam-modal-justification');
        const grade = justificativa?.closest('.grid');
        if (grade) {
            grade.insertAdjacentHTML('beforeend', `
                <div class="order-2">
                    <label class="text-[10px] font-bold text-gray-500 uppercase block mb-1">Urgência</label>
                    <select id="exam-modal-urgencia" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 outline-none"><option value="rotina">Rotina</option><option value="urgente">Urgente</option></select>
                </div>
                <div class="md:col-span-2 order-4">
                    <label class="text-[10px] font-bold text-gray-500 uppercase block mb-1">Observações do pedido <span class="font-normal normal-case text-gray-400">(opcional)</span></label>
                    <input type="text" id="exam-modal-obs-geral" class="w-full text-sm border border-gray-300 rounded-lg px-3 py-2 outline-none" placeholder="Ex.: jejum de 4 h, trazer exames anteriores">
                </div>`);
        }
        // Página inteira, como a receita e o atestado: esconde o módulo por trás (CSS em prescricao.html) e volta ao fechar
        document.body.classList.add('exam-page-on');
        window.scrollTo(0, 0);
    }

    /** CID-10 com busca no catálogo oficial (aceita vários, separados por vírgula); escolher sugere a justificativa se estiver vazia. */
    ligarCid() {
        const input = this.container.querySelector('#exam-modal-cid');
        if (!input) return;
        input.placeholder = 'Digite o código ou o nome (ex.: J18 ou pneumonia)';
        input.setAttribute('autocomplete', 'off');
        const holder = input.parentElement;
        holder.style.position = 'relative';
        const lista = document.createElement('div');
        lista.id = 'exam-modal-cid-lista';
        lista.className = 'hidden absolute left-0 right-0 z-20 mt-1 max-h-52 overflow-y-auto border border-gray-200 rounded-lg bg-white shadow';
        holder.appendChild(lista);
        let timer = null; let seq = 0;
        const fechar = () => { seq++; lista.classList.add('hidden'); };
        input.addEventListener('input', () => {
            clearTimeout(timer);
            const termo = termoAtual(input.value);
            if (termo.length < 3) return fechar();
            const meu = ++seq;
            timer = setTimeout(async () => {
                let achados = [];
                try { achados = await searchCid10(termo); } catch (e) { console.warn('[Exame] CID-10:', e); }
                if (meu !== seq) return;   // resposta de uma digitação mais antiga
                lista.innerHTML = achados.length
                    ? achados.map((c, i) => `<div class="px-3 py-1.5 hover:bg-purple-50 cursor-pointer border-b border-gray-100 text-xs" data-i="${i}"><b class="font-mono text-purple-700">${esc(c.code)}</b> ${esc(c.name)}</div>`).join('')
                    : '<p class="px-3 py-2 text-xs text-gray-400 italic">Nenhum CID encontrado. Pode deixar o texto como digitou.</p>';
                lista._achados = achados;
                lista.classList.remove('hidden');
            }, 250);
        });
        lista.addEventListener('mousedown', (ev) => {
            const linha = ev.target.closest('[data-i]');
            if (!linha) return;
            ev.preventDefault();
            const cid = lista._achados[Number(linha.dataset.i)];
            input.value = aplicarCid(input.value, cid);
            const just = this.container.querySelector('#exam-modal-justification');
            if (just && !just.value.trim()) just.value = sugerirJustificativa(cid);   // sugestão: o médico edita
            fechar();
        });
        input.addEventListener('blur', () => setTimeout(fechar, 150));
        input.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') fechar(); });
    }

    gruposIncidencias() {
        if (!this._grupos) this._grupos = gruposDeIncidencias(ExamModal._catalogo || IMAGEM_CATALOGO);
        return this._grupos;
    }

    /** Avisos sob o exame (só avisam, nunca bloqueiam): alergia a contraste no cadastro e número de incidências sem código. */
    avisosDoExame(ex) {
        const alergia = alertaContraste(this.patientData?.allergies, ex);
        const incid = ajustarCodigoPorIncidencias(ex, this.gruposIncidencias()).aviso;
        return (alergia ? `<div class="text-[11px] font-bold text-red-700 mt-1 pl-7" data-aviso-alergia>${esc(alergia)}</div>` : '')
            + (incid ? `<div class="text-[11px] font-bold text-amber-700 mt-1 pl-7" data-aviso-incidencias>${esc(incid)}</div>` : '');
    }

    /** Linha de complementos de um exame (médico sem unidade): lado, incidências (RX) e contraste (TC/RNM), editáveis a qualquer momento. */
    linhaComplementos(ex) {
        const chip = (ativo, texto, attrs) => `<button type="button" ${attrs} class="px-2 py-0.5 rounded-full border text-[11px] font-bold ${ativo ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 text-gray-600 hover:border-purple-300'}">${esc(texto)}</button>`;
        const mod = ex.modality;
        const comLado = ['RX', 'TC', 'RNM', 'USG', 'MMG'].includes(mod);
        let html = '';
        if (comLado) {
            html += `<span class="text-[10px] font-bold text-gray-500">Lado</span>` + ['Direito', 'Esquerdo', 'Bilateral'].map(l => chip(ex.side === l, l, `data-lado="${l}"`)).join('');
        }
        if (mod === 'RX') {
            html += `<span class="text-[10px] font-bold text-gray-500 ml-2">Incidências</span>` + ['PA', 'Perfil', 'AP', 'Oblíqua', 'Lateral', 'Axial'].map(i => chip((ex.incidences || []).includes(i), i, `data-inc="${i}"`)).join('');
        }
        if (mod === 'TC' || mod === 'RNM') {
            const c = ex.contrast || 'sem';
            html += `<span class="text-[10px] font-bold text-gray-500 ml-2">Contraste</span>` + [['sem', 'Sem'], ['com', 'Com'], ['com-sem', 'Com e sem']].map(([v, t]) => chip(c === v, t, `data-contraste="${v}"`)).join('');
            if (c !== 'sem') {
                html += `<select data-tipo-contraste class="text-[11px] border border-gray-300 rounded px-1 py-0.5"><option value="">Tipo...</option>${CONTRAST_TYPES.map(t => `<option value="${esc(t)}" ${ex.contrastType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
            }
        }
        return html;
    }

    handleSave(andPrint, enviar = false) {
        const cid = this.container.querySelector('#exam-modal-cid')?.value?.trim() || '';
        const justification = this.container.querySelector('#exam-modal-justification')?.value?.trim() || '';
        const typeEl = this.container.querySelector('input[name="exam-type"]:checked');
        const type = typeEl ? typeEl.value : 'externo';

        if (!justification) { Toast.error('A justificativa é obrigatória.'); return; }
        if (this.pendingExams.length === 0) { Toast.error('Adicione pelo menos um exame.'); return; }

        const urgencia = this.container.querySelector('#exam-modal-urgencia')?.value === 'urgente' ? 'urgente' : '';
        const observacaoGeral = this.container.querySelector('#exam-modal-obs-geral')?.value?.trim() || '';
        const request = {
            cid,
            justification,
            ...(urgencia ? { urgencia } : {}),
            ...(observacaoGeral ? { observacaoGeral } : {}),
            type,
            exams: [...this.pendingExams],
            createdAt: new Date().toISOString(),
            patient: {
                name: this.patientData?.name || '',
                birthdate: this.patientData?.birthdate || '',
                age: this.calculateDisplayAge(this.patientData?.birthdate),
                gender: this.patientData?.gender || '',
                cpf: this.patientData?.cpf || '',
                cns: this.patientData?.cns || '',
                address: this.patientData?.address || ''
            }
        };

        if (typeof this.onSave === 'function') {
            this.onSave(request, this.editingIndex);
        }

        // Persist draft so fields survive save without close
        const draftKey = `draft_exam_${this.patientData?.id || 'novo'}`;
        if (!this.soloMode) localStorage.setItem(draftKey, JSON.stringify({ pendingExams: this.pendingExams, cid, justification, type }));
        Toast.success('Solicitação de imagem salva! ✅');

        if (andPrint) {
            this.printRequest(request, enviar);
        }
    }

    /**
     * Print a single request
     */
    /** Abre a janela de conferência do laudo APAC com os dados do pedido (nada é gravado). */
    async abrirApac() {
        const { dadosPacienteSus } = await import('../utils/dadosSus.js');
        const [{ abrirApacDialog }, { PrintUtils }] = await Promise.all([import('./ApacDialog.js'), import('./PrintUtils.js')]);
        const pd = this.patientData || {};
        const info = PrintUtils.resolveDoctorInfo(window.state?.user || {});
        const ls = info.localSettings || {};
        abrirApacDialog({
            paciente: { nome: pd.name || '', sexo: pd.gender || '', nascimento: pd.birthdate || '', ...dadosPacienteSus(pd) },
            exames: [...this.pendingExams],
            cid: this.container.querySelector('#exam-modal-cid')?.value?.trim() || '',
            justificativa: this.container.querySelector('#exam-modal-justification')?.value?.trim() || '',
            observacaoGeral: this.container.querySelector('#exam-modal-obs-geral')?.value?.trim() || '',
            config: window.state?.config || this.institutionData || {},
            medico: { nome: info.doctorName, cpf: ls.cpf || '', conselho: `${info.councilDisplay} ${info.doctorCRM}` },
        });
    }

    printRequest(request, enviar = false) {
        // usa state.config (contém logo1_url/logo2_url de configurations/main)
        const config = window.state?.config || this.institutionData;
        const printHTML = ExamView.getPrintHTML(this.printNameMode ? { ...request, patient: { ...request.patient, name: nomeParaImpressao(request.patient?.name, this.printNameMode) } } : request, config, window.state?.user || {});
        const ctxEnvio = this.soloMode ? { tipo: 'exame', resumo: resumoDeExames('imagem', request), enviarDireto: enviar, paciente: { id: this.patientData?.id, name: request.patient?.name || this.patientData?.name || '' } } : null;
        import('./PrintUtils.js').then(({ PrintUtils }) => PrintUtils.openPrintWindow(printHTML, ctxEnvio));
    }

    refreshPendingList() {
        const container = this.container.querySelector('#exam-modal-pending-exams');
        const countEl = this.container.querySelector('#exam-modal-pending-count');
        const emptyMsg = this.container.querySelector('#exam-modal-pending-empty');

        if (countEl) countEl.textContent = `${this.pendingExams.length} exame(s)`;
        if (emptyMsg) emptyMsg.style.display = this.pendingExams.length > 0 ? 'none' : '';

        if (container) {
            container.querySelectorAll('.pending-exam-item').forEach(el => el.remove());

            this.pendingExams.forEach((ex, i) => {
                const side = ex.side && ex.side !== 'N/A' ? ` (${ex.side})` : '';
                const inc = (ex.incidences || []).join(' + ');
                const contrast = textoContraste(ex) ? '💉 ' + textoContraste(ex).toLowerCase() : '';
                const modColors = { RX: 'bg-purple-200 text-purple-800', TC: 'bg-blue-200 text-blue-800', RNM: 'bg-blue-200 text-blue-800', USG: 'bg-teal-200 text-teal-800', ECG: 'bg-green-200 text-green-800' };

                const div = document.createElement('div');
                div.className = 'pending-exam-item bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 group';
                const mover = this.soloMode
                    ? `<button type="button" class="btn-up p-1 text-gray-400 hover:text-purple-700 text-xs" title="Subir" ${i === 0 ? 'disabled' : ''}>▲</button><button type="button" class="btn-down p-1 text-gray-400 hover:text-purple-700 text-xs" title="Descer" ${i === this.pendingExams.length - 1 ? 'disabled' : ''}>▼</button>`
                    : '';
                div.innerHTML = `
                    <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-5 h-5 bg-blue-200 text-blue-800 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0">${i + 1}</span>
                        <span class="text-[10px] font-black px-1.5 py-0.5 rounded ${modColors[ex.modality] || 'bg-gray-200 text-gray-800'}">${ex.modality}</span>
                        <span class="text-sm font-medium text-gray-800" title="${esc(nomeCompletoExame(ex))}">${esc(nomeCompletoExame(ex))}${side}${this.soloMode && textoContraste(ex) ? ` <span class="text-[11px] font-bold text-blue-600">· ${esc(textoContraste(ex).toLowerCase())}</span>` : ''}</span>
                        ${ex.tuss ? `<span class="text-[9px] font-mono text-gray-400">TUSS ${esc(ex.tuss)}${ex.sus ? ' · SUS ' + esc(ex.sus) : ''}</span>` : ''}
                        ${!this.soloMode && inc ? `<span class="text-[10px] text-purple-500">📐 ${inc}</span>` : ''}
                        ${!this.soloMode && contrast ? `<span class="text-[10px] text-blue-500">${contrast}</span>` : ''}
                    </div>
                    <div class="flex items-center shrink-0">${mover}<button type="button" class="btn-remove-pending ${this.soloMode ? '' : 'opacity-0 group-hover:opacity-100'} p-1 text-red-400 hover:text-red-600 rounded text-xs transition" data-idx="${i}" title="Remover">✕</button></div>
                    </div>
                    ${this.soloMode ? `<div class="flex flex-wrap items-center gap-1 mt-1.5 pl-7" data-complementos>${this.linhaComplementos(ex)}</div>${this.avisosDoExame(ex)}` : ''}
                    ${this.soloMode ? `<div class="mt-1.5 pl-7"><input type="text" data-obs-exame maxlength="300" value="${esc(ex.observation || '')}" placeholder="Observação deste exame (opcional; só sai na impressão se preenchida)" class="w-full text-xs border border-gray-300 rounded px-2 py-1 bg-white focus:ring-2 focus:ring-purple-200 outline-none"></div>` : ''}
                `;
                div.querySelector('.btn-remove-pending').onclick = () => {
                    this.pendingExams.splice(i, 1);
                    this.refreshPendingList();
                };
                if (this.soloMode) {
                    const troca = (de, para) => { const [x] = this.pendingExams.splice(de, 1); this.pendingExams.splice(para, 0, x); this.refreshPendingList(); };
                    div.querySelector('.btn-up').onclick = () => { if (i > 0) troca(i, i - 1); };
                    div.querySelector('.btn-down').onclick = () => { if (i < this.pendingExams.length - 1) troca(i, i + 1); };
                    const comp = div.querySelector('[data-complementos]');
                    comp.addEventListener('click', (ev) => {
                        const b = ev.target.closest('button');
                        if (!b) return;
                        if (b.dataset.lado) ex.side = ex.side === b.dataset.lado ? 'N/A' : b.dataset.lado;   // clicar de novo desmarca
                        else if (b.dataset.inc) {
                            const lista = new Set(ex.incidences || []);
                            if (!lista.delete(b.dataset.inc)) lista.add(b.dataset.inc);
                            ex.incidences = [...lista];
                            const r = ajustarCodigoPorIncidencias(ex, this.gruposIncidencias());   // o código TUSS acompanha o número de incidências marcado
                            if (r.trocou) Object.assign(ex, r.exame);
                        } else if (b.dataset.contraste) {
                            ex.contrast = b.dataset.contraste;
                            if (ex.contrast === 'sem') ex.contrastType = '';   // tipo de contraste só existe com contraste
                        } else return;
                        this.refreshPendingList();
                    });
                    div.querySelector('[data-obs-exame]')?.addEventListener('input', (ev) => { ex.observation = ev.target.value.trim().slice(0, 300); });   // sem refazer a lista: o campo não perde o foco
                    comp.addEventListener('change', (ev) => { if (ev.target.matches('[data-tipo-contraste]')) { ex.contrastType = ev.target.value; this.refreshPendingList(); } });   // refaz a linha: o aviso de alergia depende do tipo
                }
                container.appendChild(div);
            });
        }
    }

    clearExamFields() {
        const prefix = 'modal';
        ['exam-body', 'exam-obs', 'exam-incidence-input', 'exam-contrast-type'].forEach(f => {
            const el = document.getElementById(`${prefix}-${f}`);
            if (el) el.value = '';
        });
        const sideEl = document.getElementById(`${prefix}-exam-side`);
        if (sideEl) sideEl.selectedIndex = 0;
        const contrastEl = document.getElementById(`${prefix}-exam-contrast`);
        if (contrastEl) contrastEl.selectedIndex = 0;
        const chips = document.getElementById(`${prefix}-incidence-chips`);
        if (chips) chips.innerHTML = '';
    }

    setupIncidenceInput() {
        const input = this.container.querySelector('#modal-exam-incidence-input');
        if (input) {
            input.addEventListener('change', () => {
                if (input.value) window.addIncidenceChip('modal', input.value);
            });
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    if (input.value) window.addIncidenceChip('modal', input.value);
                }
            });
        }
    }
}
