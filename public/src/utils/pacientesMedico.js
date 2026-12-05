// Pacientes do médico (módulo Prescrição, sem unidade): cadastro, busca e registro do histórico de receitas.
// Tudo que não depende do Firebase fica aqui para ter teste (pacientesMedico.test.mjs).
import { receitaParaTexto } from './receitaTexto.js';
import { normalizarEmail } from './envioDigital.js';
import { tokenize, scoreFields, phoneticKey, editDistance, maxEdits } from './medFuzzy.js';
import { normalizarEndereco, enderecoEmLinha, validarEndereco } from './enderecoMedico.js';
import { sincronizarMedidas } from './medidasPaciente.js';
import { sincronizarDadosClinicos } from './dadosClinicos.js';

const txt = (v) => String(v ?? '').trim();
const digitos = (v) => String(v ?? '').replace(/\D/g, '');
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export const GENEROS = ['Masculino', 'Feminino', 'Indeterminado'];

/** CPF com 11 dígitos e dígitos verificadores corretos (vazio = não informado, tratado por quem chama). */
export function cpfValido(cpf) {
    const d = digitos(cpf);
    if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
    const dv = (n) => {
        let soma = 0;
        for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
        const r = (soma * 10) % 11;
        return r === 10 ? 0 : r;
    };
    return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}

/** Campos guardados do paciente (nascimento no formato AAAA-MM-DD, o mesmo da tela de receita). */
export function normalizarPaciente(p = {}) {
    const enderecoDet = normalizarEndereco(p.enderecoDet);
    const atuais = sincronizarMedidas({ medidas: p.medidas, weight: txt(p.weight), height: txt(p.height), pesoData: txt(p.pesoData), alturaData: txt(p.alturaData) });   // peso/altura = medida mais recente do histórico
    const clinicos = sincronizarDadosClinicos({ dadosClinicos: p.dadosClinicos, allergies: txt(p.allergies) });   // texto de alergias = ativas e latentes da lista
    return {
        name: txt(p.name),
        birthdate: txt(p.birthdate),
        gender: GENEROS.includes(p.gender) ? p.gender : '',
        cpf: txt(p.cpf),
        cns: digitos(p.cns),
        nomeMae: txt(p.nomeMae),
        passaporte: txt(p.passaporte),
        passaportePais: txt(p.passaportePais),
        weight: atuais.weight,
        pesoData: atuais.pesoData,
        height: atuais.height,
        alturaData: atuais.alturaData,
        medidas: atuais.medidas,
        allergies: clinicos.allergies,
        dadosClinicos: clinicos.dadosClinicos,
        // Endereço em campos (`enderecoDet`); a linha `address` é montada deles. Sem campos, vale o texto antigo.
        enderecoDet,
        address: enderecoEmLinha(enderecoDet) || txt(p.address),
        telefone: txt(p.telefone),
        telefoneWhatsapp: p.telefoneWhatsapp === true,
        // Contato de recado ou responsável (útil para crianças)
        contatoNome: txt(p.contatoNome),
        contatoParentesco: txt(p.contatoParentesco),
        contatoTelefone: txt(p.contatoTelefone),
        email: normalizarEmail(p.email),
        usoContinuo: normalizarUsoContinuo(p.usoContinuo),
        arquivado: p.arquivado === true,
    };
}

export const MESES_PESO_ANTIGO = 6;
const hojeISO = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

/** Datas de medição: peso/altura que mudaram (ou apareceram) ganham a data de hoje; os que não mudaram mantêm a data. */
export function atualizarDatasMedidas(antigo = {}, novo = {}, hoje = hojeISO()) {
    const mudou = (k) => txt(novo[k]) !== txt(antigo[k]);
    return {
        pesoData: txt(novo.weight) ? (mudou('weight') ? hoje : (antigo.pesoData || novo.pesoData || '')) : '',
        alturaData: txt(novo.height) ? (mudou('height') ? hoje : (antigo.alturaData || novo.alturaData || '')) : '',
    };
}

/** Texto de aviso se o peso é antigo (6 meses ou mais) ou não tem data; vazio se está em dia ou sem peso. */
export function avisoPesoAntigo(p = {}, hoje = new Date(), meses = MESES_PESO_ANTIGO) {
    if (!txt(p.weight)) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt(p.pesoData));
    if (!m) return 'Peso sem data de medição: confira se ainda vale.';
    const ref = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    let dif = (hoje.getFullYear() - ref.getFullYear()) * 12 + hoje.getMonth() - ref.getMonth();
    if (hoje.getDate() < ref.getDate()) dif -= 1;
    if (dif < meses) return '';
    return `Peso medido em ${m[3]}/${m[2]}/${m[1]} (há ${dif} meses): confira antes de calcular doses.`;
}

/** Máscaras de digitação (só formato; quem valida é `validarPaciente`). Aceitam texto já formatado. */
export function mascaraCpf(v) {
    const d = digitos(v).slice(0, 11);
    return d.replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2');
}
export function mascaraCns(v) {
    const d = digitos(v).slice(0, 15);
    return [d.slice(0, 3), d.slice(3, 7), d.slice(7, 11), d.slice(11, 15)].filter(Boolean).join(' ');
}
export function mascaraTelefone(v) {
    const d = digitos(v).slice(0, 11);
    if (d.length <= 2) return d.length ? `(${d}` : '';
    const ddd = `(${d.slice(0, 2)}) `;
    return d.length <= 10 ? ddd + d.slice(2).replace(/^(\d{4})(\d)/, '$1-$2') : ddd + d.slice(2).replace(/^(\d{5})(\d)/, '$1-$2');
}

/**
 * CNS (cartão SUS) com dígito verificador. Definitivo (começa com 1 ou 2): pelos 11 primeiros dígitos (soma ponderada, módulo 11);
 * provisório (7, 8 ou 9): soma ponderada dos 15 dígitos divisível por 11. Vazio/outro tamanho = falso.
 */
export function cnsValido(cns) {
    const d = digitos(cns);
    if (d.length !== 15) return false;
    if (/^[12]/.test(d)) {
        const pis = d.slice(0, 11);
        let soma = 0;
        for (let i = 0; i < 11; i++) soma += Number(pis[i]) * (15 - i);
        let dv = 11 - (soma % 11);
        if (dv === 11) dv = 0;
        const resultado = dv === 10
            ? pis + '001' + (11 - ((soma + 2) % 11) === 11 ? 0 : 11 - ((soma + 2) % 11))
            : pis + '000' + dv;
        return resultado === d;
    }
    if (/^[789]/.test(d)) {
        let soma = 0;
        for (let i = 0; i < 15; i++) soma += Number(d[i]) * (15 - i);
        return soma % 11 === 0;
    }
    return false;
}

const chaveNome = (n) => semAcento(txt(n)).replace(/\s+/g, ' ');

/**
 * Pacientes que podem ser a MESMA pessoa de `dados` (para avisar antes de cadastrar de novo).
 * Motivos: CPF igual, CNS igual, ou nome igual com o mesmo nascimento (ou sem nascimento em um dos lados).
 * Ignora o próprio paciente (`ignorarId`). Inclui arquivados, marcados em `p.arquivado`.
 */
export function acharDuplicatas(lista = [], dados = {}, ignorarId = '') {
    const d = normalizarPaciente(dados);
    const cpf = digitos(d.cpf);
    const nome = chaveNome(d.name);
    const saida = [];
    for (const p of lista) {
        if (ignorarId && p.id === ignorarId) continue;
        let motivo = '';
        if (cpf.length === 11 && digitos(p.cpf) === cpf) motivo = 'mesmo CPF';
        else if (d.cns.length === 15 && digitos(p.cns) === d.cns) motivo = 'mesmo CNS';
        else if (nome && chaveNome(p.name) === nome) {
            if (!d.birthdate || !p.birthdate) motivo = 'mesmo nome';
            else if (d.birthdate === p.birthdate) motivo = 'mesmo nome e nascimento';
        }
        if (motivo) saida.push({ p, motivo });
    }
    return saida;
}

const palavrasNome = (n) => semAcento(txt(n)).split(/\s+/).filter((w) => w.length > 0);
const palavraParecida = (a, b) => a === b || phoneticKey(a) === phoneticKey(b) || editDistance(a, b, maxEdits(Math.min(a.length, b.length))) <= maxEdits(Math.min(a.length, b.length));

/** Dois nomes parecem ser da mesma pessoa: primeira palavra parecida e todas as palavras do nome mais curto têm par no outro. */
export function nomesParecidos(a, b) {
    const x = palavrasNome(a);
    const y = palavrasNome(b);
    if (!x.length || !y.length || !palavraParecida(x[0], y[0])) return false;
    const [curto, longo] = x.length <= y.length ? [x, y] : [y, x];
    if (curto.length < 2 && longo.length > 1) return false;
    return curto.every((w) => longo.some((v) => palavraParecida(w, v)));
}

export const MOTIVOS_DUPLICATA = { cpf: 'mesmo CPF', cns: 'mesmo CNS', nomeNasc: 'nome parecido e mesmo nascimento', nomeMae: 'nome parecido e mesma mãe' };

/**
 * Procura, em TODA a lista, grupos de cadastros que podem ser a mesma pessoa (só aponta; não junta nada).
 * Motivos: CPF igual, CNS igual, nome parecido + mesmo nascimento, nome parecido + nome da mãe parecido.
 * Opções: `arquivados` (inclui arquivados), `motivos` (lista de chaves de MOTIVOS_DUPLICATA; vazio = todos),
 * `idsComHistorico` (Set; com `soComHistorico` só entram grupos em que algum paciente tem receita/atestado/exame).
 * Devolve [{ pacientes: [...], motivos: ['mesmo CPF', ...] }], maiores grupos primeiro.
 */
export function buscarGruposDuplicatas(lista = [], { arquivados = false, motivos = [], soComHistorico = false, idsComHistorico = new Set() } = {}) {
    const base = lista.filter((p) => arquivados || !p.arquivado);
    const ativos = new Set(motivos.length ? motivos : Object.keys(MOTIVOS_DUPLICATA));
    const pai = new Map(base.map((p) => [p.id, p.id]));
    const raiz = (i) => { while (pai.get(i) !== i) { pai.set(i, pai.get(pai.get(i))); i = pai.get(i); } return i; };
    const razoes = new Map();   // id -> Set(chaves)
    const ligar = (a, b, chave) => {
        pai.set(raiz(a.id), raiz(b.id));
        for (const x of [a.id, b.id]) { if (!razoes.has(x)) razoes.set(x, new Set()); razoes.get(x).add(chave); }
    };
    const porChave = (chave, getKey) => {
        const m = new Map();
        for (const p of base) { const k = getKey(p); if (k) m.set(k, [...(m.get(k) || []), p]); }
        for (const g of m.values()) for (let i = 1; i < g.length; i++) ligar(g[0], g[i], chave);
    };
    if (ativos.has('cpf')) porChave('cpf', (p) => (digitos(p.cpf).length === 11 ? digitos(p.cpf) : ''));
    if (ativos.has('cns')) porChave('cns', (p) => (digitos(p.cns).length === 15 ? digitos(p.cns) : ''));
    if (ativos.has('nomeNasc') || ativos.has('nomeMae')) {
        // blocos pela chave fonética da primeira palavra, para não comparar todos com todos
        const blocos = new Map();
        for (const p of base) {
            const w = palavrasNome(p.name)[0];
            if (!w) continue;
            const k = phoneticKey(w);
            blocos.set(k, [...(blocos.get(k) || []), p]);
        }
        for (const g of blocos.values()) {
            for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
                const a = g[i];
                const b = g[j];
                if (!nomesParecidos(a.name, b.name)) continue;
                if (ativos.has('nomeNasc') && a.birthdate && a.birthdate === b.birthdate) ligar(a, b, 'nomeNasc');
                else if (ativos.has('nomeMae') && a.nomeMae && b.nomeMae && nomesParecidos(a.nomeMae, b.nomeMae)) ligar(a, b, 'nomeMae');
            }
        }
    }
    const grupos = new Map();
    for (const p of base) {
        if (!razoes.has(p.id)) continue;
        const r = raiz(p.id);
        if (!grupos.has(r)) grupos.set(r, { pacientes: [], chaves: new Set() });
        const g = grupos.get(r);
        g.pacientes.push(p);
        razoes.get(p.id).forEach((c) => g.chaves.add(c));
    }
    return [...grupos.values()]
        .filter((g) => g.pacientes.length > 1 && (!soComHistorico || g.pacientes.some((p) => idsComHistorico.has(p.id))))
        .map((g) => ({ pacientes: g.pacientes.sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR')), motivos: [...g.chaves].map((c) => MOTIVOS_DUPLICATA[c]) }))
        .sort((a, b) => b.pacientes.length - a.pacientes.length || String(a.pacientes[0].name).localeCompare(String(b.pacientes[0].name), 'pt-BR'));
}

/** Os `n` pacientes mexidos mais recentemente (campo `atualizadoMs`), sem arquivados. */
export function pacientesRecentes(lista = [], n = 8) {
    return lista.filter((p) => !p.arquivado).sort((a, b) => (b.atualizadoMs || 0) - (a.atualizadoMs || 0)).slice(0, n);
}

/** Chave para comparar nomes de medicação: sem acento, maiúscula e espaço a mais. */
export const chaveMedicacao = (nome) => semAcento(txt(nome)).replace(/\s+/g, ' ');

/** Medicações de uso contínuo do paciente: só nome, posologia e quantidade; nome repetido fica com a primeira. */
export function normalizarUsoContinuo(lista) {
    const vistos = new Set();
    const saida = [];
    for (const i of Array.isArray(lista) ? lista : []) {
        const item = { name: txt(i?.name), usage: txt(i?.usage), total: txt(i?.total) };
        const chave = chaveMedicacao(item.name);
        if (!chave || i?.isObs || vistos.has(chave)) continue;
        vistos.add(chave);
        saida.push(item);
    }
    return saida;
}

/**
 * Inclui uma medicação na lista de uso contínuo. Se já houver uma com o mesmo nome, NÃO decide sozinho:
 * devolve `conflito` (a que está na lista) para o médico escolher qual continua valendo.
 */
export function incluirUsoContinuo(lista = [], item = {}) {
    const novo = { name: txt(item.name), usage: txt(item.usage), total: txt(item.total) };
    if (!novo.name) return { lista: normalizarUsoContinuo(lista), conflito: null, novo };
    const atual = normalizarUsoContinuo(lista);
    const existente = atual.find((x) => chaveMedicacao(x.name) === chaveMedicacao(novo.name));
    if (!existente) return { lista: [...atual, novo], conflito: null, novo };
    return { lista: atual, conflito: existente, novo };
}

/** Resolve o conflito: `manter` deixa a que já estava; `substituir` troca pela nova (na mesma posição). */
export function resolverUsoContinuo(lista = [], novo = {}, escolha = 'manter') {
    const atual = normalizarUsoContinuo(lista);
    if (escolha !== 'substituir') return atual;
    return atual.map((x) => (chaveMedicacao(x.name) === chaveMedicacao(novo.name) ? { name: txt(novo.name), usage: txt(novo.usage), total: txt(novo.total) } : x));
}

/**
 * Edita uma medicação da lista de uso contínuo (nome, posologia e quantidade) na mesma posição.
 * Nome vazio, ou igual ao de OUTRA medicação da lista, não é aceito: devolve `erro` e a lista como estava.
 */
export function editarUsoContinuo(lista = [], indice, campos = {}) {
    const atual = normalizarUsoContinuo(lista);
    if (!Number.isInteger(indice) || indice < 0 || indice >= atual.length) return { lista: atual, erro: 'Medicação não encontrada na lista.' };
    const novo = { name: txt(campos.name ?? atual[indice].name), usage: txt(campos.usage ?? atual[indice].usage), total: txt(campos.total ?? atual[indice].total) };
    if (!novo.name) return { lista: atual, erro: 'Informe o nome da medicação.' };
    const repetido = atual.some((x, n) => n !== indice && chaveMedicacao(x.name) === chaveMedicacao(novo.name));
    if (repetido) return { lista: atual, erro: `"${novo.name}" já está no uso contínuo.` };
    return { lista: atual.map((x, n) => (n === indice ? novo : x)), erro: '' };
}

/** Lista de problemas (vazia = pode salvar). Só o nome é obrigatório; CPF e CNS, se informados, precisam estar certos. */
export function validarPaciente(p) {
    const n = normalizarPaciente(p);
    const erros = [];
    if (!n.name) erros.push('Informe o nome do paciente.');
    if (n.cpf && !cpfValido(n.cpf)) erros.push('CPF inválido. Confira os números ou deixe em branco.');
    if (n.cns && n.cns.length !== 15) erros.push('CNS deve ter 15 dígitos.');
    if (n.birthdate && !/^\d{4}-\d{2}-\d{2}$/.test(n.birthdate)) erros.push('Data de nascimento inválida.');
    if (txt(p && p.email) && !n.email) erros.push('E-mail inválido. Confira ou deixe em branco.');
    erros.push(...validarEndereco(n.enderecoDet));
    for (const [valor, nome] of [[n.telefone, 'Telefone'], [n.contatoTelefone, 'Telefone do contato']]) {
        const d = digitos(valor);
        if (d && (d.length < 8 || d.length > 11)) erros.push(`${nome} incompleto: confira os números.`);   // aceita 8 a 11 (cadastros antigos podem estar sem DDD)
    }
    return erros;
}

/** Mínimo digitado para a lista de pacientes aparecer: 2 letras do nome ou 3 números de CPF/CNS/telefone. */
export const MIN_LETRAS_BUSCA = 2;
export const MIN_DIGITOS_BUSCA = 3;

/** O termo já é suficiente para mostrar pacientes? (A lista nunca aparece sem que o nome seja minimamente digitado.) */
export function buscaPacienteValida(termo = '', { minLetras = MIN_LETRAS_BUSCA, minDigitos = MIN_DIGITOS_BUSCA } = {}) {
    const t = txt(termo);
    return semAcento(t).replace(/[^a-z]/g, '').length >= minLetras || digitos(t).length >= minDigitos;
}

/** Mínimos da busca explícita da aba Pacientes (LGPD): 3 letras de nome ou 6 dígitos de CPF/CNS/telefone/nascimento. */
export const MINIMOS_ABA = { minLetras: 3, minDigitos: 6 };

/** "12/03/1990" ou "12031990" → "1990-03-12" (vazio se não for uma data). */
export function nascimentoDoTermo(termo = '') {
    const m = /^(\d{2})\/?(\d{2})\/?(\d{4})$/.exec(txt(termo));
    if (!m || Number(m[2]) < 1 || Number(m[2]) > 12 || Number(m[1]) < 1 || Number(m[1]) > 31 || Number(m[3]) < 1900) return '';   // 8 dígitos de CPF/telefone não são data
    return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * Busca de pacientes. Sem o mínimo digitado devolve lista VAZIA.
 * Nome: sem acento, várias palavras em qualquer ordem, e TOLERANTE a erro de digitação e grafia parecida (Rebeka/Rebeca, Joao/João,
 * Mara/Maria; mesma lógica da busca de medicações, medFuzzy.js). Quem começa com as palavras digitadas vem primeiro, depois quem as contém, depois os parecidos.
 * CPF/CNS/telefone/passaporte: por dígitos (3 ou mais, em qualquer parte).
 */
export function buscarPacientes(lista = [], termo = '', { arquivados = false, minLetras = MIN_LETRAS_BUSCA, minDigitos = MIN_DIGITOS_BUSCA } = {}) {
    const t = txt(termo);
    if (!buscaPacienteValida(t, { minLetras, minDigitos })) return [];
    if (!arquivados) lista = lista.filter((p) => !p.arquivado);
    const palavras = semAcento(t).split(/\s+/).filter(Boolean);
    const consulta = tokenize(t);
    const nums = digitos(t);
    const nasc = nascimentoDoTermo(t);
    const achados = [];
    for (const p of lista) {
        const nome = semAcento(p.name);
        const inicios = nome.split(/\s+/);
        let nota = 0;
        if (palavras.every((w) => inicios.some((n) => n.startsWith(w)))) nota = 100;       // começa a palavra do nome
        else if (palavras.every((w) => (w.length >= 3 ? nome.includes(w) : inicios.some((n) => n.startsWith(w))))) nota = 95;   // trecho no meio
        else if (nasc && p.birthdate === nasc) nota = 100;                                  // data de nascimento completa
        else if (nums.length >= minDigitos && [p.cpf, p.cns, p.telefone, p.contatoTelefone, p.passaporte].some((x) => digitos(x).includes(nums))) nota = 100;
        else if (p.nomeMae && palavras.every((w) => semAcento(p.nomeMae).split(/\s+/).some((n) => n.startsWith(w)))) nota = 90;   // nome da mãe
        else if (consulta.length) nota = scoreFields(consulta, [{ text: p.name, weight: 1 }]);
        if (nota >= 50) achados.push({ p, nota });
    }
    achados.sort((a, b) => b.nota - a.nota || String(a.p.name).localeCompare(String(b.p.name), 'pt-BR'));
    return achados.map((x) => x.p);
}

/** "3 a 2 m", "8 m", "12 d" a partir do nascimento AAAA-MM-DD (vazio se não houver). */
export function idadeTexto(nascimento, hoje = new Date()) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(txt(nascimento));
    if (!m) return '';
    const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
    let anos = hoje.getFullYear() - ano;
    let meses = hoje.getMonth() + 1 - mes;
    let dias = hoje.getDate() - dia;
    if (dias < 0) { meses--; dias += new Date(hoje.getFullYear(), hoje.getMonth(), 0).getDate(); }
    if (meses < 0) { anos--; meses += 12; }
    if (anos < 0) return '';
    if (anos >= 2) return `${anos} anos`;
    if (anos * 12 + meses >= 1) return `${anos * 12 + meses} ${anos * 12 + meses === 1 ? 'mês' : 'meses'}`;
    return `${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

/** Nascimento AAAA-MM-DD para dd/mm/aaaa. */
export const dataBR = (iso) => (/^(\d{4})-(\d{2})-(\d{2})$/.test(iso || '') ? iso.split('-').reverse().join('/') : txt(iso));

/**
 * Versão do item da receita para o histórico. Guarda o texto final (nome, posologia, total) e, para poder reimprimir com o
 * mesmo tipo de receita, a apresentação (`display`), os dados do catálogo (tarja, lista...) e o CID. Sem dados de tela.
 */
/** Cópia sem `undefined` (o Firestore recusa); `null` quando vazio. */
const limpo = (v) => (v ? JSON.parse(JSON.stringify(v)) : null);

export function itemParaHistorico(item) {
    const base = { name: txt(item.name), usage: txt(item.usage), total: txt(item.total), isObs: !!item.isObs };
    if (item.isObs) return base;
    return {
        ...base,
        display: limpo(item.display),
        catalog: limpo(item.catalog),
        cid: txt(item.cid),
        cid_name: txt(item.cid_name),
        is_special_request: !!item.is_special_request,
    };
}

/**
 * Registro do histórico: o que foi emitido, para quem, em que local e como (impressa ou copiada em texto).
 * `texto` é a receita já no formato do prontuário, para consultar ou copiar de novo sem remontar nada.
 */
export function registroReceita({ paciente = {}, items = [], local = null, tipos = [], acao = 'impressa', agora = Date.now() }) {
    return {
        pacienteId: txt(paciente.id),
        pacienteNome: txt(paciente.name),
        acao: acao === 'copiada' || acao === 'enviada' ? acao : 'impressa',
        tipos: [...new Set(tipos.map((t) => txt(t).toLowerCase()).filter(Boolean))],
        localNome: txt(local?.nome),
        itens: items.map(itemParaHistorico),
        texto: receitaParaTexto(items),
        emitida_em_ms: agora,
    };
}

/**
 * Registro de um atestado impresso. Guarda o texto do editor com as variáveis (`html`, para reabrir e editar), o texto já
 * preenchido (`texto`, o que saiu impresso) e os parâmetros (dias, início, CID, acompanhante, título).
 */
export function registroAtestado({ paciente = {}, cert = {}, local = null, agora = Date.now() }) {
    return {
        pacienteId: txt(paciente.id),
        pacienteNome: txt(paciente.name),
        titulo: txt(cert.title) || 'ATESTADO MÉDICO',
        html: txt(cert.html),
        texto: txt(cert.text),
        cid: txt(cert.cid),
        dias: txt(cert.days),
        inicio: txt(cert.date),
        acompanhante: txt(cert.companion),
        localNome: txt(local?.nome),
        emitida_em_ms: agora,
    };
}

/** Linha-resumo para a lista do histórico: "Amoxicilina, Dipirona e mais 2". */
export function resumoItens(itens = []) {
    const nomes = itens.filter((i) => !i.isObs && i.name).map((i) => i.name);
    if (nomes.length <= 2) return nomes.join(' e ');
    return `${nomes[0]}, ${nomes[1]} e mais ${nomes.length - 2}`;
}

/** Paciente cadastrado com exatamente este nome (sem acento, maiúscula ou espaço a mais); `null` se não houver. */
export function acharPorNome(lista = [], nome = '') {
    const chave = semAcento(txt(nome)).replace(/\s+/g, ' ');
    if (!chave) return null;
    return lista.find((p) => semAcento(txt(p.name)).replace(/\s+/g, ' ') === chave) || null;
}

/** Nomes dos exames de um pedido (laboratório: `name`; imagem: modalidade + região). */
export function nomesDosExames(tipo, request = {}) {
    return (request.exams || []).map((e) => {
        if (tipo === 'imagem') {
            const lado = e.side && e.side !== 'N/A' ? ` (${e.side})` : '';
            return [e.modality, e.bodyPart].filter(Boolean).join(' ') + lado;
        }
        return txt(e.name);
    }).filter(Boolean);
}

/** Linha do histórico de pedidos de exames (tipo 'lab' ou 'imagem'). O pedido inteiro fica guardado para reabrir/reimprimir. */
export function registroExame({ tipo = 'lab', request = {}, paciente = {}, local = null, agora = Date.now() }) {
    const pedido = JSON.parse(JSON.stringify(request || {}));
    const nomes = nomesDosExames(tipo, pedido);
    return {
        tipo: tipo === 'imagem' ? 'imagem' : 'lab',
        pacienteId: txt(paciente.id),
        pacienteNome: txt(paciente.name),
        pedido,
        resumo: nomes.slice(0, 40).join(', '),
        quantidade: nomes.length,
        localNome: txt(local?.nome),
        emitida_em_ms: agora,
    };
}

/** CPF para mostrar: com pontos e traço quando tem 11 dígitos (os cadastrados antigos vieram só com números). */
export const cnsParaExibir = (cns) => (digitos(cns).length === 15 ? mascaraCns(cns) : txt(cns));
export const cpfParaExibir = (cpf) => (digitos(cpf).length === 11 ? mascaraCpf(cpf) : txt(cpf));

/** Como o nome do paciente sai NA IMPRESSÃO (escolha do médico em Meu cadastro). Padrão: maiúsculas. */
export const MODOS_NOME_IMPRESSAO = ['maiusculas', 'digitado', 'capitalizado'];
export const modoNomeImpressao = (profissional) => (MODOS_NOME_IMPRESSAO.includes(profissional?.nomeImpressao) ? profissional.nomeImpressao : 'maiusculas');

/** Aplica o modo ao nome. Sem modo (receita da unidade) ou 'digitado': como foi digitado. Só a impressão usa isto; o banco guarda o digitado. */
export function nomeParaImpressao(nome, modo) {
    const t = txt(nome);
    if (modo === 'maiusculas') return t.toLocaleUpperCase('pt-BR');
    if (modo === 'capitalizado') return formatarNomePessoa(t);
    return t;
}

const PARTICULAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'du']);
const ROMANO = /^(i{1,3}|iv|v|vi{1,3}|ix|x)$/i;

/**
 * Nome de pessoa para EXIBIR (nunca para gravar): "MARIA DA SILVA" → "Maria da Silva". Só mexe em nome todo em maiúsculas ou todo
 * em minúsculas; nome já com letras mistas ("McDonald", "Maria da Silva") fica como está. De/da/do/das/dos/e em minúsculas, numeral romano em maiúsculas.
 */
export function formatarNomePessoa(nome) {
    const t = txt(nome);
    if (!t) return '';
    if (t !== t.toUpperCase() && t !== t.toLowerCase()) return t;
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();
    return t.toLowerCase().split(/\s+/).map((w, i) => {
        if (i > 0 && PARTICULAS.has(w)) return w;
        if (i > 0 && ROMANO.test(w)) return w.toUpperCase();
        return w.split(/(['’-])/).map((p) => (/^['’-]$/.test(p) ? p : cap(p))).join('');
    }).join(' ');
}

/**
 * Linha que ajuda a achar o paciente certo. Com `revelar` falso (padrão) mostra só idade e sexo; com `revelar` verdadeiro soma
 * nascimento, nome da mãe, CPF e endereço (cortado): são os dados pessoais que o botão do olho mostra e esconde.
 */
export function detalhePaciente(p = {}, hoje = new Date(), { revelar = false } = {}) {
    const idade = idadeTexto(p.birthdate, hoje);
    const nasc = dataBR(p.birthdate);
    const end = txt(p.address);
    if (!revelar) return [idade, p.gender].filter(Boolean).join(' · ');
    return [
        idade && nasc ? `${idade} (${nasc})` : (idade || nasc),
        p.gender,
        p.nomeMae ? 'mãe: ' + formatarNomePessoa(p.nomeMae) : '',
        p.cpf ? 'CPF ' + cpfParaExibir(p.cpf) : '',
        end ? (end.length > 45 ? end.slice(0, 45) + '…' : end) : '',
    ].filter(Boolean).join(' · ');
}
