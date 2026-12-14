#!/usr/bin/env python3
"""Compara o Whisper (faster-whisper, offline) com o Vosk no MESMO corpus sintético. Mesma geração de fala de gerar_e_ouvir.py.
Saída no mesmo formato (g = f = palavras do Whisper, l vazio), para o avaliar.mjs. Só frases sintéticas.
Uso: python3 whisper_ouvir.py --voz voz.onnx --modelo small --saida w.json [--variacoes 3] [--seed 1] [--dica]"""
import argparse, json, random, subprocess, sys, os
import numpy as np
from faster_whisper import WhisperModel
from piper import PiperVoice, SynthesisConfig
from gerar_e_ouvir import sintetizar, tom_e_16k, ruido_e_volume, AQUI

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voz", required=True); ap.add_argument("--modelo", default="small"); ap.add_argument("--saida", required=True)
    ap.add_argument("--variacoes", type=int, default=3); ap.add_argument("--seed", type=int, default=1); ap.add_argument("--dica", action="store_true")
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed); random.seed(a.seed)
    frases = json.loads(subprocess.check_output(["node", os.path.join(AQUI, "frases.mjs")], stderr=subprocess.DEVNULL))
    voz = PiperVoice.load(a.voz)
    wm = WhisperModel(a.modelo, device="cpu", compute_type="int8", cpu_threads=4)
    dica = "Exames de sangue: hemoglobina, hematócrito, leucócitos, plaquetas, TSH, T4 livre, glicemia, creatinina, ureia, colesterol total, HDL, LDL, triglicérides, TGO, TGP, GGT, PCR, VHS, ferritina, vitamina D, HbA1c." if a.dica else None
    saida = []
    for fr in frases:
        for v in range(a.variacoes):
            p = dict(velocidade=1.0, entonacao=0.667, ritmo=0.8, tom=1.0, volume=1.0, snr=None) if v == 0 else dict(
                velocidade=float(rng.choice([0.75, 0.9, 1.0, 1.15, 1.35])), entonacao=float(rng.choice([0.3, 0.667, 1.0, 1.3])), ritmo=float(rng.choice([0.4, 0.8, 1.2])),
                tom=float(rng.choice([0.85, 0.92, 1.0, 1.08, 1.18])), volume=float(rng.choice([0.15, 0.4, 1.0, 1.0])), snr=(None if rng.random() < .4 else float(rng.choice([25, 15, 8]))))
            cfg = SynthesisConfig(length_scale=p["velocidade"], noise_scale=p["entonacao"], noise_w_scale=p["ritmo"], normalize_audio=True)
            x, sr = sintetizar(voz, fr["fala"], cfg)
            pcm = ruido_e_volume(tom_e_16k(x, sr, p["tom"]), p["volume"], p["snr"], rng)
            segs, _ = wm.transcribe(pcm.astype(np.float32) / 32768.0, language="pt", beam_size=1, initial_prompt=dica, condition_on_previous_text=False)
            txt = " ".join(s.text.strip() for s in segs)
            pal = [{"w": w, "c": 1.0, "s": 0, "e": 0} for w in txt.split()]
            saida.append(dict(fala=fr["fala"], esperado=fr["esperado"], params=p, g=pal, f=pal, l=[]))
        print(fr["fala"], file=sys.stderr)
    json.dump(saida, open(a.saida, "w"), ensure_ascii=False)
if __name__ == "__main__":
    main()
