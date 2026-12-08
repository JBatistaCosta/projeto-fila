import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlEquipe, htmlFormMembro, htmlSemClinica } from './EquipeClinicaView.js';

const membros = [
    { uid: 'a', nome: 'Dr. <João>', email: 'j@x.com', papeis: ['admin', 'medico'], ativo: true, registro: { conselho: 'CRM', numero: '1', uf: 'CE' } },
    { uid: 'b', email: 'b@x.com', papeis: ['tecnico_enf'], ativo: true, procedimentosHabilitados: ['ecg'] },
    { uid: 'c', email: 'c@x.com', papeis: ['atendente'], ativo: false },
];

test('lista: admin vê botões; ninguém desativa a si mesmo; HTML escapado', () => {
    const h = htmlEquipe({ clinica: { nome: 'Clin' }, membros, euUid: 'a', souAdmin: true });
    assert.match(h, /Dr\. &lt;João&gt;/); assert.ok(!h.includes('<João>'));
    assert.ok(h.includes('data-editar="b"') && h.includes('data-desativar="b"') && h.includes('data-reativar="c"'));
    assert.ok(!h.includes('data-desativar="a"'));
    assert.ok(h.includes('btn-add-membro')); assert.match(h, /Habilitado\(a\) para: ECG/);
});
test('lista: quem não é admin só lê', () => {
    const h = htmlEquipe({ clinica: { nome: 'Clin' }, membros, euUid: 'c', souAdmin: false });
    assert.ok(!h.includes('data-editar') && !h.includes('btn-add-membro'));
});
test('lista paginada em 10', () => {
    const muitos = Array.from({ length: 12 }, (_, i) => ({ uid: 'u' + i, email: `u${i}@x.com`, papeis: ['atendente'], ativo: true }));
    assert.match(htmlEquipe({ membros: muitos, euUid: 'x', souAdmin: false }), /1–10 de 12/);
    assert.match(htmlEquipe({ membros: muitos, euUid: 'x', souAdmin: false, pagina: 2 }), /11–12 de 12/);
});
test('formulário: novo pede e-mail; edição preenche', () => {
    assert.ok(htmlFormMembro({}, { novo: true }).includes('id="f-email"'));
    const h = htmlFormMembro(membros[0]);
    assert.ok(!h.includes('f-email') && h.includes('value="1"') && h.includes('<option selected>CE</option>') && /id="f-admin" checked/.test(h));
    assert.ok(htmlFormMembro(membros[1]).includes('data-proc="ecg" checked'));
});
test('sem clínica: só SuperAdmin vê a criação', () => {
    assert.ok(!htmlSemClinica({ superAdmin: false }).includes('btn-criar-clinica'));
    assert.ok(htmlSemClinica({ superAdmin: true }).includes('btn-criar-clinica'));
});
