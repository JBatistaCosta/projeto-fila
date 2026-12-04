// Ligação da tela de calculadoras (lista, filtros, campos, resultado ao vivo, calendário, copiar texto e copiar link).
// Usada pela aba Calculadoras do módulo do médico (prescricaoApp.js) e pela página pública calculadoras.html (calculadorasPublicas.js).
// Plano: docs/calculadoras-clinicas-plano.md. Nada é gravado.
import { htmlResultado, htmlCalendario, estadoCalcInicial } from './CalculadorasView.js';
import { calculadoraPorId } from '../data/calculadoras/index.js';
import { calcular as calcularCalc, textoResultado as textoCalc, textoMarcos } from '../utils/calculadoras.js';
import { aprimorarCampoData } from './CampoData.js';
import { htmlImpressao } from '../utils/impressaoCalculadora.js';

/** Abre a página de impressão da calculadora (A5 ou A4) numa janela e chama a impressão. Nada é gravado. */
export function imprimirCalculadora(calc, r, formato) {
    const w = window.open('', '_blank', 'width=900,height=800');
    if (!w) return false;
    w.document.write(htmlImpressao(calc, r, { formato, data: new Date().toLocaleDateString('pt-BR') }));
    w.document.close();
    w.onload = () => { w.focus(); w.print(); };
    return true;
}

/** Link curto público de uma calculadora: https://site/c/código (a regra /c/** do firebase.json abre calculadoras.html). */
export const linkDaCalculadora = (id) => new URL(`/c/${encodeURIComponent(id)}`, (typeof location !== 'undefined' ? location.href : 'https://exemplo.local/')).href;

/**
 * Liga os controles da tela de calculadoras já desenhada. `app` tem `calc` (estado), `pag` (páginas) e `cfgClinica`.
 * Devolve a calculadora aberta (ou null, se está na lista) para quem quiser ligar algo a mais (ex.: busca de paciente).
 */
export function ligarCalculadorasComuns({ app, el, desenhar, toast, aoAbrir, aoVoltar }) {
    document.querySelectorAll('[data-calc-abrir]').forEach(b => b.addEventListener('click', () => {
        app.calc = { ...estadoCalcInicial(), id: b.dataset.calcAbrir };
        desenhar();
        window.scrollTo(0, 0);
        aoAbrir?.(b.dataset.calcAbrir);
    }));
    const busca = el('calc-busca');
    busca?.addEventListener('input', () => {
        app.calc.busca = busca.value; app.pag.calc = 1;
        desenhar();
        const novo = el('calc-busca');
        novo.focus(); novo.setSelectionRange(novo.value.length, novo.value.length);
    });
    [['calc-esp', 'esp'], ['calc-tema', 'tema'], ['calc-agrupar', 'agrupar']].forEach(([id, k]) => el(id)?.addEventListener('change', (e) => { app.calc[k] = e.target.value; app.pag.calc = 1; desenhar(); }));
    const calc = app.calc.id && calculadoraPorId(app.calc.id);
    if (!calc) return null;
    el('calc-voltar')?.addEventListener('click', () => { app.calc = estadoCalcInicial(); desenhar(); aoVoltar?.(); });
    // Limpar: zera todos os campos e o paciente escolhido (nada fica guardado)
    el('calc-limpar')?.addEventListener('click', () => { app.calc = { ...estadoCalcInicial(), id: app.calc.id }; desenhar(); });
    // Calendário (botão que desce a lista de marcos): redesenha só o seu bloco e religa os controles
    const ligarCalendario = (r) => {
        const box = el('calc-calendario'); if (!box) return;
        box.innerHTML = htmlCalendario(r, app.calc.cal);
        const refazer = () => ligarCalendario(r);
        el('cal-botao')?.addEventListener('click', () => { app.calc.cal.aberto = !app.calc.cal.aberto; refazer(); });
        el('cal-grupo')?.addEventListener('change', (e) => { app.calc.cal.grupo = e.target.value; refazer(); });
        el('cal-todos')?.addEventListener('change', (e) => { app.calc.cal.todos = e.target.checked; refazer(); });
        el('cal-copiar')?.addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(textoMarcos(calc, r, { soEssenciais: !app.calc.cal.todos, grupo: app.calc.cal.grupo })); toast.success('Calendário copiado em texto.'); }
            catch { toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
        });
    };
    const ligarImprimir = () => document.querySelectorAll('[data-calc-imprimir]').forEach(b => b.addEventListener('click', () => {
        const r = calcularCalc(calc, app.calc.valores);
        if (!imprimirCalculadora(calc, r, b.dataset.calcImprimir)) toast.error('O navegador bloqueou a janela de impressão. Libere pop-ups para este site.');
    }));
    const atualizar = () => {
        const r = calcularCalc(calc, app.calc.valores);
        el('calc-resultado').innerHTML = htmlResultado(calc, r, app.cfgClinica);
        ligarImprimir();
        ligarCalendario(r);
        const bc = el('calc-calcular'); if (bc) bc.textContent = r.completo ? 'Recalcular' : 'Calcular';
        el('calc-copiar')?.addEventListener('click', async () => {
            try { await navigator.clipboard.writeText(textoCalc(calc, r, app.cfgClinica)); toast.success('Resultado copiado em texto.'); }
            catch { toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
        });
    };
    // Calcular/Recalcular: refaz a conta com o que está nos campos agora (data em branco = hoje de novo) e leva o olhar ao resultado
    el('calc-calcular')?.addEventListener('click', () => {
        atualizar();
        el('calc-resultado')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
    el('calc-copiar')?.addEventListener('click', async () => {
        const r = calcularCalc(calc, app.calc.valores);
        try { await navigator.clipboard.writeText(textoCalc(calc, r, app.cfgClinica)); toast.success('Resultado copiado em texto.'); }
        catch { toast.error('Não foi possível copiar. Selecione o texto e copie à mão.'); }
    });
    ligarImprimir();
    ligarCalendario(calcularCalc(calc, app.calc.valores));
    document.querySelectorAll('input[type="date"][data-calc-campo]').forEach(inp => aprimorarCampoData(inp));   // campo de data do módulo (digitar/colar dd/mm/aaaa)
    document.querySelectorAll('[data-calc-campo]').forEach(inp => {
        const id = inp.dataset.calcCampo;
        inp.addEventListener(inp.type === 'checkbox' || inp.type === 'radio' || inp.tagName === 'SELECT' ? 'change' : 'input', () => {
            if (inp.type === 'radio' && !inp.checked) return;
            app.calc.valores[id] = inp.type === 'checkbox' ? inp.checked : inp.value;
            app.calc.doCadastro = app.calc.doCadastro.filter(x => x !== id);   // o médico mexeu: deixa de ser "do cadastro"
            inp.closest('label')?.querySelector('.calc-cad')?.remove();
            atualizar();
        });
    });
    el('calc-copiar-link')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(linkDaCalculadora(calc.id)); toast.success('Link da calculadora copiado.'); }
        catch { toast.error('Não foi possível copiar. O endereço está na barra do navegador.'); }
    });
    return calc;
}
