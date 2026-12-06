// Posologias GERAIS sugeridas a partir das bulas (Super Admin › Segurança › Posologias das bulas).
// "Gerais": servem de sugestão para o medicamento, não são a prescrição de um paciente. Tudo nasce "a conferir";
// só o revisor aprova ou descarta (com nome e data). Um documento por bula em posologias_bula/{idBula}.
import { impressao } from './revisaoCalculadoras.js';
import { resumoLimites } from './limitesBula.js';

export const ESTADOS_ITEM = ['a_conferir', 'aprovada', 'descartada'];

/** Identificador estável do item: a bula + o trecho original (se o trecho não mudou, a decisão vale). */
export const idItem = (bulaId, trecho) => `${bulaId}_${impressao(String(trecho || ''))}`;

/**
 * Junta os candidatos lidos agora com o que já foi decidido antes.
 * Itens já conhecidos mantêm status, comando editado e revisão; novos entram "a conferir";
 * itens decididos que não aparecem mais ficam (marcados `sumiu`), os "a conferir" que sumiram saem.
 * @param {object|null} existente documento salvo (ou null)
 * @param {{id:string,name?:string,source?:string,audience?:string,bula_date?:string}} bula
 * @param {object[]} achados saída de extrairPosologiasDeSecoes
 */
export function mesclarBula(existente, bula, achados) {
    const antes = new Map((existente?.itens || []).map((i) => [i.id, i]));
    const vistos = new Set();
    const itens = achados.map((a) => {
        const id = idItem(bula.id, a.trecho);
        vistos.add(id);
        const ant = antes.get(id);
        const tipo = a.tipo || 'posologia';
        const base = {
            id, tipo, label: a.label || '', secao: a.secao, trecho: a.trecho, faixa: a.faixa?.cond || null,
            comando_bula: a.comando, frase_bula: a.frase, completo: !!a.completo,
            pendencias: [...(a.avisos || [])], nota: a.nota || '', via_inferida: !!a.viaInferida,
            limites: a.limites || null, // dose mín./máx., vezes ao dia e intervalo escritos na bula (uso clínico futuro; não muda a frase)
        };
        // Só posologia tem comando; um comando antigo de frase que hoje é "limite/titulação/ajuste" não vale (a decisão já tomada, sim)
        // e o comando que o leitor propôs antes (sem edição do revisor) é trocado pelo de agora, para as melhorias do leitor valerem na releitura
        const editado = ant && ant.comando !== undefined && ant.comando !== ant.comando_bula;
        const comandoAnt = ant?.status !== 'a_conferir' || (tipo === 'posologia' && editado) ? ant?.comando : undefined;
        return ant
            ? { ...base, ...(ant.ia ? { ia: ant.ia } : {}), comando: comandoAnt ?? a.comando, status: ant.status || 'a_conferir', revisor: ant.revisor || '', data: ant.data || '', obs: ant.obs || '' }
            : { ...base, comando: a.comando, status: 'a_conferir', revisor: '', data: '', obs: '' };
    });
    for (const ant of antes.values()) if (!vistos.has(ant.id) && ant.status !== 'a_conferir') itens.push({ ...ant, sumiu: true });
    return {
        nome: bula.name || existente?.nome || bula.id, bula_id: bula.id, fonte: bula.source || '', publico_bula: bula.audience || '', data_bula: bula.bula_date || '',
        apresentacao: bula.apresentacao || existente?.apresentacao || null,
        itens, atualizado_ms: Date.now(),
    };
}

/** Edita o comando de um item: volta a "a conferir" (a revisão anterior não vale mais para o texto novo). */
export function editarComando(item, comando) {
    const novo = String(comando || '').trim();
    if (novo === item.comando) return item;
    return { ...item, comando: novo, status: 'a_conferir', revisor: '', data: '', obs: '' };
}

export function validarMeta({ revisor, data }) {
    if (!String(revisor || '').trim()) return 'Informe o nome do revisor.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data || ''))) return 'Informe a data da revisão.';
    return '';
}

/** Aprova ou descarta (ou volta a "a conferir") um item, com a marca do revisor. */
export function decidirItem(item, status, meta, obs = '') {
    if (!ESTADOS_ITEM.includes(status)) throw new Error('Situação inválida.');
    if (status === 'a_conferir') return { ...item, status, revisor: '', data: '', obs: '' };
    return { ...item, status, revisor: String(meta.revisor).trim(), data: meta.data, obs: String(obs || '').trim() };
}

/** Lista plana de itens (com a bula de origem) para a tela filtrar e paginar. */
export function itensPlanos(docs) {
    const out = [];
    for (const [bulaId, d] of Object.entries(docs || {})) for (const i of d.itens || []) out.push({ tipo: 'posologia', ...i, bulaId, nome: d.nome, fonte: d.fonte, publico_bula: d.publico_bula, data_bula: d.data_bula, link: d.link || '', apresentacao: d.apresentacao || null });
    return out.sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR') || String(a.label).localeCompare(String(b.label), 'pt-BR'));
}

export function contagem(itens) {
    const c = { a_conferir: 0, aprovada: 0, descartada: 0 };
    for (const i of itens) c[i.status] = (c[i.status] || 0) + 1;
    return c;
}

/**
 * Texto para exportar o resultado da pesquisa (a lista já filtrada da tela), para o revisor mandar a quem for ajudar.
 * Inclui o trecho da bula, o comando e a frase como estão agora, a situação e a revisão. Não leva nada de paciente.
 * @param {object[]} itens saída de itensPlanos (já filtrada)
 * @param {{filtro?:string, geradoEm?:string}} info
 */
export function exportarMarkdown(itens, { filtro = '', geradoEm = '' } = {}, fraseDe = () => '') {
    const c = contagem(itens);
    const linhas = ['# Posologias das bulas (resultado da pesquisa)', '',
        `${itens.length} posologia(s)${filtro ? ` · filtro: ${filtro}` : ''}${geradoEm ? ` · gerado em ${geradoEm}` : ''}`,
        `A conferir: ${c.a_conferir} · aprovadas: ${c.aprovada} · descartadas: ${c.descartada}`,
        'Posologias gerais sugeridas pelas bulas; tudo "a conferir" até o revisor aprovar.', ''];
    let atual = null;
    for (const i of itens) {
        if (i.nome !== atual) { atual = i.nome; linhas.push(`## ${atual}`, `Fonte: ${i.fonte || '?'} · ${i.publico_bula || '?'}${i.data_bula ? ` · ${i.data_bula}` : ''}${i.link ? ` · ${i.link}` : ''}`, ...(i.apresentacao?.resumo ? [`Apresentação: ${i.apresentacao.resumo}`] : []), ''); }
        linhas.push(`### ${i.label || '(sem rótulo)'} — ${i.tipo && i.tipo !== 'posologia' ? `${i.tipo} · ` : ''}${i.status.replace('_', ' ')}`);
        linhas.push(`- Trecho da bula: ${String(i.trecho || '').replace(/\n/g, ' ')}`);
        linhas.push(`- Comando da barra: \`${i.comando || ''}\`${i.comando !== i.comando_bula ? ` (leitor propôs: \`${i.comando_bula || ''}\`)` : ''}`);
        const frase = fraseDe(i.comando);
        if (frase) linhas.push(`- Frase gerada: ${frase}`);
        if (i.limites) linhas.push(`- Limites da bula: ${resumoLimites(i.limites)}`);
        if (i.pendencias?.length) linhas.push(`- Pendências: ${i.pendencias.join('; ')}`);
        for (const sg of i.ia?.sugestoes || []) linhas.push(`- Sugestão da IA${sg.rotulo ? ` (${sg.rotulo})` : ''}: ${sg.comando ? `\`${sg.comando}\` → ${sg.frase || ''}` : `${sg.tipo || 'sem comando'}`}${sg.avisos?.length ? ` · avisos: ${sg.avisos.join('; ')}` : ''}`);
        if (i.nota) linhas.push(`- Nota: ${i.nota}`);
        if (i.status !== 'a_conferir') linhas.push(`- ${i.status === 'aprovada' ? 'Aprovada' : 'Descartada'} por ${i.revisor || '?'}, ${i.data || '?'}${i.obs ? ` · ${i.obs}` : ''}`);
        if (i.sumiu) linhas.push('- Não aparece mais na bula.');
        linhas.push('');
    }
    return linhas.join('\n');
}

/** Guarda no item a resposta da IA (sugestões já convertidas em linha da barra). */
export function aplicarIA(item, sugestoes, { modelo = '', agora = Date.now() } = {}) {
    return { ...item, ia: { sugestoes, modelo, quando_ms: agora } };
}
