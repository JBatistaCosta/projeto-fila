import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInicio, calcularInicio, duracaoDiasItem } from './inicioItem.js';
import { parseFases } from './fasesPosologia.js';

const hoje = new Date(2026, 11, 1);   // 01/12/2026
const pos = (h, dur) => ({ dose: { qty: '1', unit: 'comprimido' }, route: 'oral', frequency: { kind: 'interval', value: String(h) }, duration: dur });

test('data: sem ano vale a próxima ocorrência; com ano passado dá erro', () => {
    assert.equal(calcularInicio(parseInicio('@15/12'), { hoje }).texto, 'Iniciar em 15/12/2026.');
    assert.equal(calcularInicio(parseInicio('@15/01'), { hoje }).texto, 'Iniciar em 15/01/2027.');
    assert.match(calcularInicio(parseInicio('@15/11/2026'), { hoje }).erro, /passou/);
    assert.match(calcularInicio(parseInicio('@31/02'), { hoje }).erro, /não existe/);
    assert.ok(parseInicio('@abc').erro);
});

test('daqui a N dias', () => {
    assert.equal(calcularInicio(parseInicio('@+30d'), { hoje }).texto, 'Iniciar em 31/12/2026 (30 dias após a receita).');
    assert.equal(calcularInicio(parseInicio('@+2s'), { hoje }).iso, '2026-12-15');
});

test('depois do fim de outro item, com intervalo (desmame, período limpo, medicamento B)', () => {
    const itens = [{ name: 'Prednisona 20 mg', posology: pos(24, { value: '5', unit: 'dias' }), fases: [pos(24, { value: '5', unit: 'dias' }), pos(24, { value: '5', unit: 'dias' })] }];
    assert.equal(duracaoDiasItem(itens[0]), 10);
    const r = calcularInicio(parseInicio('@apos:prednisona+7d'), { hoje, itens });
    assert.equal(r.texto, 'Iniciar em 18/12/2026 (7 dias após o fim de Prednisona 20 mg).');
    assert.match(calcularInicio(parseInicio('@apos:xyz'), { hoje, itens }).erro, /Não achei/);
    const cont = [{ name: 'Losartana', posology: pos(24, { value: '', unit: 'continuo' }) }];
    assert.match(calcularInicio(parseInicio('@apos:losartana'), { hoje, itens: cont }).erro, /duração/);
    // o item A começa em data própria: o fim conta a partir dela
    const futuro = [{ name: 'Ferro', inicio_data: '2026-12-15', posology: pos(24, { value: '30', unit: 'dias' }) }];
    assert.equal(calcularInicio(parseInicio('@apos:ferro'), { hoje, itens: futuro }).iso, '2027-01-14');
});

test('a barra separa o @início do resto e aceita pausa inicial', () => {
    const r = parseFases('1cp vo 24h 30d @15/12');
    assert.deepEqual(r.erros, []);
    assert.equal(r.inicio.tipo, 'data');
    assert.equal(r.frase, 'Tomar 1 comprimido por via oral, de 24/24 horas, por 30 dias.');
    assert.ok(parseFases('1cp vo 24h 30d @xx').erros.length);
    assert.ok(parseFases('1cp vo 24h 30d @15/12 @16/12').erros.some((e) => /só um início/.test(e)));
});
