import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlPacientes, htmlFicha, htmlAcessos } from './PacientesClinicaView.js';

const hoje = new Date('2026-12-08T12:00:00');
const lista = Array.from({ length: 12 }, (_, i) => ({ id: 'p' + i, name: `PACIENTE ${i} <X>`, birthdate: '1990-01-01', gender: 'Feminino', cpf: '12345678909' }));

test('sem busca: não lista ninguém e explica', () => {
    const h = htmlPacientes({ resultado: null });
    assert.ok(!h.includes('data-abrir-paciente')); assert.match(h, /não aparece sozinha/); assert.ok(h.includes('btn-novo-paciente'));
});
test('resultado: só nome, idade e sexo (sem CPF), escapado, paginado em 10', () => {
    const h = htmlPacientes({ resultado: lista, termo: 'pac', hoje });
    assert.match(h, /&lt;x&gt;/i); assert.ok(!h.includes('<X>'));
    assert.ok(!h.includes('123.456') && !h.includes('12345678909'));
    assert.match(h, /1–10 de 12/); assert.equal((h.match(/data-abrir-paciente/g) || []).length, 10);
    assert.match(htmlPacientes({ resultado: lista, pagina: 2, hoje }), /11–12 de 12/);
});
test('nenhum encontrado, erro e truncado', () => {
    assert.match(htmlPacientes({ resultado: [] }), /Nenhum paciente encontrado/);
    assert.match(htmlPacientes({ erro: 'Digite 3 letras' }), /Digite 3 letras/);
    assert.match(htmlPacientes({ resultado: lista.slice(0, 2), truncado: true }), /Muitos resultados/);
});
test('arquivado aparece marcado', () => {
    assert.match(htmlPacientes({ resultado: [{ id: 'a', name: 'ANA', arquivado: true }] }), /arquivado/);
});
test('ficha: identificação e contato, vazios omitidos, escapado', () => {
    const h = htmlFicha({ name: 'JOAO <b>', birthdate: '1990-01-01', cpf: '123', telefone: '85999', telefoneWhatsapp: true, email: '' }, hoje);
    assert.match(h, /&lt;b&gt;/); assert.match(h, /85999 \(WhatsApp\)/); assert.ok(!h.includes('E-mail'));
});
test('acessos: nome da pessoa, ação e paciente; sem conteúdo clínico; paginado', () => {
    const linhas = Array.from({ length: 11 }, (_, i) => ({ uid: 'u', acao: 'abriu', nomePaciente: 'ANA', em: { seconds: 1700000000 + i } }));
    const h = htmlAcessos({ linhas, nomes: { u: 'rec@x.com' } });
    assert.match(h, /rec@x\.com/); assert.match(h, /abriu a ficha de/); assert.match(h, /1–10 de 11/);
    assert.match(htmlAcessos({}), /Nenhum acesso/);
});
