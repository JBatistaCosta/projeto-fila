#!/usr/bin/env python3
"""Gráfico: velocidade de reprodução da fala x taxa de acerto do ditado. Entrada: JSONs de `avaliar.mjs --curva` (um por voz).
Uso: python3 grafico_velocidade.py saida.png voz1=curva1.json voz2=curva2.json"""
import json, sys
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
saida, pares = sys.argv[1], [a.split("=", 1) for a in sys.argv[2:]]
fig, ax = plt.subplots(1, 2, figsize=(11, 4.2), dpi=120, sharey=True)
cores = ["#1f6feb", "#d1572f", "#2a9d5b"]
for i, (nome, arq) in enumerate(pares):
    d = json.load(open(arq)); x = [p["fator"] for p in d]
    ax[0].plot(x, [100 * p["itens"] for p in d], "o-", color=cores[i % 3], label=nome)
    ax[1].plot(x, [100 * p["palavras"] for p in d], "s--", color=cores[i % 3], label=nome)
ax[0].set_title("Exame + valor certos (o que importa)"); ax[1].set_title("Palavras certas")
for a in ax:
    a.axvline(1.0, color="#999", lw=1, ls=":"); a.set_xlabel("Velocidade da fala (1,0 = normal; 1,6 = 60% mais rápida)"); a.grid(alpha=.3); a.set_ylim(0, 100)
ax[0].set_ylabel("Acerto (%)"); ax[0].legend(title="Voz sintética")
fig.suptitle("Ditado (Vosk pt-BR offline): velocidade da fala x taxa de acerto", fontsize=12)
fig.tight_layout(); fig.savefig(saida)
