// src/utils/clinicaSalas.js
// Salas da clínica particular (etapa 2): consultório, sala de procedimento, sala odontológica. Ver docs/clinica-particular-plano.md.
// Bloqueios de horário (manutenção, limpeza) entram junto com a agenda (etapa 4).

export const TIPOS_SALA = ['consultorio', 'procedimento', 'exames', 'odontologica', 'outra'];
export const ROTULO_TIPO_SALA = { consultorio: 'Consultório', procedimento: 'Sala de procedimento', exames: 'Sala de exames', odontologica: 'Sala odontológica', outra: 'Outra' };
// Exames feitos em sala de exames (tipo 'exames'). Base para ligar o laudo ao exame da sala (etapa futura).
export const MODALIDADES_EXAME = [
    'ultrassonografia', 'endoscopia_digestiva', 'colonoscopia', 'eletrocardiograma', 'ecocardiograma', 'teste_ergometrico', 'holter', 'mapa',
    'espirometria', 'eletroencefalograma', 'eletroneuromiografia', 'audiometria', 'colposcopia', 'nasofibrolaringoscopia', 'broncoscopia',
    'cistoscopia', 'densitometria', 'mamografia', 'radiografia', 'tomografia', 'ressonancia', 'capilaroscopia',
];
export const ROTULO_MODALIDADE = {
    ultrassonografia: 'Ultrassonografia', endoscopia_digestiva: 'Endoscopia digestiva', colonoscopia: 'Colonoscopia', eletrocardiograma: 'Eletrocardiograma (ECG)',
    ecocardiograma: 'Ecocardiograma', teste_ergometrico: 'Teste ergométrico', holter: 'Holter', mapa: 'MAPA', espirometria: 'Espirometria',
    eletroencefalograma: 'Eletroencefalograma', eletroneuromiografia: 'Eletroneuromiografia', audiometria: 'Audiometria', colposcopia: 'Colposcopia',
    nasofibrolaringoscopia: 'Nasofibrolaringoscopia', broncoscopia: 'Broncoscopia', cistoscopia: 'Cistoscopia', densitometria: 'Densitometria óssea',
    mamografia: 'Mamografia', radiografia: 'Radiografia', tomografia: 'Tomografia', ressonancia: 'Ressonância magnética', capilaroscopia: 'Capilaroscopia',
};

export const EQUIPAMENTOS_SUGERIDOS = [
    'Maca', 'Cadeira odontológica', 'ECG', 'Oxímetro', 'Esfigmomanômetro', 'Balança', 'Régua antropométrica', 'Autoclave',
    'Foco cirúrgico', 'Nebulizador', 'Carro de emergência', 'Desfibrilador', 'Glicosímetro', 'Computador',
];

const so = (v) => String(v == null ? '' : v).trim();
const semAcento = (t) => so(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('pt-BR').replace(/\s+/g, ' ');

/** Normaliza o que veio do formulário. `equipamentos` aceita lista ou texto separado por vírgula/linha. */
export function normalizarSala(f = {}) {
    const bruto = Array.isArray(f.equipamentos) ? f.equipamentos : String(f.equipamentos || '').split(/[,\n;]/);
    const vistos = new Set();
    const equipamentos = [];
    for (const e of bruto.map(so).filter(Boolean)) {
        const k = semAcento(e);
        if (!vistos.has(k)) { vistos.add(k); equipamentos.push(e.slice(0, 40)); }
    }
    const tipo = TIPOS_SALA.includes(f.tipo) ? f.tipo : '';
    const sala = {
        nome: so(f.nome).slice(0, 60),
        tipo,
        ativa: f.ativa !== false,
        equipamentos: equipamentos.slice(0, 30),
        observacao: so(f.observacao).slice(0, 300),
    };
    // Exames realizados: só em sala de exames; aceita os da lista e outros digitados (lista ou texto separado por vírgula).
    if (tipo === 'exames') {
        const bruto2 = Array.isArray(f.modalidades) ? f.modalidades : String(f.modalidades || '').split(/[,\n;]/);
        const vistos2 = new Set();
        sala.modalidades = [];
        for (const m of bruto2.map(so).filter(Boolean)) {
            const k = semAcento(m);
            if (!vistos2.has(k)) { vistos2.add(k); sala.modalidades.push(MODALIDADES_EXAME.includes(m) ? m : m.slice(0, 40)); }
        }
        sala.modalidades = sala.modalidades.slice(0, 20);
    }
    return sala;
}

/** Erros da sala (lista vazia = pode salvar). `outras` = demais salas, para barrar nome repetido. */
export function validarSala(s, outras = []) {
    const erros = [];
    if (!s.nome) erros.push('Informe o nome da sala.');
    else if (outras.some((o) => semAcento(o.nome) === semAcento(s.nome))) erros.push('Já existe uma sala com esse nome.');
    if (!s.tipo) erros.push('Escolha o tipo da sala.');
    if (s.tipo === 'exames' && !(s.modalidades || []).length) erros.push('Marque pelo menos um exame realizado nesta sala.');
    return erros;
}

/** Ativas primeiro; depois por tipo e nome (ordem natural: "Sala 2" antes de "Sala 10"). */
export function ordenarSalas(salas) {
    const ordemTipo = (s) => TIPOS_SALA.indexOf(s.tipo);
    return [...salas].sort((a, b) => (b.ativa !== false) - (a.ativa !== false)
        || ordemTipo(a) - ordemTipo(b)
        || String(a.nome).localeCompare(String(b.nome), 'pt-BR', { numeric: true, sensitivity: 'base' }));
}

/** Resumo para listas: "3 ativas · 1 desativada". */
export function resumoSalas(salas) {
    const ativas = salas.filter((s) => s.ativa !== false).length, off = salas.length - ativas;
    return `${ativas} ativa${ativas === 1 ? '' : 's'}${off ? ` · ${off} desativada${off === 1 ? '' : 's'}` : ''}`;
}

/** Nome legível de um exame da sala (os da lista têm rótulo; os digitados aparecem como foram escritos). */
export const rotuloModalidade = (m) => ROTULO_MODALIDADE[m] || m;
