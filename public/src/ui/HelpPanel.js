// src/ui/HelpPanel.js
// Painel lateral de ajuda contextual reutilizável (singleton).
// Uso: HelpPanel.open('dcb') ou HelpPanel.open('dcb_excel')
// Pode ser instanciado de qualquer página/componente SA.

// ─── Conteúdo por tópico ─────────────────────────────────────────────────────
const TOPICS = {

    // ── DCB (visão geral) ─────────────────────────────────────────────────────
    dcb: {
        icon: '📋',
        title: 'DCB — Denominação Comum Brasileira',
        sections: [
            {
                heading: 'O que é a DCB?',
                body: `A DCB (Denominação Comum Brasileira) é a nomenclatura oficial das substâncias farmacêuticas
                       estabelecida pela <strong>ANVISA</strong>. É a referência primária deste sistema para nomes
                       canônicos de substâncias.`,
            },
            {
                heading: 'Como funciona no sistema',
                body: `Cada substância DCB gera um documento em <code>substances/dcb_{código}</code> no Firestore.
                       Produtos CMED importados são automaticamente vinculados à substância canônica pelo campo
                       <code>cmed.primary_substance_id</code>.`,
            },
            {
                heading: 'Versão vigente',
                body: `A ANVISA publica atualizações periódicas da lista DCB (xlsx). Sempre importe a versão
                       mais recente para manter o catálogo correto.`,
            },
        ],
        links: [
            { label: 'Lista DCB no site ANVISA', url: 'https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/dcb' },
            { label: 'Resolução RDC 1/2017 (DCB)', url: 'https://www.in.gov.br/materia/-/asset_publisher/Kujrw0TZC2Mb/content/id/19185920' },
            { label: 'Busca DCB (ANVISA)', url: 'https://consultas.anvisa.gov.br/#/bulario/' },
        ],
    },

    // ── DCB Excel ────────────────────────────────────────────────────────────
    dcb_excel: {
        icon: '📊',
        title: 'Importar DCB — formato Excel',
        sections: [
            {
                heading: 'Formato esperado',
                body: `O arquivo xlsx disponibilizado pela ANVISA normalmente tem duas colunas relevantes:<br>
                       <ul class="list-disc pl-5 mt-2 space-y-1">
                         <li><code>Código DCB</code> (ou "Código" / "Cod") — número com 4 dígitos</li>
                         <li><code>Denominação</code> (ou "Nome" / "Substância") — nome oficial PT-BR</li>
                       </ul>`,
            },
            {
                heading: 'Colunas detectadas automaticamente',
                body: `O sistema tenta detectar as colunas corretas automaticamente. Se a detecção falhar,
                       você pode selecionar manualmente qual coluna é "código" e qual é "nome" antes de confirmar.`,
            },
            {
                heading: 'Modo Force',
                body: `Por padrão, documentos DCB existentes com <code>source: 'manual'</code> não são sobrescritos.
                       Ative <strong>Forçar sobrescrita</strong> para atualizar todos os documentos, inclusive os aprovados manualmente.`,
            },
        ],
        links: [
            { label: 'Download DCB (ANVISA, xlsx)', url: 'https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/dcb' },
        ],
    },

    // ── DCB JSON ─────────────────────────────────────────────────────────────
    dcb_json: {
        icon: '🗂️',
        title: 'Importar DCB — formato JSON',
        sections: [
            {
                heading: 'Formato JSON esperado',
                body: `Array de objetos com campos <code>code</code> e <code>name</code>:<br>
                       <pre class="mt-2 p-2 bg-slate-900 rounded text-xs overflow-auto">[
  { "code": "0152", "name": "Insulina NPH" },
  { "code": "0001", "name": "Abacavir" },
  ...
]</pre>`,
            },
            {
                heading: 'Quando usar',
                body: `Use JSON quando você já processou o Excel externamente, ou quando está fazendo uma
                       atualização incremental com apenas algumas entradas novas/modificadas.`,
            },
        ],
        links: [
            { label: 'Download DCB (ANVISA)', url: 'https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/dcb' },
        ],
    },

    // ── CMED Import ──────────────────────────────────────────────────────────
    cmed_import: {
        icon: '💊',
        title: 'Importação CMED',
        sections: [
            {
                heading: 'O que é o CMED?',
                body: `O CMED (Câmara de Regulação do Mercado de Medicamentos) publica tabelas mensais com
                       todos os medicamentos registrados no Brasil, incluindo preços máximos ao consumidor (PMC).`,
            },
            {
                heading: 'Processo de importação',
                body: `<ol class="list-decimal pl-5 mt-2 space-y-1">
                         <li>Baixe o arquivo <strong>.xlsx</strong> da tabela vigente no site CMED/ANVISA</li>
                         <li>Faça upload aqui — o sistema processa a planilha e extrai produtos</li>
                         <li>Uma Cloud Function aplica transformações e cria/atualiza <code>medication_profiles</code></li>
                         <li>Produtos novos ficam com <code>enrichment_status: pending</code> até revisão IA</li>
                       </ol>`,
            },
            {
                heading: 'Atenção',
                body: `A importação pode levar vários minutos. Não feche a página durante o processamento.
                       O histórico de execuções fica em <code>batch_runs/</code> no Firestore.`,
            },
        ],
        links: [
            { label: 'CMED — lista de preços (ANVISA)', url: 'https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/cmed/precos' },
            { label: 'Tabela CMED (Excel, gov.br)', url: 'https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/cmed/precos' },
        ],
    },

    // ── Regras Alto Risco ────────────────────────────────────────────────────
    high_alert_rules: {
        icon: '🚨',
        title: 'Regras de Medicamentos de Alto Risco',
        sections: [
            {
                heading: 'Referências ISMP Brasil',
                body: `As listas de medicamentos potencialmente perigosos (MPP) são publicadas pelo
                       <strong>ISMP Brasil</strong> e pela <strong>ANVISA (RDC 36/2013)</strong>.
                       Mantemos essas regras configuráveis para refletir atualizações.`,
            },
            {
                heading: 'Tipos de regra',
                body: `<ul class="list-disc pl-5 mt-2 space-y-1">
                         <li><code>exact</code> — correspondência exata por nome</li>
                         <li><code>contains</code> — nome contém a substring</li>
                         <li><code>regex</code> — expressão regular</li>
                         <li><code>class</code> — classe terapêutica (ex: "insulinas")</li>
                       </ul>`,
            },
            {
                heading: 'Prioridade',
                body: `Overrides manuais por produto (em <code>medication_safety_overrides/</code>) sempre
                       prevalecem sobre as regras automáticas.`,
            },
        ],
        links: [
            { label: 'ISMP Brasil — Lista MPP', url: 'https://www.ismp-brasil.org/site/wp-content/uploads/2015/12/lista_medicamentos_alto_risco.pdf' },
            { label: 'ANVISA RDC 36/2013 (segurança hospitalar)', url: 'https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2013/rdc0036_25_07_2013.pdf' },
        ],
    },

    // ── Substâncias ───────────────────────────────────────────────────────────
    substances: {
        icon: '🧪',
        title: 'Coleção Canônica de Substâncias',
        sections: [
            {
                heading: 'Estrutura',
                body: `Cada documento em <code>substances/</code> representa uma substância única. O ID segue:
                       <ul class="list-disc pl-5 mt-2 space-y-1">
                         <li><code>dcb_{código}</code> — originada do DCB ANVISA (autoritativa)</li>
                         <li><code>der_{slug}</code> — derivada do CMED (candidata a revisão)</li>
                       </ul>`,
            },
            {
                heading: 'Aliases',
                body: `O campo <code>aliases</code> armazena variações de nome conhecidas. O pipeline ETL usa
                       esse array para vincular produtos CMED à substância canônica correta. Adicione aliases
                       quando identificar variações não detectadas.`,
            },
            {
                heading: 'Aprovação como canônica',
                body: `Substâncias <em>derivadas</em> (<code>source: derived_cmed</code>) podem ser promovidas para
                       <code>source: manual</code> após revisão humana. Isso impede que futuros reimports as sobrescrevam.`,
            },
        ],
        links: [
            { label: 'DCB — Página ANVISA', url: 'https://www.gov.br/anvisa/pt-br/assuntos/medicamentos/dcb' },
        ],
    },
};

// ─── Singleton HelpPanel ─────────────────────────────────────────────────────
let _panelEl = null;
let _currentTopic = null;
let _onClose = null;

function _ensurePanel() {
    if (_panelEl) return;

    _panelEl = document.createElement('div');
    _panelEl.id = 'help-panel-root';
    _panelEl.innerHTML = `
        <!-- Overlay -->
        <div id="help-overlay"
             class="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 transition-opacity duration-200 opacity-0 pointer-events-none">
        </div>
        <!-- Drawer -->
        <aside id="help-drawer"
               class="fixed top-0 right-0 h-full w-full max-w-md bg-slate-900 border-l border-slate-700
                      shadow-2xl z-50 flex flex-col translate-x-full transition-transform duration-300 ease-in-out">

            <!-- Header -->
            <div class="flex items-center justify-between px-5 py-4 border-b border-slate-700 shrink-0">
                <div class="flex items-center gap-2.5">
                    <span id="help-icon" class="text-2xl leading-none"></span>
                    <h2 id="help-title" class="text-base font-semibold text-white leading-tight"></h2>
                </div>
                <button id="help-close"
                        class="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400
                               hover:text-white hover:bg-slate-700 transition-colors shrink-0">
                    <i data-lucide="x" class="w-4 h-4"></i>
                </button>
            </div>

            <!-- Body (scrollable) -->
            <div id="help-body" class="flex-1 overflow-y-auto px-5 py-4 space-y-5 custom-scrollbar text-sm text-slate-300">
            </div>

            <!-- Footer links -->
            <div id="help-links" class="shrink-0 border-t border-slate-700 px-5 py-3 space-y-1.5">
            </div>
        </aside>
    `;
    document.body.appendChild(_panelEl);

    document.getElementById('help-close').addEventListener('click', HelpPanel.close);
    document.getElementById('help-overlay').addEventListener('click', HelpPanel.close);

    // keyboard esc
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && _currentTopic) HelpPanel.close();
    });
}

function _render(topicKey) {
    const topic = TOPICS[topicKey] || {
        icon: '❓',
        title: 'Ajuda',
        sections: [{ heading: 'Tópico não encontrado', body: `Não há ajuda disponível para "${topicKey}".` }],
        links: [],
    };

    document.getElementById('help-icon').textContent = topic.icon;
    document.getElementById('help-title').textContent = topic.title;

    document.getElementById('help-body').innerHTML = topic.sections.map(s => `
        <div>
            <h3 class="font-semibold text-white text-xs uppercase tracking-wider mb-2">${s.heading}</h3>
            <div class="text-slate-300 leading-relaxed">${s.body}</div>
        </div>
    `).join('<hr class="border-slate-700/60">');

    const linksEl = document.getElementById('help-links');
    if (topic.links?.length) {
        linksEl.innerHTML = `
            <p class="text-[10px] uppercase tracking-widest text-slate-500 font-semibold mb-1">Links úteis</p>
            ${topic.links.map(l => `
                <a href="${l.url}" target="_blank" rel="noopener noreferrer"
                   class="flex items-center gap-2 text-xs text-indigo-400 hover:text-indigo-300 hover:underline py-0.5">
                    <i data-lucide="external-link" class="w-3 h-3 shrink-0"></i>
                    ${l.label}
                </a>
            `).join('')}
        `;
        linksEl.classList.remove('hidden');
    } else {
        linksEl.innerHTML = '';
        linksEl.classList.add('hidden');
    }

    if (window.lucide) window.lucide.createIcons();
}

export const HelpPanel = {
    /**
     * Abre o painel com o tópico indicado.
     * @param {string} topicKey  — chave em TOPICS (ex: 'dcb', 'cmed_import')
     */
    open(topicKey) {
        _ensurePanel();
        _currentTopic = topicKey;

        _render(topicKey);

        requestAnimationFrame(() => {
            document.getElementById('help-overlay').classList.remove('opacity-0', 'pointer-events-none');
            document.getElementById('help-overlay').classList.add('opacity-100');
            document.getElementById('help-drawer').classList.remove('translate-x-full');
        });
    },

    close() {
        if (!_panelEl) return;
        _currentTopic = null;

        document.getElementById('help-overlay').classList.add('opacity-0', 'pointer-events-none');
        document.getElementById('help-overlay').classList.remove('opacity-100');
        document.getElementById('help-drawer').classList.add('translate-x-full');

        if (_onClose) { _onClose(); _onClose = null; }
    },

    /** Cria um botão "?" padronizado que abre o painel ao clicar. */
    createButton(topicKey, { title = 'Ajuda', size = 'sm' } = {}) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.title = title;
        btn.dataset.helpTopic = topicKey;
        const sz = size === 'xs' ? 'w-5 h-5 text-[11px]' : 'w-7 h-7 text-sm';
        btn.className = `${sz} flex items-center justify-center rounded-full border border-slate-600
                         text-slate-400 hover:text-white hover:border-indigo-500 hover:bg-indigo-950
                         transition-colors font-bold leading-none shrink-0`;
        btn.textContent = '?';
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            HelpPanel.open(topicKey);
        });
        return btn;
    },

    /** Lista todos os tópicos disponíveis (para debug / enumeração). */
    topics: Object.keys(TOPICS),
};

export default HelpPanel;
