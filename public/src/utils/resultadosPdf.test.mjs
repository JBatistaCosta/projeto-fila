import test from 'node:test';
import assert from 'node:assert/strict';
import { linhasDaPagina, prepararTextoLaudo, nomeDoPaciente, mesmoPaciente, refDeTexto } from './resultadosPdf.js';
import { lerTextoResultados } from './resultadosTexto.js';

const it = (str, x, y) => ({ str, transform: [1, 0, 0, 1, x, y] });

test('células da mesma linha ficam juntas e em ordem', () => {
    const l = linhasDaPagina([it('13,5', 200, 700), it('Hemoglobina', 20, 700.5), it('g/dL', 260, 700), it('Hematócrito', 20, 680), it('40', 200, 680), it('%', 260, 680)]);
    assert.deepEqual(l.map((x) => x.replace(/\s{2,}/g, ' ')), ['Hemoglobina 13,5 g/dL', 'Hematócrito 40 %']);
});

test('laudo típico: data da coleta, referência fora, cabeçalho fora', () => {
    const pdf = ['Laboratório Exemplo', 'Paciente: Fulana de Tal', 'CRM 12345', 'Data da coleta: 05/12/2026', 'HEMOGRAMA',
        'Hemoglobina 13,5 g/dL 12,0 a 16,0', 'Hematócrito 40 % Valores de referência: 36 - 46', 'Leucócitos 9.670 /mm³ 4.000 a 11.000',
        'Colesterol total 210 mg/dL < 190', 'PCR 29,5 mg/L até 5,0', 'Método: Imunoturbidimetria', 'Anti-HIV 1/2 Não reagente', 'Página 1 de 2'].join('\n');
    const { texto, data } = prepararTextoLaudo(pdf);
    assert.equal(data, '05/12/2026');
    assert.ok(texto.startsWith('(05/12/2026): '));
    assert.ok(!/Fulana|CRM|Página|Método/.test(texto) && !/12,0 a 16,0|< 190|até 5,0|36 - 46/.test(texto.replace(/‹ref=[^›]*›/g, '')), texto);
    assert.ok(texto.includes('‹ref= 12,0 a 16,0›') && texto.includes('‹ref= < 190›') && texto.includes('‹ref= < 5,0›'), texto);
    const r = lerTextoResultados(texto, { hoje: '2026-12-13' });
    assert.equal(r.coletas.length, 1);
    assert.equal(r.coletas[0].data, '2026-12-05');
    const por = Object.fromEntries(r.coletas[0].itens.map((i) => [i.exameId || i.nome, i.valorTxt || i.valor]));
    assert.ok(Object.keys(por).length >= 4, JSON.stringify(por));
});

test('sem data da coleta: texto sem prefixo e data vazia', () => {
    const { texto, data } = prepararTextoLaudo('Hemoglobina 13,5 g/dL');
    assert.equal(data, '');
    assert.equal(texto, 'Hemoglobina 13,5 g/dL');
});

const lerItens = (texto) => lerTextoResultados(texto, { hoje: '2026-12-13' }).coletas.flatMap((c) => c.itens.map((i) => `${i.exameId || i.nome}=${i.valorTxt ?? i.valor}`));

// Laudos fictícios (nomes e valores inventados) com a mesma forma dos 4 layouts reais vistos.
test('layout em blocos "TÍTULO / Data Coleta / RESULTADO", referência e histórico ignorados', () => {
    const pdf = ['Paciente: MARIA TESTE DA SILVA   Atendimento: 01-000001', 'CRF: 00000', 'SÓDIO -[NA]', 'Data Coleta: 30/05/2025', 'Material: Sangue   Método: Eletrodo Seletivo',
        'RESULTADO: 130,2 mEq/L', 'VALOR DE REFERÊNCIA: De 135 a 145 mEq/L', 'MAGNÉSIO', 'Data Coleta: 30/05/2025', 'RESULTADO: 1,10 mg/dL', 'VALOR DE REFERÊNCIA: DE 1,6 A 2,6 mg/dL'].join('\n');
    const r = prepararTextoLaudo(pdf);
    assert.equal(r.modo, 'blocos');
    assert.equal(nomeDoPaciente(pdf), 'MARIA TESTE DA SILVA');
    assert.ok(r.texto.startsWith('(30/05/2025): '));
    assert.ok(!/CRF|Método/.test(r.texto), r.texto);
    assert.ok(/SÓDIO|Sódio|NA/i.test(r.texto) && r.texto.includes('‹ref= 135 a 145›') && r.texto.includes('‹ref= 1,6 a 2,6›'), r.texto);
    const it = lerTextoResultados(r.texto, { hoje: '2026-12-13' }).coletas[0].itens;
    assert.equal(it.length, 2, r.texto);
    assert.deepEqual([it[0].refMin, it[0].refMax, it[0].refTexto], [135, 145, '135 a 145']);
});

test('layout com título depois da data, histórico e carimbo ignorados, sigla entre parênteses', () => {
    const pdf = ['Data Coleta: 08/10/2026 às 14:17:49', 'DOSAGEM DE TRANSAMINASE OXALÁCETICA (TGO/AST)', 'Resultado: 142 U/L', 'Valores de Referência:', 'Homem.: Inferior a 59 U/L',
        'Liberado: FULANO TESTE - CRBM-2: 1 em 08/10/2026', 'Resultados anteriores: 20/08/2026 - TGO = 49 | 11/08/2026 - TGO = 218 |', 'ff#Assinatura#',
        'Data Coleta: 08/10/2026 às 14:20:09', 'DOSAGEM DE LIPASE', 'Resultado: 7845 U/L'].join('\n');
    const r = prepararTextoLaudo(pdf);
    assert.ok(/TGO 142 U\/L/.test(r.texto) && /LIPASE 7845 U\/L|Lipase 7845/i.test(r.texto), r.texto);
    assert.ok(!/49|218|Assinatura|Inferior/.test(r.texto), r.texto);
});

test('tabela com rótulos pontilhados e leucograma', () => {
    const pdf = ['Data Coleta: 30/05/2025', 'Hemácias...:   4,07   milhões/mm³   4,70 a 6,00 milhões/mm3', 'Hemoblobina: 11,6   g/dL   13,5 a 18,0 g/dL', 'Leucócitos - Global:   6.200   céls./mm³   4.000 a 10.500',
        'Linfócitos Tipicos.:   6,0 %   372 /mm³   20,0 a 45,0 %', 'PLAQUETAS........:   157.000 /mm³   150.000 a 450.000 /mm3', 'Observação.: Anisocitose'].join('\n');
    const r = prepararTextoLaudo(pdf);
    assert.ok(/Hemoglobina 11,6 g\/dL/.test(r.texto) && /Leucócitos Global 6\.200/.test(r.texto) && /Linfócitos 6,0 %/.test(r.texto) && /PLAQUETAS 157\.000/.test(r.texto), r.texto);
    assert.ok(!/Anisocitose/.test(r.texto) && r.texto.includes('‹ref= 4,70 a 6,00›') && r.texto.includes('‹ref= 20,0 a 45,0›') && r.texto.includes('‹ref= 4.000 a 10.500›') && r.texto.includes('‹ref= 150.000 a 450.000›'), r.texto);
});

test('tabela por colunas com nome quebrado em várias linhas (usa a sigla) e data na linha de baixo', () => {
    const pdf = ['Fulano de Tal Teste   FAP: 970000000000', 'DN: 01/01/1960 | 65 anos', 'DATA COLETA:   DATA DE REGISTRO:   DATA EMISSÃO:', '23/05/2025 08:16   23/05/2025 09:08 BRT   24/05/2025 21:41 BRT',
        'RESULTADO   INTERVALO DE REFERÊNCIA', 'Fósforo   2,1 mg/dL   2,4 a 5,1 mg/dL', '(Material:Soro - Amostra 1/2)', 'Hormônio   0,60 μUI/mL   0,40 a 5,80 μUI/mL', 'Tireoestimulante Ultra', 'Sensível TSH', '(Material:Soro)'].join('\n');
    const r = prepararTextoLaudo(pdf);
    assert.ok(r.texto.startsWith('(23/05/2025): '), r.texto);
    assert.ok(/Fósforo 2,1 mg\/dL/.test(r.texto) && /TSH 0,60 microUI\/mL/.test(r.texto), r.texto);
    assert.ok(!/970000/.test(r.texto) && r.texto.includes('‹ref= 2,4 a 5,1›') && r.texto.includes('‹ref= 0,40 a 5,80›'), r.texto);
    assert.equal(nomeDoPaciente(pdf), 'Fulano de Tal Teste');
});

test('nome do PDF x paciente escolhido', () => {
    assert.equal(mesmoPaciente('MARIA TESTE DA SILVA', 'Maria Teste'), true);
    assert.equal(mesmoPaciente('José de Melo Rodrigues', 'Ana Souza'), false);
    assert.equal(mesmoPaciente('', 'Ana Souza'), null);
});

test('referência do laboratório: limites "< x" e "> x" e texto livre', () => {
    const r = lerTextoResultados('(10/12/2026): PCR 29,5 mg/L ‹ref= < 5,0›\nVitamina D 18 ng/mL ‹ref= > 30›', { hoje: '2026-12-13' }).coletas[0].itens;
    assert.deepEqual([r[0].refMax, r[0].refMin ?? null, r[0].refTexto], [5, null, '< 5,0']);
    assert.deepEqual([r[1].refMin, r[1].refMax ?? null], [30, null]);
});
test('refDeTexto: aceita intervalo e limite com a unidade certa, recusa unidade diferente e data', () => {
    assert.equal(refDeTexto('13,5 a 18,0 g/dL', 'g/dL'), '13,5 a 18,0');
    assert.equal(refDeTexto('De 135 a 145 mEq/L', 'mEq/L'), '135 a 145');
    assert.equal(refDeTexto('Inferior a 6,0 mg/L - NÃO REAGENTE', 'mg/L'), '< 6,0');
    assert.equal(refDeTexto('Até 1.000 céls/mm3', '%'), '');
    assert.equal(refDeTexto('20/08/2026 - 11/08/2026', ''), '');
});

test('referência por sexo: vale a linha do sexo do paciente; sem sexo, fica sem referência', () => {
    const pdf = ['Data Coleta: 08/10/2026', 'DOSAGEM DE TRANSAMINASE OXALÁCETICA (TGO/AST)', 'Resultado: 142 U/L', 'Valores de Referência:', 'Homem.: Inferior a 59 U/L', 'Mulher: Inferior a 36 U/L', 'Método: Química Seca'].join('\n');
    assert.ok(prepararTextoLaudo(pdf, { sexo: 'Feminino' }).texto.includes('‹ref= < 36›'));
    assert.ok(prepararTextoLaudo(pdf, { sexo: 'Masculino' }).texto.includes('‹ref= < 59›'));
    assert.ok(!prepararTextoLaudo(pdf).texto.includes('‹ref='));
    assert.ok(!prepararTextoLaudo(pdf, { sexo: 'Indeterminado' }).texto.includes('‹ref='));
});

test('nome do paciente: layout "Nome / Data de Nascimento" com nome em maiúsculas ou misto', () => {
    assert.equal(nomeDoPaciente('Central Atendimento: (85) 3000-0000\nNome   Data de Nascimento\nMARIA DA SILVA   01/01/1980 (40 anos)\nSolicitante'), 'MARIA DA SILVA');
    assert.equal(nomeDoPaciente('Nome   Data de Nascimento\nMaria da Silva   01/01/1980 (40 anos)'), 'Maria da Silva');
});

test('laboratório: lido do texto, ou sugerido pelo site/e-mail, ou vazio', async () => {
    const { laboratorioDoLaudo } = await import('./resultadosPdf.js');
    assert.deepEqual(laboratorioDoLaudo('Laboratório Exemplo Saúde\nRua A, 10\nPaciente: Fulano'), { nome: 'Laboratório Exemplo Saúde', origem: 'texto' });
    assert.equal(laboratorioDoLaudo('Laboratório registrado no CRM/SP sob o número 123').nome, '');
    assert.deepEqual(laboratorioDoLaudo('Fone: (85) 3000-0000   www.centroexemplo.com.br'), { nome: 'Centroexemplo', origem: 'site' });
    assert.deepEqual(laboratorioDoLaudo('E-mail: labexemplo12@outlook.com'), { nome: 'Labexemplo', origem: 'email' });
    assert.deepEqual(laboratorioDoLaudo('nada aqui'), { nome: '', origem: '' });
});
