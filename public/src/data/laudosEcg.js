// Modelo pronto de ELETROCARDIOGRAMA de repouso (categoria ECG da aba "Laudos de exames").
// Fonte lida: Diretriz da Sociedade Brasileira de Cardiologia sobre a Análise e Emissão de Laudos Eletrocardiográficos, 2022 (Arq Bras Cardiol 2022;119(4):638-680,
// doi 10.36660/abc.20220623, texto em PMC9563889): laudo DESCRITIVO em cinco itens, nesta ordem (ritmo e frequência; onda P e intervalo PR; eixos; QRS; repolarização ventricular)
// mais o laudo conclusivo (a impressão do médico); medidas automáticas do aparelho devem ser conferidas pelo médico antes da emissão; terminologia dos ritmos, bloqueios e alterações de ST-T.
// SÓ terminologia: nenhum critério com pontos ou corte (Sokolow-Lyon, Cornell, Romhilt-Estes, Peguero-Lo Presti, SEATTLE), nenhum valor de referência, nenhum diagnóstico sugerido e nenhuma conduta.
// Tudo "a conferir"; só o João marca "revisado". Sem Firebase (importado por laudosUs.js).

const opc = (id, rotulo, achado, impressao, grupo) => ({ id, rotulo, achado, impressao: impressao ?? achado, ...(grupo ? { grupo } : {}) });
const m = (id, rotulo, unid, dec = false) => ({ id, rotulo, unid, ...(dec ? { dec: true } : {}) });

export const MODELOS_ECG = [{
    id: 'ecg-repouso', titulo: 'Eletrocardiograma de repouso', modalidade: 'ecg', grupo: 'eletrocardiograma', status: 'a_conferir', tracado: true,
    orgaos: [
        {
            id: 'ritmo', nome: 'Ritmo e frequência cardíaca', normal: 'Ritmo sinusal.',
            medidas: [m('fc', 'Frequência cardíaca', 'bpm')],
            ajuda: 'Passo 1 de 6 (ritmo e frequência). Confira as medidas automáticas do aparelho antes de emitir o laudo.',
            opcoes: [
                opc('arritmia_sinusal', 'Arritmia sinusal', 'Ritmo sinusal com arritmia sinusal.', 'Arritmia sinusal.'),
                opc('bradicardia_sinusal', 'Bradicardia sinusal', 'Ritmo sinusal com bradicardia sinusal.', 'Bradicardia sinusal.'),
                opc('taquicardia_sinusal', 'Taquicardia sinusal', 'Ritmo sinusal com taquicardia sinusal.', 'Taquicardia sinusal.'),
                opc('fibrilacao_atrial', 'Fibrilação atrial', 'Ritmo de fibrilação atrial.', 'Fibrilação atrial.', 'ritmo'),
                opc('flutter_atrial', 'Flutter atrial', 'Ritmo de flutter atrial (descrever tipo e condução atrioventricular nos comentários).', 'Flutter atrial (ver descrição).', 'ritmo'),
                opc('ritmo_juncional', 'Ritmo juncional', 'Ritmo juncional.', 'Ritmo juncional.', 'ritmo'),
                opc('ritmo_atrial_ectopico', 'Ritmo atrial ectópico', 'Ritmo atrial ectópico.', 'Ritmo atrial ectópico.', 'ritmo'),
                opc('ritmo_atrial_multifocal', 'Ritmo atrial multifocal', 'Ritmo atrial multifocal.', 'Ritmo atrial multifocal.', 'ritmo'),
                opc('taquicardia_atrial', 'Taquicardia atrial', 'Taquicardia atrial (descrever condução atrioventricular nos comentários).', 'Taquicardia atrial (ver descrição).', 'ritmo'),
                opc('taquicardia_reentrada', 'Taquicardia supraventricular por reentrada', 'Taquicardia regular de QRS estreito, compatível com reentrada (descrever tipo e características nos comentários).', 'Taquicardia por reentrada (ver descrição).', 'ritmo'),
                opc('parada_sinusal', 'Parada sinusal/disfunção do nó sinusal', 'Parada sinusal ou disfunção do nó sinusal (descrever pausas nos comentários).', 'Disfunção do nó sinusal (ver descrição).'),
                opc('esv', 'Extrassístoles ventriculares', 'Extrassístoles ventriculares (descrever se isoladas, pareadas, em salva ou bigeminadas, e a morfologia, nos comentários).', 'Extrassístoles ventriculares (ver descrição).'),
                opc('esa', 'Extrassístoles atriais', 'Extrassístoles atriais (descrever se há bloqueio ou aberrância de condução nos comentários).', 'Extrassístoles atriais (ver descrição).'),
                opc('tv', 'Taquicardia ventricular', 'Taquicardia ventricular (descrever se monomórfica ou polimórfica, sustentada ou não, nos comentários).', 'Taquicardia ventricular (ver descrição).', 'ritmo'),
                opc('bloqueio_sinoatrial', 'Bloqueio sinoatrial', 'Bloqueio sinoatrial (descrever tipo e pausas nos comentários).', 'Bloqueio sinoatrial (ver descrição).'),
                opc('ritmo_idioventricular', 'Ritmo idioventricular', 'Ritmo idioventricular (descrever frequência nos comentários).', 'Ritmo idioventricular (ver descrição).'),
                opc('escape_ventricular', 'Escape ventricular/ritmo idioventricular', 'Batimentos ou ritmo de escape ventricular, ou ritmo idioventricular acelerado (descrever nos comentários).', 'Ritmo de escape ou idioventricular (ver descrição).'),
            ],
        },
        {
            id: 'onda_p_pr', nome: 'Onda P e intervalo PR', normal: 'Onda P e intervalo PR sem alterações descritas.',
            medidas: [m('p_dur', 'Duração da onda P', 'ms'), m('pr', 'Intervalo PR', 'ms')],
            ajuda: 'Passo 2 de 6 (onda P e condução atrioventricular).',
            opcoes: [
                opc('sobrecarga_ae', 'Sobrecarga atrial esquerda', 'Sobrecarga atrial esquerda.', 'Sobrecarga atrial esquerda.'),
                opc('sobrecarga_ad', 'Sobrecarga atrial direita', 'Sobrecarga atrial direita.', 'Sobrecarga atrial direita.'),
                opc('sobrecarga_biatrial', 'Sobrecarga biatrial', 'Sobrecarga biatrial.', 'Sobrecarga biatrial.'),
                opc('bloqueio_interatrial', 'Bloqueio interatrial', 'Bloqueio interatrial (descrever se parcial ou avançado nos comentários).', 'Bloqueio interatrial (ver descrição).'),
                opc('bav_1', 'Bloqueio atrioventricular de 1º grau', 'Bloqueio atrioventricular de 1º grau.', 'Bloqueio atrioventricular de 1º grau.', 'bav'),
                opc('bav_2_mobitz1', 'Bloqueio atrioventricular de 2º grau, Mobitz I', 'Bloqueio atrioventricular de 2º grau tipo I (Mobitz I, Wenckebach).', 'Bloqueio atrioventricular de 2º grau, Mobitz I.', 'bav'),
                opc('bav_2_mobitz2', 'Bloqueio atrioventricular de 2º grau, Mobitz II', 'Bloqueio atrioventricular de 2º grau tipo II (Mobitz II).', 'Bloqueio atrioventricular de 2º grau, Mobitz II.', 'bav'),
                opc('bav_2_1', 'Bloqueio atrioventricular 2:1', 'Bloqueio atrioventricular 2:1.', 'Bloqueio atrioventricular 2:1.', 'bav'),
                opc('bav_avancado', 'Bloqueio atrioventricular avançado', 'Bloqueio atrioventricular avançado ou de alto grau.', 'Bloqueio atrioventricular avançado.', 'bav'),
                opc('bav_3', 'Bloqueio atrioventricular de 3º grau (total)', 'Bloqueio atrioventricular de 3º grau, com dissociação atrioventricular.', 'Bloqueio atrioventricular total.', 'bav'),
                opc('pre_excitacao', 'Pré-excitação ventricular', 'Pré-excitação ventricular, com intervalo PR curto e onda delta.', 'Pré-excitação ventricular.'),
            ],
        },
        {
            id: 'eixo', nome: 'Eixos elétricos', normal: 'Eixos elétricos de P, QRS e T sem desvios descritos.',
            medidas: [m('eixo_p', 'Eixo da onda P', '°'), m('eixo_qrs', 'Eixo do QRS', '°'), m('eixo_t', 'Eixo da onda T', '°')],
            ajuda: 'Passo 3 de 6 (eixos elétricos).',
            opcoes: [opc('desvio_eixo', 'Desvio do eixo (descrever)', 'Desvio do eixo elétrico (descrever eixo e direção nos comentários).', 'Desvio do eixo elétrico (ver descrição).')],
        },
        {
            id: 'qrs', nome: 'Complexo QRS', normal: 'Complexo QRS sem alterações descritas.',
            medidas: [m('qrs_dur', 'Duração do QRS', 'ms')],
            ajuda: 'Passo 4 de 6 (complexo QRS).',
            opcoes: [
                opc('bre', 'Bloqueio de ramo esquerdo', 'Bloqueio de ramo esquerdo.', 'Bloqueio de ramo esquerdo.', 'ramo'),
                opc('brd', 'Bloqueio de ramo direito', 'Bloqueio de ramo direito.', 'Bloqueio de ramo direito.', 'ramo'),
                opc('atraso_final', 'Atraso final de condução à direita', 'Atraso final de condução à direita.', 'Atraso final de condução à direita.', 'ramo'),
                opc('bre_incompleto', 'Bloqueio de ramo esquerdo incompleto', 'Bloqueio incompleto do ramo esquerdo.', 'Bloqueio incompleto do ramo esquerdo.', 'ramo'),
                opc('brd_incompleto', 'Bloqueio de ramo direito incompleto', 'Bloqueio incompleto do ramo direito.', 'Bloqueio incompleto do ramo direito.', 'ramo'),
                opc('bdas', 'Bloqueio divisional anterossuperior esquerdo', 'Bloqueio divisional anterossuperior esquerdo.', 'Bloqueio divisional anterossuperior esquerdo.'),
                opc('bdam', 'Bloqueio divisional ântero-medial esquerdo', 'Bloqueio divisional ântero-medial esquerdo.', 'Bloqueio divisional ântero-medial esquerdo.'),
                opc('bdpi', 'Bloqueio divisional posteroinferior esquerdo', 'Bloqueio divisional posteroinferior esquerdo.', 'Bloqueio divisional posteroinferior esquerdo.'),
                opc('fqrs', 'Fragmentação do QRS', 'Fragmentação do QRS (descrever derivações nos comentários).', 'Fragmentação do QRS (ver descrição).'),
                opc('zona_inativa', 'Área eletricamente inativa', 'Área eletricamente inativa (descrever parede e derivações nos comentários).', 'Área eletricamente inativa (ver descrição).'),
                opc('q_patologica', 'Onda Q patológica', 'Onda Q patológica (descrever derivações nos comentários).', 'Onda Q patológica (ver descrição).'),
                opc('progressao_r', 'Progressão lenta da onda R', 'Progressão lenta da onda R nas derivações precordiais.', 'Progressão lenta da onda R.'),
                opc('sobrecarga_ve', 'Sobrecarga ventricular esquerda', 'Sobrecarga ventricular esquerda (descrever os achados que sustentam nos comentários).', 'Sobrecarga ventricular esquerda.'),
                opc('sobrecarga_vd', 'Sobrecarga ventricular direita', 'Sobrecarga ventricular direita (descrever os achados que sustentam nos comentários).', 'Sobrecarga ventricular direita.'),
                opc('baixa_voltagem', 'Baixa voltagem do QRS', 'Baixa voltagem do complexo QRS (descrever se nas derivações periféricas, precordiais ou em ambas).', 'Baixa voltagem do QRS (ver descrição).'),
            ],
        },
        {
            id: 'repolarizacao', nome: 'Repolarização ventricular', normal: 'Segmento ST, onda T e intervalo QT sem alterações descritas.',
            medidas: [m('qt', 'Intervalo QT', 'ms'), m('qtc', 'Intervalo QT corrigido', 'ms')],
            ajuda: 'Passo 5 de 6 (segmento ST, onda T, QT). Descreva as derivações nos comentários. Na suspeita de síndrome coronariana sem supra, a Diretriz SBC 2021 cita derivações adicionais (V3R-V4R e V7-V9) se o ECG de 12 derivações não for diagnóstico e repetir o ECG entre 15 e 30 min, principalmente se o paciente seguir sintomático; a decisão é do médico.',
            opcoes: [
                opc('isquemia_subendo', 'Alteração de T compatível com isquemia subendocárdica', 'Alteração da onda T compatível com isquemia subendocárdica (descrever derivações nos comentários).', 'Alteração de repolarização, isquemia subendocárdica (ver descrição).'),
                opc('isquemia_subepi', 'Alteração de T compatível com isquemia subepicárdica', 'Alteração da onda T compatível com isquemia subepicárdica (descrever derivações nos comentários).', 'Alteração de repolarização, isquemia subepicárdica (ver descrição).'),
                opc('lesao_subendo', 'Infradesnivelamento de ST (lesão subendocárdica)', 'Infradesnivelamento do segmento ST compatível com lesão subendocárdica (descrever derivações e magnitude nos comentários).', 'Infradesnivelamento do segmento ST (ver descrição).'),
                opc('lesao_subepi', 'Supradesnivelamento de ST (lesão subepicárdica)', 'Supradesnivelamento do segmento ST compatível com lesão subepicárdica (descrever derivações e magnitude nos comentários).', 'Supradesnivelamento do segmento ST (ver descrição).'),
                opc('t_negativa', 'Onda T negativa', 'Onda T negativa (descrever derivações nos comentários).', 'Onda T negativa (ver descrição).'),
                opc('st_difuso', 'Supradesnivelamento difuso de ST', 'Supradesnivelamento difuso do segmento ST (descrever derivações nos comentários).', 'Supradesnivelamento difuso do segmento ST (ver descrição).'),
                opc('repolarizacao_precoce', 'Padrão de repolarização precoce', 'Padrão de repolarização precoce (descrever derivações nos comentários).', 'Padrão de repolarização precoce (ver descrição).'),
                opc('strain', 'Padrão "strain" (ST infradesnivelado e T assimétrica)', 'Alteração da repolarização com infradesnivelamento do ST e onda T assimétrica (padrão "strain"; descrever derivações nos comentários).', 'Alteração de repolarização, padrão "strain" (ver descrição).'),
                opc('t_colher', 'Onda T em colher', 'Onda T em colher, com segmento ST em concavidade (descrever derivações nos comentários).', 'Alteração de repolarização, onda T em colher (ver descrição).'),
                opc('alternancia_t', 'Alternância da onda T', 'Alternância da onda T (descrever derivações nos comentários).', 'Alternância da onda T (ver descrição).'),
                opc('brugada', 'Padrão de Brugada', 'Padrão eletrocardiográfico de Brugada (descrever o tipo e as derivações nos comentários).', 'Padrão de Brugada (ver descrição).'),
                opc('qt_longo', 'Intervalo QT corrigido prolongado', 'Intervalo QT corrigido prolongado (descrever valor e método de correção nos comentários).', 'Intervalo QT corrigido prolongado (ver descrição).', 'qt'),
                opc('qt_curto', 'Intervalo QT corrigido curto', 'Intervalo QT corrigido curto (descrever valor e método de correção nos comentários).', 'Intervalo QT corrigido curto (ver descrição).', 'qt'),
                opc('onda_u', 'Onda U proeminente', 'Onda U proeminente (descrever derivações nos comentários).', 'Onda U proeminente (ver descrição).'),
            ],
        },
        {
            id: 'dispositivo', nome: 'Estimulação por dispositivo cardíaco', normal: 'Sem estimulação por dispositivo cardíaco implantável.',
            ajuda: 'Passo 6 de 6 (dispositivo implantável, se houver).',
            opcoes: [
                opc('estimulado', 'Ritmo de marca-passo com captura', 'Ritmo estimulado por dispositivo cardíaco implantável, com captura (descrever câmara e modo de estimulação nos comentários).', 'Ritmo de marca-passo (ver descrição).'),
                opc('perda_captura', 'Perda de captura', 'Espículas sem captura (perda de captura; descrever nos comentários).', 'Perda de captura do dispositivo (ver descrição).'),
                opc('sensibilidade', 'Falha de sensibilidade', 'Falha de sensibilidade do dispositivo, por excesso ou por deficiência (descrever nos comentários).', 'Falha de sensibilidade do dispositivo (ver descrição).'),
                opc('fusao', 'Batimentos de fusão/pseudofusão', 'Batimentos de fusão ou de pseudofusão (descrever nos comentários).', 'Batimentos de fusão ou pseudofusão.'),
            ],
        },
    ],
}];
