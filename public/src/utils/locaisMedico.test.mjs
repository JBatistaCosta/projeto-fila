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

test('local com endereço em campos: linha montada, CEP só números, WhatsApp', () => {
    const l = normalizarLocal({ ...ok, endereco: '', logradouro: 'Rua A', numero: '10', complemento: 'sala 2', bairro: 'Centro', cep: '62170-000', contato1Whats: true });
    assert.equal(l.endereco, 'Rua A, 10, sala 2 — Centro');
    assert.equal(l.cep, '62170000');
    assert.equal(l.contato1Whats, true);
    assert.equal(l.contato2Whats, false);
});

test('local antigo (só `endereco`) continua igual', () => {
    const l = normalizarLocal(ok);
    assert.equal(l.endereco, 'Rua A, 10');
    assert.equal(l.logradouro, '');
});

test('CNES: tira pontuação, exige 7 números; CEP incompleto é recusado', () => {
    assert.equal(normalizarLocal({ ...ok, cnes: '123.4567' }).cnes, '1234567');
    assert.deepEqual(validarLocal({ ...ok, cnes: '1234567' }), []);
    assert.match(validarLocal({ ...ok, cnes: '12345' })[0], /CNES/);
    assert.match(validarLocal({ ...ok, cep: '621' })[0], /CEP/);
});

test('local guarda logo do Storage e logo em código juntos; `Usar` escolhe qual sai na receita', async () => {
    const { montarLogoTexto, svgParaDataUri } = await import('./logoVetor.js');
    const { logoEfetivo } = await import('./locaisMedico.js');
    const uri = svgParaDataUri(montarLogoTexto({ texto: 'Clínica Vida', forma: 'cruz' }));
    const base = { nome: 'C', logoEsquerda: 'https://x.test/e.png', logoEsquerdaPath: 'medicos/u1/locais/L1/esquerda_1.png', logoEsquerdaCodigo: uri };
    const l = normalizarLocal(base);
    assert.equal(l.logoEsquerda, 'https://x.test/e.png'); assert.equal(l.logoEsquerdaCodigo, uri);
    assert.equal(l.logoEsquerdaUsar, 'codigo');   // sem escolha gravada, o em código vence
    assert.equal(localParaConfig(base).logo2_url, uri);
    assert.equal(localParaConfig({ ...base, logoEsquerdaUsar: 'storage' }).logo2_url, 'https://x.test/e.png');
    assert.equal(logoEfetivo({ ...base, logoEsquerdaUsar: 'storage' }, 'Esquerda'), 'https://x.test/e.png');
    // só um dos dois: vale esse, mesmo com `Usar` apontando para o outro
    assert.equal(normalizarLocal({ nome: 'C', logoDireita: 'https://x.test/d.png', logoDireitaUsar: 'codigo' }).logoDireitaUsar, 'storage');
    assert.equal(localParaConfig({ nome: 'C', logoDireitaCodigo: uri, logoDireitaUsar: 'storage' }).logo1_url, uri);
    // SVG com script e `data:` no campo do Storage são recusados
    assert.equal(normalizarLocal({ logoDireitaCodigo: 'data:image/svg+xml;utf8,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cscript%3E%3C/script%3E%3C/svg%3E' }).logoDireitaCodigo, '');
    assert.equal(normalizarLocal({ logoDireita: uri }).logoDireita, '');
    assert.equal(normalizarLocal({ logoDireitaCodigo: 'https://x.test/d.png' }).logoDireitaCodigo, '');
});
