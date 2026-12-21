// Modelo pronto de ECOCARDIOGRAMA transtorácico (categoria Eco da aba "Laudos de exames").
// Estrutura do exame (câmaras, valvas, função, pericárdio, strain) com frases ESCRITAS POR NÓS; nenhum texto de terceiros.
// Números com fonte lida (texto original em XML): critérios de gravidade de estenose aórtica, insuficiência mitral primária e insuficiência aórtica da
// Diretriz Brasileira de Valvopatias 2026 (consulta em `utils/ecoValvas.js`, cada parâmetro sozinho) e "valor de normalidade do SLG ≈ 20%" do
// Posicionamento DIC/SBC sobre Strain Miocárdico 2023. Nenhum outro valor de referência (diâmetros, massa, volumes, FEVE) entra: sem fonte lida.
// Sem conduta. Tudo "a conferir"; só o João marca "revisado". Sem Firebase (importado por laudosUs.js).

const opc = (id, rotulo, achado, impressao, grupo) => ({ id, rotulo, achado, impressao: impressao ?? achado, ...(grupo ? { grupo } : {}) });
const m = (id, rotulo, unid, dec = true) => ({ id, rotulo, unid, ...(dec ? { dec: true } : {}) });
const valva = (id, nome, normal, medidas, calculos, opcoes, ajuda) => ({ id, nome, normal, ...(ajuda ? { ajuda } : {}), ...(medidas?.length ? { medidas } : {}), ...(calculos?.length ? { calculos } : {}), opcoes });

export const MODELOS_ECO = [{
    id: 'eco-transtoracico', titulo: 'Ecocardiograma transtorácico com Doppler', modalidade: 'eco', grupo: 'ecocardiograma', status: 'a_conferir',
    orgaos: [
        {
            id: 've', nome: 'Ventrículo esquerdo', normal: 'Ventrículo esquerdo com dimensões, espessuras parietais e função sistólica global sem alterações descritas.',
            ajuda: 'Digite as medidas do aparelho; a interpretação (normal ou alterada) é do médico. Nenhum valor de referência é aplicado aqui.',
            medidas: [m('ddve', 'Diâmetro diastólico do VE', 'mm'), m('dsve', 'Diâmetro sistólico do VE', 'mm'), m('septo', 'Espessura do septo', 'mm'), m('parede', 'Espessura da parede posterior', 'mm'), m('feve', 'Fração de ejeção (Simpson)', '%'), m('wmsi_soma', 'Soma dos escores de motilidade segmentar', ''), m('wmsi_n', 'Número de segmentos avaliados (16 ou 17)', '')],
            calculos: [{ id: 'wmsi', rotulo: 'Índice de motilidade segmentar (WMSI)', tipo: 'wmsi', de: ['wmsi_soma', 'wmsi_n'] }],
            opcoes: [
                opc('disf_sistolica', 'Disfunção sistólica global', 'Disfunção sistólica global do ventrículo esquerdo (descrever grau e fração de ejeção nos comentários).', 'Disfunção sistólica do ventrículo esquerdo (ver descrição).'),
                opc('alt_segmentar', 'Alteração da contratilidade segmentar', 'Alteração da contratilidade segmentar do ventrículo esquerdo (descrever os segmentos acometidos nos comentários).', 'Alteração da contratilidade segmentar (ver descrição).'),
                opc('hipertrofia', 'Hipertrofia', 'Aumento das espessuras parietais do ventrículo esquerdo (descrever padrão e medidas nos comentários).', 'Hipertrofia ventricular esquerda (ver descrição).'),
                opc('dilatacao', 'Dilatação', 'Aumento das dimensões da cavidade do ventrículo esquerdo (descrever medidas nos comentários).', 'Dilatação do ventrículo esquerdo (ver descrição).'),
                opc('trombo', 'Massa ou trombo', 'Imagem compatível com massa ou trombo no ventrículo esquerdo (descrever local e medidas nos comentários).', 'Imagem em ventrículo esquerdo (ver descrição).'),
            ],
        },
        {
            id: 'diastolica', nome: 'Função diastólica e átrio esquerdo', normal: 'Função diastólica do ventrículo esquerdo e átrio esquerdo sem alterações descritas.',
            medidas: [m('ae', 'Diâmetro do átrio esquerdo', 'mm'), m('vol_ae', 'Volume indexado do átrio esquerdo', 'mL/m²'), m('onda_e', 'Velocidade da onda E mitral', 'cm/s'), m('onda_a', 'Velocidade da onda A mitral', 'cm/s'), m('e_septal', "Velocidade e' septal", 'cm/s'), m('e_lateral', "Velocidade e' lateral", 'cm/s')],
            calculos: [{ id: 'relacao_ea', rotulo: 'Relação E/A', tipo: 'razao', de: ['onda_e', 'onda_a'] }],
            opcoes: [
                opc('disf_diastolica', 'Disfunção diastólica', 'Disfunção diastólica do ventrículo esquerdo (descrever o grau e os parâmetros usados nos comentários).', 'Disfunção diastólica (ver descrição).'),
                opc('ae_aumentado', 'Átrio esquerdo aumentado', 'Aumento do átrio esquerdo (descrever medidas nos comentários).', 'Aumento do átrio esquerdo.'),
            ],
        },
        {
            id: 'vd', nome: 'Câmaras direitas e hipertensão pulmonar', normal: 'Ventrículo direito e átrio direito sem alterações descritas, sem sinais indiretos de hipertensão pulmonar.',
            medidas: [m('tapse', 'TAPSE', 'mm'), m('psap', 'Pressão sistólica da artéria pulmonar estimada', 'mmHg')],
            opcoes: [
                opc('disf_vd', 'Disfunção do ventrículo direito', 'Disfunção sistólica do ventrículo direito (descrever parâmetros nos comentários).', 'Disfunção do ventrículo direito (ver descrição).'),
                opc('dilat_vd', 'Dilatação do VD ou do AD', 'Aumento de câmaras direitas (descrever câmara e medidas nos comentários).', 'Aumento de câmaras direitas (ver descrição).'),
                opc('hp', 'Sinais de hipertensão pulmonar', 'Sinais ecocardiográficos de hipertensão pulmonar (descrever a estimativa de pressão e os sinais indiretos nos comentários).', 'Sinais de hipertensão pulmonar (ver descrição).'),
            ],
        },
        valva('aortica', 'Valva aórtica e aorta', 'Valva aórtica com folhetos de abertura e coaptação sem alterações descritas, sem estenose ou regurgitação. Raiz da aorta sem alterações descritas.',
            [m('ao_vmax', 'Velocidade máxima do jato aórtico', 'm/s'), m('ao_grad', 'Gradiente médio transvalvar', 'mmHg'), m('ao_ava', 'Área valvar aórtica', 'cm²'), m('ao_avai', 'Área valvar aórtica indexada', 'cm²/m²'), m('ao_razao', 'Razão de velocidades (via de saída ÷ valva)', ''),
                m('ia_vc', 'Insuficiência: vena contracta', 'cm'), m('ia_fr', 'Insuficiência: fração regurgitante', '%'), m('ia_vr', 'Insuficiência: volume regurgitante', 'mL/batimento'), m('ia_eroa', 'Insuficiência: EROA', 'cm²'), m('raiz', 'Diâmetro da raiz da aorta', 'mm')],
            [{ id: 'crit_eao', rotulo: 'Estenose aórtica: faixas da diretriz (SBC Valvopatias 2026)', tipo: 'estenose_aortica', de: ['ao_vmax', 'ao_grad', 'ao_ava', 'ao_avai', 'ao_razao'] },
                { id: 'crit_iao', rotulo: 'Insuficiência aórtica: faixas da diretriz (SBC Valvopatias 2026)', tipo: 'insuf_aortica', de: ['ia_vc', 'ia_fr', 'ia_vr', 'ia_eroa'] }],
            [
                opc('eao', 'Estenose aórtica', 'Estenose valvar aórtica (descrever etiologia, calcificação, gradientes e área valvar nos comentários).', 'Estenose valvar aórtica (ver descrição).'),
                opc('iao', 'Insuficiência aórtica', 'Insuficiência valvar aórtica (descrever mecanismo, direção do jato e quantificação nos comentários).', 'Insuficiência valvar aórtica (ver descrição).'),
                opc('bicuspide', 'Valva aórtica bicúspide', 'Valva aórtica com aspecto bicúspide.', 'Valva aórtica bicúspide.'),
                opc('dilat_raiz', 'Dilatação da raiz ou da aorta ascendente', 'Dilatação da raiz da aorta ou da aorta ascendente (descrever medidas nos comentários).', 'Dilatação da aorta (ver descrição).'),
            ], 'As faixas só consultam os quadros da diretriz e comparam cada parâmetro sozinho; a gravidade final integra todos os dados e é do médico.'),
        valva('mitral', 'Valva mitral', 'Valva mitral com folhetos de mobilidade e coaptação sem alterações descritas, sem estenose ou regurgitação.',
            [m('mi_area', 'Estenose: área valvar (planimetria)', 'cm²'), m('mi_grad', 'Estenose: gradiente diastólico médio', 'mmHg'),
                m('im_jato', 'Insuficiência: área do jato', '% do AE'), m('im_fr', 'Insuficiência: fração regurgitante', '%'), m('im_vr', 'Insuficiência: volume regurgitante', 'mL/batimento'), m('im_vc', 'Insuficiência: vena contracta', 'cm'), m('im_eroa', 'Insuficiência: EROA', 'cm²')],
            [{ id: 'crit_im', rotulo: 'Insuficiência mitral: faixas da diretriz (SBC Valvopatias 2026)', tipo: 'insuf_mitral', de: ['im_jato', 'im_fr', 'im_vr', 'im_vc', 'im_eroa'] }],
            [
                opc('em', 'Estenose mitral', 'Estenose valvar mitral (descrever etiologia, aparelho subvalvar, área valvar e gradiente nos comentários).', 'Estenose valvar mitral (ver descrição).'),
                opc('im', 'Insuficiência mitral', 'Insuficiência valvar mitral (descrever mecanismo, direção do jato e quantificação nos comentários).', 'Insuficiência valvar mitral (ver descrição).'),
                opc('pvm', 'Prolapso da valva mitral', 'Prolapso da valva mitral (descrever folheto e segmentos nos comentários).', 'Prolapso da valva mitral (ver descrição).'),
                opc('calc_anel', 'Calcificação do anel', 'Calcificação do anel mitral.', 'Calcificação do anel mitral.'),
            ], 'A faixa da insuficiência mitral usa o quadro da insuficiência PRIMÁRIA da diretriz; a EROA discreta aparece na diretriz com unidade incoerente e foi lida como < 0,2 cm².'),
        valva('tricuspide', 'Valvas tricúspide e pulmonar', 'Valvas tricúspide e pulmonar sem alterações descritas, sem estenose ou regurgitação significativas.', [], [],
            [
                opc('it', 'Insuficiência tricúspide', 'Insuficiência valvar tricúspide (descrever mecanismo e quantificação nos comentários).', 'Insuficiência valvar tricúspide (ver descrição).'),
                opc('ip', 'Insuficiência pulmonar', 'Insuficiência valvar pulmonar (descrever mecanismo e quantificação nos comentários).', 'Insuficiência valvar pulmonar (ver descrição).'),
                opc('estenose_td', 'Estenose de valva tricúspide ou pulmonar', 'Estenose de valva tricúspide ou pulmonar (descrever valva, gradientes e mecanismo nos comentários).', 'Estenose valvar (ver descrição).'),
            ]),
        valva('pericardio', 'Pericárdio', 'Pericárdio sem derrame ou espessamento descritos.', [m('derrame', 'Derrame pericárdico: maior espessura', 'mm')], [],
            [
                opc('derrame', 'Derrame pericárdico', 'Derrame pericárdico (descrever localização, espessura e eventuais sinais de repercussão hemodinâmica nos comentários).', 'Derrame pericárdico (ver descrição).'),
                opc('espessamento', 'Espessamento pericárdico', 'Espessamento pericárdico (descrever nos comentários).', 'Espessamento pericárdico (ver descrição).'),
            ]),
        valva('strain', 'Strain miocárdico (opcional)', 'Strain não realizado.', [m('slg', 'Strain longitudinal global do VE (valor absoluto)', '%')], [{ id: 'slg_isq', rotulo: 'SLG na suspeita de isquemia', tipo: 'slg_isquemia', de: ['slg'] }],
            [opc('slg_red', 'Strain longitudinal global reduzido', 'Strain longitudinal global do ventrículo esquerdo reduzido (descrever o padrão no mapa polar nos comentários).', 'Strain longitudinal global reduzido (ver descrição).')],
            'O posicionamento DIC/SBC 2023 cita o valor de normalidade do strain longitudinal global do VE como aproximadamente 20% (varia com sexo, idade e fabricante); a interpretação é do médico.'),
    ],
}];
