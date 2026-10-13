# Instruções para assistentes de IA

## Integração Certillion (assinatura digital ICP-Brasil)
Ao trabalhar na integração com a API Certillion (`functions/signing/certillion.js` e relacionados), seguir:
- Regras (R1–R16): docs/certillion/certillion-skill.md
- Guia conceitual: docs/certillion/certillion-api-reference.md
- Problemas e diagnóstico: docs/certillion/certillion-troubleshooting.md
- Schema (fonte canônica de endpoints, campos e erros): docs/certillion/certillion-openapi.yaml
- Exemplos de código (Node.js): docs/certillion/certillion-examples-nodejs.md
A skill define as regras; o schema é a fonte de verdade para campos e tipos. Manter `CERTILLION_ENV='test'` até haver chave de produção.

## Assinatura digital das receitas (visão geral do projeto)
Ver docs/receita-assinatura-digital.md. O servidor nunca guarda certificado nem senha de médico; `assinatura.verificada=true` só é gravado depois do verificador (`functions/signing/verify.js`) aprovar.
