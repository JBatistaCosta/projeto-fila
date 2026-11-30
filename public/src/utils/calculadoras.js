// Motor das calculadoras clínicas (apoio à decisão). Funções puras, sem tela e sem banco.
// Dados de cada calculadora: public/src/data/calculadoras/. Plano: docs/calculadoras-clinicas-plano.md.
import { hojeSaoPaulo } from './idade.js';

const MARCA_AVISO = 'Apoio à decisão clínica. Não substitui o julgamento do médico. Conteúdo a conferir.';

/** Número digitado ("1,2" ou "1.2"); vazio ou inválido vira null. */
import { recomendacaoAtiva, avisoAtivo, temRecomendacao } from './configClinica.js';

export function parseNumero(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    const t = String(v ?? '').trim().replace(',', '.');
    if (!t || !/^-?\d+(\.\d+)?$/.test(t)) return null;
    return Number(t);
}

/** Idade em anos completos a partir do nascimento (AAAA-MM-DD); null se a data for inválida ou futura. */
export function idadeEmAnos(nascimento, hoje = hojeSaoPaulo()) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(nascimento || ''));
    if (!m) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (!y || !mo || !d) return null;
    let anos = hoje.year - y;
    if (hoje.month < mo || (hoje.month === mo && hoje.day < d)) anos--;
    return anos < 0 ? null : anos;
}

/** Valores que podem vir do cadastro do paciente (idade, sexo, peso, altura), só para os campos que pedem. */
export function valoresDoPaciente(calc, paciente, hoje = hojeSaoPaulo()) {
    const out = {};
    if (!paciente) return out;
    for (const c of calc.campos) {
        if (!c.doPaciente) continue;
        let v = null;
        if (c.doPaciente === 'idade') v = idadeEmAnos(paciente.birthdate, hoje);
        else if (c.doPaciente === 'sexo') v = paciente.gender === 'Feminino' ? 'F' : paciente.gender === 'Masculino' ? 'M' : null;
        else if (c.doPaciente === 'nascimento') v = /^\d{4}-\d{2}-\d{2}/.test(String(paciente.birthdate || '')) ? String(paciente.birthdate).slice(0, 10) : null;
        else if (c.doPaciente === 'peso') v = parseNumero(paciente.weight);
        else if (c.doPaciente === 'altura') v = parseNumero(paciente.height);
        if (v !== null && v !== undefined) out[c.id] = String(v);
    }
    return out;
}

const comparar = (cmp, a, b) => ({ '>=': a >= b, '>': a > b, '<=': a <= b, '<': a < b }[cmp] || false);

const regrasDoCampo = (c) => c.regras || (c.regra ? [c.regra] : []);
const pontosDasOpcoes = (c) => (c.opcoes || []).map(o => o.pontos || 0);

/** Pontuação máxima possível, somada dos campos (conferida contra `pontuacaoMaxima` no teste). */
export function pontuacaoMaximaDosCampos(calc) {
    return calc.campos.reduce((s, c) => {
        if (c.tipo === 'sim_nao') return s + Math.max(0, c.pontos || 0);
        if (c.tipo === 'numero') return s + Math.max(0, ...regrasDoCampo(c).map(r => r.pontos || 0));
        if (c.tipo === 'escolha') return s + Math.max(...pontosDasOpcoes(c));
        return s;
    }, 0);
}

/** Pontuação mínima possível (há itens que subtraem pontos, como o ácido úrico baixo na gota). */
export function pontuacaoMinimaDosCampos(calc) {
    return calc.campos.reduce((s, c) => {
        if (c.tipo === 'sim_nao') return s + Math.min(0, c.pontos || 0);
        if (c.tipo === 'numero') return s + Math.min(0, ...regrasDoCampo(c).map(r => r.pontos || 0));
        if (c.tipo === 'escolha') return s + Math.min(...pontosDasOpcoes(c));
        return s;
    }, 0);
}

/** Número em português (vírgula), sem zeros sobrando: 7 -> "7", 7.5 -> "7,5". */
export const formatarNumero = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
/** Pontos com sinal: "+2", "-1". */
export const formatarPontos = (n) => (n > 0 ? '+' : '') + formatarNumero(n);

function acharFaixa(calc, v) {
    if (calc.tipo === 'formula') {
        return [...(calc.faixas || [])].sort((a, b) => b.de - a.de).find(f => v >= f.de) || null;   // do maior para o menor, sem buracos
    }
    return [...(calc.faixas || [])].sort((a, b) => b.de - a.de).find(f => v >= f.de) || null;   // escore: pelo limite inferior (aceita meio ponto)
}

/**
 * Calcula o resultado. `valores`: { idCampo: valor } (sim_nao = true/false; numero = texto ou número; escolha = valor da opção).
 * Campo numérico ou de escolha em branco deixa o resultado INCOMPLETO (nunca vira zero). Caixa de marcar desmarcada = "não".
 * @returns {{completo:boolean, faltando:string[], erros:string[], avisos:string[], total?:number, valor?:number, valorTexto?:string, faixa?:object, marcados:Array<{rotulo:string,pontos:number}>}}
 */
export function calcular(calc, valores = {}) {
    const r = { completo: false, faltando: [], erros: [], avisos: [], marcados: [] };
    const lidos = {};
    for (const c of calc.campos) {
        const bruto = valores[c.id];
        if (c.tipo === 'sim_nao') { lidos[c.id] = bruto === true; continue; }
        if (c.tipo === 'numero') {
            const n = parseNumero(bruto);
            if (n === null) { if (!c.opcional) r.faltando.push(c.rotulo); continue; }
            if ((c.min !== undefined && n < c.min) || (c.max !== undefined && n > c.max)) {
                r.erros.push(`${c.rotulo}: valor fora do esperado (${String(c.min).replace('.', ',')} a ${String(c.max).replace('.', ',')} ${c.unidade || ''}).`.replace(' .', '.'));
                continue;
            }
            lidos[c.id] = n;
        } else if (c.tipo === 'data') {
            // data em AAAA-MM-DD (campo de data do módulo); em branco só falta se o campo não for opcional
            const t = String(bruto ?? '').trim();
            if (!t) { if (!c.opcional) r.faltando.push(c.rotulo); continue; }
            if (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t + 'T00:00:00Z')) || new Date(t + 'T00:00:00Z').toISOString().slice(0, 10) !== t) { r.erros.push(`${c.rotulo}: data inválida.`); continue; }
            lidos[c.id] = t;
        } else if (c.tipo === 'escolha') {
            const v = (bruto === undefined || bruto === '') && c.padrao !== undefined ? c.padrao : bruto;
            if (!(c.opcoes || []).some(o => o.valor === v)) { r.faltando.push(c.rotulo); continue; }
            lidos[c.id] = v;
        }
    }
    // Calculadoras com exames opcionais (ex.: critérios de diagnóstico): exige um mínimo de campos preenchidos
    if (calc.minimoPreenchidos) {
        const preenchidos = calc.campos.filter(c => c.opcional && lidos[c.id] !== undefined).length;
        if (preenchidos < calc.minimoPreenchidos && !r.erros.length) r.faltando.push(calc.rotuloMinimo || `pelo menos ${calc.minimoPreenchidos} exame(s)`);
    }
    // Dados mínimos próprios da calculadora (ex.: DUM ou ultrassom completo): `faltaDados(lidos)` devolve o texto do que falta
    if (typeof calc.faltaDados === 'function' && !r.faltando.length && !r.erros.length) { const f = calc.faltaDados(lidos); if (f) r.faltando.push(f); }
    if (r.faltando.length || r.erros.length) return r;
    r.completo = true;
    for (const p of calc.avisosPopulacao || []) { if (p.quando(lidos)) r.avisos.push(p.texto); }

    if (calc.tipo === 'formula') {
        const bruto = calc.calcular(lidos);
        if (!Number.isFinite(bruto)) { r.completo = false; r.erros.push('Não foi possível calcular com esses valores.'); return r; }
        const casas = calc.casasDecimais ?? 1;
        r.valor = Number(bruto.toFixed(casas));
        r.valorTexto = `${r.valor.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })} ${calc.unidadeResultado || ''}`.trim();
        if (typeof calc.formatarValor === 'function') r.valorTexto = calc.formatarValor(r.valor);   // texto próprio do resultado (ex.: "39 semanas e 5 dias")
        r.faixa = acharFaixa(calc, bruto);
        // Resultados adicionais da mesma fórmula (ex.: PREVENT calcula vários desfechos)
        if (typeof calc.extras === 'function') {
            r.extras = calc.extras(lidos).map(e => {
                if (e.texto !== undefined) return { rotulo: e.rotulo, texto: e.texto };
                const c = e.casas ?? casas;
                const t = e.valor.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
                return { rotulo: e.rotulo, texto: `${t} ${e.unidade ?? calc.unidadeResultado ?? ''}`.trim() };
            });
        }
        if (typeof calc.graficos === 'function') r.graficos = calc.graficos(lidos);   // gráficos SVG (ex.: curvas de crescimento com o ponto da criança)
        if (typeof calc.marcos === 'function') r.marcos = calc.marcos(lidos);   // calendário de marcos com datas (ex.: gestação)
        return r;
    }

    let total = 0;
    const ptsPorCampo = {};
    for (const c of calc.campos) {
        let pts = 0;
        if (c.tipo === 'sim_nao' && lidos[c.id]) pts = c.pontos || 0;
        else if (c.tipo === 'numero') pts = (regrasDoCampo(c).find(g => comparar(g.cmp, lidos[c.id], g.valor)) || {}).pontos || 0;
        else if (c.tipo === 'escolha') pts = (c.opcoes.find(o => o.valor === lidos[c.id]) || {}).pontos || 0;
        if (pts) r.marcados.push({ rotulo: c.rotulo, pontos: pts });
        ptsPorCampo[c.id] = pts;
        total += pts;
    }
    r.total = total;
    r.faixa = acharFaixa(calc, total);
    // Critérios de entrada ou suficientes (ex.: gota): decidem a classificação antes ou além da soma
    const desvio = (calc.desvios || []).find(d => d.quando(lidos, ptsPorCampo, total));
    if (desvio) { r.faixa = desvio.faixa; if (desvio.ocultarTotal) r.semTotal = true; }
    return r;
}

/** Texto para colar no prontuário: resultado, itens que pontuaram, fonte, versão e o aviso. Sem nome nem dado do paciente. */
export function textoResultado(calc, r, cfg = null) {
    if (!r?.completo) return '';
    const cab = calc.tipo === 'formula'
        ? (calc.ocultarValor ? calc.nome : `${calc.nome}: ${r.valorTexto}`)
        : r.semTotal ? calc.nome : `${calc.nome}: ${formatarNumero(r.total)}/${formatarNumero(calc.pontuacaoMaxima)}`;
    const linhas = [r.faixa ? `${cab} — ${r.faixa.rotulo}.` : `${cab}.`];
    if (r.faixa?.interpretacao) linhas.push(r.faixa.interpretacao);
    if (r.extras?.length) linhas.push(r.extras.map(e => `${e.rotulo}: ${e.texto}`).join('; ') + '.');
    if (r.faixa?.recomendacao && recomendacaoAtiva(cfg, calc)) linhas.push('Recomendação (a conferir): ' + r.faixa.recomendacao);
    if (r.marcados.length) linhas.push('Itens que pontuaram: ' + r.marcados.map(m => `${m.rotulo} (${formatarPontos(m.pontos)})`).join('; ') + '.');
    if (avisoAtivo(cfg, 'populacao')) for (const a of r.avisos) linhas.push('Atenção: ' + a);
    linhas.push(`Fonte: ${calc.fontes[0].citacao} (versão ${calc.versao}, ${calc.atualizadoEm}).`);
    linhas.push(calc.aviso || MARCA_AVISO);
    return linhas.join('\n');
}

/** Confere se um arquivo de dados está completo e coerente. Devolve a lista de problemas (vazia = ok). */
export function validarCalculadora(calc) {
    const p = [];
    const falta = (campo) => p.push(`${calc.id || '?'}: falta ${campo}`);
    for (const k of ['id', 'nome', 'tipo', 'finalidade', 'populacao', 'versao', 'atualizadoEm', 'aviso', 'licenca']) if (!calc[k]) falta(k);
    if (!['escore', 'formula'].includes(calc.tipo)) p.push(`${calc.id}: tipo inválido`);
    if (temRecomendacao(calc) && !calc.recomendacoesFonte) p.push(`${calc.id}: recomendação precisa de recomendacoesFonte`);
    if (calc.status !== 'a_conferir' && calc.status !== 'revisado') p.push(`${calc.id}: status inválido`);
    if (!/a conferir/i.test(calc.aviso || '') || !/apoio à decisão/i.test(calc.aviso || '')) p.push(`${calc.id}: aviso deve dizer "apoio à decisão" e "a conferir"`);
    if (!Array.isArray(calc.fontes) || !calc.fontes.length || calc.fontes.some(f => !f.citacao || !/^https:\/\//.test(f.link || ''))) p.push(`${calc.id}: toda fonte precisa de citação e link https`);
    if (!Array.isArray(calc.campos) || !calc.campos.length) falta('campos');
    if (calc.tipo === 'escore' && (!Array.isArray(calc.faixas) || !calc.faixas.length)) falta('faixas');
    if (!Array.isArray(calc.casosTeste) || !calc.casosTeste.length) falta('casosTeste');
    const ids = new Set();
    for (const c of calc.campos || []) {
        if (ids.has(c.id)) p.push(`${calc.id}: campo repetido ${c.id}`);
        ids.add(c.id);
        if (!c.rotulo) p.push(`${calc.id}: campo ${c.id} sem rótulo`);
        if (c.tipo === 'numero' && (c.min === undefined || c.max === undefined || !c.unidade)) p.push(`${calc.id}: campo ${c.id} precisa de min, max e unidade`);
        if (c.tipo === 'escolha' && !(c.opcoes || []).length) p.push(`${calc.id}: campo ${c.id} sem opções`);
    }
    if (calc.tipo === 'escore') {
        const min = calc.pontuacaoMinima ?? 0;
        if (pontuacaoMaximaDosCampos(calc) !== calc.pontuacaoMaxima) p.push(`${calc.id}: pontuação máxima declarada (${calc.pontuacaoMaxima}) difere da soma dos campos (${pontuacaoMaximaDosCampos(calc)})`);
        if (pontuacaoMinimaDosCampos(calc) !== min) p.push(`${calc.id}: pontuação mínima declarada (${min}) difere da soma dos campos (${pontuacaoMinimaDosCampos(calc)})`);
        const f = [...(calc.faixas || [])].sort((a, b) => a.de - b.de);
        if (f.length && f[0].de !== min) p.push(`${calc.id}: a primeira faixa deve começar na pontuação mínima (${min})`);
        f.forEach((x, i) => { if (i && x.de <= f[i - 1].de) p.push(`${calc.id}: faixas repetidas em ${x.de}`); if (x.de > calc.pontuacaoMaxima) p.push(`${calc.id}: faixa começa acima da pontuação máxima`); });
    }
    for (const c of calc.campos || []) {
        if (c.tipo === 'escolha' && c.padrao !== undefined && !c.opcoes.some(o => o.valor === c.padrao)) p.push(`${calc.id}: padrão do campo ${c.id} não é uma das opções`);
    }
    if (calc.tipo === 'formula' && typeof calc.calcular !== 'function') falta('calcular()');
    return p;
}

/** Texto dos marcos de um calendário (os mesmos que estão na tela). `soEssenciais` = só os marcados como essenciais. */
export function textoMarcos(calc, r, { soEssenciais = true, grupo = '' } = {}) {
    if (!r?.marcos?.length) return '';
    const lista = r.marcos.filter(m => (!soEssenciais || m.ess) && (!grupo || m.grupo === grupo));
    const linhas = lista.map(m => `- ${m.rotulo}: ${m.ponto ? m.inicio : `${m.inicio} a ${m.fim}`} (${m.ig} sem; ${m.quando}).`);
    return [`Calendário da gestação (${calc.nome}):`, ...linhas, 'Janelas de referência, a conferir; a indicação de cada exame é do médico.'].join('\n');
}
