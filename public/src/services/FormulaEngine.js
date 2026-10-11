// src/services/FormulaEngine.js
// (Ajuste o caminho do import conforme seu projeto: node_modules ou CDN)
import { create, all } from 'https://cdn.jsdelivr.net/npm/mathjs@14.0.0/+esm';

import { normalizeDecimalCommas } from './formulaNormalizer.js';

const math = create(all, { number: 'number' });

export class FormulaEngine {
    constructor() {
        this.baseScope = {
            teto: math.ceil,
            piso: math.floor,
            arredondar: math.round,
            min: math.min,
            max: math.max,
            raiz: math.sqrt,
            ln: math.log,
            log: math.log10,
            div: (a, b) => (b === 0 ? 0 : a / b),
            se: (cond, t, f) => cond ? t : f
        };

        // Criamos um formatador padrão para o Brasil
        this.formatador = new Intl.NumberFormat('pt-BR', {
            maximumFractionDigits: 2, // No máximo 2 casas
            minimumFractionDigits: 0, // Se for inteiro, não mostra zeros (ex: 10 viram 10, não 10,00)
            useGrouping: false        // FALSE = Não usa ponto de milhar (1000 vira 1000, não 1.000)
                                      // Mude para TRUE se quiser "1.500,50"
        });
    }

    evaluate(formula, contextData = {}) {
        if (!formula) return "";

        try {
            // 1. Tratamento da entrada (aceita 2,5 na fórmula convertendo para 2.5 pro cálculo,
            //    sem quebrar a vírgula que separa argumentos, ex.: min(2,3))
            let expr = normalizeDecimalCommas(formula);

            const finalScope = { ...this.baseScope, ...contextData };
            const result = math.evaluate(expr, finalScope);

            // 2. Formatação da Saída (A MÁGICA ACONTECE AQUI)
            if (typeof result === 'number') {
                if (isNaN(result) || !isFinite(result)) return "Erro";
                
                // Formata para o padrão brasileiro (vírgula)
                return this.formatador.format(result);
            }
            
            return result;

        } catch (e) {
            console.warn(`Erro na fórmula "${formula}":`, e.message);
            return "[Erro]";
        }
    }

    parseText(text, contextData) {
        if (!text) return "";
        return text.replace(/\$\{([^}]+)\}/g, (match, formulaInside) => {
            return this.evaluate(formulaInside, contextData);
        });
    }

    /**
     * Como parseText, mas informa quais fórmulas falharam (resultado "Erro" ou "[Erro]").
     * @returns {{ text: string, errors: string[] }}
     */
    parseTextDetailed(text, contextData) {
        const errors = [];
        if (!text) return { text: '', errors };
        const out = text.replace(/\$\{([^}]+)\}/g, (match, formulaInside) => {
            const r = this.evaluate(formulaInside, contextData);
            if (r === 'Erro' || r === '[Erro]') errors.push(formulaInside.trim());
            return r;
        });
        return { text: out, errors };
    }

    /**
     * Informa quais dados do paciente a fórmula exige mas estão ausentes.
     * Evita gravar dose calculada com peso 0 ou idade desconhecida.
     * @param {string} text  Texto com fórmulas ${...}
     * @param {{ peso: number, hasAge: boolean }} data
     * @returns {Array<'peso'|'idade'>}
     */
    missingInputs(text, { peso = 0, hasAge = false } = {}) {
        const missing = [];
        if (!text) return missing;
        const formulas = [...text.matchAll(/\$\{([^}]+)\}/g)].map(m => m[1]).join(' ');
        if (/\b(peso|weight)\b/.test(formulas) && !(peso > 0)) missing.push('peso');
        if (/\b(anos|years|meses|months)\b/.test(formulas) && !hasAge) missing.push('idade');
        return missing;
    }

    /**
     * Preview de fórmula com peso fictício (para teste do Diretor).
     * @param {string} formula
     * @param {number} fictitiousWeight - Peso fictício em kg
     * @param {number} fictitiousYears - Idade fictícia em anos
     * @returns {{ result: string, isValid: boolean, context: object|null }}
     */
    previewWithFictitious(formula, fictitiousWeight = 70, fictitiousYears = 30) {
        if (!formula) return { result: '', isValid: false, context: null };
        const context = this.buildPatientContext({
            peso: fictitiousWeight,
            anos: fictitiousYears,
            meses: fictitiousYears * 12
        });
        const result = this.evaluate(formula, context);
        const isValid = result !== '[Erro]' && result !== 'Erro' && result !== '';
        return { result, isValid, context };
    }

    /**
     * Contexto único de variáveis do paciente (com sinônimos pt/en), usado pela
     * receita, pelos modelos e pelo teste do Diretor.
     * @param {{ peso?: number, anos?: number, meses?: number, altura?: number (cm), sc?: number (m²) }} dados
     */
    buildPatientContext({ peso = 0, anos = 0, meses = 0, altura = 0, sc = 0 } = {}) {
        return { peso, weight: peso, anos, years: anos, meses, months: meses, altura, height: altura, sc, bsa: sc };
    }

    /**
     * Avalia fórmula e retorna tanto o resultado quanto a memória de cálculo.
     * @param {string} formula - Ex: "peso * 10 / 3"
     * @param {object} contextData - { peso: 72, ... }
     * @returns {{ result: string, memory: string }}
     */
    formatWithMemory(formula, contextData = {}) {
        if (!formula) return { result: '', memory: '' };

        // Monta string da memória substituindo variáveis pelos valores
        let memoryExpr = formula;
        Object.entries(contextData).forEach(([key, val]) => {
            memoryExpr = memoryExpr.replace(new RegExp(`\\b${key}\\b`, 'g'), String(val));
        });

        const result = this.evaluate(formula, contextData);
        const memory = `${memoryExpr} = ${result}`;

        return { result, memory };
    }
}

export const formulaEngine = new FormulaEngine();