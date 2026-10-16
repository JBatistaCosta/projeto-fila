// Grafia exata de marcas aprovada pelo João em 16/10/2026, a partir do nome no BulasMed (ver docs/bulasmed-bulas.md).
// Chave: nome da marca em minúsculas, sem acento, espaços simples. Só vale para o nome INTEIRO da marca.
// ⚠️ MANTER EM SYNC com public/src/data/brandSpelling.js (o teste medicalName.test.mjs confere).
const BRAND_SPELLING = {
    "altad": "AltaD",
    "ambisome": "AmBisome",
    "angipress cd": "Angipress CD",
    "ativb": "AtivB",
    "bebex ade": "Bebex ADE",
    "benefix": "BeneFix",
    "benicaranlo": "BenicarAnlo",
    "beriplex p/n": "Beriplex P/N",
    "betatrinta": "BetaTrinta",
    "bextra im/iv": "Bextra IM/IV",
    "cataflampro": "CataflamPRO",
    "cellcept": "CellCept",
    "coristina d pro": "Coristina d PRO",
    "cremefenergan": "CremeFenergan",
    "depura": "DePURA",
    "dexa-citoneurin nff": "Dexa-Citoneurin NFF",
    "fluquadri": "FluQuadri",
    "foq xr": "FoQ XR",
    "foritus": "ForITUs",
    "hederaflux": "HederaFlux",
    "ibanuno": "IbanUno",
    "lamitor cd": "Lamitor CD",
    "mabthera": "MabThera",
    "novorapid": "NovoRapid",
    "pantocal": "PantoCal",
    "paxil cr": "Paxil CR",
    "praiva": "PraIVA",
    "redoxon tripla acao cr": "Redoxon Tripla Ação CR",
    "refortrix ipv": "Refortrix IPV",
    "rinosoro sic": "Rinosoro SIC",
    "smofkabiven": "SmofKabiven",
    "somaflex ap": "Somaflex AP",
    "sonozzz": "SonoZzz",
    "teroquatro": "TeroQuatro",
    "torval cr": "Torval CR",
    "triploa": "TriploA",
    "winter ap": "Winter AP"
};

module.exports = { BRAND_SPELLING };
