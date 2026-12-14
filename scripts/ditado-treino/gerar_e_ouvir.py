#!/usr/bin/env python3
"""Gerador de fala sintética (Piper pt-BR, offline) com variação de velocidade, prosódia, tom, volume e ruído,
e reconhecimento com o MESMO modelo Vosk do app (restrito ao vocabulário + livre). Saída: JSON com palavras e confiança.
Uso: python3 gerar_e_ouvir.py --voz pt_BR-faber-medium.onnx --modelo vosk-model-small-pt-0.3 --saida resultados.json [--variacoes 8] [--seed 1]
Nada de áudio de paciente: só frases de teste sintéticas. Docs: docs/ditado-treino.md."""
import argparse, json, random, subprocess, wave, io, sys, os
import numpy as np
from vosk import Model, KaldiRecognizer, SetLogLevel
from piper import PiperVoice, SynthesisConfig
SetLogLevel(-1)
AQUI = os.path.dirname(os.path.abspath(__file__))

def sintetizar(voz, texto, cfg):
    partes = [c.audio_int16_array for c in voz.synthesize(texto, cfg)]
    return np.concatenate(partes), voz.config.sample_rate

def tom_e_16k(x, sr, fator_tom):
    """Muda o tom (reamostra) mantendo a duração (atempo) e leva a 16 kHz."""
    filtro = f"asetrate={int(sr*fator_tom)},aresample=16000,atempo={1/fator_tom:.4f}" if fator_tom != 1 else "aresample=16000"
    p = subprocess.run(["ffmpeg", "-loglevel", "error", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-", "-af", filtro, "-f", "s16le", "-ar", "16000", "-ac", "1", "-"],
                       input=x.astype(np.int16).tobytes(), capture_output=True, check=True)
    return np.frombuffer(p.stdout, dtype=np.int16)

def ruido_e_volume(x, volume, snr_db, rng):
    y = x.astype(np.float32) * volume
    if snr_db is not None:
        pot = float(np.mean(y**2)) + 1e-9
        y = y + rng.normal(0, np.sqrt(pot / 10**(snr_db/10)), y.shape).astype(np.float32)
    y = np.concatenate([np.zeros(6400, dtype=np.float32), y])   # 0,4 s de silêncio antes (microfone real nunca começa na primeira sílaba)
    return np.clip(y, -32768, 32767).astype(np.int16)

def ouvir(r, pcm):
    r.Reset()
    dados = pcm.tobytes()
    cauda = np.zeros(16000, dtype=np.int16).tobytes()   # 1 s de silêncio no fim fecha a frase
    for i in range(0, len(dados), 8000): r.AcceptWaveform(dados[i:i+8000])
    r.AcceptWaveform(cauda)
    res = json.loads(r.FinalResult())
    return [{"w": p["word"], "c": round(p["conf"], 3), "s": round(p["start"], 2), "e": round(p["end"], 2)} for p in res.get("result", [])]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voz", required=True); ap.add_argument("--modelo", required=True); ap.add_argument("--saida", required=True)
    ap.add_argument("--variacoes", type=int, default=8); ap.add_argument("--velocidades", help="varredura só de velocidade: lista de fatores de reprodução (ex.: 0.6,0.8,1,1.25,1.6); o resto fica fixo"); ap.add_argument("--seed", type=int, default=1)
    a = ap.parse_args()
    rng = np.random.default_rng(a.seed); random.seed(a.seed)
    frases = json.loads(subprocess.check_output(["node", os.path.join(AQUI, "frases.mjs")], stderr=subprocess.DEVNULL))
    gram = subprocess.check_output(["node", os.path.join(AQUI, "gramatica.mjs")], stderr=subprocess.DEVNULL).decode()
    gram_l = subprocess.check_output(["node", os.path.join(AQUI, "gramatica.mjs"), "letras"], stderr=subprocess.DEVNULL).decode()
    voz = PiperVoice.load(a.voz); modelo = Model(a.modelo)
    rg = KaldiRecognizer(modelo, 16000, gram); rl = KaldiRecognizer(modelo, 16000)   # criados uma vez (compilar a gramática é lento)
    rg.SetWords(True); rl.SetWords(True)
    rs = KaldiRecognizer(modelo, 16000, gram_l); rs.SetWords(True)   # só nomes de letras e dígitos (siglas)
    saida = []
    vels = [float(x) for x in a.velocidades.split(",")] if a.velocidades else None
    for fr in frases:
        for v in range(len(vels) if vels else a.variacoes):
            # v == 0: voz "padrão"; as outras sorteiam velocidade, variação de entonação, tom, volume e ruído
            p = dict(velocidade=round(1 / vels[v], 4), fator=vels[v], entonacao=0.667, ritmo=0.8, tom=1.0, volume=1.0, snr=None) if vels else dict(velocidade=1.0, entonacao=0.667, ritmo=0.8, tom=1.0, volume=1.0, snr=None) if v == 0 else dict(
                velocidade=float(rng.choice([0.75, 0.9, 1.0, 1.15, 1.35])), entonacao=float(rng.choice([0.3, 0.667, 1.0, 1.3])), ritmo=float(rng.choice([0.4, 0.8, 1.2])),
                tom=float(rng.choice([0.85, 0.92, 1.0, 1.08, 1.18])), volume=float(rng.choice([0.15, 0.4, 1.0, 1.0])), snr=rng.choice([None, 25, 15, 8]).item() if False else (None if rng.random() < .4 else float(rng.choice([25, 15, 8]))))
            cfg = SynthesisConfig(length_scale=p["velocidade"], noise_scale=p["entonacao"], noise_w_scale=p["ritmo"], normalize_audio=True)
            x, sr = sintetizar(voz, fr["fala"], cfg)
            pcm = ruido_e_volume(tom_e_16k(x, sr, p["tom"]), p["volume"], p["snr"], rng)
            saida.append(dict(fala=fr["fala"], esperado=fr["esperado"], params=p, g=ouvir(rg, pcm), f=ouvir(rl, pcm), l=ouvir(rs, pcm)))
        print(f"{fr['fala']}", file=sys.stderr)
    json.dump(saida, open(a.saida, "w"), ensure_ascii=False)
if __name__ == "__main__":
    main()
