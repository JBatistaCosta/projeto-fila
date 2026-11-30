// Página pública das calculadoras clínicas (calculadoras.html): sem login e sem o SDK do Firebase. Cada calculadora abre por endereço: link curto /c/código (ou calculadoras.html#código).
// A única leitura de dados é o documento clinical_settings/publico (códigos ocultos), por REST e sem login (services/calculadorasPublicasRest.js).
// Diferenças para a aba do módulo do médico: não há busca de paciente (nada de dado de paciente aqui), configuração clínica padrão
// (recomendações desligadas, avisos ligados) e o estado de revisão aparece como "a conferir" (a revisão fica guardada só para usuários logados).
// Plano e decisão do João (30/11/2026): docs/calculadoras-clinicas-plano.md, seção 30.
import { Toast } from './ui/toast.js';
import { htmlListaCalculadoras, htmlCalculadora, estadoCalcInicial } from './ui/CalculadorasView.js';
import { ligarCalculadorasComuns } from './ui/calculadorasLiga.js';
import { calculadoraPorId, CALCULADORAS } from './data/calculadoras/index.js';
import { carregarOcultasPublicas } from './services/calculadorasPublicasRest.js';
import { calculadorasVisiveis } from './utils/configClinica.js';

const el = (id) => document.getElementById(id);
const app = { calc: estadoCalcInicial(), pag: { calc: 1 }, cfgClinica: null };
let ocultas = [];          // códigos que o Super Admin escondeu do público (Gerenciador clínico); padrão: nenhuma
let avisoOculta = '';      // aparece na lista quando o link pedido está oculto
const TITULO = 'Calculadoras clínicas — RegexMed';

/** Calculadora pedida pelo endereço: link curto /c/código ou, como antes, calculadoras.html#código (também #calculadoras/código). */
export function idDoEndereco(hash = location.hash, caminho = location.pathname) {
    const noCaminho = String(caminho || '').match(/^\/c\/([^/]+)\/?$/);
    const bruto = noCaminho ? noCaminho[1] : String(hash || '').replace(/^#\/?/, '').replace(/^calculadoras\//, '');
    let id = ''; try { id = decodeURIComponent(bruto); } catch { /* endereço malformado: cai na lista */ }
    return calculadoraPorId(id) && !ocultas.includes(id) ? id : null;
}
/** O endereço pede uma calculadora que existe mas está oculta ao público? */
const pedidaOculta = () => { const noCaminho = location.pathname.match(/^\/c\/([^/]+)\/?$/); let id = ''; try { id = decodeURIComponent(noCaminho ? noCaminho[1] : location.hash.replace(/^#\/?/, '').replace(/^calculadoras\//, '')); } catch { /* malformado */ } return !!calculadoraPorId(id) && ocultas.includes(id); };
const PAGINA_LISTA = '/calculadoras.html';

function desenhar() {
    const calc = app.calc.id && calculadoraPorId(app.calc.id);
    document.title = calc ? `${calc.nome} — RegexMed` : TITULO;
    el('conteudo').innerHTML = calc
        ? htmlCalculadora(calc, app.calc, null, null, { semPaciente: true })
        : htmlListaCalculadoras({ busca: app.calc.busca, pagina: app.pag.calc, esp: app.calc.esp, tema: app.calc.tema, agrupar: app.calc.agrupar, lista: calculadorasVisiveis(CALCULADORAS, ocultas), aviso: avisoOculta });
    ligarCalculadorasComuns({
        app, el, desenhar, toast: Toast,
        aoAbrir: (id) => { history.pushState(null, '', `/c/${encodeURIComponent(id)}`); },
        aoVoltar: () => { history.pushState(null, '', PAGINA_LISTA); },
    });
    // páginas da lista (a ligação comum não trata a paginação: no módulo do médico ela é tratada pela página)
    document.querySelectorAll('[data-pag^="calc:"]').forEach((b) => b.addEventListener('click', () => { app.pag.calc = Number(b.dataset.pag.split(':')[1]); desenhar(); }));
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
// Antes de desenhar, lê a lista de calculadoras ocultas (até 2,5 s; se falhar, todas aparecem)
ocultas = await carregarOcultasPublicas({ validos: CALCULADORAS.map((c) => c.id) });
if (pedidaOculta()) avisoOculta = 'Esta calculadora não está disponível ao público no momento. Escolha outra abaixo.';
app.calc = { ...estadoCalcInicial(), id: idDoEndereco() };
desenhar();
