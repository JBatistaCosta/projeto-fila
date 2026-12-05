// Manual da "Digitação rápida" (barra de comando): painel deslizante à direita, aberto pelo botão (?).
// Texto só de orientação (sem conteúdo clínico novo). Medidas caseiras em mL: a conferir.
import { escapeHtml as esc } from '../utils/escapeHtml.js';

const ID = 'manual-barra-comando';

const SECOES = [
    ['O básico', [
        ['1cp vo 8/8h 7d', 'dose + via + frequência + duração. Frase pronta aparece abaixo da barra; clique em Aplicar.'],
        ['dose', '1cp, ½cp, 5ml, 500mg, 20gotas, 1amp, 1sup…'],
        ['via', 'vo, iv, im, sc, top, inal, oft, oto, nasal, retal…'],
        ['frequência', '8/8h ou q8h (de 8 em 8 horas) · 2x ou 2x/dia · 1x/sem · sos · du (dose única)'],
        ['duração', '7d (dias) · 2s (semanas) · 1m (mês) · uc (uso contínuo)'],
    ]],
    ['Momento e condição', [
        ['manha · noite · hs', 'sozinhos já valem 1 vez ao dia (ex.: 1cp vo noite uc).'],
        ['apos · antes · jejum', 'ex.: 1cp vo 12/12h apos almoço; antes café; antes 30min jantar.'],
        ['às 8h · 08:00', 'horário de relógio.'],
        ['?febre', 'condição ("se febre"); com várias palavras use ?{dor ou febre}.'],
        ['#observação', 'ex.: #tomar com água.'],
    ]],
    ['Texto livre entre chaves { }', [
        ['{lembrar de jejum}', 'observação sem perder palavras.'],
        ['?{dor ou febre}', 'condição com várias palavras.'],
        ['momento{após o almoço}', 'momento em texto livre.'],
    ]],
    ['Dose por peso e por superfície', [
        ['15mg/kg 6/6h', 'dose = 15 × peso do paciente, calculada ao adicionar o item.'],
        ['50mg/kg/dia 8/8h', 'dose diária dividida pelas doses do dia (precisa de frequência).'],
        ['0,5ml/kg · 2gotas/kg', 'também por peso.'],
        ['75mg/m2', 'dose = 75 × superfície corporal (precisa de peso e altura).'],
    ]],
    ['Medidas caseiras (mL a conferir)', [
        ['1ccha', 'colher de chá (5 mL)'],
        ['1csobr', 'colher de sobremesa (10 mL)'],
        ['1csopa', 'colher de sopa (15 mL)'],
        ['1xcafe', 'xícara de café (50 mL)'],
        ['1xcha', 'xícara de chá (240 mL)'],
        ['1copo', 'copo (200 mL)'],
    ]],
    ['Colírio, ouvido e pomada: local e quantidade', [
        ['1gota oft cadaolho 6/6h 7d', '"Instilar 1 gota por via oftálmica… Em cada olho."'],
        ['locais', 'cadaolho, ambosolhos, olhodir, olhoesq, olhoafetado · cadaouvido, ambosouvidos, ouvidodir, ouvidoesq, ouvidoafetado, orelhaafetada · regiaoafetada · saco (saco conjuntival). Escritos por extenso de propósito: siglas como OD/OE confundem e a barra as marca como não entendidas.'],
        ['1cm oft saco olhodir', 'pomada em centímetros: "Aplicar 1 cm de pomada por via oftálmica… No saco conjuntival. No olho direito."'],
        ['camada top regiaoafetada 2x 14d', '"Aplicar fina camada por via tópica… Na região afetada."'],
        ['{texto}', 'qualquer outro local: {na prega nasolabial}.'],
    ]],
    ['Infusão contínua', [
        ['5ml/h iv', '(também mg/h e mcg/kg/min) não pede frequência; a frase termina com "Em infusão contínua".'],
    ]],
    ['Início, fases, ciclos e dias do mês', [
        ['@15/12 · @+30d', 'começa em uma data ou daqui a 30 dias.'],
        ['@apos:prednisona+7d', '7 dias depois do fim de outro item.'],
        ['4cp vo 24h 5d > 2cp 5d > 1cp 5d', 'várias fases (desmame), separadas por >. As seguintes herdam via e frequência.'],
        ['1cp vo 24h ciclo:21/7x6', '21 dias tomando, 7 de pausa, 6 ciclos (não digite a duração).'],
        ['1amp im dias:1,15 6m', 'nos dias 1 e 15 de cada mês, por 6 meses.'],
    ]],
    ['Doses em horários diferentes no mesmo dia', [
        ['6ui sc manhã + 14ui noite uc', 'ex.: insulina; cada dose com seu horário.'],
        ['8ui sc almoço e jantar 30d', 'mesma dose em vários horários.'],
        ['aviso', 'não combina com ciclo, dias do mês nem várias fases (>).'],
    ]],
    ['Botão "Estruturar texto"', [
        ['', 'Lê a posologia escrita por extenso (e siglas como BID, TID, 1-0-1) e monta a linha da barra. O que não entender fica marcado; nada é aplicado em silêncio. Confira sempre antes de aplicar.'],
    ]],
];

export function fecharManualBarra() { document.getElementById(ID)?.remove(); document.getElementById(ID + '-fundo')?.remove(); }

export function abrirManualBarra() {
    fecharManualBarra();
    const fundo = document.createElement('div');
    fundo.id = ID + '-fundo';
    fundo.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.35);z-index:100000';
    const painel = document.createElement('aside');
    painel.id = ID;
    painel.setAttribute('role', 'dialog');
    painel.setAttribute('aria-label', 'Manual da digitação rápida');
    painel.style.cssText = 'position:fixed;top:0;right:0;bottom:0;width:min(460px,100vw);background:#fff;z-index:100001;box-shadow:-8px 0 24px rgba(0,0,0,.2);display:flex;flex-direction:column;font-family:inherit;transform:translateX(100%);transition:transform .2s ease';
    painel.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-bottom:1px solid #e2e8f0">
            <b style="font-size:15px">Manual da digitação rápida</b>
            <button type="button" id="mbc-fechar" aria-label="Fechar" style="font-size:16px;padding:2px 8px">✕</button>
        </div>
        <div style="padding:12px 16px;overflow:auto;flex:1;font-size:13px;color:#1f2937">
            <p style="margin:0 0 10px;color:#4b5563">Escreva a posologia em uma linha. Os códigos abaixo podem ser combinados; a frase pronta aparece embaixo da barra antes de aplicar.</p>
            ${SECOES.map(([t, linhas]) => `<h3 style="font-weight:700;color:#4338ca;margin:14px 0 4px">${esc(t)}</h3>${linhas.map(([c, d]) => `<div style="margin:3px 0">${c ? `<code style="background:#eef2ff;padding:1px 5px;border-radius:4px;font-size:12px">${esc(c)}</code> ` : ''}${esc(d)}</div>`).join('')}`).join('')}
            <p style="margin:16px 0 0;font-size:11px;color:#6b7280">Os valores em mL das medidas caseiras são apoio; confira antes de prescrever.</p>
        </div>`;
    const aoTecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); fechar(); } };
    const fechar = () => { document.removeEventListener('keydown', aoTecla, true); fecharManualBarra(); };
    fundo.addEventListener('click', fechar);
    painel.querySelector('#mbc-fechar').addEventListener('click', fechar);
    document.addEventListener('keydown', aoTecla, true);
    document.body.append(fundo, painel);
    requestAnimationFrame(() => { painel.style.transform = 'translateX(0)'; });
    painel.querySelector('#mbc-fechar').focus();
}
