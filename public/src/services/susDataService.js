import { db } from '../config/firebase.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

const CACHE_KEY_PREFIX = 'ironhealth_sus_data_';

export const SusDataService = {
    /**
     * Busca os dados oficiais (CBOs, CID-10, SIGTAP) com estratégia de Cache First.
     * 1. Lê a versão atual do Firestore (system_config/official_files).
     * 2. Compara com a versão salva no LocalStorage.
     * 3. Se for a mesma versão, usa do LocalStorage (rápido).
     * 4. Se a versão for mais nova no Firestore (ou não existir no LocalStorage), baixa o JSON da URL e salva no LocalStorage.
     */
    async fetchData(fileType) { // 'sus_cbos', 'cid_10', 'sigtap'
        try {
            // 1. Fetch metadata from Firestore
            const configRef = doc(db, 'system_config', 'official_files');
            const configSnap = await getDoc(configRef);

            if (!configSnap.exists()) {
                console.warn("Nenhum arquivo oficial configurado no Firestore.");
                return [];
            }

            const data = configSnap.data();
            const fileMeta = data[fileType];

            if (!fileMeta || !fileMeta.url) {
                console.warn(`Arquivo oficial do tipo '${fileType}' não encontrado na configuração.`);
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
                console.warn('LocalStorage limit exceeded. Data won\'t be cached, but is available for current session.');
            }

            return jsonData;

        } catch (error) {
            console.error(`Erro ao buscar dados SUS (${fileType}):`, error);
            // Fallback (tentar usar qualquer cache existente em caso de falta de internet ou erro do bucket)
            const cacheKeyData = `${CACHE_KEY_PREFIX}${fileType}_data`;
            const cachedDataStr = localStorage.getItem(cacheKeyData);
            if (cachedDataStr) {
                return JSON.parse(cachedDataStr);
            }
            return [];
        }
    },

    async getCbos() {
        return await this.fetchData('sus_cbos');
    }
};
