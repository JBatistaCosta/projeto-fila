#!/usr/bin/env python3
"""Experimento: reconhecer SÓ números/respostas (gramática pequena) em vez de nome de exame + número. Mede o acerto do valor.
Uso: python3 modo_numero.py --voz x.onnx --modelo vosk-model-small-pt-0.3 --saida modo-numero.json [--variacoes 4]"""
import argparse, json, os, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gerar_e_ouvir import sintetizar, tom_e_16k, ruido_e_volume, ouvir
from vosk import Model, KaldiRecognizer
from piper import PiperVoice, SynthesisConfig
AQUI = os.path.dirname(os.path.abspath(__file__))
FALAS = ['treze vírgula dois', 'quatorze vírgula oito', 'quarenta', 'trinta e oito vírgula cinco', 'duzentos e cinquenta mil', 'nove mil seiscentos e setenta', 'sete mil e quatrocentos',
         'oitenta e nove', 'dois vírgula cinco', 'zero vírgula oito', 'um vírgula dois', 'sete vírgula um', 'zero vírgula nove', 'noventa e cinco', 'cento e oitenta e dois', 'quarenta e dois',
         'cem', 'cento e dez', 'quarenta e cinco', 'quatro vírgula um', 'cento e quarenta', 'zero vírgula quatro', 'doze', 'vinte e dois', 'trinta', 'dezoito', 'cinco vírgula dois',
         'nove vírgula quatro', 'um vírgula nove', 'trinta e dois', 'doze quatrocentos e vinte', 'seis vírgula cinco', 'cento e vinte e cinco', 'cinquenta e um', 'vinte e nove vírgula cinco']
def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--voz", required=True); ap.add_argument("--modelo", required=True); ap.add_argument("--saida", required=True)
    ap.add_argument("--variacoes", type=int, default=4); ap.add_argument("--seed", type=int, default=7); a = ap.parse_args()
    rng = np.random.default_rng(a.seed)
    gram = subprocess.check_output(["node", os.path.join(AQUI, "gramatica.mjs"), "numeros"], stderr=subprocess.DEVNULL).decode()
    voz = PiperVoice.load(a.voz); modelo = Model(a.modelo)
    rn = KaldiRecognizer(modelo, 16000, gram); rn.SetWords(True)
    esperados = json.loads(subprocess.check_output(["node", os.path.join(AQUI, "frases-numero.mjs")] + FALAS, stderr=subprocess.DEVNULL))
    saida = []
    for fala, esp in zip(FALAS, esperados):
        for v in range(a.variacoes):
            p = dict(velocidade=1.0, tom=1.0, volume=1.0, snr=None) if v == 0 else dict(velocidade=float(rng.choice([0.8, 1.0, 1.2])), tom=float(rng.choice([0.9, 1.0, 1.1])), volume=float(rng.choice([0.3, 1.0, 1.0])), snr=(None if rng.random() < .5 else float(rng.choice([25, 15]))))
            x, sr = sintetizar(voz, fala, SynthesisConfig(length_scale=p["velocidade"], noise_scale=0.667, noise_w_scale=0.8))
            pcm = ruido_e_volume(tom_e_16k(x, sr, p["tom"]), p["volume"], p["snr"], rng)
            saida.append(dict(fala=fala, esperado=esp, params=p, n=ouvir(rn, pcm)))
    json.dump(saida, open(a.saida, "w"), ensure_ascii=False)
main()
