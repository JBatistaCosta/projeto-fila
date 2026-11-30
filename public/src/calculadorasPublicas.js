// Página pública das calculadoras clínicas (calculadoras.html): sem login e sem Firebase. Cada calculadora abre por endereço: calculadoras.html#codigo.
// Diferenças para a aba do módulo do médico: não há busca de paciente (nada de dado de paciente aqui), configuração clínica padrão
// (recomendações desligadas, avisos ligados) e o estado de revisão aparece como "a conferir" (a revisão fica guardada só para usuários logados).
// Plano e decisão do João (30/11/2026): docs/calculadoras-clinicas-plano.md, seção 30.
import { Toast } from './ui/toast.js';
import { htmlListaCalculadoras, htmlCalculadora, estadoCalcInicial } from './ui/CalculadorasView.js';
import { ligarCalculadorasComuns } from './ui/calculadorasLiga.js';
import { calculadoraPorId } from './data/calculadoras/index.js';

const el = (id) => document.getElementById(id);
const app = { calc: estadoCalcInicial(), pag: { calc: 1 }, cfgClinica: null };
const TITULO = 'Calculadoras clínicas — RegexMed';

/** Calculadora pedida pelo endereço (#codigo); aceita também #calculadoras/codigo. */
export function idDoEndereco(hash = location.hash) {
    const id = decodeURIComponent(String(hash || '').replace(/^#\/?/, '').replace(/^calculadoras\//, ''));
    return calculadoraPorId(id) ? id : null;
}

function desenhar() {
    const calc = app.calc.id && calculadoraPorId(app.calc.id);
    document.title = calc ? `${calc.nome} — RegexMed` : TITULO;
    el('conteudo').innerHTML = calc
        ? htmlCalculadora(calc, app.calc, null, null, { semPaciente: true })
        : htmlListaCalculadoras({ busca: app.calc.busca, pagina: app.pag.calc, esp: app.calc.esp, tema: app.calc.tema, agrupar: app.calc.agrupar });
    ligarCalculadorasComuns({
        app, el, desenhar, toast: Toast,
        aoAbrir: (id) => { history.pushState(null, '', `#${id}`); },
        aoVoltar: () => { history.pushState(null, '', location.pathname + location.search); },
    });
}

/** Voltar/avançar do navegador e links colados: o endereço manda. */
function seguirEndereco() {
    const id = idDoEndereco();
    if ((app.calc.id || null) === id) return;
    app.calc = { ...estadoCalcInicial(), id };
    desenhar();
}

window.addEventListener('hashchange', seguirEndereco);
window.addEventListener('popstate', seguirEndereco);
app.calc = { ...estadoCalcInicial(), id: idDoEndereco() };
desenhar();
