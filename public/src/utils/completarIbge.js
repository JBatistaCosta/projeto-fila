// Completa o código IBGE do município em cadastros que já têm CEP mas não têm o código (botão "Completar código IBGE" na aba Pacientes).
// Só o CEP é consultado (cache → BrasilAPI → ViaCEP, `buscaCep.js`); cada CEP diferente é consultado uma vez. Nada é gravado sem o médico confirmar.
import { normalizarEndereco } from './enderecoMedico.js';

const semAcento = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** Cadastros com CEP de 8 números e sem código IBGE (arquivados só entram se `arquivados`). */
export function pacientesSemIbge(lista = [], { arquivados = true } = {}) {
    return lista.filter((p) => {
        if (!arquivados && p.arquivado) return false;
        const e = normalizarEndereco(p.enderecoDet);
        return e.cep.length === 8 && e.ibge.length !== 7;
    });
}

/**
 * Consulta o código de cada CEP (uma vez por CEP) e separa o resultado:
 * `achados` ({ paciente, ibge, cidade }), `divergentes` (a cidade do cadastro não é a do CEP: também entra em `achados` e será trocada pela do CEP) e `semResultado` (CEP não achado ou sem código).
 * @param {Array} pacientes de `pacientesSemIbge`
 * @param {{buscar:(cep:string)=>Promise<{cidade:string,ibge:string}|null>, aoProgresso?:(feitos:number,total:number)=>void, pausaMs?:number, parar?:()=>boolean}} o
 */
export async function buscarIbgeEmLote(pacientes = [], { buscar, aoProgresso = () => {}, pausaMs = 150, parar = () => false } = {}) {
    const porCep = new Map();
    const ceps = [...new Set(pacientes.map((p) => normalizarEndereco(p.enderecoDet).cep))];
    let feitos = 0;
    for (const cep of ceps) {
        if (parar()) break;
        porCep.set(cep, await buscar(cep));
        aoProgresso(++feitos, ceps.length);
        if (pausaMs && feitos < ceps.length) await new Promise((r) => setTimeout(r, pausaMs));
    }
    const out = { achados: [], divergentes: [], semResultado: [] };
    for (const p of pacientes) {
        const e = normalizarEndereco(p.enderecoDet);
        const r = porCep.get(e.cep);
        if (!r || !r.ibge) { out.semResultado.push(p); continue; }
        const troca = !!e.cidade && semAcento(e.cidade) !== semAcento(r.cidade);
        if (troca) out.divergentes.push(p);   // também é atualizado: a cidade segue o CEP; o resumo mostra antes → depois
        out.achados.push({ paciente: p, ibge: r.ibge, cidade: r.cidade, uf: r.uf || '', cidadeAntes: troca ? e.cidade : '' });
    }
    return out;
}

/** Paciente com o código IBGE e a cidade (e UF) do CEP; o resto do endereço fica como está. */
export function comIbge(paciente = {}, { ibge = '', cidade = '', uf = '' } = {}) {
    const e = normalizarEndereco(paciente.enderecoDet);
    return { ...paciente, enderecoDet: { ...e, ibge, cidade: cidade || e.cidade, uf: uf || e.uf } };
}
