#!/usr/bin/env bash
# Seleciona as AC-Raiz (certificados autoassinados e de CA) entre os certificados baixados e as grava em PEM.
# Uso: scripts/select-icp-roots.sh <pasta-de-origem> <pasta-de-destino>
# Saída: tabela "arquivo | assunto | validade | SHA-256". Falha (exit 1) se nenhuma raiz válida for encontrada.
set -euo pipefail
SRC="${1:?pasta de origem}"; DST="${2:?pasta de destino}"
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
  fp=$(openssl x509 -in "$f" -inform "$fmt" -noout -fingerprint -sha256 | sed 's/^.*=//')
  name=$(echo "$fp" | tr -d ':' | cut -c1-16)
  out="$DST/icp-raiz-$name.pem"
  [ -f "$out" ] && continue                                                # já escolhida (duplicada)
  openssl x509 -in "$f" -inform "$fmt" -out "$out"
  end=$(openssl x509 -in "$f" -inform "$fmt" -noout -enddate | sed 's/^notAfter=//')
  echo "| $(basename "$out") | $subj | $end | $fp |"
  found=$((found+1))
done < <(find "$SRC" -type f \( -iname '*.crt' -o -iname '*.cer' -o -iname '*.pem' -o -iname '*.der' \) -print0)
[ "$found" -gt 0 ] || { echo "Nenhuma AC-Raiz válida encontrada." >&2; exit 1; }
