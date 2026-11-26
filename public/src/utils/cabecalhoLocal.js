// Linhas do EMITENTE (endereço, telefones, CNES) na receita, no atestado e nos pedidos de exame.
// Unidade/hospital (sem `semPadroes`): continua EXATAMENTE como era. Médico sem unidade: mostra CEP, os dois telefones
// com "(WhatsApp)" quando marcado, e o CNES quando houver.
import { mascaraCep } from './enderecoMedico.js';

const txt = (v) => String(v ?? '').trim();

export function linhasEmitente(config = {}) {
    const c = config || {};
    const base = `${c.endereco || ''} ${c.cidade ? '- ' + c.cidade : ''} ${c.uf ? '- ' + c.uf : ''}`;
    if (!c.semPadroes) return { endereco: base, contato: c.contato1 || c.contato2 || '', cnes: '' };
    const cep = c.cep ? `, CEP ${mascaraCep(c.cep)}` : '';
    const fone = (n, whats) => (txt(n) ? txt(n) + (whats ? ' (WhatsApp)' : '') : '');
    const contato = [fone(c.contato1, c.contato1Whats), fone(c.contato2, c.contato2Whats)].filter(Boolean).join(' / ');
    return { endereco: base.replace(/\s+/g, ' ').trim() + cep, contato, cnes: txt(c.cnes) };
}
