// src/services/DoctorTemplateEngine.js
// Motor de resolução de variáveis e fórmulas para modelos de atendimento médico.
// Sintaxe: @{variavel} para substituição simples, @{expressao} para fórmulas (mathjs).
// Unificado com o padrão @{} já usado em CertificateModal.js.

import { formulaEngine } from './FormulaEngine.js';

export class DoctorTemplateEngine {
    constructor(fe = formulaEngine) {
        this.formulaEngine = fe;
    }

    /**
     * Constrói o contexto de variáveis a partir dos dados do paciente.
     * @param {Object} activePatient  — objeto do paciente (name, age, gender, birthdate, cns, cpf, address)
     * @param {Object} triageData     — tD do atendimento (peso, pressao, fc, fr, temp, spo2, hgt, glasgowTotal, …)
     * @returns {Object} contexto resolvível por resolve()
     */
    buildContext(activePatient = {}, triageData = {}) {
        const p = activePatient;
        const tD = triageData;

        // Extrai número de anos da string "32 anos" ou "1 ano"
        const anos = parseInt(p.age || '0') || 0;

        // Gênero
        const g = (p.gender || '').toUpperCase();
        const sexo_artigo   = g === 'F' ? 'a' : 'o';
        const sexo_extenso  = g === 'F' ? 'feminino' : (g === 'M' ? 'masculino' : 'indeterminado');
        const pronome       = g === 'F' ? 'ela' : 'ele';
        const pronome_poss  = g === 'F' ? 'sua' : 'seu';

        // Data atual no fuso de Brasília
        const data = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });

        const pf = (v) => parseFloat(v) || 0;

        return {
            // Dados do paciente
            nome:        p.name || '',
            anos,
            idade:       anos,
            peso:        pf(tD.peso),
            weight:      pf(tD.peso),
            sexo:        g,
            sexo_artigo,
            sexo_extenso,
            pronome,
            pronome_poss,
            cns:         p.cns || '',
            cpf:         p.cpf || '',
            endereco:    p.address || '',

            // Sinais vitais da triagem
            pa:          tD.pressao      || '',
            fc:          pf(tD.fc),
            fr:          pf(tD.fr),
            temp:        pf(tD.temp),
            spo2:        pf(tD.spo2),
            hgt:         tD.hgt          || '',
            glasgow:     tD.glasgowTotal || '',

            // Anamnese da triagem
            queixa:      tD.queixaPrincipal || '',
            alergias:    tD.alergias        || 'Nega',
            comorbidades: tD.comorbidades   || 'Nega',

            // Data/hora
            data,
        };
    }

    /**
     * Resolve todas as ocorrências de @{...} num texto (pode ser HTML).
     * - Nome simples → lookup no contexto
     * - Expressão com operadores → FormulaEngine.evaluate()
     * - Não encontrado/erro → marcador visual [var: N/A]
     *
     * @param {string} text     texto ou HTML com variáveis @{...}
     * @param {Object} context  resultado de buildContext()
     * @returns {string}
     */
    resolve(text, context = {}) {
        if (!text) return '';
        return text.replace(/@\{([^}]+)\}/g, (match, inner) => {
            const key = inner.trim();

            // Variável simples: só letras, números e underscore
            if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
                const val = context[key];
                if (val !== undefined && val !== null && val !== '') return String(val);
                return `<span style="color:#dc2626;font-style:italic">[${key}: N/A]</span>`;
            }

            // Expressão de fórmula — delega para FormulaEngine
            try {
                const result = this.formulaEngine.evaluate(key, context);
                if (result === '[Erro]' || result === 'Erro' || result === undefined) {
                    return `<span style="color:#dc2626;font-style:italic">[erro: ${key}]</span>`;
                }
                return String(result);
            } catch (_) {
                return `<span style="color:#dc2626;font-style:italic">[erro: ${key}]</span>`;
            }
        });
    }

    /**
     * Resolve um item de prescrição de urgência que pode conter @{fórmulas}.
     * Retorna o texto resolvido + memória de cálculo formatada para exibição.
     *
     * @param {string|Object} rawItem  texto com @{...} ou objeto já estruturado
     * @param {Object} context
     * @returns {{ text, raw, calcMemory, calcLatex }}
     */
    resolveUrgencyItem(rawItem, context = {}) {
        const rawText = typeof rawItem === 'string' ? rawItem : (rawItem.raw || rawItem.text || '');
        const hasFormula = /@\{[^}]+\}/.test(rawText);

        if (!hasFormula) return { text: rawText };

        let calcMemory = null;
        let calcLatex  = null;

        const resolved = rawText.replace(/@\{([^}]+)\}/g, (match, inner) => {
            const key = inner.trim();

            // Simples
            if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) {
                const val = context[key];
                if (val !== undefined && val !== null) return String(val);
                return `[${key}: N/A]`;
            }

            // Fórmula — constrói memória de cálculo
            try {
                const result = this.formulaEngine.evaluate(key, context);
                if (result === '[Erro]' || result === undefined) return `[erro: ${key}]`;

                // Humaniza a expressão substituindo variáveis por seus valores
                const exprHuman = key.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g, (m) => {
                    const v = context[m];
                    return (v !== undefined && v !== null) ? String(v) : m;
                });
                calcMemory = `${exprHuman} = ${result}`;

                // LaTeX: troca * por \times, / por \div
                const exprLatex = exprHuman
                    .replace(/\*/g, ' \\times ')
                    .replace(/\//g, ' \\div ')
                    .replace(/teto\((.+?)\)/g, '\\lceil $1 \\rceil')
                    .replace(/piso\((.+?)\)/g, '\\lfloor $1 \\rfloor');
                calcLatex = `${exprLatex} = ${result}`;

                return String(result);
            } catch (_) {
                return `[erro: ${key}]`;
            }
        });

        return { text: resolved, raw: rawText, calcMemory, calcLatex };
    }
}

export const doctorTemplateEngine = new DoctorTemplateEngine();
