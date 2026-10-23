# Bulas do BulasMed (sincronização diária)

Workflow **Sincronizar bulas do BulasMed** (`.github/workflows/sync-bulasmed.yml`): todo dia (≈ 03:17 de Brasília) baixa de **bulas.med.br** a bula dos medicamentos de `medication_profiles` que **ainda não têm bula** (sem `bula_url`, `bula_anvisa_url` nem `bulasmed_url`).

## Como funciona
1. Baixa o `sitemap.xml` do site (≈ 9 mil produtos) e monta um índice por nome.
2. Varre os perfis sem bula (fora os que já foram tentados nos últimos 30 dias) e procura o produto pelo **nome comercial** (sem acento, sem concentração).
3. **Casamento seguro**: se o perfil tem `registro_anvisa`, a bula só é aceita se o **Reg. MS** dela (9 primeiros dígitos) bater; sem registro, só se houver **um único** produto com o mesmo nome (marcado `bulasmed_match: 'nome'`, menos confiável).
4. Salva o HTML da bula no Storage em `bulas_externas/{medId}/bulasmed_{id}.html` — **fora de `bulas/`**, portanto **não dispara a IA** — e grava no perfil `product_specific.bulasmed_url`, `bulasmed_download_url`, `bulasmed_id`, `bulasmed_match`, `bulasmed_status`, `bulasmed_fetched_at`.
5. Não achou/não confere: grava `bulasmed_status` (`nao_encontrada` / `sem_candidato`) e `bulasmed_tentativa_em`; só tenta de novo depois de 30 dias.

## Limites e boas maneiras
- Até **200 páginas por dia** (entrada `limite`), **1 página a cada 2 s**, User-Agent identificado. **Não usa a busca do site** (proibida no `robots.txt`).
- Se o site responder 403/429/5xx, o script **para** por aquele dia (aviso no resumo, sem falhar o job).
- Perfis sem nome comercial no catálogo não são encontrados.

## Rodar à mão
Actions → **Sincronizar bulas do BulasMed** → *Run workflow*. `dry_run = true` só lista o que seria gravado (nada é gravado). Local: `node scripts/sync-bulasmed.mjs --limite 10 --dry-run` (precisa de credenciais do Google).

## Atenção
- A bula do BulasMed é **referência secundária** (o próprio site diz que é um registro histórico e não substitui a bula do medicamento); a fonte oficial continua sendo a ANVISA. A tela mostra o aviso.
- O conteúdo é de terceiros e não localizei os termos de uso do site: uso interno, link de origem sempre visível. Se o BulasMed pedir para parar, desligue o workflow.
- Para desfazer: apagar `bulas_externas/` e os campos `product_specific.bulasmed_*`.
