# Análise do corpus `cmed.presentation` (Fase 0)

**Data:** 2026-05-15
**Profiles lidos:** 24.664
**Apresentações únicas:** 13.936
**Tokens únicos (case-insensitive):** 1.346

## Estatística-chave: long tail enorme

| Top N apresentações | % do catálogo coberto |
|---|---|
| 10 | 2.1% |
| 50 | 5.9% |
| 100 | 8.9% |
| 500 | 21.7% |
| 1000 | 31.4% |

**Conclusão:** não existem "templates dominantes". Pattern matching por template inteiro é inviável. **A estratégia correta é dicionário de tokens** + gramática simples (prefixo concentração → forma+modificadores+via → stack de embalagem → sufixo X N).

## Gramática observada

```
<concentração> [<forma_base>] [<modificadores>...] [<via>] <stack_embalagem> X <quantidade>
```

Exemplos:
- `10 mg Com Rev CT BL AL AL X 30` (96 ocorrências, top #1)
- `40 mg Com Rev Lib Retard CT BL AL AL X 28` (33×)
- `4,9 Mg/ml Sol Infus IV Cx 60 FA Plas Trans Sist Fech X 100 mL`

## Correções de premissas iniciais

| Premissa do plano | Realidade no corpus | Correção |
|---|---|---|
| `Compr` = Comprimido | `Com` (13.712×) é a forma dominante | Adicionar `COM`, manter `COMPR`/`CP` como aliases |
| `Lib Prol` único modificador de liberação | `Lib Retard` (603×), `Lib Len` (59×) também existem | Modificadores: Prolongada, Retardada, Lenta, Controlada, Imediata |
| Sub-vias só vêm da bula | `IV`, `IM`, `SC`, `IV/IM` aparecem na presentation | Capturar em `cmed.parsed.specific_routes` quando explícito |
| Materiais simples (`AL`, `Plas`) | `PVC/PVDC`, `PVC/PE/PVDC`, `AL/AL` são compostos meaningful | Dicionário separado de materiais compostos |
| `Dura` token isolado | `Cap Dura` (cápsula rígida) sempre pareado com `Cap` | Tratar como modificador composto `CAP DURA` → form_base=Cápsula, modifier=Dura |
| `Sist` desconhecido | `Sist Fech` = Sistema Fechado (relevante em infusões IV) | Acessório de bolsas/frascos de infusão |

## Tokens mais frequentes — classificação

### Forma base (form_base)
| Token | Count | Significado |
|---|---:|---|
| `Com` / `Cp` / `Compr` | 13.788 | Comprimido |
| `Sol` | 5.139 | Solução |
| `Cap` | 2.736 | Cápsula |
| `Po` / `Pó` | 1.648 | Pó |
| `Sus` / `Susp` | 931 | Suspensão |
| `Mole` | 557 | Cápsula Mole (sempre com `Cap`) |
| `Xpe` | 504 | Xarope |
| `Crem` | 462 | Creme |
| `Gel` | 378 | Gel |
| `Pom` | 327 | Pomada |
| `Emu` | 147 | Emulsão |
| `Gran` | 120 | Granulado |
| `Aer` | 72 | Aerossol |
| `Ades` | 81 | Adesivo (transdérmico) |

### Modificadores de forma (form_modifiers — múltiplos por item)
| Token | Count | Significado |
|---|---:|---|
| `Rev` | 8.893 | Revestido |
| `Dura` | 2.141 | Dura (sempre com Cap) |
| `Lib + Prol` | 1.223 | Liberação Prolongada |
| `Lib + Retard` | 603 | Liberação Retardada |
| `Lib + Len` | 59 | Liberação Lenta |
| `Liof` | 807 | Liofilizado |
| `Dil` | 692 | Diluível |
| `Mole` | 557 | Mole (sempre com Cap) |
| `Preenc/Preench` | 618 | Pré-Preenchida (seringa) |
| `Orodisp` | 327 | Orodispersível |
| `Mast` | 129 | Mastigável |
| `Disp` | 102 | Dispersível |
| `Efev` | 100 | Efervescente |
| `Frac` | 197 | Fracionável |
| `Sist + Fech` | 703 | Sistema Fechado |

### Via de administração — coarse (implicit_route)
| Token | Count | Significado |
|---|---:|---|
| `Inj` | 3.752 | injetável |
| `Or` | 1.180 | oral |
| `Infus` | 678 | infusão (subtipo de injetável) |
| `Derm` | 641 | cutânea/dermatológica |
| `Oft` | 347 | oftálmica |
| `Inal` | 220 | inalatória |
| `Subl` | 217 | sublingual |
| `Vag` | 123 | vaginal |
| `Nas` | 103 | nasal |
| `Top` | 74 | tópica |

### Via de administração — específica (specific_routes — array)
| Token | Count | Significado |
|---|---:|---|
| `IV` | 1.432 | Intravenosa |
| `IM` | 245 | Intramuscular |
| `SC` | 204 | Subcutânea |
| `IV/IM` | 94 | Ambas |
| `IM/IV` | 91 | Mesmo que IV/IM (normalizar) |
| `Inj/dil` | 59 | Injetável (forma diluída) |

### Embalagem externa (packaging.outer)
| Token | Count | Significado |
|---|---:|---|
| `CT` | 22.194 | Cartucho |
| `BL` | 15.316 | Blister |
| `CX` | 2.140 | Caixa |
| `Str` | 155 | Strip |
| `Env` | 461 | Envelope |
| `Emb` | 424 | Embalagem |

### Recipiente primário (packaging.primary)
| Token | Count | Significado |
|---|---:|---|
| `FR` | 3.423 | Frasco |
| `FA` | 2.453 | Frasco-Ampola |
| `Ser` | 1.122 | Seringa |
| `Amp` | 1.018 | Ampola |
| `BG` | 883 | Bisnaga |
| `Cop` | 520 | Copo (Medidor) |
| `Bols` | 406 | Bolsa |
| `TB` | 118 | Tubo |
| `Car` | 115 | Carpule |
| `Can` | 119 | Caneta |

### Material (packaging.material)
| Token | Count | Significado |
|---|---:|---|
| `AL` | 19.773 | Alumínio |
| `Plas` | 13.714 | Plástico (genérico) |
| `VD` | 4.721 | Vidro |
| `PVC` | 1.536 | PVC |
| `PE` | 289 | Polietileno |
| `PEAD` | 550 | Polietileno Alta Densidade |
| `PEBD` | 150 | Polietileno Baixa Densidade |
| `PP` | 177 | Polipropileno |
| `PET` | 249 | PET |
| `PVDC` | 726 | PVDC |

### Materiais compostos (preservar string inteira)
| Token | Count | Significado |
|---|---:|---|
| `PVC/PVDC` | 2.349 | PVC com PVDC |
| `AL/AL` | 797 | Alumínio em ambos os lados (blister barreira total) |
| `PVC/PE/PVDC` | 374 | Multi-laminado |
| `PVC/PCTFE` | 407 | PVC com PCTFE |
| `PEAD/PEBD` | 61 | Polietileno alta + baixa densidade |

### Cor / transparência (container_color)
| Token | Count | Significado |
|---|---:|---|
| `Trans` | 10.641 | Transparente |
| `Opc` | 4.658 | Opaco |
| `Amb` | 2.157 | Âmbar → fotossensível |
| `Inc` | 615 | Incolor |
| `Transl` | 66 | Translúcido |

### Acessórios (accessories — array)
| Token | Count | Significado |
|---|---:|---|
| `Got` | 858 | Conta-Gotas |
| `Aplic` | 344 | Aplicador |
| `Dos` | 330 | Dosador |
| `Preench` | 102 | Pré-Preenchida |
| `Agu` | 208 | Agulha |
| `Med` | 80 | Medidor (copo) |
| `Sist Fech` | 703 | Sistema Fechado |
| `Segurança` | 164 | Dispositivo de Segurança |

## Tokens a IGNORAR (separadores e unidades)

- `x` (24.210) — separador "X N" antes da quantidade
- `+` (7.161) — separador de composição em associações
- `/` (177) — separador interno
- `mg`, `ml`, `g`, `mcg`, `ui` — unidades já capturadas em concentration/unit_volume
- `mg/ml`, `mg/g`, `mcg/ml`, `ui/ml`, `ui/g` — unidades compostas (idem)
- Tokens numéricos puros (`10`, `30`, `100`...)
- `10mg`, `5mg`, `1g` etc. — fragmentos com unidade colada (já capturados)

## Tokens que vão para telemetria (não classificados ainda)

A v1 vai ignorar e logar em `cmed_unknown_tokens`:
- `len` (59) — possivelmente "Lente" ou "Lenta" (context-dependent)
- `sabor` (114) — Com Sabor (feature, talvez novo campo `flavored`)
- `capi` (80) — "Capilar" (uso capilar, talvez novo campo)
- `dessec` (65) — Dessecante (sílica gel dentro da embalagem)
- `c/` (90) — "com" — preposição para acessório seguinte
- `hosp` (190) — "Hospitalar" — talvez `hospital_only` redundante
- `fech` (509) — geralmente parte de `Sist Fech` (já capturado como composto)
- `envol` (161) — Envoltório (variante de embalagem)

## Decisões de design baseadas no corpus

1. **Parser em camadas**: primeiro tokens compostos (greedy, prioridade), depois isolados.
2. **Materiais compostos preservam string** (não decompõem em "PVC" + "/" + "PVDC"). Lookup direto no dicionário.
3. **AL AL e AL Plas** são padrões duplos — material principal + material secundário (selagem). Capturar como `material: 'Alumínio'`, `material_secondary: 'Alumínio'`.
4. **Concentração e quantidade** são extraídas por regex de prefixo/sufixo antes da tokenização do meio.
5. **`Cap Dura` / `Cap Mole`** são tokens compostos prioritários — `Dura`/`Mole` sozinhos sem `Cap` adjacente vão para telemetria.
6. **Sub-vias (IV/IM/SC) quando explícitas** populam `specific_routes` (camada granular) — alimentando `clinical.administration_route` automaticamente como sugestão (ainda passa por revisão SA).
