import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlEquipe, htmlFormMembro, htmlSemClinica, lerFormMembro } from './EquipeClinicaView.js';

const membros = [
    { uid: 'a', nome: 'Dr. <João>', email: 'j@x.com', papeis: ['admin', 'medico'], ativo: true, registros: [{ conselho: 'CRM', numero: '1', uf: 'CE' }] },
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
test('formulário: novo pede e-mail; edição preenche papéis, registros e procedimentos', () => {
    assert.ok(htmlFormMembro({}, { novo: true }).includes('id="f-email"'));
    const h = htmlFormMembro({ ...membros[0], papeis: ['admin', 'medico', 'odonto'], registros: [{ conselho: 'CRM', numero: '1', uf: 'CE' }, { conselho: 'CRO', numero: '9', uf: 'SP' }] });
    assert.ok(!h.includes('f-email'));
    for (const p of ['admin', 'medico', 'odonto']) assert.ok(new RegExp(`data-papel="${p}" checked`).test(h), p);
    assert.ok(!/data-papel="atendente" checked/.test(h));
    assert.ok(h.includes('id="r-CRM-numero" data-num="int" inputmode="numeric" placeholder="Número" value="1"') && h.includes('value="9"'));
    assert.ok(h.includes('<option selected>CE</option>') && h.includes('<option selected>SP</option>'));
    assert.ok(htmlFormMembro(membros[1]).includes('data-proc="ecg" checked'));
    assert.ok(!h.includes('class="sw"'), 'sem interruptor: papéis são caixas de escolher itens');
});
test('ler formulário: papéis marcados, registros por conselho e procedimentos', () => {
    const marc = (sel) => ({ checked: true, dataset: sel });
    const raiz = { querySelector: (q) => ({ '#f-email': { value: 'a@b.com' }, '#r-CRM-numero': { value: '12' }, '#r-CRM-uf': { value: 'CE' }, '#f-esp': { value: 'Clínica' } }[q]),
        querySelectorAll: (q) => (q === '[data-papel]:checked' ? [marc({ papel: 'admin' }), marc({ papel: 'medico' })] : q === '[data-proc]:checked' ? [marc({ proc: 'ecg' })] : []) };
    const f = lerFormMembro(raiz);
    assert.deepEqual(f.papeis, ['admin', 'medico']); assert.deepEqual(f.procedimentos, ['ecg']);
    assert.deepEqual(f.registros.CRM, { numero: '12', uf: 'CE' }); assert.equal(f.email, 'a@b.com');
});
test('sem clínica: só SuperAdmin vê a criação', () => {
    assert.ok(!htmlSemClinica({ superAdmin: false }).includes('btn-criar-clinica'));
    assert.ok(htmlSemClinica({ superAdmin: true }).includes('btn-criar-clinica'));
});
