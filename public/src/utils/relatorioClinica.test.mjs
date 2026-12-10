import test from 'node:test';
import assert from 'node:assert/strict';
import { resumoPeriodo, inicioPeriodo, fmtMin, fmtPct } from './relatorioClinica.js';
import { htmlRelatorio } from '../ui/RelatorioClinicaView.js';

const base = { tipo: 'consulta', profissionalUid: 'p', dia: '2026-12-01' };
const ags = [
    { ...base, situacao: 'atendido', chegouMs: 0, chamadoMs: 10 * 60000, especialidade: 'Reumatologia' },
    { ...base, situacao: 'atendido', chegouMs: 0, chamadoMs: 50 * 60000, dia: '2026-12-02' },
    { ...base, situacao: 'faltou' },
    { ...base, situacao: 'cancelado' },
    { ...base, situacao: 'remarcado' },
    { ...base, situacao: 'atendido', tipo: 'encaixe', semHorario: true, profissionalUid: 'q' },
];

test('resumo: remarcados não contam, taxa de falta = faltas ÷ (atendidos + faltas), espera só com os dois horários', () => {
    const r = resumoPeriodo(ags, { nomes: { p: 'Dra. Ana', q: 'Dr. Caio' } });
    assert.equal(r.total, 5); assert.equal(r.atendidos, 3); assert.equal(r.faltas, 1); assert.equal(r.cancelados, 1);
    assert.equal(r.taxaFalta, 25); assert.equal(r.encaixes, 1); assert.equal(r.pctEncaixe, 20);
    assert.deepEqual([r.espera.amostra, r.espera.media, r.espera.mediana, r.espera.acima30], [2, 30, 30, 50]);
    assert.deepEqual(r.porProfissional.map((x) => [x.chave, x.total]), [['Dra. Ana', 4], ['Dr. Caio', 1]]);
    assert.ok(r.porEspecialidade.some((x) => x.chave === 'Reumatologia') && r.porEspecialidade.some((x) => x.chave === 'Sem especialidade'));
    assert.deepEqual(r.porDia.map((d) => d.dia), ['2026-12-01', '2026-12-02']);
});

test('período vazio não quebra e formatadores tratam nulos', () => {
    const r = resumoPeriodo([]);
    assert.equal(r.total, 0); assert.equal(r.taxaFalta, null); assert.equal(r.espera.media, null);
    assert.equal(fmtMin(null), '—'); assert.equal(fmtMin(0.4), '<1 min'); assert.equal(fmtMin(12.4), '12 min'); assert.equal(fmtPct(25), '25%'); assert.equal(fmtPct(12.5), '12,5%'); assert.equal(fmtPct(null), '—');
    assert.equal(inicioPeriodo('2026-12-10', 7), '2026-12-04'); assert.equal(inicioPeriodo('2026-03-01', 2), '2026-02-28');
    assert.match(htmlRelatorio({ resumo: r, dias: 30, de: '2026-11-11', ate: '2026-12-10' }), /Nenhum atendimento neste período/);
});

test('HTML: escapa nomes, não traz nome de paciente e paginação só quando passa de 10', () => {
    const muitos = Array.from({ length: 12 }, (_, i) => ({ ...base, situacao: 'atendido', profissionalUid: 'u' + i, pacienteNome: 'SEGREDO' }));
    const nomes = Object.fromEntries(muitos.map((a, i) => ['u' + i, i === 0 ? 'Dr. <x>' : 'Dr ' + i]));
    const h = htmlRelatorio({ resumo: resumoPeriodo(muitos, { nomes }), dias: 7, de: '2026-12-04', ate: '2026-12-10' });
    assert.ok(!h.includes('<x>') && !h.includes('SEGREDO')); assert.match(h, /data-pag-rel="prof:2"/); assert.match(h, /aria-pressed="true"[^>]*>7 dias|data-periodo="7" aria-pressed="true"/);
});
