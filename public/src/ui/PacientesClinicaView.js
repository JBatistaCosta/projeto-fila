// src/ui/PacientesClinicaView.js
// HTML dos pacientes da clínica (etapa 3a) e do log de acessos (só admin). Funções puras (string) para testar sem navegador.
// Na lista aparece só nome, idade e sexo (mínimo necessário); o resto abre na ficha, e a abertura vai para o log.
import { escapeHtml as esc } from '../utils/escapeHtml.js';
import { paginar } from '../utils/paginacao.js';
import { detalhePaciente, formatarNomePessoa, dataBR } from '../utils/pacientesMedico.js';

const nav = (pg, attr) => (pg.paginas > 1 ? `<div class="linhas">
    <button class="btn" data-${attr}="${pg.pagina - 1}" ${pg.pagina <= 1 ? 'disabled' : ''}>‹ Anterior</button>
    <span style="font-size:12px;color:#475569">${pg.de}–${pg.ate} de ${pg.total} · página ${pg.pagina}/${pg.paginas}</span>
    <button class="btn" data-${attr}="${pg.pagina + 1}" ${pg.pagina >= pg.paginas ? 'disabled' : ''}>Próxima ›</button></div>` : '');

/**
 * Cartão de pacientes: caixa de busca (a lista só aparece depois do Enter/Buscar) + resultados paginados.
 * @param {object} o
 * @param {Array|null} o.resultado null = ainda não buscou
 * @param {string} o.termo
 * @param {boolean} [o.truncado] busca devolveu o máximo de candidatos
 * @param {string} [o.erro] mensagem de busca inválida
 */
export function htmlPacientes({ resultado = null, termo = '', pagina = 1, truncado = false, erro = '', hoje = new Date() } = {}) {
    let corpo = '<p class="ajuda">Digite o nome (3 letras), CPF/CNS (6 números) ou nascimento e aperte Enter. A lista não aparece sozinha, por privacidade.</p>';
    if (erro) corpo = `<p class="ajuda" style="color:#b91c1c">${esc(erro)}</p>`;
    else if (resultado) {
        const pg = paginar(resultado, pagina);
        corpo = resultado.length
            ? pg.itens.map((p) => `<div class="hist" style="padding:8px 0;${p.arquivado ? 'opacity:.6' : ''}">
                <b>${esc(formatarNomePessoa(p.name))}</b>${p.arquivado ? ' · <i>arquivado</i>' : ''}
                <div style="font-size:12px;color:#475569">${esc(detalhePaciente(p, hoje) || 'sem idade/sexo informados')}</div>
                <div class="linhas" style="margin-top:6px"><button class="btn" data-abrir-paciente="${esc(p.id)}">Abrir ficha</button></div>
            </div>`).join('') + nav(pg, 'pag-pac') + (truncado ? '<p class="ajuda">Muitos resultados: digite mais letras para refinar.</p>' : '')
            : '<p class="ajuda">Nenhum paciente encontrado.</p>';
    }
    return `<div class="card"><h2>Pacientes</h2>
        <div class="linhas"><input id="busca-paciente" value="${esc(termo)}" placeholder="Nome, CPF, CNS ou nascimento" autocomplete="off" style="flex:1;min-width:200px">
        <button class="btn" id="btn-buscar-paciente">Buscar</button>
        <button class="btn prim" id="btn-novo-paciente">+ Cadastrar paciente</button></div>
        ${corpo}</div>`;
}

/** Ficha aberta (SweetAlert2): identificação e contato. Dado clínico fica para a etapa 3b. */
export function htmlFicha(p = {}, hoje = new Date()) {
    const linha = (rotulo, valor) => (valor ? `<div><b>${esc(rotulo)}:</b> ${esc(valor)}</div>` : '');
    const e = p.enderecoDet || {};
    const endereco = p.address || [e.logradouro, e.numero, e.bairro, e.cidade, e.uf].filter(Boolean).join(', ');
    return `<div style="text-align:left;font-size:13px;line-height:1.7">
        ${linha('Nome', formatarNomePessoa(p.name))}
        ${linha('Nascimento', [dataBR(p.birthdate), detalhePaciente({ birthdate: p.birthdate }, hoje)].filter(Boolean).join(' · '))}
        ${linha('Sexo', p.gender)}${linha('Mãe', p.nomeMae ? formatarNomePessoa(p.nomeMae) : '')}
        ${linha('CPF', p.cpf)}${linha('CNS', p.cns)}
        ${linha('Telefone', p.telefone ? p.telefone + (p.telefoneWhatsapp ? ' (WhatsApp)' : '') : '')}
        ${linha('E-mail', p.email)}${linha('Endereço', endereco)}
        ${linha('Contato de recado', [p.contatoNome, p.contatoParentesco, p.contatoTelefone].filter(Boolean).join(' · '))}
        ${p.arquivado ? '<div style="color:#b45309"><b>Cadastro arquivado</b></div>' : ''}
    </div>`;
}

const ROTULO_ACAO = { criou: 'cadastrou', editou: 'editou', arquivou: 'arquivou', reativou: 'reativou', abriu: 'abriu a ficha de', abriu_clinico: 'abriu dados clínicos de', editou_clinico: 'editou dados clínicos de' };

/** Log de acessos (só admin). `nomes` = { uid: e-mail/nome }. Nunca mostra conteúdo clínico: só quem, o quê e quando. */
export function htmlAcessos({ linhas = [], nomes = {}, pagina = 1 } = {}) {
    const pg = paginar(linhas, pagina);
    const quando = (t) => { const d = t?.toDate ? t.toDate() : (t?.seconds ? new Date(t.seconds * 1000) : null); return d ? d.toLocaleString('pt-BR') : '—'; };
    const itens = pg.itens.map((l) => `<div class="hist" style="padding:6px 0;font-size:13px">
        <b>${esc(nomes[l.uid] || l.uid || 'alguém')}</b> ${esc(ROTULO_ACAO[l.acao] || l.acao || '')} <b>${esc(l.nomePaciente ? formatarNomePessoa(l.nomePaciente) : 'paciente')}</b>
        <div style="font-size:12px;color:#475569">${esc(quando(l.em))}</div></div>`).join('');
    return `<div class="card"><h2>Acessos recentes</h2>
        <p class="ajuda">Só o administrador vê. Registra quem cadastrou, editou ou abriu a ficha de cada paciente (sem o conteúdo).</p>
        ${itens || '<p class="ajuda">Nenhum acesso registrado ainda.</p>'}${nav(pg, 'pag-acessos')}</div>`;
}
