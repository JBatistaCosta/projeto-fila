#!/usr/bin/env bash
# Seleciona as AC-Raiz (certificados autoassinados e de CA) entre os certificados baixados e as grava em PEM.
# Uso: scripts/select-icp-roots.sh <pasta-de-origem> <pasta-de-destino>
# Variáveis: ICP_ROOT_VERSIONS (padrão "v5 v6 v12") = versões da AC-Raiz aceitas. v10 (SSL) e v11 (assinatura de código)
#            não servem para certificado de pessoa física e ficam de fora. ESPERADOS = lista de SHA-256 (separados por
#            vírgula, com ou sem ':') conferidos pelo usuário; se informada, falha quando uma raiz selecionada não estiver nela.
#            CROSS_DIR = pasta com certificados de AC subordinada baixados de OUTRO site (com TLS válido, p.ex. repositorio.serpro.gov.br).
#            Se informada, só entra a raiz que ASSINOU pelo menos um desses certificados: conferência cruzada, independente do download.
# Saída: tabela "arquivo | assunto | vence em | SHA-256 | SHA-1". Falha (exit 1) se nenhuma raiz válida for encontrada.
set -euo pipefail
SRC="${1:?pasta de origem}"; DST="${2:?pasta de destino}"
VERSIONS="${ICP_ROOT_VERSIONS:-v5 v6 v12}"
norm() { echo "$1" | tr -d ": \t" | tr "a-f" "A-F"; }
EXPECTED=""; for e in $(echo "${ESPERADOS:-}" | tr "," " "); do EXPECTED="$EXPECTED $(norm "$e")"; done
mkdir -p "$DST"
found=0
while IFS= read -r -d '' f; do
  # aceita DER ou PEM
  if openssl x509 -in "$f" -inform PEM -noout 2>/dev/null; then fmt=PEM
  elif openssl x509 -in "$f" -inform DER -noout 2>/dev/null; then fmt=DER
  else continue; fi
  subj=$(openssl x509 -in "$f" -inform "$fmt" -noout -subject -nameopt RFC2253 | sed 's/^subject=//')
  iss=$(openssl x509 -in "$f" -inform "$fmt" -noout -issuer -nameopt RFC2253 | sed 's/^issuer=//')
  [ "$subj" = "$iss" ] || continue                                         # só autoassinados (raízes)
  openssl x509 -in "$f" -inform "$fmt" -noout -ext basicConstraints 2>/dev/null | grep -q 'CA:TRUE' || continue
  openssl verify -CAfile <(openssl x509 -in "$f" -inform "$fmt") "$f" >/dev/null 2>&1 || \
    openssl verify -CAfile <(openssl x509 -in "$f" -inform "$fmt") <(openssl x509 -in "$f" -inform "$fmt") >/dev/null 2>&1 || continue
  openssl x509 -in "$f" -inform "$fmt" -noout -checkend 0 >/dev/null || { echo "ignorada (vencida): $f" >&2; continue; }
  # só as versões aceitas (v5, v6, v12): "Autoridade Certificadora Raiz Brasileira v5"
  ver=$(echo "$subj" | sed -n 's/.*Raiz Brasileira \(v[0-9]*\).*/\1/p')
  case " $VERSIONS " in *" $ver "*) ;; *) echo "ignorada (${ver:-versão desconhecida}, finalidade não é assinatura de documentos): $(basename "$f")" >&2; continue;; esac
  cruzada="-"
  if [ -n "${CROSS_DIR:-}" ]; then
    cruzada="NAO"
    for c in "$CROSS_DIR"/*; do
      [ -f "$c" ] || continue
      if openssl x509 -in "$c" -inform DER -out /tmp/cross.pem 2>/dev/null || openssl x509 -in "$c" -inform PEM -out /tmp/cross.pem 2>/dev/null; then
        if openssl verify -no_check_time -purpose any -CAfile <(openssl x509 -in "$f" -inform "$fmt") /tmp/cross.pem >/dev/null 2>&1; then cruzada="SIM:$(basename "$c")"; break; fi
      fi
    done
    [ "$cruzada" = "NAO" ] && { echo "ignorada (${ver}: nenhuma AC subordinada de outro site foi assinada por ela; não confirmada): $(basename "$f")" >&2; continue; }
  fi
  fp=$(openssl x509 -in "$f" -inform "$fmt" -noout -fingerprint -sha256 | sed 's/^.*=//')
  sha1=$(openssl x509 -in "$f" -inform "$fmt" -noout -fingerprint -sha1 | sed 's/^.*=//')
  if [ -n "$EXPECTED" ]; then
    case " $EXPECTED " in *" $(norm "$fp") "*) ;; *) echo "ERRO: SHA-256 $fp ($ver) não está na lista de esperados." >&2; exit 2;; esac
  fi
  name=$(echo "$fp" | tr -d ':' | cut -c1-16)
  out="$DST/icp-raiz-$name.pem"
  [ -f "$out" ] && continue                                                # já escolhida (duplicada)
  openssl x509 -in "$f" -inform "$fmt" -out "$out"
  end=$(openssl x509 -in "$f" -inform "$fmt" -noout -enddate | sed 's/^notAfter=//')
  echo "| $(basename "$out") | $subj | $end | $fp | $sha1 | $cruzada |"
  found=$((found+1))
done < <(find "$SRC" -type f \( -iname '*.crt' -o -iname '*.cer' -o -iname '*.pem' -o -iname '*.der' \) -print0)
[ "$found" -gt 0 ] || { echo "Nenhuma AC-Raiz válida encontrada." >&2; exit 1; }
