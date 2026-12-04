import test from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizarEmail, telefoneWhatsApp, mensagemPadrao, mensagemLink, linkWhatsApp, linkEmail, contatoMascarado, registroEnvio, nomeArquivoPdf, avisoValidade, situacaoEnvio, filtrarEnvios, rotuloSituacaoEnvio,
} from './envioDigital.js';

test('e-mail: normaliza e recusa inválidos', () => {
    assert.equal(normalizarEmail(' Maria@Exemplo.COM '), 'maria@exemplo.com');
    assert.equal(normalizarEmail('maria@exemplo'), '');
    assert.equal(normalizarEmail('a@b.com, c@d.com'), '');
    assert.equal(normalizarEmail(''), '');
});

test('telefone WhatsApp: celular com e sem 55, fixo, inválidos', () => {
    assert.equal(telefoneWhatsApp('(11) 98765-4321'), '5511987654321');
    assert.equal(telefoneWhatsApp('+55 11 98765-4321'), '5511987654321');
    assert.equal(telefoneWhatsApp('011 98765-4321'), '5511987654321');
    assert.equal(telefoneWhatsApp('(11) 3456-7890'), '551134567890');
    assert.equal(telefoneWhatsApp('98765-4321'), '');      // sem DDD
    assert.equal(telefoneWhatsApp('(11) 88765-4321'), ''); // 11 dígitos sem o 9
    assert.equal(telefoneWhatsApp(''), '');
});

test('mensagem não leva medicação nem dados clínicos', () => {
    const m = mensagemPadrao({ tipo: 'receita', paciente: 'MARIA DA SILVA', medico: 'Dr. João' });
    assert.match(m, /Olá, MARIA!/);
    assert.match(m, /sua receita/);
    assert.match(m, /Dr\. João/);
    assert.match(mensagemPadrao({ tipo: 'exame' }), /pedido de exames/);
});

test('links', () => {
    const w = linkWhatsApp('(11) 98765-4321', 'Olá & tudo bem?');
    assert.equal(w, 'https://wa.me/5511987654321?text=Ol%C3%A1%20%26%20tudo%20bem%3F');
    assert.equal(linkWhatsApp('123', 'x'), '');
    assert.match(linkEmail('A@b.com', 'Assunto', 'Corpo'), /^mailto:a@b\.com\?subject=Assunto&body=Corpo$/);
    assert.equal(linkEmail('ruim', 'a', 'b'), '');
});

test('histórico guarda só contato mascarado e nunca o conteúdo', () => {
    assert.equal(contatoMascarado('whatsapp', '(11) 98765-4321'), '(**) *****-4321');
    assert.equal(contatoMascarado('email', 'maria@exemplo.com'), 'ma***@exemplo.com');
    const id = 'a'.repeat(64);
    const r = registroEnvio({ paciente: { id: 'p1', name: 'Maria' }, tipo: 'receita', canal: 'whatsapp', contato: '11987654321', linkId: id, expiraEm_ms: 9, agora: 5 });
    assert.deepEqual(r, { pacienteId: 'p1', pacienteNome: 'Maria', tipo: 'receita', canal: 'whatsapp', contato: '(**) *****-4321', linkId: id, expiraEm_ms: 9, enviado_em_ms: 5 });
    assert.equal(registroEnvio({ tipo: 'xx', canal: 'yy' }).tipo, 'receita');
    assert.equal(registroEnvio({ canal: 'link' }).contato, '');
    assert.equal(registroEnvio({ linkId: 'x' }).linkId, '');
});

test('nome do arquivo e aviso de validade', () => {
    assert.equal(nomeArquivoPdf({ tipo: 'exame', paciente: 'José Ângelo D’Ávila', data: new Date('2026-11-20T15:00:00Z') }), 'pedido-exames-jose-angelo-d-avila-2026-11-20.pdf');
    assert.match(avisoValidade({ tipo: 'receita', controleEspecial: true }), /Portaria 344/);
    assert.match(avisoValidade({ tipo: 'atestado' }), /cópia/);
});

test('mensagem do link leva a senha, sem dado clínico', () => {
    const m = mensagemLink({ tipo: 'exame', paciente: 'JOSÉ SOUZA', medico: 'Dra. Ana', link: 'https://x/d/abc', senha: 'K7M4', expiraEm_ms: Date.UTC(2026, 10, 28, 15) });
    assert.match(m, /^Olá, JOSÉ! Seu pedido de exames está disponível neste link seguro \(válido até 28\/11\/2026\): https:\/\/x\/d\/abc\nSenha para abrir: K7M4/);
    assert.match(m, /Dra\. Ana/);
});

test('situação do envio: revogado, bloqueado, expirado e ativo', () => {
    const id = 'a'.repeat(64), agora = 1000;
    assert.equal(situacaoEnvio({ linkId: '' }, null, agora), 'sem-link');
    assert.equal(situacaoEnvio({ linkId: id, expiraEm_ms: 2000 }, null, agora), 'ativo');
    assert.equal(situacaoEnvio({ linkId: id, expiraEm_ms: 500 }, null, agora), 'expirado');
    assert.equal(situacaoEnvio({ linkId: id, expiraEm_ms: 2000, revogado: true }, null, agora), 'revogado');
    assert.equal(situacaoEnvio({ linkId: id, expiraEm_ms: 2000 }, { situacao: 'bloqueado' }, agora), 'bloqueado');
    assert.equal(situacaoEnvio({ linkId: id, expiraEm_ms: 2000 }, { situacao: 'revogado' }, agora), 'revogado');
    assert.equal(rotuloSituacaoEnvio('revogado'), 'Cancelado');
});

test('filtrar envios por situação e por nome (sem acento)', () => {
    const a = 'a'.repeat(64), b = 'b'.repeat(64);
    const lista = [
        { id: '1', linkId: a, pacienteNome: 'JOSÉ da Silva', expiraEm_ms: 5000 },
        { id: '2', linkId: b, pacienteNome: 'Maria', expiraEm_ms: 100 },
    ];
    assert.equal(filtrarEnvios(lista, { agora: 1000 }).length, 2);
    assert.deepEqual(filtrarEnvios(lista, { situacao: 'ativo', agora: 1000 }).map(e => e.id), ['1']);
    assert.deepEqual(filtrarEnvios(lista, { situacao: 'expirado', agora: 1000 }).map(e => e.id), ['2']);
    assert.deepEqual(filtrarEnvios(lista, { busca: 'jose', agora: 1000 }).map(e => e.id), ['1']);
    assert.deepEqual(filtrarEnvios(lista, { situacao: 'ativo', status: { [a]: { situacao: 'bloqueado' } }, agora: 1000 }), []);
});

test('tipo esquema: mensagem, arquivo e aviso', () => {
    assert.match(mensagemPadrao({ tipo: 'esquema' }), /esquema do tratamento/);
    assert.equal(nomeArquivoPdf({ tipo: 'esquema', paciente: 'Ana Lima', data: new Date('2026-12-04T15:00:00Z') }), 'esquema-tratamento-ana-lima-2026-12-04.pdf');
    assert.match(avisoValidade({ tipo: 'esquema' }), /resumo/);
});
