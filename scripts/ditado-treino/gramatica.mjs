import { gramaticaDitado, gramaticaSiglas, gramaticaNumeros } from '../../public/src/utils/ditado.js';
process.stdout.write(process.argv[2] === 'letras' ? gramaticaSiglas() : process.argv[2] === 'numeros' ? gramaticaNumeros() : gramaticaDitado());
