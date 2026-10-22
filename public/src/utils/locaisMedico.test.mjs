// Rodar com: node --test public/src/utils/locaisMedico.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarLocal, validarLocal, localParaConfig, escolherLocal, validarProfissional, dadosParaReceita } from './locaisMedico.js';

const ok = { nome: ' Consultório  Centro ', endereco: 'Rua A, 10', cidade: 'Santos', uf: 'sp', contato1: '(13) 3000-0000' };

test('normalizarLocal limpa espaços, ignora campos desconhecidos e põe a UF em maiúsculas', () => {
    const l = normalizarLocal({ ...ok, qualquer: 'x' });
    assert.equal(l.nome, 'Consultório Centro');
    assert.equal(l.uf, 'SP');
    assert.equal('qualquer' in l, false);
});

test('validarLocal exige nome, endereço e telefone', () => {
    assert.deepEqual(validarLocal(ok), []);
    assert.equal(validarLocal({}).length, 3);
    assert.match(validarLocal({ ...ok, uf: 'SPP' })[0], /UF/);
});

test('localParaConfig usa as chaves da receita e desliga os textos padrão de prefeitura', () => {
    const c = localParaConfig(ok);
    assert.equal(c.nomeInstituicao, 'Consultório Centro');
    assert.equal(c.contato1, '(13) 3000-0000');
    assert.equal(c.semPadroes, true);
    assert.equal(c.nomeMantenedora, '');
});

test('escolherLocal: o último usado, senão o primeiro, senão nada', () => {
    const locais = [{ id: 'a' }, { id: 'b' }];
    assert.equal(escolherLocal(locais, 'b').id, 'b');
    assert.equal(escolherLocal(locais, 'zzz').id, 'a');
    assert.equal(escolherLocal([], 'a'), null);
});

test('validarProfissional exige nome, CRM e UF', () => {
    assert.deepEqual(validarProfissional({ name: 'Ana', crm: '123', uf: 'SP' }), []);
    assert.equal(validarProfissional({}).length, 3);
});

test('e-mail inválido é recusado; vazio é aceito', () => {
    const base = { name: 'Ana', crm: '123', uf: 'SP' };
    assert.deepEqual(validarProfissional({ ...base, email: 'ana@exemplo.com' }), []);
    assert.deepEqual(validarProfissional({ ...base, email: '' }), []);
    assert.equal(validarProfissional({ ...base, email: 'ana@' }).length, 1);
});

test('dadosParaReceita não leva e-mail nem telefone pessoal', () => {
    const r = dadosParaReceita({ name: 'Ana', crm: '1', uf: 'sp', email: 'a@b.com', telefone_contato: '999' });
    assert.deepEqual(Object.keys(r).sort(), ['councilCustomAcronym', 'cpf', 'crm', 'name', 'uf']);
    assert.equal(r.uf, 'SP');
});

test('imagens do cabeçalho: só https, caminho só do próprio padrão, e vão para os cantos certos da receita', () => {
    const l = normalizarLocal({
        nome: 'C', endereco: 'R', contato1: '1',
        logoEsquerda: 'https://x.test/e.png', logoEsquerdaPath: 'medicos/u1/locais/L1/esquerda_1.png',
        logoDireita: 'javascript:alert(1)', logoDireitaPath: 'medicos/u1/locais/L1/direita_1.png',
    });
    assert.equal(l.logoEsquerda, 'https://x.test/e.png');
    assert.equal(l.logoEsquerdaPath, 'medicos/u1/locais/L1/esquerda_1.png');
    assert.equal(l.logoDireita, '');
    assert.equal(l.logoDireitaPath, '');   // sem URL válida, o caminho também se perde
    assert.equal(normalizarLocal({ logoEsquerda: 'https://x.test/e.png', logoEsquerdaPath: '../../outro' }).logoEsquerdaPath, '');
    const c = localParaConfig({ nome: 'C', logoEsquerda: 'https://x.test/e.png', logoDireita: 'https://x.test/d.png' });
    assert.equal(c.logo2_url, 'https://x.test/e.png');   // esquerda
    assert.equal(c.logo1_url, 'https://x.test/d.png');   // direita
});
