// utils/bulaReport.js
// Texto em português simples para o relatório do lote de links de bulas
// (retorno da função runBulaBatchLinks). Puro, sem DOM, testável no Node.

export function describeBulaReport(r) {
    if (!r || typeof r !== 'object') return ['Sem resposta da função.'];
    const linhas = [];
    if (r.dryRun) {
        linhas.push(`Simulação: ${r.candidates} medicamento(s) com registro Anvisa e sem bula seriam consultados (de ${r.scanned} perfis lidos).`);
        if (r.samples?.length) linhas.push(`Exemplos (código do perfil): ${r.samples.join(', ')}`);
        linhas.push('Nada foi gravado nem consultado na Anvisa.');
        return linhas;
    }
    linhas.push(`Consultados: ${r.candidates}. Link guardado: ${r.linked}. Sem bula encontrada: ${r.not_found}. Erros: ${r.errors}.`);
    if (r.blocked) {
        linhas.push('A Anvisa bloqueou a consulta (erro 403 ou 429). O lote parou para não insistir; tente de novo mais tarde.');
    } else if (r.errors > 0) {
        linhas.push('Houve erros em alguns medicamentos; eles serão tentados de novo na próxima execução.');
    } else if (r.linked > 0) {
        linhas.push('Funcionou: os links já aparecem no perfil de cada medicamento.');
    }
    return linhas;
}
