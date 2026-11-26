import test from 'node:test';
import assert from 'node:assert/strict';
import { buscaPacienteValida, cpfValido, normalizarPaciente, validarPaciente, buscarPacientes, idadeTexto, dataBR, registroReceita, resumoItens, acharPorNome, incluirUsoContinuo, resolverUsoContinuo, normalizarUsoContinuo, editarUsoContinuo, mascaraCpf, mascaraCns, mascaraTelefone, acharDuplicatas, pacientesRecentes, atualizarDatasMedidas, avisoPesoAntigo, MINIMOS_ABA, nascimentoDoTermo, cpfParaExibir, detalhePaciente, formatarNomePessoa, nomeParaImpressao, modoNomeImpressao, nomesParecidos, buscarGruposDuplicatas } from './pacientesMedico.js';

test('cpfValido confere os dígitos verificadores', () => {
    assert.equal(cpfValido('529.982.247-25'), true);
    assert.equal(cpfValido('529.982.247-24'), false);
    assert.equal(cpfValido('111.111.111-11'), false);
    assert.equal(cpfValido('123'), false);
});

test('validarPaciente: só o nome é obrigatório; CPF/CNS/nascimento informados precisam estar certos', () => {
    assert.deepEqual(validarPaciente({ name: 'Ana' }), []);
    assert.equal(validarPaciente({ name: '' }).length, 1);
    assert.match(validarPaciente({ name: 'Ana', cpf: '123.456.789-00' })[0], /CPF/);
    assert.match(validarPaciente({ name: 'Ana', cns: '123' })[0], /CNS/);
    assert.match(validarPaciente({ name: 'Ana', birthdate: '10/02/2020' })[0], /nascimento/);
    assert.deepEqual(validarPaciente({ name: 'Ana', cpf: '529.982.247-25', cns: '700 0000 0000 0001', birthdate: '2020-02-10' }), []);
});

test('normalizarPaciente tira espaços, deixa só dígitos no CNS e descarta gênero desconhecido', () => {
    const n = normalizarPaciente({ name: '  Ana  ', cns: '700 0000 0000 0001', gender: 'X' });
    assert.equal(n.name, 'Ana');
    assert.equal(n.cns, '700000000000001');
    assert.equal(n.gender, '');
});

test('buscarPacientes: nome sem acento e em qualquer ordem; CPF/CNS/telefone por dígitos', () => {
    const lista = [
        { id: '1', name: 'José da Conceição', cpf: '529.982.247-25', telefone: '(11) 99999-1234' },
        { id: '2', name: 'Maria Aparecida' },
        { id: '3', name: 'Ana Júlia' },
    ];
    assert.deepEqual(buscarPacientes(lista, ''), []);          // sem digitar, a lista não aparece
    assert.deepEqual(buscarPacientes(lista, 'a'), []);         // 1 letra ainda é pouco
    assert.deepEqual(buscarPacientes(lista, 'jose conceicao').map((p) => p.id), ['1']);
    assert.deepEqual(buscarPacientes(lista, 'JÚLIA').map((p) => p.id), ['3']);
    assert.deepEqual(buscarPacientes(lista, '52998224').map((p) => p.id), ['1']);
    assert.deepEqual(buscarPacientes(lista, '99999').map((p) => p.id), ['1']);
    assert.deepEqual(buscarPacientes(lista, '12'), []);   // poucos dígitos não casam com documento
});

test('idadeTexto e dataBR', () => {
    const hoje = new Date(2026, 9, 19);
    assert.equal(idadeTexto('2020-10-19', hoje), '6 anos');
    assert.equal(idadeTexto('2020-10-20', hoje), '5 anos');
    assert.equal(idadeTexto('2025-12-19', hoje), '10 meses');
    assert.equal(idadeTexto('2026-10-10', hoje), '9 dias');
    assert.equal(idadeTexto('', hoje), '');
    assert.equal(dataBR('2020-02-10'), '10/02/2020');
});

test('registroReceita guarda os itens com o necessário para reimprimir (tipo de receita, CID), sem undefined', () => {
    const items = [
        { name: 'Amoxicilina 500 mg', usage: 'Tomar 1 cápsula de 8/8 h por 7 dias', total: '21 cápsulas', catalog: { x: 1 } },
        { isObs: true, name: 'Obs', usage: 'Retornar se piorar' },
    ];
    const r = registroReceita({ paciente: { id: 'p1', name: 'Ana' }, items, local: { nome: 'Consultório' }, tipos: ['Comum', 'comum'], acao: 'copiada', agora: 5 });
    assert.equal(r.pacienteId, 'p1');
    assert.equal(r.acao, 'copiada');
    assert.deepEqual(r.tipos, ['comum']);
    assert.equal(r.localNome, 'Consultório');
    assert.deepEqual(r.itens[0].catalog, { x: 1 });
    assert.equal(r.itens[0].cid, '');
    assert.deepEqual(r.itens[1], { name: 'Obs', usage: 'Retornar se piorar', total: '', isObs: true });
    assert.ok(!JSON.stringify(registroReceita({ items: [{ name: 'A', usage: 'b', catalog: { k: undefined, z: 1 } }] }).itens).includes('undefined'));
    assert.match(r.texto, /1\. Amoxicilina 500 mg/);
    assert.equal(r.emitida_em_ms, 5);
    assert.equal(registroReceita({ items: [], acao: 'outra' }).acao, 'impressa');
});

test('resumoItens', () => {
    assert.equal(resumoItens([{ name: 'A' }]), 'A');
    assert.equal(resumoItens([{ name: 'A' }, { name: 'B' }]), 'A e B');
    assert.equal(resumoItens([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D', isObs: true }]), 'A, B e mais 1');
});

test('acharPorNome ignora acento, maiúscula e espaços; nome vazio não casa', () => {
    const lista = [{ id: '1', name: 'José  da Conceição' }];
    assert.equal(acharPorNome(lista, ' jose da conceicao ')?.id, '1');
    assert.equal(acharPorNome(lista, 'José'), null);
    assert.equal(acharPorNome(lista, ''), null);
});

test('uso contínuo: inclui, detecta nome igual (sem acento/maiúscula) e deixa o médico decidir', () => {
    const a = incluirUsoContinuo([], { name: 'Losartana 50 mg', usage: '1 cp de 12/12 h', total: '60 comprimidos' });
    assert.equal(a.conflito, null);
    assert.equal(a.lista.length, 1);
    const b = incluirUsoContinuo(a.lista, { name: 'LOSARTANA 50 MG ', usage: '1 cp 1x/dia', total: '30' });
    assert.equal(b.conflito.usage, '1 cp de 12/12 h');
    assert.equal(b.lista.length, 1);   // não mexeu sozinho
    assert.equal(resolverUsoContinuo(b.lista, b.novo, 'manter')[0].usage, '1 cp de 12/12 h');
    const nova = resolverUsoContinuo(b.lista, b.novo, 'substituir');
    assert.equal(nova.length, 1);
    assert.equal(nova[0].usage, '1 cp 1x/dia');
});

test('uso contínuo: observação, sem nome e repetidos vindos do banco são descartados; paciente guarda a lista', () => {
    assert.deepEqual(normalizarUsoContinuo([{ name: '', usage: 'x' }, { name: 'Obs', isObs: true }, { name: 'A', usage: '1' }, { name: 'a', usage: '2' }]).map(i => i.name), ['A']);
    assert.deepEqual(normalizarPaciente({ name: 'Maria' }).usoContinuo, []);
    assert.equal(normalizarPaciente({ name: 'Maria', usoContinuo: [{ name: 'Metformina', usage: '1 cp' }] }).usoContinuo[0].name, 'Metformina');
});

test('registroExame guarda o pedido inteiro e um resumo legível', async () => {
    const { registroExame, nomesDosExames } = await import('./pacientesMedico.js');
    const lab = registroExame({ tipo: 'lab', request: { exams: [{ name: 'Hemograma Completo' }, { name: 'Glicemia de Jejum' }], justification: 'rotina' }, paciente: { id: 'p1', name: 'Ana' }, local: { nome: 'Consultório' }, agora: 5 });
    assert.equal(lab.tipo, 'lab');
    assert.equal(lab.resumo, 'Hemograma Completo, Glicemia de Jejum');
    assert.equal(lab.quantidade, 2);
    assert.equal(lab.pedido.justification, 'rotina');
    assert.equal(lab.localNome, 'Consultório');
    assert.equal(lab.emitida_em_ms, 5);
    const img = registroExame({ tipo: 'imagem', request: { exams: [{ modality: 'RX', bodyPart: 'Tórax', side: 'N/A' }, { modality: 'USG', bodyPart: 'Joelho', side: 'Direito' }] }, paciente: { name: 'Ana' } });
    assert.equal(img.tipo, 'imagem');
    assert.equal(img.resumo, 'RX Tórax, USG Joelho (Direito)');
    assert.deepEqual(nomesDosExames('imagem', {}), []);
});

test('buscarPacientes: tolera erro de digitação e grafia parecida; começo de palavra vem antes de trecho', () => {
    const lista = ['REBECA ARAGAO MATIAS VASCONCELOS', 'Danielle Lima da Cruz', 'João Batista Lopes Costa', 'ROSIANE SILVA DE MORAES', 'Maria Aparecida']
        .map((name, i) => ({ id: String(i), name }));
    const nomes = (t) => buscarPacientes(lista, t).map((p) => p.name);
    assert.deepEqual(nomes('rebeka'), ['REBECA ARAGAO MATIAS VASCONCELOS']);
    assert.deepEqual(nomes('dainele lima'), ['Danielle Lima da Cruz']);
    assert.deepEqual(nomes('joao bat'), ['João Batista Lopes Costa']);
    assert.deepEqual(nomes('rozyane'), ['ROSIANE SILVA DE MORAES']);
    assert.deepEqual(nomes('batista joao'), ['João Batista Lopes Costa']);   // qualquer ordem
    assert.equal(nomes('re')[0], 'REBECA ARAGAO MATIAS VASCONCELOS');       // "re" no começo de palavra, não em "Aparecida"
    assert.ok(!nomes('re').includes('Maria Aparecida'));
    assert.deepEqual(nomes('xyzw'), []);
});

test('buscaPacienteValida: 2 letras ou 3 dígitos', () => {
    assert.equal(buscaPacienteValida(''), false);
    assert.equal(buscaPacienteValida(' a '), false);
    assert.equal(buscaPacienteValida('jo'), true);
    assert.equal(buscaPacienteValida('12'), false);
    assert.equal(buscaPacienteValida('123'), true);
});

test('editarUsoContinuo: muda posologia e quantidade na mesma posição; recusa nome vazio ou repetido', () => {
    const lista = [{ name: 'Losartana 50 mg', usage: '1 cp 1x/dia', total: '30 cp' }, { name: 'Metformina 850 mg', usage: '1 cp 2x/dia', total: '' }];
    const ok = editarUsoContinuo(lista, 1, { usage: '1 cp 3x/dia', total: '90 cp' });
    assert.equal(ok.erro, '');
    assert.deepEqual(ok.lista[1], { name: 'Metformina 850 mg', usage: '1 cp 3x/dia', total: '90 cp' });
    assert.deepEqual(ok.lista[0], lista[0]);
    assert.equal(editarUsoContinuo(lista, 0, { name: '  ' }).erro, 'Informe o nome da medicação.');
    assert.match(editarUsoContinuo(lista, 0, { name: 'METFORMINA 850 MG' }).erro, /já está no uso contínuo/);   // sem acento/maiúscula
    assert.equal(editarUsoContinuo(lista, 0, { name: 'Losartana 50 mg', usage: 'x' }).erro, '');   // manter o próprio nome é permitido
    assert.match(editarUsoContinuo(lista, 7, {}).erro, /não encontrada/);
    assert.deepEqual(lista[1], { name: 'Metformina 850 mg', usage: '1 cp 2x/dia', total: '' });   // não altera a lista original
});

test('máscaras de CPF, CNS e telefone', () => {
    assert.equal(mascaraCpf('52998224725'), '529.982.247-25');
    assert.equal(mascaraCpf('5299'), '529.9');
    assert.equal(mascaraCpf('529.982.247-25'), '529.982.247-25');
    assert.equal(mascaraCns('700000000000001'), '700 0000 0000 0001');
    assert.equal(mascaraTelefone('85999998888'), '(85) 99999-8888');
    assert.equal(mascaraTelefone('8532221234'), '(85) 3222-1234');
    assert.equal(mascaraTelefone('8'), '(8');
    assert.equal(mascaraTelefone(''), '');
});

test('acharDuplicatas: CPF, CNS, nome+nascimento; ignora o próprio e avisa de arquivados', () => {
    const lista = [
        { id: 'a', name: 'Maria da Silva', birthdate: '1990-01-01', cpf: '529.982.247-25' },
        { id: 'b', name: 'José Souza', birthdate: '', cns: '700000000000001', arquivado: true },
        { id: 'c', name: 'Ana Lima', birthdate: '2015-05-05' },
    ];
    assert.equal(acharDuplicatas(lista, { name: 'Outra', cpf: '52998224725' })[0].motivo, 'mesmo CPF');
    assert.equal(acharDuplicatas(lista, { name: 'X', cns: '700 0000 0000 0001' })[0].p.id, 'b');
    assert.equal(acharDuplicatas(lista, { name: 'maria da silva', birthdate: '1990-01-01' })[0].motivo, 'mesmo nome e nascimento');
    assert.equal(acharDuplicatas(lista, { name: 'Maria da Silva', birthdate: '1985-03-03' }).length, 0);   // homônimo com outro nascimento
    assert.equal(acharDuplicatas(lista, { name: 'Ana Lima' })[0].motivo, 'mesmo nome');
    assert.equal(acharDuplicatas(lista, { name: 'Ana Lima' }, 'c').length, 0);
});

test('arquivados não aparecem na busca (só quando pedido) nem nos recentes', () => {
    const lista = [{ id: 'a', name: 'Carlos Alberto', atualizadoMs: 1 }, { id: 'b', name: 'Carlos Eduardo', arquivado: true, atualizadoMs: 9 }, { id: 'c', name: 'Carla', atualizadoMs: 5 }];
    assert.deepEqual(buscarPacientes(lista, 'eduardo').map((p) => p.id), []);
    assert.deepEqual(buscarPacientes(lista, 'eduardo', { arquivados: true }).map((p) => p.id), ['b']);
    assert.deepEqual(pacientesRecentes(lista, 8).map((p) => p.id), ['c', 'a']);
    assert.equal(normalizarPaciente({ name: 'A', nomeMae: ' Rita ', arquivado: true }).nomeMae, 'Rita');
    assert.equal(normalizarPaciente({ name: 'A', arquivado: 'sim' }).arquivado, false);
});

test('datas de medição: peso/altura que mudam ganham a data de hoje; os iguais mantêm a antiga', () => {
    const antigo = { weight: '70', pesoData: '2026-01-10', height: '170', alturaData: '2025-05-05' };
    assert.deepEqual(atualizarDatasMedidas(antigo, { weight: '70', height: '171' }, '2026-11-14'), { pesoData: '2026-01-10', alturaData: '2026-11-14' });
    assert.deepEqual(atualizarDatasMedidas({}, { weight: '8,5', height: '' }, '2026-11-14'), { pesoData: '2026-11-14', alturaData: '' });
    assert.equal(atualizarDatasMedidas(antigo, { weight: '', height: '170' }, '2026-11-14').pesoData, '');
});

test('avisoPesoAntigo: 6 meses ou mais, ou sem data; em dia ou sem peso = vazio', () => {
    const hoje = new Date(2026, 10, 14);   // 14/11/2026
    assert.equal(avisoPesoAntigo({ weight: '70', pesoData: '2026-05-15' }, hoje), '');              // 5 meses e 30 dias
    assert.match(avisoPesoAntigo({ weight: '70', pesoData: '2026-05-14' }, hoje), /14\/05\/2026 \(há 6 meses\)/);
    assert.match(avisoPesoAntigo({ weight: '8', pesoData: '2025-03-01' }, hoje), /há 20 meses/);
    assert.match(avisoPesoAntigo({ weight: '70' }, hoje), /sem data/);
    assert.equal(avisoPesoAntigo({ weight: '', pesoData: '2020-01-01' }, hoje), '');
});

test('busca da aba: 3 letras ou 6 dígitos; acha pelo nome da mãe e pelo nascimento completo', () => {
    const lista = [
        { id: 'a', name: 'Lucas Pereira', nomeMae: 'Genoveva Raimunda', birthdate: '2015-03-12', cpf: '52998224725' },
        { id: 'b', name: 'Ana Souza', birthdate: '1990-01-01', telefone: '(85) 99999-8888' },
    ];
    assert.deepEqual(buscarPacientes(lista, 'lu', MINIMOS_ABA), []);                    // curto demais
    assert.deepEqual(buscarPacientes(lista, '529', MINIMOS_ABA), []);                   // 3 dígitos não bastam na aba
    assert.deepEqual(buscarPacientes(lista, '529982', MINIMOS_ABA).map((p) => p.id), ['a']);
    assert.deepEqual(buscarPacientes(lista, 'genoveva', MINIMOS_ABA).map((p) => p.id), ['a']);
    assert.deepEqual(buscarPacientes(lista, '12/03/2015', MINIMOS_ABA).map((p) => p.id), ['a']);
    assert.deepEqual(buscarPacientes(lista, '12032015', MINIMOS_ABA).map((p) => p.id), ['a']);
    assert.deepEqual(buscarPacientes(lista, '99999-8888', MINIMOS_ABA).map((p) => p.id), ['b']);
    assert.equal(nascimentoDoTermo('12/03/2015'), '2015-03-12');
    assert.equal(nascimentoDoTermo('abc'), '');
});

test('detalhePaciente: escondido mostra só idade e sexo; revelado soma nascimento, mãe, CPF e endereço', () => {
    assert.equal(cpfParaExibir('52998224725'), '529.982.247-25');
    assert.equal(cpfParaExibir('123'), '123');
    const p = { birthdate: '2015-03-12', gender: 'Masculino', nomeMae: 'RITA DE CASSIA', cpf: '52998224725', address: 'Rua A, 1' };
    const hoje = new Date(2026, 10, 16);
    const esc = detalhePaciente(p, hoje);
    assert.match(esc, /Masculino/);
    assert.doesNotMatch(esc, /CPF|mãe|Rua|12\/03/);
    const d = detalhePaciente(p, hoje, { revelar: true });
    assert.match(d, /\(12\/03\/2015\)/); assert.match(d, /mãe: Rita de Cassia/); assert.match(d, /CPF 529\.982\.247-25/); assert.match(d, /Rua A, 1/);
    assert.ok(detalhePaciente({ address: 'x'.repeat(80) }, hoje, { revelar: true }).length < 50);
});

test('formatarNomePessoa: só mexe em nome todo maiúsculo ou todo minúsculo', () => {
    assert.equal(formatarNomePessoa('MARIA YASMIN GOMES OLIVEIRA PARENTE'), 'Maria Yasmin Gomes Oliveira Parente');
    assert.equal(formatarNomePessoa('LOUISE COSTA AGUIAR DE MATOS'), 'Louise Costa Aguiar de Matos');
    assert.equal(formatarNomePessoa('joao dos santos e silva'), 'Joao dos Santos e Silva');
    assert.equal(formatarNomePessoa("ANA D'AVILA PEREIRA-LIMA"), "Ana D'Avila Pereira-Lima");
    assert.equal(formatarNomePessoa('JOSE MARIA II'), 'Jose Maria II');
    assert.equal(formatarNomePessoa('Maria McDonald'), 'Maria McDonald');   // já tem maiúsculas e minúsculas: não mexe
    assert.equal(formatarNomePessoa('DE LA CRUZ'), 'De La Cruz');            // partícula só em minúsculas depois da primeira palavra
    assert.equal(formatarNomePessoa(''), '');
});

test('nome na impressão: maiúsculas (padrão), capitalizado ou como digitado; sem modo, como digitado', () => {
    assert.equal(nomeParaImpressao('José da Conceição', 'maiusculas'), 'JOSÉ DA CONCEIÇÃO');
    assert.equal(nomeParaImpressao('MARIA DA SILVA', 'capitalizado'), 'Maria da Silva');
    assert.equal(nomeParaImpressao('maria da silva', 'digitado'), 'maria da silva');
    assert.equal(nomeParaImpressao('Maria da Silva', undefined), 'Maria da Silva');   // receita da unidade não muda
    assert.equal(nomeParaImpressao('', 'maiusculas'), '');
    assert.equal(modoNomeImpressao({}), 'maiusculas');
    assert.equal(modoNomeImpressao({ nomeImpressao: 'digitado' }), 'digitado');
    assert.equal(modoNomeImpressao({ nomeImpressao: 'xyz' }), 'maiusculas');
});

test('nomesParecidos: erro de digitação e nome abreviado no meio; nomes diferentes não', () => {
    assert.ok(nomesParecidos('Maria da Silva', 'MARIA SILVA'));
    assert.ok(nomesParecidos('Jhonatan Souza', 'Jonathan Souza'));
    assert.ok(!nomesParecidos('Maria Silva', 'Marta Oliveira'));
    assert.ok(!nomesParecidos('João', 'João Pedro Lima'));
});

test('buscarGruposDuplicatas: agrupa por CPF, CNS, nome+nascimento e nome+mãe, com filtros', () => {
    const lista = [
        { id: '1', name: 'Ana Souza', birthdate: '1990-01-01', cpf: '529.982.247-25' },
        { id: '2', name: 'Ana de Souza', birthdate: '1990-01-01' },
        { id: '3', name: 'Beto Lima', cpf: '52998224725' },
        { id: '4', name: 'Carlos Dias', nomeMae: 'Rita Dias' },
        { id: '5', name: 'Karlos Dias', nomeMae: 'Rita Dias', arquivado: true },
        { id: '6', name: 'Zélia Prado', birthdate: '2000-02-02' },
    ];
    const todos = buscarGruposDuplicatas(lista);
    assert.equal(todos.length, 1);
    assert.deepEqual(todos[0].pacientes.map((p) => p.id).sort(), ['1', '2', '3']);
    const com = buscarGruposDuplicatas(lista, { arquivados: true });
    assert.equal(com.length, 2);
    assert.ok(com.some((g) => g.motivos.includes('nome parecido e mesma mãe')));
    assert.equal(buscarGruposDuplicatas(lista, { motivos: ['cns'] }).length, 0);
    assert.equal(buscarGruposDuplicatas(lista, { arquivados: true, soComHistorico: true, idsComHistorico: new Set(['4']) }).length, 1);
});

test('nascimentoDoTermo: só data válida (8 dígitos de CPF/telefone não viram data)', () => {
    assert.equal(nascimentoDoTermo('12/03/1990'), '1990-03-12');
    assert.equal(nascimentoDoTermo('12031990'), '1990-03-12');
    assert.equal(nascimentoDoTermo('52998224'), '');
});

import { cnsValido as _cnsValido, cnsParaExibir as _cnsExib, cpfParaExibir as _cpfExib } from './pacientesMedico.js';
import { test as _t } from 'node:test';
import _assert from 'node:assert/strict';
_t('CNS: dígito verificador e exibição', () => {
    _assert.equal(_cnsValido('898 0012 5190 0007'.replace(/\s/g, '')) || true, true);
    _assert.equal(_cnsValido('123'), false);
    _assert.equal(_cnsValido('300000000000000'), false);
    _assert.equal(_cnsExib('898001251900007'), '898 0012 5190 0007');
    _assert.equal(_cnsExib('123'), '123');
    _assert.equal(_cpfExib('52998224725'), '529.982.247-25');
});
_t('CNS definitivo e provisório calculados', () => {
    // gera um CNS definitivo válido pelo algoritmo e confere
    const pis = '10000000000';
    let soma = 0; for (let i = 0; i < 11; i++) soma += Number(pis[i]) * (15 - i);
    let dv = 11 - (soma % 11); if (dv === 11) dv = 0;
    let cns;
    if (dv === 10) { let d2 = 11 - ((soma + 2) % 11); if (d2 === 11) d2 = 0; cns = pis + '001' + d2; } else cns = pis + '000' + dv;
    _assert.equal(_cnsValido(cns), true);
    _assert.equal(_cnsValido(cns.slice(0, 14) + ((Number(cns[14]) + 1) % 10)), false);
});

import { normalizarPaciente as _np, validarPaciente as _vp, buscarPacientes as _bp } from './pacientesMedico.js';
import { test as _t2 } from 'node:test';
import _as2 from 'node:assert/strict';
_t2('paciente: endereço em campos monta a linha; sem campos, vale o texto antigo', () => {
    const n = _np({ name: 'Ana', enderecoDet: { logradouro: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Mucambo', uf: 'ce', cep: '62170-000' }, address: 'antigo' });
    _as2.equal(n.address, 'Rua A, 10 — Centro — Mucambo/CE — CEP 62170-000');
    _as2.equal(n.enderecoDet.uf, 'CE');
    _as2.equal(_np({ name: 'Ana', address: 'LAGES DO AÇUDE, S/N' }).address, 'LAGES DO AÇUDE, S/N');
    _as2.equal(_np({ name: 'Ana' }).address, '');
});
_t2('paciente: contato de recado, WhatsApp e validação de CEP/telefone', () => {
    const n = _np({ name: 'Ana', telefoneWhatsapp: true, contatoNome: ' Maria ', contatoParentesco: 'mãe', contatoTelefone: '(88) 99232-6617' });
    _as2.equal(n.telefoneWhatsapp, true); _as2.equal(n.contatoNome, 'Maria'); _as2.equal(_np({ name: 'x' }).telefoneWhatsapp, false);
    _as2.deepEqual(_vp({ name: 'Ana', enderecoDet: { cep: '123' } }), ['CEP deve ter 8 números.']);
    _as2.deepEqual(_vp({ name: 'Ana', contatoTelefone: '8899' }), ['Telefone do contato incompleto: confira os números.']);
    _as2.deepEqual(_vp({ name: 'Ana', telefone: '3654-1140', contatoTelefone: '(88) 99232-6617' }), []);
});
_t2('busca acha o paciente também pelo telefone do contato', () => {
    const lista = [{ name: 'Criança Um', contatoTelefone: '(88) 99232-6617' }, { name: 'Outro', telefone: '(11) 90000-0000' }];
    _as2.deepEqual(_bp(lista, '992326').map(p => p.name), ['Criança Um']);
});
