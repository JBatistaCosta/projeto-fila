// Frases de treino do ditado: o que o médico diria (fala) e o que deve sair na barra (esperado = normalizarDitado da fala ideal).
// Siglas são escritas como se fala (letra a letra), porque é isso que o sintetizador e o médico dizem.
import { normalizarDitado } from '../../public/src/utils/ditado.js';
export const FALAS = [
    'hemoglobina treze vírgula dois', 'hemoglobina quatorze vírgula oito', 'hematócrito quarenta', 'hematócrito trinta e oito vírgula cinco',
    'plaquetas duzentos e cinquenta mil', 'leucócitos nove mil seiscentos e setenta', 'leucócitos sete mil e quatrocentos', 'vê cê eme oitenta e nove', 'ele dê ele cento e dez',
    'tê ésse agá dois vírgula cinco', 'tê ésse agá zero vírgula oito', 'tê quatro livre um vírgula dois', 'agá bê a um cê sete vírgula um', 'hemoglobina glicada seis vírgula cinco por cento',
    'creatinina zero vírgula nove miligramas por decilitro', 'ureia trinta e oito', 'glicose noventa e cinco', 'colesterol total cento e oitenta e dois',
    'agá dê ele quarenta e dois', 'ele dê ele cem', 'triglicerídeos cento e dez', 'ferritina quarenta e cinco', 'potássio quatro vírgula um', 'sódio cento e quarenta',
    'pê cê erre zero vírgula quatro', 'vê agá ésse doze', 'tê gê ó vinte e dois', 'tê gê pê trinta', 'gama gê tê dezoito', 'ácido úrico cinco vírgula dois',
    'fan reagente', 'vê dê erre ele não reagente', 'cálcio nove vírgula quatro', 'magnésio um vírgula nove', 'vitamina dê trinta e dois', 'vitamina bê doze quatrocentos e vinte',
];
export const FRASES = FALAS.map((fala) => ({ fala, esperado: normalizarDitado(fala) }));
if (process.argv[1] && process.argv[1].endsWith('frases.mjs')) console.log(JSON.stringify(FRASES, null, 1));
