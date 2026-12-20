// Liga o aviso de nova versão nas páginas que não têm um módulo principal próprio para isso (ver utils/versionChecker.js).
import { initVersionChecker } from './utils/versionChecker.js';
import { ligarNovidades, abrirNovidades } from './ui/NovidadesDialog.js';

initVersionChecker({
    // Receita/pacientes (módulo do médico): `app.sujo` = formulário com dado digitado e não salvo
    temAlteracoes: () => window.__prescricao?.sujo === true,
    aoVerNovidades: abrirNovidades,
});
// Botão "Novidades" (só com login e com algo publicado; ver docs/novidades-do-sistema.md)
ligarNovidades();
