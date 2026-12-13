// Referências INTERNAS dos exames: usadas só quando o resultado não traz a referência do laboratório.
// Cada linha: { exameId, unidade, sexo ('Masculino'|'Feminino'|'' = ambos), idadeMinAnos, idadeMaxAnos (idade em anos completos), min, max,
//   tipo: 'referencia', fonteId (ver data/referenciasFontes.js), trecho, status: 'a_conferir' | 'revisado' }.
// Só linhas 'revisado' (ou 'a_conferir' quando o médico liga o modo de teste) entram nos alertas. Nenhum valor é inventado:
// cada número vem de fonte aberta lida e fica documentado em docs/resultados-referencias-internas.md.
const PNS = 'rosenfeld-2019';
const L = (exameId, unidade, sexo, ini, fim, min, max, trecho, fonteId = PNS, tipo = 'referencia') => ({ exameId, unidade, sexo, idadeMinAnos: ini, idadeMaxAnos: fim, min, max, tipo, fonteId, trecho, status: 'a_conferir' });

export const REFERENCIAS_INTERNAS = [
    // hemácias
    L('hm', 'milhões/mm³', 'Masculino', 18, 59, 4.4, 5.8, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('hm', 'milhões/mm³', 'Masculino', 60, null, 4.0, 5.6, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('hm', 'milhões/mm³', 'Feminino', 18, 59, 3.9, 5.1, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('hm', 'milhões/mm³', 'Feminino', 60, null, 3.8, 5.1, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // hemoglobina
    L('hb', 'g/dL', 'Masculino', 18, 59, 13.1, 16.9, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('hb', 'g/dL', 'Masculino', 60, null, 12.3, 16.8, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('hb', 'g/dL', 'Feminino', 18, 59, 11.5, 14.8, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('hb', 'g/dL', 'Feminino', 60, null, 11.3, 15.1, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // hematócrito
    L('ht', '%', 'Masculino', 18, 59, 39.9, 52.1, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('ht', '%', 'Masculino', 60, null, 38.0, 51.4, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('ht', '%', 'Feminino', 18, 59, 35.4, 45.9, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('ht', '%', 'Feminino', 60, null, 35.1, 46.7, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // VCM
    L('vcm', 'fL', 'Masculino', 18, 59, 81.5, 100.2, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('vcm', 'fL', 'Masculino', 60, null, 83.6, 101.8, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('vcm', 'fL', 'Feminino', 18, 59, 81.0, 100.1, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('vcm', 'fL', 'Feminino', 60, null, 81.2, 100.7, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // HCM
    L('hcm', 'pg', 'Masculino', 18, 59, 26.9, 32.5, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('hcm', 'pg', 'Masculino', 60, null, 27.6, 33.1, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('hcm', 'pg', 'Feminino', 18, 59, 26.3, 32.3, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('hcm', 'pg', 'Feminino', 60, null, 26.3, 32.6, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // CHCM
    L('chcm', 'g/dL', 'Masculino', 18, 59, 30.6, 34.6, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('chcm', 'g/dL', 'Masculino', 60, null, 30.6, 34.5, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('chcm', 'g/dL', 'Feminino', 18, 59, 30.5, 34.3, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('chcm', 'g/dL', 'Feminino', 60, null, 30.5, 34.3, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // RDW
    L('rdw', '%', 'Masculino', 18, 59, 12.0, 15.2, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('rdw', '%', 'Masculino', 60, null, 12.1, 16.0, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('rdw', '%', 'Feminino', 18, 59, 11.9, 15.4, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('rdw', '%', 'Feminino', 60, null, 12.2, 15.7, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // leucócitos
    L('leuco', '/mm³', 'Masculino', 18, 59, 2844, 9403, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('leuco', '/mm³', 'Masculino', 60, null, 2818, 9675, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('leuco', '/mm³', 'Feminino', 18, 59, 2908, 10047, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('leuco', '/mm³', 'Feminino', 60, null, 2971, 9424, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // eosinófilos (absolutos)
    L('eos', '/mm³', 'Masculino', 18, 59, 0, 649, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('eos', '/mm³', 'Masculino', 60, null, 0, 718, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('eos', '/mm³', 'Feminino', 18, 59, 0, 546, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('eos', '/mm³', 'Feminino', 60, null, 0, 574, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // basófilos (absolutos)
    L('baso', '/mm³', 'Masculino', 18, 59, 0, 62, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('baso', '/mm³', 'Masculino', 60, null, 0, 60, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('baso', '/mm³', 'Feminino', 18, 59, 0, 73, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('baso', '/mm³', 'Feminino', 60, null, 0, 62, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // linfócitos (absolutos)
    L('linf', '/mm³', 'Masculino', 18, 59, 767, 3405, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('linf', '/mm³', 'Masculino', 60, null, 582, 3088, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('linf', '/mm³', 'Feminino', 18, 59, 825, 3419, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('linf', '/mm³', 'Feminino', 60, null, 716, 3362, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // monócitos (absolutos)
    L('mono', '/mm³', 'Masculino', 18, 59, 13, 807, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('mono', '/mm³', 'Masculino', 60, null, 2, 845, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('mono', '/mm³', 'Feminino', 18, 59, 19, 688, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('mono', '/mm³', 'Feminino', 60, null, 43, 707, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // plaquetas
    L('plaq', '/mm³', 'Masculino', 18, 59, 128418, 302183, 'PNS, homens 18-59 anos, limites inferior e superior'),
    L('plaq', '/mm³', 'Masculino', 60, null, 128926, 283915, 'PNS, homens 60 anos ou mais, limites inferior e superior'),
    L('plaq', '/mm³', 'Feminino', 18, 59, 137881, 344744, 'PNS, mulheres 18-59 anos, limites inferior e superior'),
    L('plaq', '/mm³', 'Feminino', 60, null, 126639, 331474, 'PNS, mulheres 60 anos ou mais, limites inferior e superior'),
    // creatinina (PNS, Jaffé)
    L('creatinina', 'mg/dL', 'Masculino', 18, 59, 0.7, 1.2, 'PNS, homens 18-59 anos, Tabela 2', 'szwarcwald-2019'),
    L('creatinina', 'mg/dL', 'Masculino', 60, null, 0.7, 1.3, 'PNS, homens 60 anos ou mais, Tabela 2', 'szwarcwald-2019'),
    L('creatinina', 'mg/dL', 'Feminino', 18, 59, 0.5, 1.0, 'PNS, mulheres 18-59 anos, Tabela 3', 'szwarcwald-2019'),
    L('creatinina', 'mg/dL', 'Feminino', 60, null, 0.5, 1.1, 'PNS, mulheres 60 anos ou mais, Tabela 3', 'szwarcwald-2019'),
    // relação albumina/creatinina urinária: limite de decisão (categoria A1 do KDIGO: abaixo de 30 mg/g)
    L('rac', 'mg/g', '', 18, null, null, 29.99, 'KDIGO 2024, Tabela 3, p. S137: A1 = ACR abaixo de 30 mg/g (A2 30-300; A3 acima de 300)', 'kdigo-2024', 'limite'),
];
