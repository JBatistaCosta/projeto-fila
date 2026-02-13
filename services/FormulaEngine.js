// Arquivo: src/services/FormulaEngine.js
// (Ajuste o caminho do import conforme seu projeto: node_modules ou CDN)
import { create, all } from 'https://cdn.jsdelivr.net/npm/mathjs@14.0.0/+esm';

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
            // 1. Tratamento da entrada (aceita 2,5 na fórmula convertendo para 2.5 pro cálculo)
            let expr = formula.replace(/(\d),(\d)/g, '$1.$2');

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
}

export const formulaEngine = new FormulaEngine();