import { db } from '../config/firebase.js';
import { collection, query, where, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const CACHE_KEY_PREFIX = 'ironhealth_sus_data_';

export const SusDataService = {
    /**
     * Busca a versão mais recente dos dados oficiais na coleção 'official_table_versions'.
     */
    async fetchData(fileType) { // 'sus_cbos', 'cid_10', 'sigtap', 'tuss'
        try {
            // 1. Fetch metadata from Firestore — prefere versão marcada como ativa
            const versionsRef = collection(db, 'official_table_versions');

            // Primeiro: tenta buscar a versão explicitamente marcada como ativa
            const qActive = query(versionsRef,
                where('type', '==', fileType),
                where('is_active', '==', true),
                limit(1)
            );
            let qSnap = await getDocs(qActive);

            // Fallback: versão mais recente (comportamento legado)
            if (qSnap.empty) {
                const qLatest = query(versionsRef, where('type', '==', fileType), orderBy('updatedAt', 'desc'), limit(1));
                qSnap = await getDocs(qLatest);
            }

            if (qSnap.empty) {
                console.warn(`[SusDataService] Nenhuma versão de '${fileType}' encontrada no Firestore.`);
                return [];
            }

            const fileMeta = qSnap.docs[0].data();

            if (!fileMeta || !fileMeta.url) {
                console.warn(`[SusDataService] URL ausente no documento de '${fileType}'.`);
                return [];
            }

            const currentVersion = fileMeta.version || 1;
            const cacheKeyVersion = `${CACHE_KEY_PREFIX}${fileType}_version`;
            const cacheKeyData = `${CACHE_KEY_PREFIX}${fileType}_data`;

            const cachedVersion = localStorage.getItem(cacheKeyVersion);

            // 2. Compara versão e lê do cache local (se aplicável)
            if (cachedVersion && parseInt(cachedVersion) === currentVersion) {
                const cachedDataStr = localStorage.getItem(cacheKeyData);
                if (cachedDataStr) {
                    console.log(`[Cache Hit] Utilizando arquivo ${fileType} versão ${currentVersion} do local storage.`);
                    return JSON.parse(cachedDataStr);
                }
            }

            // 3. Cache Miss ou Versão Desatualizada: Baixar JSON
            console.log(`[Cache Miss] Baixando ${fileType} versão ${currentVersion} do Firebase Storage...`);
            const response = await fetch(fileMeta.url);

            if (!response.ok) {
                throw new Error(`Falha ao baixar JSON de ${fileMeta.url}`);
            }

            const jsonData = await response.json();

            // 4. Salvar novo dado e versão no cache
            try {
                localStorage.setItem(cacheKeyData, JSON.stringify(jsonData));
                localStorage.setItem(cacheKeyVersion, currentVersion.toString());
            } catch (quotaExceededError) {
                console.warn('[SusDataService] LocalStorage limit exceeded. Data won\'t be cached, but is available for current session.');
            }

            return jsonData;

        } catch (error) {
            console.error(`Erro ao buscar dados SUS (${fileType}):`, error);
            // Fallback
            const cacheKeyData = `${CACHE_KEY_PREFIX}${fileType}_data`;
            const cachedDataStr = localStorage.getItem(cacheKeyData);
            if (cachedDataStr) {
                return JSON.parse(cachedDataStr);
            }
            return [];
        }
    },

    /**
     * Busca o SIGTAP específico para o Mês e Ano de uma data.
     * Caso não encontre a competência exata, faz fallback para o mais recente.
     */
    async getSigtapByDate(dateString) {
        if (!dateString) return await this.fetchData('sigtap');

        try {
            const dateObj = new Date(dateString);
            const mes = String(dateObj.getMonth() + 1).padStart(2, '0');
            const ano = String(dateObj.getFullYear());

            const fileType = 'sigtap';
            const versionsRef = collection(db, 'official_table_versions');

            // Procura a versão exata do Mês/Ano
            const q = query(
                versionsRef,
                where('type', '==', fileType),
                where('mes_referencia', '==', mes),
                where('ano_referencia', '==', ano),
                orderBy('updatedAt', 'desc'),
                limit(1)
            );

            const qSnap = await getDocs(q);

            if (qSnap.empty) {
                console.warn(`[SusDataService] SIGTAP de competência ${mes}/${ano} não encontrado. Fazendo fallback para o mais recente.`);
                return await this.fetchData('sigtap');
            }

            const fileMeta = qSnap.docs[0].data();
            const competenceKey = `${fileType}_${ano}_${mes}`;
            const currentVersion = fileMeta.version || 1;

            const cacheKeyVersion = `${CACHE_KEY_PREFIX}${competenceKey}_version`;
            const cacheKeyData = `${CACHE_KEY_PREFIX}${competenceKey}_data`;

            const cachedVersion = localStorage.getItem(cacheKeyVersion);

            if (cachedVersion && parseInt(cachedVersion) === currentVersion) {
                const cachedDataStr = localStorage.getItem(cacheKeyData);
                if (cachedDataStr) {
                    console.log(`[Cache Hit] Utilizando ${competenceKey} versão ${currentVersion}.`);
                    return JSON.parse(cachedDataStr);
                }
            }

            console.log(`[Cache Miss] Baixando ${competenceKey} versão ${currentVersion} do Storage...`);
            const response = await fetch(fileMeta.url);

            if (!response.ok) throw new Error(`Falha ao baixar JSON de ${fileMeta.url}`);

            const jsonData = await response.json();

            try {
                localStorage.setItem(cacheKeyData, JSON.stringify(jsonData));
                localStorage.setItem(cacheKeyVersion, currentVersion.toString());
            } catch (e) { /* ignore quota */ }

            return jsonData;

        } catch (error) {
            console.error(`Erro ao buscar SIGTAP por data (${dateString}):`, error);
            // Extremo Fallback
            return await this.fetchData('sigtap');
        }
    },

    /**
     * Busca na coleção official_table_versions o documento exato para o período
     * passado (mês e ano) e retorna APENAS a URL do JSON (como requisitado).
     */
    async fetchSigtapByCompetence(mes, ano) {
        try {
            const mesStr = String(mes).padStart(2, '0');
            const anoStr = String(ano);

            const versionsRef = collection(db, 'official_table_versions');
            const q = query(
                versionsRef,
                where('type', '==', 'sigtap'),
                where('mes_referencia', '==', mesStr),
                where('ano_referencia', '==', anoStr),
                limit(1)
            );

            const qSnap = await getDocs(q);
            if (qSnap.empty) {
                console.warn(`[fetchSigtapByCompetence] SIGTAP de ${mesStr}/${anoStr} não encontrado.`);
                return null;
            }

            return qSnap.docs[0].data().url;

        } catch (error) {
            console.error(`[fetchSigtapByCompetence] Erro:`, error);
            return null;
        }
    },

    async getCbos() {
        return await this.fetchData('sus_cbos');
    }
};
