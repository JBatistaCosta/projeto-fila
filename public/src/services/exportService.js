// src/services/exportService.js
// Serviço de Exportação — TISS XML + BPA Texto Posicional

/**
 * Gera XML no padrão TISS (Troca de Informação em Saúde Suplementar)
 * a partir do espelho de faturamento.
 *
 * @param {Object} billingData — Dados do espelho da conta
 * @param {Object} config — Configuração institucional (CNES, nome, etc.)
 * @returns {string} XML string no formato TISS
 */
export function generateTISS(billingData, config = {}) {
    const records = billingData.records || [];
    const cnes = config.cnes || config.CNES || '0000000';
    const institutionName = config.nomeInstituicao || config.institutionName || 'INSTITUICAO';
    const cnpj = config.cnpj || '00000000000000';
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 8);
    const seqNumber = String(Date.now()).slice(-12).padStart(12, '0');

    // Count billable items
    let totalGuias = 0;
    let totalValor = 0;

    const guiasXML = records.map((r, idx) => {
        const items = r.billing_items || [];
        if (items.length === 0 && !r.procedimento_sigtap && !r.procedimento_principal) return '';

        totalGuias++;
        const guiaNum = String(idx + 1).padStart(8, '0');

        // Patient data
        const patientName = sanitizeXML(r.name || r.patientName || 'PACIENTE');
        const cpf = (r.cpf || '').replace(/\D/g, '').padStart(11, '0');
        const cns = (r.cns || r.cartaoSus || '').replace(/\D/g, '');

        // Professional data
        const doctorName = sanitizeXML(r.doctorName || r.attendedBy || 'PROFISSIONAL');
        const councilAcronym = r.councilCustomAcronym || r.councilAcronym || 'CRM';
        const councilNumber = (r.councilNumber || r.doctorCRM || '').replace(/\D/g, '');
        const cbo = r.doctorCbo || '225125';

        // Dates
        const parseTs = (ts) => ts ? (ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts)) : now;
        const entryDate = parseTs(r.triageTimestamp || r.admissionDate || r.createdAt || r.timestamp);
        const exitDate = parseTs(r.finishTimestamp || r.dischargeDate);
        const entryStr = entryDate.toISOString().slice(0, 10);
        const exitStr = exitDate.toISOString().slice(0, 10);

        // CID
        const cid = r.diagnostico_cid || r.cid || r.cid10 || '';

        // Build procedures
        const allProcs = [];

        // Main procedure
        const mainProc = r.procedimento_sigtap || r.procedimento_principal || '';
        if (mainProc) {
            allProcs.push({ code: mainProc, qty: 1, value: 0 });
        }

        // Secondary procedures
        (r.procedimentos_secundarios || []).forEach(p => {
            allProcs.push({ code: p.code, qty: p.qty || 1, value: parseFloat(p.value) || 0 });
        });

        // Billing items
        items.forEach(item => {
            allProcs.push({
                code: item.code || '',
                qty: parseInt(item.qty) || 1,
                value: parseFloat(item.value) || 0,
                type: item.type
            });
        });

        const proceduresXML = allProcs.map((p, pi) => {
            const subtotal = (p.value || 0) * (p.qty || 1);
            totalValor += subtotal;
            return `
                <ans:procedimentoExecutado>
                    <ans:sequencialItem>${pi + 1}</ans:sequencialItem>
                    <ans:dataExecucao>${exitStr}</ans:dataExecucao>
                    <ans:codigoProcedimento>
                        <ans:codigoTabela>${p.type === 'tuss' ? '22' : '19'}</ans:codigoTabela>
                        <ans:codigoProcedimento>${sanitizeXML(p.code)}</ans:codigoProcedimento>
                    </ans:codigoProcedimento>
                    <ans:quantidadeExecutada>${p.qty || 1}</ans:quantidadeExecutada>
                    <ans:valorUnitario>${(p.value || 0).toFixed(2)}</ans:valorUnitario>
                    <ans:valorTotal>${subtotal.toFixed(2)}</ans:valorTotal>
                </ans:procedimentoExecutado>`;
        }).join('');

        return `
            <ans:guiaSP-SADT>
                <ans:cabecalhoGuia>
                    <ans:registroANS>${cnes}</ans:registroANS>
                    <ans:numeroGuiaPrestador>${guiaNum}</ans:numeroGuiaPrestador>
                </ans:cabecalhoGuia>
                <ans:dadosBeneficiario>
                    <ans:numeroCarteira>${cns || cpf}</ans:numeroCarteira>
                    <ans:nomeBeneficiario>${patientName}</ans:nomeBeneficiario>
                </ans:dadosBeneficiario>
                <ans:dadosSolicitante>
                    <ans:contratadoSolicitante>
                        <ans:codigoPrestadorNaOperadora>${cnes}</ans:codigoPrestadorNaOperadora>
                        <ans:nomeContratado>${sanitizeXML(institutionName)}</ans:nomeContratado>
                    </ans:contratadoSolicitante>
                    <ans:profissionalSolicitante>
                        <ans:nomeProfissional>${doctorName}</ans:nomeProfissional>
                        <ans:conselhoProfissional>${councilAcronym}</ans:conselhoProfissional>
                        <ans:numeroConselhoProfissional>${councilNumber}</ans:numeroConselhoProfissional>
                        <ans:CBOS>${cbo}</ans:CBOS>
                    </ans:profissionalSolicitante>
                </ans:dadosSolicitante>
                <ans:dadosAtendimento>
                    <ans:tipoAtendimento>01</ans:tipoAtendimento>
                    <ans:indicacaoClinica>${cid ? sanitizeXML(cid) : 'NAO INFORMADO'}</ans:indicacaoClinica>
                </ans:dadosAtendimento>
                <ans:procedimentosExecutados>
                    ${proceduresXML}
                </ans:procedimentosExecutados>
                <ans:valorTotal>
                    <ans:valorProcedimentos>${allProcs.reduce((s, p) => s + (p.value || 0) * (p.qty || 1), 0).toFixed(2)}</ans:valorProcedimentos>
                    <ans:valorTotal>${allProcs.reduce((s, p) => s + (p.value || 0) * (p.qty || 1), 0).toFixed(2)}</ans:valorTotal>
                </ans:valorTotal>
            </ans:guiaSP-SADT>`;
    }).filter(Boolean).join('');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ans:mensagemTISS xmlns:ans="http://www.ans.gov.br/padroes/tiss/schemas"
    xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
    <ans:cabecalho>
        <ans:identificacaoTransacao>
            <ans:tipoTransacao>ENVIO_LOTE_GUIAS</ans:tipoTransacao>
            <ans:sequencialTransacao>${seqNumber}</ans:sequencialTransacao>
            <ans:dataRegistroTransacao>${dateStr}</ans:dataRegistroTransacao>
            <ans:horaRegistroTransacao>${timeStr}</ans:horaRegistroTransacao>
        </ans:identificacaoTransacao>
        <ans:origem>
            <ans:identificacaoPrestador>
                <ans:CNPJ>${cnpj}</ans:CNPJ>
            </ans:identificacaoPrestador>
        </ans:origem>
        <ans:versaoPadrao>3.05.00</ans:versaoPadrao>
    </ans:cabecalho>
    <ans:prestadorParaOperadora>
        <ans:loteGuias>
            <ans:numeroLote>${seqNumber}</ans:numeroLote>
            <ans:guiasTISS>
                ${guiasXML}
            </ans:guiasTISS>
        </ans:loteGuias>
    </ans:prestadorParaOperadora>
    <ans:epilogo>
        <ans:hash>HASH_PLACEHOLDER</ans:hash>
    </ans:epilogo>
</ans:mensagemTISS>`;

    return xml;
}


/**
 * Gera arquivo BPA (Boletim de Produção Ambulatorial) no formato texto posicional
 * exigido pelo SIA/SUS para importação no sistema BPA Magnético.
 *
 * Layout: BPA-i (individualizado) — 320 caracteres por linha
 *
 * @param {Object} billingData — Dados do faturamento ambulatorial
 * @param {Object} config — Configuração institucional (CNES, UF, município, etc.)
 * @param {number} month — Mês de competência (1-12)
 * @param {number} year — Ano de competência (YYYY)
 * @returns {string} Texto posicional no formato BPA-i
 */
export function generateBPA(billingData, config = {}, month, year) {
    const records = billingData.records || [];
    const cnes = (config.cnes || config.CNES || '0000000').padEnd(7, ' ').slice(0, 7);
    const uf = (config.uf || config.UF || '00').padEnd(2, ' ').slice(0, 2);
    const municipio = (config.codigoMunicipio || config.municipio || '000000').padEnd(6, '0').slice(0, 6);
    const competencia = `${String(year)}${String(month).padStart(2, '0')}`;

    const lines = [];

    // ── HEADER (Registro 01) ──
    // Pos 1-2: Tipo registro "01"
    // Pos 3-8: Competência AAAAMM
    // Pos 9-15: CNES
    // Pos 16-75: Nome do estabelecimento
    // Pos 76-77: Sigla UF
    // Pos 78-83: Código município IBGE
    // Pos 84-97: Órgão de saúde
    // Pos 98-107: CNPJ Órgão
    const nomeEstab = padRight(config.nomeInstituicao || config.institutionName || 'ESTABELECIMENTO', 60);
    const orgaoSaude = padRight(config.orgaoSaude || 'SECRETARIA DE SAUDE', 14);
    const cnpjOrgao = padRight(config.cnpjOrgao || '', 10);

    const header = '01'               // 1-2   tipo
        + competencia                  // 3-8   competência
        + cnes                         // 9-15  CNES
        + nomeEstab                    // 16-75 nome
        + uf                           // 76-77 UF
        + municipio                    // 78-83 município
        + orgaoSaude                   // 84-97 órgão
        + cnpjOrgao;                   // 98-107 CNPJ

    lines.push(padRight(header, 320));

    // ── DATA LINES (Registro 03 — BPA-i individualizado) ──
    let seqNum = 0;
    records.forEach(r => {
        const hasCid = r.diagnostico_cid || r.cid || r.cid10 || '';
        const mainProc = r.procedimento_sigtap || r.procedure_code || '';
        if (!mainProc) return; // Skip records without procedure

        seqNum++;

        // Patient data
        const cns = padRight((r.cns || r.cartaoSus || '').replace(/\D/g, ''), 15);
        const cpf = padRight((r.cpf || '').replace(/\D/g, ''), 11);
        const patientName = padRight(normalizeText(r.name || 'PACIENTE'), 30);
        const sexo = (r.sexo || r.gender || 'I').charAt(0).toUpperCase(); // M/F/I
        const nascimento = formatBPADate(r.birthDate || r.dataNascimento);

        // Professional data
        const cbo = padRight(r.doctorCbo || '225125', 6);
        const councilNumber = padRight((r.councilNumber || r.doctorCRM || '').replace(/\D/g, ''), 13);
        const profName = padRight(normalizeText(r.doctorName || r.attendedBy || 'PROFISSIONAL'), 30);

        // Procedure data
        const procCode = padRight(mainProc.replace(/\D/g, ''), 10);
        const cidCode = padRight((hasCid).replace(/[^A-Za-z0-9]/g, ''), 4);
        const quantity = padLeft('1', 6);

        // Dates
        const parseTs = (ts) => ts ? (ts.seconds ? new Date(ts.seconds * 1000) : new Date(ts)) : new Date();
        const attendDate = parseTs(r.finishTimestamp || r.timestamp);
        const dateAtend = `${String(attendDate.getFullYear())}${String(attendDate.getMonth() + 1).padStart(2, '0')}${String(attendDate.getDate()).padStart(2, '0')}`;

        // Seq
        const seq = padLeft(String(seqNum), 10);

        // Build line: Registro 03 — BPA-i
        // Each field padded to its spec width
        const line = '03'              // 1-2    tipo registro
            + cnes                     // 3-9    CNES
            + competencia              // 10-15  competência
            + cbo                      // 16-21  CBO
            + dateAtend                // 22-29  data atendimento AAAAMMDD
            + seq                      // 30-39  folha/sequencial
            + padRight('BPA', 3)       // 40-42  tipo folha
            + procCode                 // 43-52  código procedimento
            + cidCode                  // 53-56  CID-10
            + sexo                     // 57     sexo
            + padRight(uf, 3)          // 58-60  IBGE residência (UF)
            + padRight(municipio, 6)   // 61-66  IBGE residência (município)
            + cns                      // 67-81  CNS paciente
            + patientName              // 82-111 nome paciente
            + nascimento               // 112-119 data nascimento
            + cpf                      // 120-130 CPF
            + quantity                 // 131-136 quantidade
            + padRight('', 3)          // 137-139 CID secundário
            + councilNumber            // 140-152 número conselho profissional
            + profName                 // 153-182 nome profissional
            + padRight('', 138);       // 183-320 complemento / reserva

        lines.push(line.slice(0, 320));
    });

    // ── FOOTER (Registro 99) ──
    const footer = '99'
        + competencia
        + cnes
        + padLeft(String(seqNum), 10)
        + padRight('', 291);

    lines.push(footer.slice(0, 320));

    return lines.join('\r\n');
}


// ── HELPERS ──────────────────────────────────────────────────────

function sanitizeXML(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function normalizeText(str) {
    if (!str) return '';
    return String(str)
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .replace(/[^A-Z0-9 ]/g, '');
}

function padRight(str, len) {
    return String(str || '').padEnd(len, ' ').slice(0, len);
}

function padLeft(str, len) {
    return String(str || '').padStart(len, '0').slice(0, len);
}

function formatBPADate(dateVal) {
    if (!dateVal) return '00000000';
    const d = dateVal.seconds ? new Date(dateVal.seconds * 1000) : new Date(dateVal);
    if (isNaN(d.getTime())) return '00000000';
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}


/**
 * Downloads a file with the given content to the user's computer.
 * @param {string} content — File content
 * @param {string} filename — Suggested file name
 * @param {string} mimeType — MIME type
 */
export function downloadFile(content, filename, mimeType = 'application/octet-stream') {
    const blob = new Blob([content], { type: mimeType });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
}
