import test from 'node:test';
import assert from 'node:assert/strict';
import { extrairPosologias, frasesDe, relatorioMarkdown } from './posologiaBula.js';

// Texto inventado só para o teste (não é bula real), no modelo de títulos da Anvisa.
const BULA = `1. INDICAÇÕES
Para dor e febre.

2. RESULTADOS DE EFICÁCIA
Estudos mostraram melhora em 7 dias.

8. POSOLOGIA E MODO DE USAR
Adultos: tomar 1 comprimido por via oral de 8 em 8 horas por 7 dias.
Crianças: 15 mg/kg por via oral de 6 em 6 horas.
Pingar 1 gota em cada olho 4 vezes ao dia.
Em caso de insuficiência renal consulte o médico.

9. REAÇÕES ADVERSAS
Pode causar tontura 2 vezes por semana.
`;

test('pega só a seção de posologia e uma frase por posologia', () => {
    const r = extrairPosologias(BULA);
    assert.equal(r.length, 3);
    assert.ok(r.every((x) => /POSOLOGIA/.test(x.secao)));
    assert.equal(r[0].comando, '1 comprimido vo 8/8h 7dias');
    assert.equal(r[0].publico, 'Adultos');
    assert.match(r[1].comando, /15mg\/kg/);
    assert.match(r[2].frase, /Em cada olho\./);
});
test('frase não entendida fica marcada, nunca em silêncio', () => {
    const r = extrairPosologias('8. POSOLOGIA E MODO DE USAR\nTomar 2 comprimidos conforme o ritmo do paciente 3 vezes ao dia por 5 dias.\n\n9. OUTRA\nx\n\n10. OUTRA\ny');
    assert.equal(r.length, 1);
    assert.equal(r[0].completo, false);
});
test('frasesDe junta linhas quebradas e relatório sai em tabela', () => {
    assert.deepEqual(frasesDe('Tomar 1 comprimido\npor dia. Beber água.'), ['Tomar 1 comprimido por dia.', 'Beber água.']);
    assert.match(relatorioMarkdown('teste.pdf', extrairPosologias(BULA)), /\| revisar|\| OK/);
});

import { extrairFaixa } from './posologiaBula.js';
test('faixas de peso e idade viram prescrições distintas, com a condição no formato de casos', () => {
    assert.deepEqual(extrairFaixa('Crianças de 10 a 15 kg: 5 mL por via oral de 8 em 8 horas').cond, { type: 'between', aspect: 'peso', lo: 10, hi: 15 });
    assert.equal(extrairFaixa('Acima de 30 kg: 1 comprimido por via oral 2 vezes ao dia').cond.op, '>');
    assert.equal(extrairFaixa('Até 10 kg 2,5 mL 3 vezes ao dia').cond.op, '<=');
    assert.deepEqual(extrairFaixa('De 6 a 12 meses: 2 gotas 3 vezes ao dia').cond, { type: 'between', aspect: 'idade', lo: 0.5, hi: 1 });
    assert.equal(extrairFaixa('Tomar 1 comprimido 3 vezes ao dia'), null);
});
test('tabela por faixa de peso gera uma linha por faixa', () => {
    const t = `8. POSOLOGIA E MODO DE USAR
Crianças de 5 a 10 kg: 2,5 mL por via oral de 8 em 8 horas por 5 dias.
Crianças de 10 a 20 kg: 5 mL por via oral de 8 em 8 horas por 5 dias.
Acima de 20 kg: 10 mL por via oral de 8 em 8 horas por 5 dias.

9. REAÇÕES ADVERSAS
x

10. SUPERDOSE
y`;
    const r = extrairPosologias(t);
    assert.equal(r.length, 3);
    assert.deepEqual(r.map((x) => x.faixa.cond.aspect), ['peso', 'peso', 'peso']);
    assert.equal(r[1].comando, '5 ml vo 8/8h 5dias');
    assert.equal(r[2].faixa.cond.value, 20);
    assert.ok(r.every((x) => x.completo));
    assert.match(relatorioMarkdown('x.pdf', r), /10 a 20 kg/);
});

test('cada prescrição distinta ganha um rótulo (label)', () => {
    const t = `8. POSOLOGIA E MODO DE USAR
Adultos: tomar 1 comprimido por via oral de 8 em 8 horas.
Crianças de 10 a 20 kg: 5 mL por via oral de 8 em 8 horas.
Acima de 20 kg: 10 mL por via oral de 8 em 8 horas.
De 6 a 12 meses: 2 gotas por via oral 3 vezes ao dia.

9. REAÇÕES ADVERSAS
x

10. SUPERDOSE
y`;
    assert.deepEqual(extrairPosologias(t).map((x) => x.label), ['Adultos', '10 a 20 kg', 'acima de 20 kg', '6 a 12 meses']);
});

import { extrairPosologiasDeSecoes } from './posologiaBula.js';
test('bula do banco (seções já separadas): só a seção de posologia entra', () => {
    const secoes = [
        { title: '1. INDICAÇÕES', text: 'Tomar 1 comprimido 3 vezes ao dia é errado aqui.' },
        { title: '8. POSOLOGIA E MODO DE USAR', text: 'Adultos: 1 comprimido por via oral de 8 em 8 horas por 5 dias.\nAbaixo de 20 kg: 5 mL por via oral de 8 em 8 horas por 5 dias.' },
    ];
    const r = extrairPosologiasDeSecoes(secoes);
    assert.deepEqual(r.map((x) => x.label), ['Adultos', 'abaixo de 20 kg']);
    assert.deepEqual(extrairPosologiasDeSecoes([{ title: 'Indicações', text: 'x' }]), []);
    assert.deepEqual(extrairPosologiasDeSecoes(undefined), []);
});

import { tipoDaFrase, viaDaApresentacao } from './posologiaBula.js';
const secPos = (txt, apres = '') => [
    ...(apres ? [{ title: '3. APRESENTAÇÕES', text: apres }] : []),
    { title: '8. POSOLOGIA E MODO DE USAR', text: txt },
];
test('limite, ajuste e titulação não viram prescrição (sem comando nem frase)', () => {
    assert.equal(tipoDaFrase('A dose máxima recomendada é 20 mg uma vez ao dia.'), 'limite');
    assert.equal(tipoDaFrase('Caso seja necessário, a dose pode ser aumentada para 10 mg uma vez ao dia.'), 'titulacao');
    assert.equal(tipoDaFrase('Em pacientes com insuficiência renal grave, recomenda-se não exceder 10 mg por dia.'), 'ajuste');
    assert.equal(tipoDaFrase('Adultos: 1 comprimido 2 vezes ao dia.'), 'posologia');
    const r = extrairPosologiasDeSecoes(secPos([
        'A dose máxima recomendada é 20 mg uma vez ao dia.',
        'Caso seja necessário, a dose pode ser aumentada para 10 mg uma vez ao dia.',
        'Em pacientes com insuficiência renal grave, recomenda-se não exceder 10 mg por dia.',
    ].join('\n')));
    assert.deepEqual(r.map((x) => x.tipo), ['limite', 'titulacao', 'ajuste']);
    assert.ok(r.every((x) => x.comando === '' && x.frase === '' && !x.completo && x.nota));
});
test('enfeites da bula e nome do medicamento não viram "não entendi"; indicação vira rótulo', () => {
    const r = extrairPosologiasDeSecoes(secPos([
        'Adultos: Para ambas as indicações a dosagem é 5 mg uma vez ao dia, por via oral.',
        'Para dor pós-operatória, a dose recomendada é de 40mg por via oral, uma vez ao dia, durante 5 dias.',
        'O Exemplol deve ser tomado 1 comprimido por via oral 2 vezes ao dia.',
    ].join('\n')), { nome: 'Exemplol' });
    assert.deepEqual(r.map((x) => x.label), ['Adultos', 'dor pós-operatória', 'Geral']);
    assert.ok(r.every((x) => x.desconhecidos.length === 0), JSON.stringify(r.map((x) => x.desconhecidos)));
});
test('"diários" e "próximos N dias" são entendidos nas fases', () => {
    const [x] = extrairPosologiasDeSecoes(secPos('Em crises agudas de gota a dose recomendada é de 40mg por via oral, uma vez ao dia, durante 2 dias e, em seguida, 20mg diários durante os próximos 5 dias.'));
    assert.equal(x.label, 'crises agudas de gota');
    assert.deepEqual(x.desconhecidos, []);
    assert.match(x.frase, /40 mg.*2 dias.*20 mg.*1 vez ao dia.*5 dias/s);
});
test('via oral só é inferida da apresentação quando é claramente oral', () => {
    assert.equal(viaDaApresentacao([{ title: 'APRESENTAÇÕES', text: 'Comprimidos de 5 mg' }]), 'vo');
    assert.equal(viaDaApresentacao([{ title: 'APRESENTAÇÕES', text: 'Solução injetável e comprimidos' }]), '');
    assert.equal(viaDaApresentacao([{ title: 'APRESENTAÇÕES', text: 'Pomada' }]), '');
    assert.equal(viaDaApresentacao([]), '');
    const [com] = extrairPosologiasDeSecoes(secPos('Adultos: 1 comprimido 2 vezes ao dia.', 'Comprimidos de 5 mg'));
    assert.equal(com.viaInferida, true);
    assert.match(com.frase, /por via oral/);
    assert.match(com.nota, /inferida/);
    const [sem] = extrairPosologiasDeSecoes(secPos('Adultos: 5 mL 2 vezes ao dia.'));
    assert.equal(sem.viaInferida, false);
    assert.ok(sem.avisos.some((a) => /Falta a via/.test(a)));
});
test('palavras não entendidas aparecem resumidas', () => {
    const [x] = extrairPosologiasDeSecoes(secPos('Adultos: tomar 1 comprimido por via oral 2 vezes ao dia conforme alfa beta gama delta epsilon zeta eta theta.'));
    assert.ok(x.avisos.some((a) => /e mais \d+ palavra/.test(a)));
    assert.ok(x.avisos.length <= 8);
});

test('titulação por semana vira posologia em fases', async () => {
    const { extrairPosologiasDeSecoes } = await import('./posologiaBula.js');
    const r = extrairPosologiasDeSecoes([{ title: 'Posologia e modo de usar', text: '1ª semana: 1 comprimido 1x/dia; 2ª semana: 2 comprimidos 1x/dia por via oral.' }], {});
    assert.equal(r[0].tipo, 'posologia');
    assert.match(r[0].comando, / > /);
});

test('cada semana também vira posologia própria com rótulo', async () => {
    const { extrairPosologiasDeSecoes } = await import('./posologiaBula.js');
    const r = extrairPosologiasDeSecoes([{ title: 'Posologia e modo de usar', text: '1ª semana: 1 comprimido 1x/dia; 2ª semana: 2 comprimidos 1x/dia por via oral.' }], {});
    assert.equal(r.length, 3);
    assert.match(r[0].label, /Esquema completo/);
    assert.deepEqual(r.slice(1).map((x) => x.label), ['1ª semana', '2ª semana']);
    assert.ok(r[1].comando && !/>/.test(r[1].comando));
    assert.equal(new Set(r.map((x) => x.trecho)).size, 3);
});

test('esquema por semana com "caso bem tolerado" e "em diante"; releitura troca comando não editado', async () => {
    const { extrairPosologiasDeSecoes } = await import('./posologiaBula.js');
    const { mesclarBula } = await import('./posologiasBula.js');
    const txt = '1ª semana: 1,25 mg uma vez ao dia; caso seja bem tolerado aumentar para: 2ª semana: 2,5 mg uma vez ao dia; caso seja bem tolerado aumentar para: 12ª semana em diante: 10 mg uma vez ao dia, como manutenção do tratamento.';
    const r = extrairPosologiasDeSecoes([{ title: 'Posologia e modo de usar', text: txt }], {});
    assert.equal(r[0].desconhecidos.length, 0);
    assert.deepEqual(r.slice(1).map((x) => x.label), ['1ª semana', '2ª semana', 'A partir da 12ª semana']);
    // item antigo, comando nunca editado, vira o novo
    const id = mesclarBula(null, { id: 'b' }, r).itens[1].id;
    const velho = { itens: [{ id, tipo: 'posologia', status: 'a_conferir', comando: 'velho', comando_bula: 'velho' }] };
    assert.equal(mesclarBula(velho, { id: 'b' }, r).itens.find((i) => i.id === id).comando, r[1].comando);
    // editado pelo revisor: mantém
    velho.itens[0].comando = 'meu';
    assert.equal(mesclarBula(velho, { id: 'b' }, r).itens.find((i) => i.id === id).comando, 'meu');
});

test('bula do paciente sem seção separada: acha "Como devo usar este medicamento?" dentro do texto', async () => {
    const { extrairPosologiasDeSecoes } = await import('./posologiaBula.js');
    const texto = 'Cuidados.\nCOMO DEVO USAR ESTE MEDICAMENTO?\n\nUso oral. Tomar 1 comprimido de 50 mg, 2 vezes ao dia.\nPosologia baseada em área de superfície corporal\nNausedron&reg; 5 mg/m&sup2; por via intravenosa, 1 vez ao dia.\nO QUE DEVO FAZER QUANDO EU ME ESQUECER?\nTome 3 comprimidos de 10 mg 3 vezes ao dia.';
    const r = extrairPosologiasDeSecoes([{ title: 'IDENTIFICAÇÃO DO MEDICAMENTO', text: texto }, { title: 'DIZERES LEGAIS', text: 'x' }], { nome: 'Nausedron' });
    assert.ok(r.length >= 2);
    assert.ok(r.every((x) => !/3 comprimidos/.test(x.trecho)));
    assert.ok(r.some((x) => /m2|m²/.test(x.comando) || /m²/.test(x.trecho)));
});

test('via oral evidente no texto, "para o tratamento de X:" vira rótulo, "dose diária recomendada" sai', async () => {
    const { extrairPosologiasDeSecoes, viaEvidente } = await import('./posologiaBula.js');
    assert.equal(viaEvidente('Tomar 1 comprimido ao dia.'), 'vo');
    assert.equal(viaEvidente('Aplicar o creme 2 vezes ao dia.'), '');
    const r = extrairPosologiasDeSecoes([{ title: 'Posologia e modo de usar', text: 'Para o tratamento da artrite reumatoide: a dose recomendada é de 90 mg uma vez ao dia. Os comprimidos devem ser engolidos.' }], {});
    assert.equal(r[0].label, 'artrite reumatoide');
    assert.match(r[0].comando, /vo/);
    assert.ok(r[0].viaInferida);
    const q = extrairPosologiasDeSecoes([{ title: 'Posologia e modo de usar', text: 'A dose diária recomendada de captopril é de 75 a 100 mg em 3 doses.' }], { nome: 'captopril' });
    assert.ok(!/recomendada/.test(q[0]?.comando || ''));
});

test('via subentendida pelo nome da bula (forma farmacêutica)', async () => {
    const { viaDoNome, extrairPosologiasDeSecoes } = await import('./posologiaBula.js');
    assert.equal(viaDoNome('Rivotril (Comprimido sublingual)'), 'sublingual');
    assert.equal(viaDoNome('Bactrim (Comprimido)'), 'oral');
    assert.equal(viaDoNome('Algum Colírio'), 'oftálmica');
    assert.equal(viaDoNome('Soro injetável'), '');
    assert.equal(viaDoNome('Dipirona'), '');
    const secs = [{ title: 'COMO DEVO USAR ESTE MEDICAMENTO?', text: 'Adultos: 1 gota a cada 8 horas.' }];
    assert.match(extrairPosologiasDeSecoes(secs, { nome: 'Algum Colírio' })[0].comando, /^oft /);
});

test('rastreio da apresentação: forma, concentração e via com a origem', async () => {
    const { rastrearApresentacao } = await import('./posologiaBula.js');
    assert.match(rastrearApresentacao('Rivotril (Comprimido sublingual)', []).resumo, /sublingual \(nome da bula\)/);
    assert.match(rastrearApresentacao('Algum (Comprimido 25 mg)', []).resumo, /25 mg · via deduzida: oral \(nome da bula\)/);
    assert.match(rastrearApresentacao('Cymbalta', [{ title: 'APRESENTAÇÕES', text: 'Cápsulas de 30 mg e 60 mg' }]).resumo, /30 mg, 60 mg · via deduzida: oral \(seção de apresentações\)/);
    assert.match(rastrearApresentacao('Dipirona', []).resumo, /via não deduzida/);
});

test('bula do paciente com o título no meio do texto (mesma linha) também acha a posologia', () => {
    const secs = [{ title: 'dizeres legais', text: 'MANTIDO FORA DO ALCANCE DAS CRIANÇAS. COMO DEVO USAR ESTE MEDICAMENTO? Tomar 1 comprimido de 8 em 8 horas, por via oral. O QUE DEVO FAZER QUANDO EU ME ESQUECER DE USAR? Tome 2 comprimidos.' }];
    const r = extrairPosologiasDeSecoes(secs, { nome: 'Teste' });
    assert.ok(r.length >= 1);
    assert.ok(!JSON.stringify(r).includes('Tome 2 comprimidos'));
});
test('remissão em minúsculas ("vide item Como devo usar este medicamento?") não vira posologia', () => {
    const secs = [{ title: 'bula', text: 'tempo de infusão (vide item Como devo usar este medicamento? ). Leucemia secundária 10 mg ao dia.' }];
    assert.equal(extrairPosologiasDeSecoes(secs, { nome: 'Teste' }).length, 0);
});
test('"Posologia de <Nome>" no meio do texto acha a posologia e para no próximo título', () => {
    const secs = [{ title: 'bula', text: 'texto antes. Posologia de Teolong Cápsula: 3 a 6 anos 100 mg - 1 cápsula 2 vezes ao dia. Superdose de Teolong 10 mg em excesso.' }];
    const r = extrairPosologiasDeSecoes(secs, { nome: 'Teolong' });
    assert.ok(r.length >= 1);
});
test('"Uma drágea diária" e "1 sachê 2 vezes ao dia" contam como dose', () => {
    const secs = [{ title: 'Posologia e modo de usar', text: 'Uma drágea diária, durante 21 dias, seguidos de um intervalo de 7 dias.\nTomar 1 sachê 2 vezes ao dia.' }];
    assert.ok(extrairPosologiasDeSecoes(secs, { nome: 'Climene' }).length >= 1);
});
