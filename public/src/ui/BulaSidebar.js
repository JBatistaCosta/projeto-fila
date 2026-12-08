// src/ui/BulaSidebar.js
// Barra lateral com a bula do medicamento, aberta ao clicar no card do item na receita.
// Fonte: banco de bulas (coleção bula_texts, copiado do BulasMed). Referência SECUNDÁRIA: o próprio BulasMed
// diz que o texto é histórico e não substitui a bula oficial (Anvisa).

import { db } from '../config/firebase.js';
import {
    doc, getDoc, collection, query, where, limit, getDocs,
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { chaveAtivoDoItem, aliasDeAtivo } from '../utils/bulaAtivo.js';
import { bulaUrlForItem, bulaIdFromUrl, formatBulaDate, filterSections, namesForItem, bulaAlternativas, anvisaAliasForItem } from '../utils/bulaLookup.js';

const PANEL_ID = 'bula-sidebar';

/** Bula da Anvisa importada à mão (PDF), pelo apelido anvisa_reg_<registro>; a mais recente se houver mais de uma. */
async function loadAnvisaDoc(alias) {
    const r = await getDocs(query(collection(db, 'bula_texts'), where('aliases', 'array-contains', alias), limit(5)));
    const docs = r.docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => d.source === 'anvisa');
    docs.sort((a, b) => String(b.bula_date || '').localeCompare(String(a.bula_date || '')));
    return docs[0] || null;
}

/** Bula do banco pelo número do endereço; aceita também o número da versão do paciente (apelido). */
async function loadBulaDoc(id) {
    const direct = await getDoc(doc(db, 'bula_texts', id));
    if (direct.exists()) return { id: direct.id, ...direct.data() };
    const alias = await getDocs(query(collection(db, 'bula_texts'), where('aliases', 'array-contains', id), limit(1)));
    return alias.empty ? null : { id: alias.docs[0].id, ...alias.docs[0].data() };
}

function ensurePanel() {
    let panel = document.getElementById(PANEL_ID);
    if (panel) return panel;
    panel = document.createElement('aside');
    panel.id = PANEL_ID;
    panel.className = 'fixed top-0 right-0 h-full bg-white shadow-2xl border-l flex flex-col transform translate-x-full transition-transform duration-200';
    // Largura e camada em estilo direto: o CSS do Tailwind é pré-compilado e não tem classes de valor arbitrário (w-[30rem], z-[70]).
    panel.style.cssText = 'width:30vw;min-width:360px;max-width:100%;z-index:70';
    panel.setAttribute('aria-label', 'Bula do medicamento');
    document.body.appendChild(panel);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeBulaSidebar(); });
    return panel;
}

export function closeBulaSidebar() {
    document.getElementById(PANEL_ID)?.classList.add('translate-x-full');
}

function header(title, subtitle, fonte = 'bulasmed') {
    const rotulo = fonte === 'anvisa' ? 'Bula · Anvisa (fonte oficial)' : 'Bula · referência secundária (BulasMed)';
    return `
    <div class="flex items-start justify-between gap-3 p-4 border-b bg-slate-50">
        <div class="min-w-0">
            <div class="text-[10px] uppercase tracking-wide text-slate-400 font-bold">${rotulo}</div>
            <h2 class="text-lg font-bold text-slate-800 leading-tight break-words">${esc(title)}</h2>
            ${subtitle ? `<div class="text-xs text-slate-500 mt-0.5">${subtitle}</div>` : ''}
        </div>
        <button type="button" id="bula-sidebar-close" class="shrink-0 p-2 text-slate-400 hover:text-slate-700 rounded" aria-label="Fechar">✕</button>
    </div>`;
}

const AVISO = `<div class="mx-4 mt-3 text-[11px] leading-snug text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">
    Texto copiado do BulasMed, que o descreve como registro histórico. Não substitui a bula oficial nem a avaliação do médico: confira sempre na bula da Anvisa.</div>`;

const AVISO_ANVISA = `<div class="mx-4 mt-3 text-[11px] leading-snug text-sky-800 bg-sky-50 border border-sky-200 rounded p-2">
    Texto do PDF da bula baixado do Bulário da Anvisa e importado pela equipe. Confira sempre a versão vigente no Bulário da Anvisa; não substitui a avaliação do médico.</div>`;

function renderSections(panel, bula) {
    const body = panel.querySelector('#bula-sidebar-body');
    const termo = panel.querySelector('#bula-sidebar-busca')?.value || '';
    const secoes = filterSections(bula.sections, termo);
    body.innerHTML = secoes.length
        ? secoes.map((s, i) => `
            <details class="border rounded mb-2 bg-white" ${(termo || secoes.length === 1 || i === 0) ? 'open' : ''}>
                <summary class="cursor-pointer select-none px-3 py-2 text-sm font-bold text-slate-700 bg-slate-50 rounded">${esc(s.title)}</summary>
                <div class="px-3 py-2 text-[13px] leading-relaxed text-slate-700 whitespace-pre-wrap">${esc(s.text)}</div>
            </details>`).join('')
        : '<p class="text-sm text-slate-400 italic text-center mt-6">Nenhuma seção com esse termo.</p>';
}

/** Mostra uma bula da Anvisa na barra lateral (`aviso` = caixa de aviso acima do texto). */
function mostrarAnvisa(panel, anvisa, titulo, aviso) {
    const selos = [
        anvisa.audience === 'profissional' ? 'Bula do profissional' : 'Bula do paciente',
        anvisa.bula_date ? `aprovada em ${formatBulaDate(anvisa.bula_date)}` : null,
        anvisa.manufacturer || null,
    ].filter(Boolean).map(esc).join(' · ');
    panel.innerHTML = header(anvisa.name || titulo, selos, 'anvisa') + aviso + `
        <div class="px-4 pt-3 flex items-center gap-2">
            <input id="bula-sidebar-busca" type="search" placeholder="Buscar na bula (ex.: gravidez, dose, interação)"
                class="flex-1 min-w-0 border rounded px-2 py-1.5 text-sm" autocomplete="off">
            <a href="https://consultas.anvisa.gov.br/#/bulario/" target="_blank" rel="noopener" class="shrink-0 text-xs underline text-blue-600" title="Abrir o Bulário Eletrônico da Anvisa">Bulário ↗</a>
        </div>
        <div id="bula-sidebar-body" class="flex-1 overflow-y-auto p-4"></div>`;
    panel.querySelector('#bula-sidebar-close').onclick = closeBulaSidebar;
    panel.querySelector('#bula-sidebar-busca').addEventListener('input', () => renderSections(panel, anvisa));
    renderSections(panel, anvisa);
}

const AVISO_ATIVO = `<div class="mx-4 mt-3 text-[11px] leading-snug text-amber-900 bg-amber-50 border border-amber-300 rounded p-2">
    <b>Bula de outro fabricante, do mesmo princípio ativo (a conferir).</b> Não há bula deste produto no banco; esta é da Anvisa para o mesmo ativo e pode diferir em apresentação, dose e advertências. Confira sempre a bula do produto no Bulário da Anvisa.</div>`;

/** Abre a barra lateral com a bula do item da receita (objeto do item: name, display, catalog...). */
export async function openBulaSidebar(item, urlEscolhida) {
    const panel = ensurePanel();
    const titulo = item?.display?.brand || item?.display?.generic || item?.name || 'Medicamento';
    panel.innerHTML = header(titulo, '') + '<div class="p-6 text-sm text-slate-400 text-center">Procurando a bula…</div>';
    panel.querySelector('#bula-sidebar-close').onclick = closeBulaSidebar;
    requestAnimationFrame(() => panel.classList.remove('translate-x-full'));

    try {
        // Fonte oficial primeiro: bula da Anvisa importada para o registro do item (se o usuário não escolheu outra do BulasMed).
        const aliasAnvisa = urlEscolhida ? null : anvisaAliasForItem(item);
        const anvisa = aliasAnvisa ? await loadAnvisaDoc(aliasAnvisa).catch(() => null) : null;
        if (anvisa) {
            mostrarAnvisa(panel, anvisa, titulo, AVISO_ANVISA);
            return;
        }
        const [{ BULASMED_INDEX, BULASMED_PREFIXO }, { BULASMED_VARIANTES }] = await Promise.all([
            import('../data/bulasmedIndex.js'), import('../data/bulasmedVariantes.js'),
        ]);
        const url = urlEscolhida || bulaUrlForItem(item, BULASMED_INDEX, BULASMED_PREFIXO, BULASMED_VARIANTES);
        const alternativas = bulaAlternativas(item, BULASMED_VARIANTES, BULASMED_PREFIXO);
        const seletor = alternativas.length > 1 ? `
            <div class="px-4 pt-3">
                <label class="block text-[11px] text-slate-500 mb-0.5" for="bula-sidebar-apres">Este nome tem mais de uma bula no BulasMed. Se não for a certa, troque:</label>
                <select id="bula-sidebar-apres" class="w-full border rounded px-2 py-1.5 text-sm bg-white">
                    ${alternativas.map((a) => `<option value="${esc(a.url)}" ${a.url === url ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}
                </select>
            </div>` : '';
        const ligarSeletor = () => {
            panel.querySelector('#bula-sidebar-apres')?.addEventListener('change', (e) => openBulaSidebar(item, e.target.value));
        };
        const id = bulaIdFromUrl(url, BULASMED_PREFIXO);
        const bula = id ? await loadBulaDoc(id) : null;

        if (!bula && !urlEscolhida) {
            // 2ª tentativa: bula da Anvisa do mesmo princípio ativo (outro fabricante), sempre marcada "a conferir"
            const chave = chaveAtivoDoItem(item);
            const doAtivo = chave ? await loadAnvisaDoc(aliasDeAtivo(chave)).catch(() => null) : null;
            if (doAtivo) { mostrarAnvisa(panel, doAtivo, titulo, AVISO_ATIVO); return; }
        }
        if (!bula) {
            const link = url ? `<a href="${esc(url)}" target="_blank" rel="noopener" class="underline text-blue-600">Abrir no BulasMed ↗</a>` : '';
            panel.innerHTML = header(titulo, '') + AVISO + seletor + `
                <div class="p-4 text-sm text-slate-600">
                    ${url ? 'Esta bula ainda não foi copiada para o banco de bulas.' : `Não encontrei bula no BulasMed para “${esc(namesForItem(item)[0] || titulo)}”.`}
                    <div class="mt-2">${link}</div>
                </div>`;
            panel.querySelector('#bula-sidebar-close').onclick = closeBulaSidebar;
            ligarSeletor();
            return;
        }

        const selos = [
            bula.audience === 'profissional' ? 'Bula do profissional' : 'Bula do paciente',
            bula.bula_date ? `atualizada em ${formatBulaDate(bula.bula_date)}` : null,
            bula.manufacturer || null,
        ].filter(Boolean).map(esc).join(' · ');
        panel.innerHTML = header(bula.name || titulo, selos) + AVISO + seletor + `
            <div class="px-4 pt-3 flex items-center gap-2">
                <input id="bula-sidebar-busca" type="search" placeholder="Buscar na bula (ex.: gravidez, dose, interação)"
                    class="flex-1 min-w-0 border rounded px-2 py-1.5 text-sm" autocomplete="off">
                <a href="${esc(bula.url)}" target="_blank" rel="noopener" class="shrink-0 text-xs underline text-blue-600" title="Abrir a página original no BulasMed">BulasMed ↗</a>
            </div>
            <div id="bula-sidebar-body" class="flex-1 overflow-y-auto p-4"></div>`;
        panel.querySelector('#bula-sidebar-close').onclick = closeBulaSidebar;
        ligarSeletor();
        panel.querySelector('#bula-sidebar-busca').addEventListener('input', () => renderSections(panel, bula));
        renderSections(panel, bula);
    } catch (err) {
        console.error('[BulaSidebar]', err);
        panel.innerHTML = header(titulo, '') + `<div class="p-4 text-sm text-red-600">Não consegui carregar a bula agora. Tente de novo em instantes.</div>`;
        panel.querySelector('#bula-sidebar-close').onclick = closeBulaSidebar;
    }
}
