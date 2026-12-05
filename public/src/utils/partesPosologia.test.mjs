import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFases } from './fasesPosologia.js';
import { estadoDePartes, descreverPartes, parteParaBlocos, substituirParte } from './partesPosologia.js';

const est = (txt) => { const r = parseFases(txt); return estadoDePartes({ fases: r.posologias, ciclo: r.ciclo, diasMes: r.diasMes, horarios: r.horarios }); };

test('insulina: editar a 2ª dose refaz o texto inteiro', () => {
    const e = est('6ui sc manhã + 14ui noite uc {aplicar no abdome}');
    assert.equal(e.tipo, 'horarios');
    assert.equal(descreverPartes(e).length, 2);
    const p = parteParaBlocos(e, 1);
    const r = substituirParte(e, 1, { ...p, dose: { qty: '16', unit: 'UI' } });
    assert.equal(r.frase, 'Aplicar 6 UI pela manhã e 16 UI à noite, por via subcutânea, todos os dias, uso contínuo. Aplicar no abdome.');
    assert.ok(substituirParte(e, 1, { ...p, timing: '' }).erro);
});
test('fases: editar a fase 2', () => {
    const e = est('4cp vo 24h 5d > 2cp 5d > 1cp 5d');
    assert.equal(e.tipo, 'fases');
    const r = substituirParte(e, 1, { ...parteParaBlocos(e, 1), dose: { qty: '3', unit: 'comprimido' } });
    assert.match(r.frase, /tomar 3 comprimidos/);
    assert.equal(r.total.qty, '40');
});
test('ciclo e dias do mês: editar a base', () => {
    const c = est('1cp vo 24h ciclo:21/7x6');
    const rc = substituirParte(c, 0, { ...parteParaBlocos(c, 0), dose: { qty: '2', unit: 'comprimido' } });
    assert.match(rc.frase, /2 comprimidos.*por 21 dias\. Em seguida, pausar por 7 dias/);
    assert.equal(rc.total.qty, '252');
    const d = est('1cp vo dias:1,15 6m');
    assert.ok(substituirParte(d, 0, { ...parteParaBlocos(d, 0), duration: null }).erro);
    assert.equal(est('1cp vo 8/8h 7d'), null);
});
