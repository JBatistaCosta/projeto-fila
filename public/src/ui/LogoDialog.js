// Janela "Logo em código": converte uma imagem em SVG (vetor, uma cor) ou cria um logo com texto e formas.
// Devolve o endereço `data:` que vai no mesmo campo do logo do local (não usa o Firebase Storage). Ver docs/logo-em-codigo.md.
import { vetorizar, vetorizarCores, montarLogoTexto, svgParaDataUri, FONTES_LOGO, FORMAS_LOGO } from '../utils/logoVetor.js';
import { lerPixels, imagemPequenaDataUri } from '../utils/logoNavegador.js';
import { validarImagem } from '../utils/imagemLogo.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kb = (n) => (n / 1024).toFixed(1).replace('.', ',') + ' KB';

const CSS = `
#lg-fundo{position:fixed;inset:0;z-index:10000;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px}
#lg-caixa{background:#fff;border-radius:12px;max-width:760px;width:100%;max-height:94vh;overflow:auto;padding:16px;box-shadow:0 20px 50px rgba(0,0,0,.35);font-size:14px;color:#0f172a}
#lg-caixa h2{margin:0 0 4px;font-size:18px}
#lg-caixa .lg-abas{display:flex;gap:6px;margin:10px 0;border-bottom:1px solid #e2e8f0}
#lg-caixa .lg-aba{border:0;background:none;padding:8px 12px;cursor:pointer;border-bottom:3px solid transparent;font-weight:600;color:#475569}
#lg-caixa .lg-aba.ativa{border-color:#2563eb;color:#1d4ed8}
#lg-caixa .lg-grade{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media(max-width:620px){#lg-caixa .lg-grade{grid-template-columns:1fr}}
#lg-caixa label{display:block;font-size:12px;color:#334155;margin-top:8px}
#lg-caixa input[type=text],#lg-caixa select{width:100%;padding:6px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px}
#lg-caixa .lg-prev{border:1px dashed #94a3b8;border-radius:8px;min-height:150px;display:flex;align-items:center;justify-content:center;background:#fff;padding:10px}
#lg-caixa .lg-prev img{max-width:100%;max-height:130px}
#lg-caixa .lg-ajuda{font-size:12px;color:#64748b;margin:4px 0}
#lg-caixa .lg-rodape{display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap}
#lg-caixa .lg-btn{border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:8px 14px;cursor:pointer;font-size:14px}
#lg-caixa .lg-btn.prim{background:#2563eb;color:#fff;border-color:#2563eb}
#lg-caixa .lg-btn:disabled{opacity:.5;cursor:not-allowed}
#lg-caixa .lg-erro{color:#b91c1c;font-size:13px;min-height:18px}`;

/**
 * Abre a janela. `arquivo` (opcional) já abre na aba de converter, com a imagem escolhida.
 * Devolve o `data:` do logo escolhido ou `null` se cancelar.
 */
export function abrirLogoDialog({ arquivo = null } = {}) {
    return new Promise((resolve) => {
        if (!document.getElementById('lg-css')) { const st = document.createElement('style'); st.id = 'lg-css'; st.textContent = CSS; document.head.appendChild(st); }
        const fundo = document.createElement('div');
        fundo.id = 'lg-fundo';
        fundo.innerHTML = `<div id="lg-caixa" role="dialog" aria-modal="true" aria-label="Logo em código">
            <h2>🎨 Logo em código</h2>
            <p class="lg-ajuda">O logo vira um desenho em código (SVG) guardado junto do seu local, sem enviar arquivo. Fica nítido na impressão, em qualquer tamanho.</p>
            <div class="lg-abas"><button type="button" class="lg-aba ativa" data-aba="conv">📷 Converter imagem</button><button type="button" class="lg-aba" data-aba="txt">✏️ Criar com texto</button></div>
            <div id="lg-conv">
              <div class="lg-grade"><div>
                <label>Imagem do logo (PNG, JPEG ou WEBP)<input type="file" id="lg-arq" accept="image/png,image/jpeg,image/webp"></label>
                <label>Modo
                  <select id="lg-modo"><option value="cores">Vetor colorido (SVG): várias cores ou tons de cinza</option><option value="vetor">Vetor de uma cor (SVG): texto e traços</option><option value="img">Imagem pequena: para foto ou muito detalhe</option></select></label>
                <div id="lg-opc-cores">
                  <label>Número de cores <input type="range" id="lg-ncores" min="2" max="8" value="6"><span class="lg-ajuda" id="lg-ncores-txt">6</span></label>
                  <label><input type="checkbox" id="lg-cinza"> Escala de cinza (tons de cinza em vez de cores)</label>
                  <label><input type="checkbox" id="lg-semfundo" checked> Tirar o fundo branco</label>
                  <label>Remover pontinhos menores que <input type="range" id="lg-min2" min="0" max="60" value="8"></label>
                  <label><input type="checkbox" id="lg-suave2"> Cantos arredondados (mais suave)</label>
                </div>
                <div id="lg-opc-vetor" hidden>
                  <label>Cor <select id="lg-cor"><option value="original">Cor da imagem</option><option value="#000000">Preto (melhor para impressão)</option><option value="#1e3a8a">Azul escuro</option><option value="#14532d">Verde escuro</option></select></label>
                  <label>Sensibilidade do preto <input type="range" id="lg-lim" min="40" max="220" value="128"><span class="lg-ajuda" id="lg-lim-txt">automática</span></label>
                  <label><input type="checkbox" id="lg-auto" checked> Escolher a sensibilidade sozinho</label>
                  <label>Remover pontinhos menores que <input type="range" id="lg-min" min="0" max="60" value="8"></label>
                  <label><input type="checkbox" id="lg-inv"> Logo clara em fundo escuro (inverter)</label>
                  <label><input type="checkbox" id="lg-suave"> Cantos arredondados (mais suave)</label>
                </div>
              </div><div><div class="lg-prev" id="lg-prev-conv"><span class="lg-ajuda">Escolha uma imagem para ver o resultado.</span></div><p class="lg-ajuda" id="lg-info-conv"></p></div></div>
            </div>
            <div id="lg-txt" hidden>
              <div class="lg-grade"><div>
                <label>Nome (texto principal)<input type="text" id="lg-t1" maxlength="40" placeholder="Ex.: Clínica Vida"></label>
                <label>Linha menor (opcional)<input type="text" id="lg-t2" maxlength="60" placeholder="Ex.: Cardiologia e Clínica Médica"></label>
                <label>Forma <select id="lg-forma">${Object.entries(FORMAS_LOGO).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
                <label>Letra <select id="lg-fonte">${Object.entries(FONTES_LOGO).map(([k, v]) => `<option value="${k}">${esc(v.rotulo)}</option>`).join('')}</select></label>
                <label>Cor <input type="color" id="lg-cor2" value="#0f172a"></label>
              </div><div><div class="lg-prev" id="lg-prev-txt"><span class="lg-ajuda">Digite o nome para ver o logo.</span></div><p class="lg-ajuda" id="lg-info-txt"></p></div></div>
            </div>
            <div class="lg-erro" id="lg-erro" role="alert"></div>
            <div class="lg-rodape"><button type="button" class="lg-btn" id="lg-cancelar">Cancelar</button><button type="button" class="lg-btn prim" id="lg-usar" disabled>Usar este logo</button></div>
        </div>`;
        document.body.appendChild(fundo);
        const $ = (id) => fundo.querySelector('#' + id);
        let aba = 'conv', resultado = '', pixels = null, temporizador = null, arq = null;

        const fechar = (valor) => { clearTimeout(temporizador); document.removeEventListener('keydown', teclas, true); fundo.remove(); resolve(valor); };
        const teclas = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); fechar(null); } };
        document.addEventListener('keydown', teclas, true);

        const mostrar = (alvo, uri, info) => {
            resultado = uri;
            $(`lg-prev-${alvo}`).innerHTML = uri ? `<img src="${esc(uri)}" alt="Prévia do logo">` : '<span class="lg-ajuda">Sem resultado.</span>';
            $(`lg-info-${alvo}`).textContent = info || '';
            $('lg-usar').disabled = !uri;
        };

        async function atualizarConversao() {
            $('lg-erro').textContent = '';
            if (!arq) return;
            try {
                const modo = $('lg-modo').value;
                $('lg-opc-cores').hidden = modo !== 'cores';
                $('lg-opc-vetor').hidden = modo !== 'vetor';
                if (modo === 'img') {
                    const uri = await imagemPequenaDataUri(arq);
                    return mostrar('conv', uri, `Imagem pequena guardada no banco: ${kb(uri.length)}. Cores mantidas.`);
                }
                if (!pixels) pixels = await lerPixels(arq);
                if (modo === 'cores') {
                    $('lg-ncores-txt').textContent = $('lg-ncores').value;
                    const r = vetorizarCores(pixels.rgba, pixels.w, pixels.h, { cores: Number($('lg-ncores').value), cinza: $('lg-cinza').checked, removerFundo: $('lg-semfundo').checked, suave: $('lg-suave2').checked, minArea: Number($('lg-min2').value) });
                    if (r.vazio) return mostrar('conv', '', 'Não achei desenho nesta imagem. Desmarque "Tirar o fundo branco" ou tente outra imagem.');
                    const uri = svgParaDataUri(r.svg);
                    if (!uri) return mostrar('conv', '', 'Não foi possível gerar o logo.');
                    return mostrar('conv', uri, `${r.cores} cores · ${r.aneis} contornos · ${kb(r.bytes)}${r.grande ? ' (grande: reduza as cores, ou use "Imagem pequena")' : ''}`);
                }
                const auto = $('lg-auto').checked;
                $('lg-lim-txt').textContent = auto ? 'automática' : $('lg-lim').value;
                $('lg-lim').disabled = auto;
                const r = vetorizar(pixels.rgba, pixels.w, pixels.h, {
                    limiar: auto ? null : Number($('lg-lim').value), inverter: $('lg-inv').checked, suave: $('lg-suave').checked,
                    cor: $('lg-cor').value, minArea: Number($('lg-min').value),
                });
                if (r.vazio) return mostrar('conv', '', 'Não achei desenho nesta imagem. Tente mudar a sensibilidade ou marcar "inverter".');
                const uri = svgParaDataUri(r.svg);
                if (!uri) return mostrar('conv', '', 'Não foi possível gerar o logo.');
                mostrar('conv', uri, `${r.aneis} contornos · ${kb(r.bytes)}${r.grande ? ' (grande: simplifique, ou use o modo "Imagem pequena")' : ''}`);
            } catch (e) { mostrar('conv', '', ''); $('lg-erro').textContent = e.message || 'Não foi possível ler a imagem.'; }
        }
        const agendar = () => { clearTimeout(temporizador); temporizador = setTimeout(atualizarConversao, 150); };

        function atualizarTexto() {
            $('lg-erro').textContent = '';
            const svg = montarLogoTexto({ texto: $('lg-t1').value, subtitulo: $('lg-t2').value, forma: $('lg-forma').value, fonte: $('lg-fonte').value, cor: $('lg-cor2').value });
            const uri = svg ? svgParaDataUri(svg) : '';
            mostrar('txt', uri, uri ? `Logo em código · ${kb(svg.length)}` : '');
        }

        fundo.querySelectorAll('.lg-aba').forEach(b => b.addEventListener('click', () => {
            aba = b.dataset.aba;
            fundo.querySelectorAll('.lg-aba').forEach(x => x.classList.toggle('ativa', x === b));
            $('lg-conv').hidden = aba !== 'conv'; $('lg-txt').hidden = aba !== 'txt';
            if (aba === 'conv') atualizarConversao(); else atualizarTexto();
        }));
        $('lg-arq').addEventListener('change', (ev) => {
            const f = ev.target.files?.[0]; if (!f) return;
            const erro = validarImagem(f);
            if (erro) { ev.target.value = ''; $('lg-erro').textContent = erro; return; }
            arq = f; pixels = null; agendar();
        });
        ['lg-modo', 'lg-cor', 'lg-lim', 'lg-auto', 'lg-min', 'lg-inv', 'lg-suave', 'lg-ncores', 'lg-cinza', 'lg-semfundo', 'lg-min2', 'lg-suave2'].forEach(id => $(id).addEventListener('input', agendar));
        ['lg-t1', 'lg-t2', 'lg-forma', 'lg-fonte', 'lg-cor2'].forEach(id => $(id).addEventListener('input', atualizarTexto));
        $('lg-cancelar').addEventListener('click', () => fechar(null));
        $('lg-usar').addEventListener('click', () => fechar(resultado || null));
        fundo.addEventListener('mousedown', (ev) => { if (ev.target === fundo) fechar(null); });

        if (arquivo) { const erro = validarImagem(arquivo); if (erro) $('lg-erro').textContent = erro; else { arq = arquivo; atualizarConversao(); } }
    });
}
