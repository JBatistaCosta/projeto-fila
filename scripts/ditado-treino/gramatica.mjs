import { gramaticaDitado, gramaticaSiglas } from '../../public/src/utils/ditado.js';
process.stdout.write(process.argv[2] === 'letras' ? gramaticaSiglas() : gramaticaDitado());
