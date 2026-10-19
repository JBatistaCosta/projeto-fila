// src/prescricaoApp.js — página prescricao.html: módulo de prescrição exclusivo do médico, sem vínculo de unidade.
// Os "locais de atendimento" cadastrados aqui só personalizam o cabeçalho da receita (nome, endereço, telefone).
import { auth } from './config/firebase.js';
import { onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import { state } from './core/firebaseConfig.js';
import { escapeHtml as esc } from './utils/escapeHtml.js';
import { Toast } from './ui/toast.js';
import { PrescriptionModal } from './ui/PrescriptionModal.js';
import { carregarProfissional, salvarProfissional, listarLocais, salvarLocal, excluirLocal } from './services/medicoSoloService.js';
import { validarLocal, validarProfissional, localParaConfig, escolherLocal, normalizarLocal, dadosParaReceita } from './utils/locaisMedico.js';

const CHAVE_LOCAL = 'prescricao_local_id';
const el = (id) => document.getElementById(id);
const lerStorage = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const gravarStorage = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sem armazenamento: segue sem lembrar */ } };

const app = { user: null, profissional: {}, locais: [], localId: '', editandoId: null };

/** O motor de receita lê o profissional de "doctorSettings"; aqui ele vem do perfil do médico (vale em qualquer computador). */
function sincronizarDoctorSettings(p) {
    let atual = {};
    try { atual = JSON.parse(localStorage.getItem('doctorSettings') || '{}'); } catch { /* recomeça */ }
    gravarStorage('doctorSettings', JSON.stringify({ ...atual, ...dadosParaReceita(p) }));   // sem e-mail nem telefone pessoal
}

const campo = (id, rotulo, valor = '', extra = '') =>
    `<label class="campo">${rotulo}<input id="${id}" value="${esc(valor)}" ${extra}></label>`;

function htmlProfissional() {
    const p = app.profissional;
    const completo = validarProfissional(p).length === 0;
    return `<section class="card">
        <h2>Meu cadastro</h2>
        <p class="ajuda">Nome, conselho e UF aparecem como emitente na receita. E-mail e telefone pessoal são só para o sistema falar com você: <b>nunca</b> saem na receita. ${completo ? '' : 'Preencha para liberar a prescrição.'}</p>
        <div class="grade">
            ${campo('p-name', 'Nome completo', p.name)}
            ${campo('p-crm', 'Número do CRM', p.crm)}
            ${campo('p-uf', 'UF do CRM', p.uf, 'maxlength="2"')}
            ${campo('p-council', 'Conselho (se não for CRM)', p.councilCustomAcronym, 'placeholder="CRM"')}
            ${campo('p-cpf', 'CPF (opcional)', p.cpf)}
            ${campo('p-email', 'E-mail de contato', p.email, 'type="email"')}
            ${campo('p-tel', 'Telefone pessoal (não vai na receita)', p.telefone_contato, 'type="tel"')}
        </div>
        <div class="linhas"><button class="btn prim" id="btn-salvar-prof">Salvar dados</button></div>
    </section>`;
}

function htmlLocais() {
    const lista = app.locais.map(l => `
        <div class="local ${l.id === app.localId ? 'ativo' : ''}">
            <div><b>${esc(l.nome)}</b>
                <span>${esc(l.endereco)}${l.cidade ? ' — ' + esc(l.cidade) : ''}${l.uf ? '/' + esc(l.uf) : ''}</span>
                <span>Tel.: ${esc(l.contato1)}${l.contato2 ? ' · ' + esc(l.contato2) : ''}${l.cnes ? ' · CNES ' + esc(l.cnes) : ''}</span></div>
            <div class="linhas" style="margin:0">
                ${l.id === app.localId ? '<b style="color:#1d4ed8;font-size:12px">Em uso</b>' : `<button class="btn" data-usar="${esc(l.id)}">Usar</button>`}
                <button class="btn" data-editar="${esc(l.id)}">Editar</button>
                <button class="btn perigo" data-excluir="${esc(l.id)}">Excluir</button>
            </div>
        </div>`).join('');
    const e = app.editandoId === 'novo' ? {} : (app.locais.find(l => l.id === app.editandoId) || null);
    const form = e ? `<div style="margin-top:12px">
        <div class="grade">
            ${campo('l-nome', 'Nome do local *', e.nome, 'placeholder="Ex.: Consultório Centro"')}
            <div class="largo">${campo('l-endereco', 'Endereço *', e.endereco)}</div>
            ${campo('l-cidade', 'Cidade', e.cidade)}
            ${campo('l-uf', 'UF', e.uf, 'maxlength="2"')}
            ${campo('l-contato1', 'Telefone *', e.contato1)}
            ${campo('l-contato2', 'Outro telefone', e.contato2)}
            ${campo('l-cnes', 'CNES (se houver)', e.cnes)}
            ${campo('l-mantenedora', 'Linha superior do cabeçalho (opcional)', e.mantenedora)}
            ${campo('l-secundaria', 'Segunda linha do cabeçalho (opcional)', e.secundaria)}
        </div>
        <div class="linhas"><button class="btn prim" id="btn-salvar-local">Salvar local</button><button class="btn" id="btn-cancelar-local">Cancelar</button></div>
    </div>` : `<div class="linhas"><button class="btn" id="btn-novo-local">+ Novo local</button></div>`;
    return `<section class="card">
        <h2>Meus locais de atendimento</h2>
        <p class="ajuda">Servem só para personalizar o cabeçalho da receita (nome, endereço e telefone). Não dão acesso a nenhuma unidade.</p>
        ${lista || '<p class="ajuda">Nenhum local cadastrado ainda.</p>'}
        ${form}
    </section>`;
}

function htmlReceita() {
    const pronto = validarProfissional(app.profissional).length === 0 && !!escolherLocal(app.locais, app.localId);
    return `<section class="card">
        <h2>Receita</h2>
        <p class="ajuda">Monte a receita, imprima ou copie o texto para o prontuário. A receita não fica ligada a nenhum atendimento de unidade.</p>
        <div class="linhas"><button class="btn prim" id="btn-nova-receita" ${pronto ? '' : 'disabled'}>Nova receita</button></div>
        ${pronto ? '' : '<div class="aviso">Para prescrever, preencha seus dados profissionais e cadastre ao menos um local de atendimento.</div>'}
        <div class="aviso">Sem unidade não há QR de verificação nem vínculo com prontuário: a receita sai para assinatura manuscrita.</div>
    </section>`;
}

function desenhar() {
    el('conteudo').innerHTML = htmlReceita() + htmlLocais() + htmlProfissional();
    ligar();
}

function ligar() {
    el('btn-nova-receita')?.addEventListener('click', novaReceita);
    el('btn-salvar-prof')?.addEventListener('click', async () => {
        const dados = { name: el('p-name').value, crm: el('p-crm').value, uf: el('p-uf').value, councilCustomAcronym: el('p-council').value, cpf: el('p-cpf').value, email: el('p-email').value, telefone_contato: el('p-tel').value };
        const problemas = validarProfissional(dados);
        if (problemas.length) return Toast.error(problemas[0]);
        try {
            app.profissional = await salvarProfissional(app.user.uid, dados);
            sincronizarDoctorSettings(app.profissional);
            Toast.success('Dados salvos.');
            desenhar();
        } catch (e) { console.error(e); Toast.error('Não foi possível salvar. Tente de novo.'); }
    });
    el('btn-novo-local')?.addEventListener('click', () => { app.editandoId = 'novo'; desenhar(); });
    el('btn-cancelar-local')?.addEventListener('click', () => { app.editandoId = null; desenhar(); });
    el('btn-salvar-local')?.addEventListener('click', async () => {
        const dados = normalizarLocal({
            nome: el('l-nome').value, endereco: el('l-endereco').value, cidade: el('l-cidade').value, uf: el('l-uf').value,
            contato1: el('l-contato1').value, contato2: el('l-contato2').value, cnes: el('l-cnes').value,
            mantenedora: el('l-mantenedora').value, secundaria: el('l-secundaria').value,
        });
        const problemas = validarLocal(dados);
        if (problemas.length) return Toast.error(problemas[0]);
        try {
            const id = await salvarLocal(app.user.uid, dados, app.editandoId === 'novo' ? null : app.editandoId);
            app.locais = await listarLocais(app.user.uid);
            if (!app.localId) { app.localId = id; gravarStorage(CHAVE_LOCAL, id); }
            app.editandoId = null;
            Toast.success('Local salvo.');
            desenhar();
        } catch (e) { console.error(e); Toast.error('Não foi possível salvar o local.'); }
    });
    document.querySelectorAll('[data-usar]').forEach(b => b.addEventListener('click', () => { app.localId = b.dataset.usar; gravarStorage(CHAVE_LOCAL, app.localId); desenhar(); }));
    document.querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => { app.editandoId = b.dataset.editar; desenhar(); }));
    document.querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', async () => {
        const l = app.locais.find(x => x.id === b.dataset.excluir);
        if (!l || !confirm(`Excluir o local "${l.nome}"?`)) return;
        try {
            await excluirLocal(app.user.uid, l.id);
            app.locais = await listarLocais(app.user.uid);
            if (app.localId === l.id) { app.localId = escolherLocal(app.locais)?.id || ''; gravarStorage(CHAVE_LOCAL, app.localId); }
            desenhar();
        } catch (e) { console.error(e); Toast.error('Não foi possível excluir.'); }
    }));
}

/** Abre a receita com o cabeçalho do local escolhido, sem unidade (state.establishmentId = null). */
async function novaReceita() {
    const local = escolherLocal(app.locais, app.localId);
    if (!local || validarProfissional(app.profissional).length) return;
    const config = localParaConfig(local);
    state.establishmentId = null;
    state.config = config;
    state.user = { uid: app.user.uid, displayName: app.profissional.name, email: app.user.email, crm: app.profissional.crm, uf: app.profissional.uf };
    state.userDisplayName = app.profissional.name;
    sincronizarDoctorSettings(app.profissional);

    const modal = new PrescriptionModal(app.user.uid);
    modal.soloMode = true;
    modal.institutionOverride = config;
    try {
        await modal.init();
        modal.open({ id: 'novo', name: '', gender: '', cpf: '', weight: '', height: '', allergies: '', birthdate: '' });
    } catch (e) { console.error(e); Toast.error('Não foi possível abrir a receita.'); }
}

el('btn-sair').addEventListener('click', async () => { await signOut(auth); window.location.href = 'index.html'; });

onAuthStateChanged(auth, async (user) => {
    if (!user) { window.location.href = 'index.html'; return; }
    app.user = user;
    el('usuario').textContent = user.displayName || user.email || '';
    try {
        const [prof, locais] = await Promise.all([carregarProfissional(user.uid), listarLocais(user.uid)]);
        app.profissional = prof;
        app.locais = locais;
        app.localId = escolherLocal(locais, lerStorage(CHAVE_LOCAL))?.id || '';
        if (validarProfissional(prof).length === 0) sincronizarDoctorSettings(prof);
        desenhar();
    } catch (e) {
        console.error(e);
        el('conteudo').innerHTML = '<div class="card"><div class="aviso">Não foi possível carregar seus dados. Verifique a conexão e recarregue a página.</div></div>';
    }
});
