# Bulas da Anvisa (PDFs baixados à mão) — caminho em LOTE pelo GitHub

> **Caminho mais prático:** no sistema, Super Admin › Catálogo › **Bulas da Anvisa** (arrastar os PDFs ou vigiar a pasta Downloads; veja `docs/bulasmed-bulas.md`). Esta pasta + workflow serve para importar **muitos** arquivos de uma vez.

Esta pasta recebe os PDFs de bula que **você baixa pelo navegador** no Bulário da Anvisa. O sistema **não acessa** o site da Anvisa (ele bloqueia robôs). O workflow **Importar bulas da Anvisa** lê os PDFs daqui, extrai o texto (sem IA, sem custo) e grava no banco de bulas. Na receita, o card do medicamento passa a mostrar a bula **da Anvisa** (fonte oficial) no lugar da do BulasMed.

## Passo a passo
1. Abra o Bulário Eletrônico: https://consultas.anvisa.gov.br/#/bulario/ e pesquise o medicamento.
2. Baixe a **"Bula do profissional"** (PDF). Pode salvar com o nome que quiser.
3. No GitHub, abra esta pasta (`bulas-anvisa`) → **Add file → Upload files** → arraste os PDFs → *Commit changes* (na branch `main`).
4. Aba **Actions** → **Importar bulas da Anvisa (PDFs enviados à mão)** → *Run workflow*.
   - Primeiro com **gravar desligado** (simulação): o resumo mostra, para cada PDF, o nome, o registro, a data da bula e quantos medicamentos do catálogo ele atende.
   - Conferiu? Rode de novo com **gravar ligado**.
5. A bula aparece na barra lateral da receita (clique no card do medicamento) depois que a tela nova estiver publicada.

## Regras
- O PDF precisa ter o **número de registro** (ex.: "Registro: 1.2110.0433"); sem ele a bula **não é importada** (o resumo avisa).
- O sistema liga a bula ao medicamento pelos **9 primeiros dígitos do registro** do catálogo (CMED). Medicamentos digitados à mão (sem catálogo) continuam com a bula do BulasMed.
- Reimportar o mesmo PDF **não duplica** (mesmo registro e data de aprovação = mesmo documento). Bula mais nova do mesmo registro vira outro documento e a tela mostra a de data mais recente.
- Cuidado com o tamanho do repositório: cada PDF tem de 0,3 a 3 MB. Mantenha só o que precisa e, depois de importar, pode apagar o PDF da pasta (o texto já está no banco).
- Para desfazer uma importação: apagar o documento em `bula_texts` (SuperAdmin).
