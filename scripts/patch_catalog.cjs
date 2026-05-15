'use strict';
const fs = require('fs');
let c = fs.readFileSync('public/uiadmin/templates/catalogExplorer.js', 'utf8');

// ─── 1. Injetar ${_renderArchivedSection(med)} no drawer body ───────────────
const oldJson = [
    '            <details class="bg-slate-800/40 border border-slate-700/40 rounded-xl">',
    '                <summary class="px-4 py-3 cursor-pointer text-xs font-bold text-slate-400 flex items-center gap-2">',
    '                    <i data-lucide="braces" class="w-3.5 h-3.5"></i>',
    '                    JSON Completo',
].join('\n');

const newJson = [
    '            ${_renderArchivedSection(med)}',
    '',
    '            <details class="bg-slate-800/40 border border-slate-700/40 rounded-xl">',
    '                <summary class="px-4 py-3 cursor-pointer text-xs font-bold text-slate-400 flex items-center gap-2">',
    '                    <i data-lucide="braces" class="w-3.5 h-3.5"></i>',
    '                    JSON Completo',
].join('\n');

if (c.includes(oldJson)) { c = c.replace(oldJson, newJson); console.log('1 ok'); }
else { console.log('1 FAIL'); }

// ─── 2. Adicionar _renderArchivedSection antes de _drawerJsonReplacer ────────
const afterDrawerFn = '// Substitui Firestore Timestamps por ISO strings no JSON.stringify\nfunction _drawerJsonReplacer';
const newFunctions = [
    '// Renderiza a seção de arquivamento no drawer (só aparece se o doc estiver arquivado)',
    'function _renderArchivedSection(med) {',
    "    if (!med.is_archived && !med.archived_at) return '';",
    "    return _drawerSection('Arquivamento', [",
    "        ['Status', '<span class=\"bg-rose-500/10 text-rose-400 border border-rose-500/20 text-[10px] font-bold px-2 py-0.5 rounded\">ARQUIVADO</span>'],",
    "        ['Motivo', esc(med.archived_reason) || '—'],",
    "        ['Arquivado em', fmtDate(med.archived_at) || '—', 'mono'],",
    "        ['Arquivado por', esc(med.archived_by_email) || '—', 'mono'],",
    "        ['Restaurado em', fmtDate(med.restored_at) || '—', 'mono'],",
    '    ]);',
    '}',
    '',
    '// Substitui Firestore Timestamps por ISO strings no JSON.stringify',
    'function _drawerJsonReplacer',
].join('\n');

if (c.includes(afterDrawerFn)) { c = c.replace(afterDrawerFn, newFunctions); console.log('2 ok'); }
else { console.log('2 FAIL'); }

// ─── 3. Ligar botão archive no _openDrawer ────────────────────────────────────
const oldDrawerOpen = [
    '    title.textContent = med.name || \'—\';',
    "    subtitle.textContent = [med.trade_name, med.default_manufacturer].filter(Boolean).join(' · ');",
    "    idEl.textContent = `id: ${med.id || '—'}`;",
    '',
    '    body.innerHTML = _renderDrawerBody(med);',
    '',
    '    backdrop.classList.remove(\'hidden\');',
    '    drawer.classList.remove(\'hidden\');',
    '    if (window.lucide) window.lucide.createIcons();',
    '}',
].join('\n');

const newDrawerOpen = [
    '    title.textContent = med.name || \'—\';',
    "    subtitle.textContent = [med.trade_name, med.default_manufacturer].filter(Boolean).join(' · ');",
    "    idEl.textContent = `id: ${med.id || '—'}`;",
    '',
    '    body.innerHTML = _renderDrawerBody(med);',
    '',
    '    // Configura botão Arquivar / Restaurar',
    '    const btnArchive = document.getElementById(\'btn-drawer-archive\');',
    '    const archiveLabel = document.getElementById(\'btn-drawer-archive-label\');',
    '    if (btnArchive) {',
    '        btnArchive.dataset.docid = med.id;',
    '        btnArchive.classList.remove(\'hidden\', \'flex\', \'bg-rose-500/10\', \'text-rose-400\', \'border-rose-500/20\',',
    "            'bg-emerald-500/10', 'text-emerald-400', 'border-emerald-500/20');",
    '        btnArchive.classList.add(\'flex\');',
    '        if (med.is_archived) {',
    "            btnArchive.classList.add('bg-emerald-500/10', 'text-emerald-400', 'border-emerald-500/20');",
    "            archiveLabel.textContent = 'Restaurar';",
    "            btnArchive.title = 'Restaurar este medicamento';",
    '        } else {',
    "            btnArchive.classList.add('bg-rose-500/10', 'text-rose-400', 'border-rose-500/20');",
    "            archiveLabel.textContent = 'Arquivar';",
    "            btnArchive.title = 'Arquivar (soft-delete) este medicamento';",
    '        }',
    '        btnArchive.onclick = () => _handleArchiveToggle(med, btnArchive, archiveLabel);',
    '    }',
    '',
    '    backdrop.classList.remove(\'hidden\');',
    '    drawer.classList.remove(\'hidden\');',
    '    if (window.lucide) window.lucide.createIcons();',
    '}',
].join('\n');

if (c.includes(oldDrawerOpen)) { c = c.replace(oldDrawerOpen, newDrawerOpen); console.log('3 ok'); }
else { console.log('3 FAIL'); }

// ─── 4. Adicionar _handleArchiveToggle após _openDrawer closure ──────────────
const afterOpenDrawer = 'function _renderDrawerBody(med) {';
const newArchiveHandler = [
    'async function _handleArchiveToggle(med, btn, labelEl) {',
    '    const isArchived = med.is_archived;',
    '    if (!isArchived) {',
    '        // Pede motivo',
    "        const reason = window.prompt('Motivo do arquivamento (obrigatório):');",
    "        if (!reason || !reason.trim()) return;",
    '        try {',
    '            btn.disabled = true;',
    "            labelEl.textContent = 'Arquivando…';",
    '            await archiveDocument(med.id, reason);',
    "            med.is_archived = true;",
    "            med.archived_reason = reason.trim();",
    "            if (window.showToast) window.showToast('Medicamento arquivado.', 'success');",
    '            // Recarrega a linha visível e atualiza o drawer',
    '            _loadPage(null, null);',
    '            document.getElementById(\'catalog-drawer\').classList.add(\'hidden\');',
    '            document.getElementById(\'catalog-drawer-backdrop\').classList.add(\'hidden\');',
    '        } catch (err) {',
    "            if (window.showToast) window.showToast('Erro: ' + err.message, 'error');",
    '        } finally {',
    '            btn.disabled = false;',
    '        }',
    '    } else {',
    '        // Restaurar',
    "        if (!confirm('Restaurar este medicamento?')) return;",
    '        try {',
    '            btn.disabled = true;',
    "            labelEl.textContent = 'Restaurando…';",
    '            await unarchiveDocument(med.id);',
    "            med.is_archived = false;",
    "            if (window.showToast) window.showToast('Medicamento restaurado.', 'success');",
    '            _loadPage(null, null);',
    '            document.getElementById(\'catalog-drawer\').classList.add(\'hidden\');',
    '            document.getElementById(\'catalog-drawer-backdrop\').classList.add(\'hidden\');',
    '        } catch (err) {',
    "            if (window.showToast) window.showToast('Erro: ' + err.message, 'error');",
    '        } finally {',
    '            btn.disabled = false;',
    '        }',
    '    }',
    '}',
    '',
    'function _renderDrawerBody(med) {',
].join('\n');

if (c.includes(afterOpenDrawer)) { c = c.replace(afterOpenDrawer, newArchiveHandler); console.log('4 ok'); }
else { console.log('4 FAIL'); }

fs.writeFileSync('public/uiadmin/templates/catalogExplorer.js', c, 'utf8');
console.log('patch complete');
