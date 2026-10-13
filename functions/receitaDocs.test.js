const test = require('node:test');
const assert = require('node:assert/strict');
const r = require('./receitaDocs.js');

test('doc_id: 128 bits, único e sem caracteres inseguros para URL', () => {
    const a = r.makeDocId(), b = r.makeDocId();
    assert.notEqual(a, b);
    assert.match(a, /^[A-Za-z0-9_-]{22}$/);
});
test('código curto: 3 blocos de 4, sem caracteres ambíguos', () => {
    for (let i = 0; i < 200; i++) assert.match(r.makeShortCode(), /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
});
test('iniciais do paciente', () => {
    assert.equal(r.patientInitials('NATALIA LINHARES AGUIAR'), 'N.L.A.');
    assert.equal(r.patientInitials('Maria de Souza'), 'M.S.');
    assert.equal(r.patientInitials(''), '');
});
test('resumo público: só nome e quantidade', () => {
    assert.deepEqual(r.sanitizeSummary({ name: ' Desalex ', total: '1 frasco', cid: 'J30', usage: 'x', cpf: '1' }), { nome: 'Desalex', quantidade: '1 frasco' });
});
test('hash: estável e muda com qualquer alteração', () => {
    const base = { grupo: 'notifB', itens: [{ nome: 'Diazepam', quantidade: '30 comprimidos' }], emitente: { nome: 'Dr X', conselho: 'CRM', numero: '1', uf: 'SP' }, emitidoEm: '2026-10-12T10:00:00Z', iniciais: 'N.L.A.' };
    const h = r.sha256Hex(r.canonicalContent(base));
    assert.equal(h, r.sha256Hex(r.canonicalContent({ ...base })));
    assert.equal(h.length, 64);
    assert.notEqual(h, r.sha256Hex(r.canonicalContent({ ...base, itens: [{ nome: 'Diazepam', quantidade: '60 comprimidos' }] })));
    assert.notEqual(h, r.sha256Hex(r.canonicalContent({ ...base, grupo: 'simples' })));
});
test('validade: padrões por tipo e configuração da instituição', () => {
    assert.equal(r.validityDays('antimicrobiano'), 10);
    assert.equal(r.validityDays('simples'), 180);
    assert.equal(r.validityDays('simples', { simples: 90 }), 90);
    assert.equal(r.validityDays('simples', { simples: -5 }), 180);
    assert.equal(r.computeValidoAte('2026-10-12T00:00:00Z', 'antimicrobiano').toISOString(), '2026-10-22T00:00:00.000Z');
});
test('identificação: CPF, passaporte ou justificativa', () => {
    assert.deepEqual(r.normalizeIdentification({ cpf: '123.456.789-09' }), { tipo: 'cpf', numero: '12345678909' });
    assert.deepEqual(r.normalizeIdentification({ passaporte: 'AB123', passaportePais: 'Peru' }), { tipo: 'passaporte', numero: 'AB123', pais: 'Peru' });
    assert.equal(r.normalizeIdentification({ justificativaSemCpf: 'criança sem CPF' }).tipo, 'justificativa');
    assert.equal(r.normalizeIdentification({}).tipo, 'nenhuma');
});
test('pedido de emissão: valida grupos e itens', () => {
    const ok = { institutionId: 'i', prescricaoId: 'p', documentos: [{ grupo: 'simples', itens: [{ name: 'a' }] }] };
    assert.deepEqual(r.validateEmissionRequest(ok), []);
    assert.ok(r.validateEmissionRequest({ ...ok, documentos: [{ grupo: 'xyz', itens: [] }] }).length >= 2);
    assert.ok(r.validateEmissionRequest({}).length >= 3);
});

// ── Fase 3: verificação pública ──
const doc = (extra = {}) => ({
    status: 'valida', grupo: 'notifB', numero: 7, hash: 'a'.repeat(64),
    emitidoEm: new Date('2026-10-01T10:00:00Z'), validoAte: new Date('2026-10-31T10:00:00Z'),
    resumo: { itens: [{ nome: 'Diazepam 10 mg', quantidade: '30 comprimidos' }], emitente: { nome: 'Dr X', conselho: 'CRM', numero: '123', uf: 'SP' }, unidade: 'UPA Centro', pacienteIniciais: 'N.L.A.' },
    // campos internos/sensíveis que NUNCA podem aparecer
    pacienteId: 'pac-1', identificacao: { tipo: 'cpf', numero: '12345678909' }, prescricaoId: 'rx_1', emitidoPor: 'uid1', chave: 'k', codigoCurto: 'AAAA-BBBB-CCCC',
    ...extra,
});

test('doc_id válido: 22 caracteres base64url', () => {
    assert.equal(r.isValidDocId(r.makeDocId()), true);
    for (const bad of ['', 'abc', 'a'.repeat(21), 'a'.repeat(23), 'a'.repeat(21) + '!', null, 123]) assert.equal(r.isValidDocId(bad), false);
});
test('código curto: normaliza e recusa inválidos', () => {
    assert.equal(r.normalizeShortCode('k7m4-2qxp-9tzb'), 'K7M4-2QXP-9TZB');
    assert.equal(r.normalizeShortCode('K7M42QXP9TZB'), 'K7M4-2QXP-9TZB');
    assert.equal(r.normalizeShortCode(' K7M4 2QXP 9TZB '), 'K7M4-2QXP-9TZB');
    for (const bad of ['', 'K7M4', 'K7M4-2QXP-9TZ0', 'K7M4-2QXP-9TZO', 'K7M4-2QXP-9TZ1', null]) assert.equal(r.normalizeShortCode(bad), null);
    for (let i = 0; i < 50; i++) assert.notEqual(r.normalizeShortCode(r.makeShortCode()), null);
});
test('situação efetiva: expirada pela data; cancelada e substituída prevalecem', () => {
    const now = new Date('2026-10-12T00:00:00Z');
    assert.equal(r.effectiveStatus(doc(), now), 'valida');
    assert.equal(r.effectiveStatus(doc(), new Date('2026-11-01T00:00:00Z')), 'expirada');
    assert.equal(r.effectiveStatus(doc({ status: 'cancelada' }), now), 'cancelada');
    assert.equal(r.effectiveStatus(doc({ status: 'substituida' }), new Date('2027-01-01T00:00:00Z')), 'substituida');
    assert.equal(r.effectiveStatus(doc({ validoAte: { toDate: () => new Date('2026-10-01T00:00:00Z') } }), now), 'expirada');
});
test('visão pública: só os campos permitidos, nada sensível', () => {
    const v = r.toPublicView(doc(), new Date('2026-10-12T00:00:00Z'));
    assert.deepEqual(Object.keys(v).sort(), ['assinatura', 'emitidoEm', 'found', 'hash', 'hash8', 'itens', 'medico', 'numero', 'pacienteIniciais', 'situacao', 'tipo', 'unidade', 'validoAte'].sort());
    assert.equal(v.tipo, 'Prescrição para Notificação de Receita B');
    assert.equal(v.hash8, 'aaaaaaaa');
    assert.deepEqual(v.itens, [{ nome: 'Diazepam 10 mg', quantidade: '30 comprimidos' }]);
    const text = JSON.stringify(v);
    for (const secret of ['12345678909', 'pac-1', 'rx_1', 'uid1', 'AAAA-BBBB-CCCC', 'cpf']) assert.equal(text.includes(secret), false, secret);
});
test('limite por IP: balde por minuto e primeiro IP do X-Forwarded-For', () => {
    assert.equal(r.minuteBucket(new Date(60000 * 5 + 1)), 5);
    assert.equal(r.clientIp({ headers: { 'x-forwarded-for': '1.2.3.4, 10.0.0.1' } }), '1.2.3.4');
    assert.equal(r.clientIp({ headers: {}, ip: '9.9.9.9' }), '9.9.9.9');
    assert.equal(r.clientIp({}), 'desconhecido');
});

test('URL do QR usa o domínio do sistema, com uma única barra', () => {
    const id = r.makeDocId();
    assert.equal(r.verificationUrl(id), `https://sistema.regexmed.com.br/v/${id}`);
    assert.equal(r.verificationUrl(id, 'https://exemplo.com/v'), `https://exemplo.com/v/${id}`);
    assert.equal(r.verificationUrl(id, 'https://exemplo.com/v//'), `https://exemplo.com/v/${id}`);
    assert.equal(r.verificationUrl('curto'), null);
    assert.ok(!r.VERIFICATION_BASE_URL.includes('web.app'));
});

test('assinatura digital: só conta quando ICP-Brasil e verificada (falha segura)', () => {
    const naoDigital = { digital: false, tipo: 'nenhuma', signatario: '', assinadoEm: null };
    assert.deepEqual(r.signatureInfo(doc()), naoDigital);                                   // documento antigo, sem o campo
    assert.deepEqual(r.signatureInfo(doc({ assinatura: r.SIGNATURE_NONE })), naoDigital);
    assert.deepEqual(r.signatureInfo(doc({ assinatura: { tipo: 'icp-brasil' } })), naoDigital);                      // sem verificação
    assert.deepEqual(r.signatureInfo(doc({ assinatura: { tipo: 'icp-brasil', verificada: 'true' } })), naoDigital);  // não é o booleano true
    assert.deepEqual(r.signatureInfo(doc({ assinatura: { tipo: 'icp-brasil', verificada: true } })), naoDigital);    // sem hash do PDF assinado
    assert.deepEqual(r.signatureInfo(doc({ assinatura: { tipo: 'declarada', verificada: true } })), naoDigital);     // autodeclaração não vale
    assert.deepEqual(r.signatureInfo(null), naoDigital);
    const ok = r.signatureInfo(doc({ assinatura: { tipo: 'icp-brasil', verificada: true, hashPdf: 'abc', signatario: ' Dr. X ', assinadoEm: new Date('2026-10-12T12:00:00Z'), serial: 'segredo' } }));
    assert.deepEqual(ok, { digital: true, tipo: 'icp-brasil', nivel: 'qualificada', signatario: 'Dr. X', assinadoEm: '2026-10-12T12:00:00.000Z' });
});
test('visão pública inclui o estado da assinatura (sem campos extras da assinatura)', () => {
    assert.equal(r.toPublicView(doc()).assinatura.digital, false);
    const v = r.toPublicView(doc({ assinatura: { tipo: 'icp-brasil', verificada: true, hashPdf: 'abc', signatario: 'Dr. X', assinadoEm: new Date('2026-10-12T12:00:00Z'), serial: 'segredo-123' } }));
    assert.equal(v.assinatura.digital, true);
    assert.equal(JSON.stringify(v).includes('segredo-123'), false);
});

// ── Fase 4: substituir e cancelar ──
test('substituir: só o mesmo grupo da mesma prescrição, só os válidos, nunca o próprio novo', () => {
    const existentes = [
        { id: 'a', grupo: 'notifB', status: 'valida' },
        { id: 'b', grupo: 'simples', status: 'valida' },        // outro grupo: não toca
        { id: 'c', grupo: 'notifB', status: 'cancelada' },      // já cancelado: não vira substituído
        { id: 'd', grupo: 'notifB', status: 'substituida' },
        { id: 'novo', grupo: 'notifB', status: 'valida' },       // o próprio
    ];
    assert.deepEqual(r.planSupersede(existentes, { id: 'novo', grupo: 'notifB' }), ['a']);
    assert.deepEqual(r.planSupersede([], { id: 'x', grupo: 'simples' }), []);
    assert.deepEqual(r.planSupersede(undefined, { id: 'x', grupo: 'simples' }), []);
});
test('cancelar: pedido exige motivo entre 5 e 300 caracteres', () => {
    const ok = { institutionId: 'i', prescricaoId: 'p', motivo: 'Erro de dose' };
    assert.deepEqual(r.validateCancelRequest(ok), []);
    assert.ok(r.validateCancelRequest({ ...ok, motivo: '  ab ' }).length === 1);
    assert.ok(r.validateCancelRequest({ ...ok, motivo: 'x'.repeat(301) }).length === 1);
    assert.ok(r.validateCancelRequest({}).length >= 3);
});
test('cancelar: só o médico que emitiu; idempotente; substituído não é cancelado', () => {
    const docs = [
        { id: '1', emitidoPor: 'u1', status: 'valida' },
        { id: '2', emitidoPor: 'u1', status: 'cancelada' },
        { id: '3', emitidoPor: 'u1', status: 'substituida' },
        { id: '4', emitidoPor: 'u2', status: 'valida' },        // de outro médico
        { id: '5', emitidoPor: 'u1' },                          // sem status: tratado como válido
    ];
    assert.deepEqual(r.planCancel(docs, 'u1'), { cancelar: ['1', '5'], jaCancelados: ['2'], ignorados: ['3'], negados: ['4'] });
    assert.deepEqual(r.planCancel(docs, 'u9').cancelar, []);
    assert.deepEqual(r.planCancel([], 'u1'), { cancelar: [], jaCancelados: [], ignorados: [], negados: [] });
});

// ── Conferir o PDF recebido ──
test('checkPdfAgainstDoc: confere, não confere, sem pdf, cancelada', () => {
    const h = 'a'.repeat(64);
    const assinada = { status: 'valida', validoAte: new Date(Date.now() + 86400e3), assinatura: { tipo: 'icp-brasil', verificada: true, hashPdf: h, signatario: 'DRA ANA', assinadoEm: new Date('2026-10-12T12:00:00Z') } };
    assert.deepEqual(r.checkPdfAgainstDoc(assinada, h), { resultado: 'confere', situacao: 'valida', signatario: 'DRA ANA', assinadoEm: '2026-10-12T12:00:00.000Z' });
    assert.equal(r.checkPdfAgainstDoc(assinada, h.toUpperCase()).resultado, 'confere');
    assert.deepEqual(r.checkPdfAgainstDoc(assinada, 'b'.repeat(64)), { resultado: 'nao-confere', situacao: 'valida' });
    assert.equal(r.checkPdfAgainstDoc(assinada, '').resultado, 'nao-confere');
    assert.equal(r.checkPdfAgainstDoc(assinada, 'xyz').resultado, 'nao-confere');
    assert.equal(r.checkPdfAgainstDoc({ status: 'valida', assinatura: { tipo: 'nenhuma' } }, h).resultado, 'sem-pdf');
    assert.equal(r.checkPdfAgainstDoc({ status: 'valida', assinatura: { tipo: 'icp-brasil', verificada: false, hashPdf: h } }, h).resultado, 'sem-pdf');
    assert.equal(r.checkPdfAgainstDoc({ status: 'valida' }, h).resultado, 'sem-pdf');
    const cancelada = { ...assinada, status: 'cancelada' };
    assert.equal(r.checkPdfAgainstDoc(cancelada, h).situacao, 'cancelada');
    assert.equal(JSON.stringify(r.checkPdfAgainstDoc(assinada, h)).includes(h), false); // nunca devolve o hash
});
