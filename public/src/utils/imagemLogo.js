// Imagens do cabeçalho da receita (módulo Prescrição): validação e redução no navegador antes de enviar.
// A validação é pura (tem teste); a redução usa canvas e só roda no navegador.

export const TIPOS_IMAGEM = ['image/png', 'image/jpeg', 'image/webp'];
export const MAX_BYTES_ORIGINAL = 5 * 1024 * 1024;   // arquivo escolhido
export const LADO_MAXIMO = 480;                       // px do maior lado depois de reduzir (basta para o cabeçalho impresso)

/** Mensagem de erro, ou '' se a imagem serve. */
export function validarImagem(arquivo) {
    if (!arquivo) return 'Escolha uma imagem.';
    if (!TIPOS_IMAGEM.includes(arquivo.type)) return 'Use uma imagem PNG, JPEG ou WEBP.';
    if (arquivo.size > MAX_BYTES_ORIGINAL) return 'A imagem passa de 5 MB. Escolha uma menor.';
    return '';
}

/** Novo tamanho mantendo a proporção, sem ampliar. */
export function tamanhoReduzido(largura, altura, maximo = LADO_MAXIMO) {
    const maior = Math.max(largura, altura);
    if (!maior || maior <= maximo) return { largura, altura };
    const f = maximo / maior;
    return { largura: Math.max(1, Math.round(largura * f)), altura: Math.max(1, Math.round(altura * f)) };
}

/** Reduz a imagem (PNG continua PNG para guardar transparência; o resto vira JPEG). Devolve um Blob. */
export async function reduzirImagem(arquivo, maximo = LADO_MAXIMO) {
    const erro = validarImagem(arquivo);
    if (erro) throw new Error(erro);
    const bmp = await createImageBitmap(arquivo);
    const { largura, altura } = tamanhoReduzido(bmp.width, bmp.height, maximo);
    const canvas = document.createElement('canvas');
    canvas.width = largura; canvas.height = altura;
    const ctx = canvas.getContext('2d');
    const png = arquivo.type === 'image/png';
    if (!png) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, largura, altura); }   // JPEG não tem transparência
    ctx.drawImage(bmp, 0, 0, largura, altura);
    bmp.close?.();
    const blob = await new Promise((res) => canvas.toBlob(res, png ? 'image/png' : 'image/jpeg', 0.9));
    if (!blob) throw new Error('Não foi possível preparar a imagem.');
    return blob;
}
