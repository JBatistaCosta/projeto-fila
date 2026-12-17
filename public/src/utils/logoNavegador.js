// Parte do logo em código que precisa do navegador (canvas): ler os pixels e, quando a imagem não serve para vetor
// (foto, várias cores), reduzi-la a uma imagem pequena em base64. Só roda no navegador; a lógica pura está em logoVetor.js.
import { MAX_CHARS_RASTER } from './logoVetor.js';
import { validarImagem } from './imagemLogo.js';

export const LADO_TRACADO = 480;   // maior lado, em pixels, usado para traçar os contornos

async function paraCanvas(arquivo, maximo) {
    const erro = validarImagem(arquivo);
    if (erro) throw new Error(erro);
    const bmp = await createImageBitmap(arquivo);
    const f = Math.min(1, maximo / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * f)), h = Math.max(1, Math.round(bmp.height * f));
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    return { canvas, ctx, w, h };
}

/** Pixels RGBA da imagem, reduzida para caber em `maximo` px. */
export async function lerPixels(arquivo, maximo = LADO_TRACADO) {
    const { ctx, w, h } = await paraCanvas(arquivo, maximo);
    return { rgba: ctx.getImageData(0, 0, w, h).data, w, h };
}

/** Imagem pequena em base64 (`data:image/png|jpeg`) que cabe no limite do banco. Tenta tamanhos e qualidades menores até caber. */
export async function imagemPequenaDataUri(arquivo) {
    const png = arquivo.type === 'image/png';
    for (const lado of [360, 280, 220, 160]) {
        const { canvas, ctx, w, h } = await paraCanvas(arquivo, lado);
        if (!png) {   // JPEG não tem transparência: põe fundo branco por baixo
            const t = document.createElement('canvas'); t.width = w; t.height = h;
            const c2 = t.getContext('2d'); c2.fillStyle = '#fff'; c2.fillRect(0, 0, w, h); c2.drawImage(canvas, 0, 0);
            for (const q of [0.85, 0.7, 0.55]) { const u = t.toDataURL('image/jpeg', q); if (u.length <= MAX_CHARS_RASTER) return u; }
        } else {
            const u = canvas.toDataURL('image/png');
            if (u.length <= MAX_CHARS_RASTER) return u;
            const t = document.createElement('canvas'); t.width = w; t.height = h;   // PNG grande demais: JPEG sobre branco
            const c2 = t.getContext('2d'); c2.fillStyle = '#fff'; c2.fillRect(0, 0, w, h); c2.drawImage(canvas, 0, 0);
            const j = t.toDataURL('image/jpeg', 0.8); if (j.length <= MAX_CHARS_RASTER) return j;
        }
        void ctx;
    }
    throw new Error('A imagem é detalhada demais para guardar no banco. Use "Converter em vetor" ou uma imagem mais simples.');
}
