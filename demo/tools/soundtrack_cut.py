"""Soundtrack for the short cut: 19.5 s, 120 BPM, D minor to F, every hit on the picture.

python3 demo/tools/soundtrack_cut.py demo/out/cut.wav
"""
import sys, wave
import numpy as np

SR = 48000
DUR = 19.5
N = int(SR * DUR)
L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(4)
BEAT = 0.5

def t_(d): return np.arange(int(d * SR)) / SR
def midi(m): return 440.0 * 2 ** ((m - 69) / 12)

def put(sig, at, gain=1.0, pan=0.0):
    i = int(at * SR)
    if i >= N: return
    sig = sig[: N - i]
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    L[i:i + len(sig)] += sig * gain * l * 1.414
    R[i:i + len(sig)] += sig * gain * r * 1.414

def env(n, a=0.01, d=0.1, s=0.7, r=0.2, hold=None):
    tt = np.arange(n) / SR
    total = n / SR
    hold = total - r if hold is None else hold
    e = np.where(tt < a, tt / max(a, 1e-4), np.where(tt < a + d, 1 - (1 - s) * (tt - a) / max(d, 1e-4), s))
    e = np.where(tt > hold, e * np.clip(1 - (tt - hold) / max(r, 1e-4), 0, 1), e)
    return e

def saw(f, d, harm=18, detune=0.0):
    tt = t_(d); out = np.zeros_like(tt)
    for k in range(1, harm + 1):
        if f * k > 16000: break
        out += np.sin(2 * np.pi * f * k * tt * (1 + detune)) / k
    return out * 0.6

def sine(f, d, ph=0): return np.sin(2 * np.pi * f * t_(d) + ph)

def lowpass(x, fc):
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (fr / fc) ** 4)
    return np.fft.irfft(X, len(x))

def highpass(x, fc):
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(len(x), 1 / SR)
    X *= 1 / np.sqrt(1 + (fc / np.maximum(fr, 1)) ** 4)
    return np.fft.irfft(X, len(x))

def noise(d): return rng.standard_normal(int(d * SR))

def kick(at, gain=1):
    d = 0.42; tt = t_(d)
    f = 48 + 110 * np.exp(-tt * 28)
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 7.5)
    sig += lowpass(noise(d), 3000) * np.exp(-tt * 90) * 0.25
    put(sig, at, gain * 0.55)

def hat(at, gain=1, open_=False):
    d = 0.25 if open_ else 0.05; tt = t_(d)
    sig = highpass(noise(d), 7000) * np.exp(-tt * (14 if open_ else 70))
    put(sig, at, gain * 0.07, 0.3)

def blip(at, m=88, gain=1, pan=0.0, d=0.12):
    tt = t_(d); sig = np.sin(2 * np.pi * midi(m) * tt) * np.exp(-tt * 38)
    put(sig, at, gain * 0.12, pan)

def whoosh(a, b, up=True, gain=1):
    d = b - a; x = noise(d)
    tt = t_(d)
    k = tt / d
    # sweep a band through the noise
    out = np.zeros_like(x); seg = int(0.05 * SR)
    for i in range(0, len(x), seg):
        kk = k[i] if up else 1 - k[i]
        fc = 300 + 9000 * kk ** 2
        chunk = x[i:i + seg]
        out[i:i + seg] = lowpass(highpass(chunk, fc * 0.4), fc)
    e = (k ** 2 if up else (1 - k) ** 1.5) * np.minimum(1, (1 - k) * 30 if up else 1)
    put(out * e, a, gain * 0.12)

def impact(at, gain=1):
    d = 2.6; tt = t_(d)
    f = 38 + 60 * np.exp(-tt * 9)
    sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 2.2)
    sig += lowpass(noise(d), 900) * np.exp(-tt * 5) * 0.4
    put(sig, at, gain * 0.5)

def thock(at, gain=1):
    d = 0.3; tt = t_(d)
    sig = np.sin(2 * np.pi * (180 + 120 * np.exp(-tt * 40)) * tt) * np.exp(-tt * 22)
    sig += lowpass(noise(d), 1800) * np.exp(-tt * 60) * 0.5
    put(sig, at, gain * 0.3)

def clack(at, gain=1, pan=0.0):
    d = 0.08; tt = t_(d)
    sig = highpass(noise(d), 2000) * np.exp(-tt * 120) + np.sin(2 * np.pi * 1900 * tt) * np.exp(-tt * 90) * 0.4
    put(sig, at, gain * 0.25, pan)

def key_click(at, gain=1):
    d = 0.04; tt = t_(d)
    sig = highpass(noise(d), 3500) * np.exp(-tt * 260)
    put(sig, at, gain * 0.14, 0.35)

def shimmer(at, d=1.6, gain=1):
    tt = t_(d); sig = np.zeros_like(tt)
    for m in (90, 93, 97, 100):
        sig += np.sin(2 * np.pi * midi(m) * tt) * np.exp(-tt * 2.2)
    put(sig * np.minimum(1, tt * 20), at, gain * 0.025, 0.2)

def sand(a, b, gain=1):
    d = b - a; x = noise(d)
    crackle = (rng.random(len(x)) < 0.004) * rng.standard_normal(len(x)) * 3
    sig = highpass(lowpass(x * 0.3 + crackle, 9000), 1500)
    k = t_(d) / d
    put(sig * np.sin(np.pi * k) ** 0.7, a, gain * 0.09, -0.2)


def chord(ms, at, d, gain, cut=1500, a=0.02, r=0.5):
    n = int(d * SR); l = np.zeros(n); q = np.zeros(n)
    for m in ms:
        l += saw(midi(m), d, 14, 0.0025); q += saw(midi(m), d, 14, -0.0025)
    e = env(n, a=a, d=0.3, s=0.75, r=r)
    put(lowpass(l, cut) * e, at, gain * 0.06, -0.7); put(lowpass(q, cut) * e, at, gain * 0.06, 0.7)

def sub(m, at, d, gain=1):
    x = sine(midi(m), d) + 0.3 * lowpass(saw(midi(m), d, 8), 420)
    put(np.tanh(1.4 * x) * env(len(x), a=0.004, d=0.1, s=0.7, r=0.06), at, gain * 0.24)

def clap(at, gain=1):
    d = 0.22; tt = t_(d); x = highpass(lowpass(noise(d), 7000), 900)
    e = np.exp(-tt * 26) + sum(np.exp(-np.maximum(tt - k, 0) * 260) * (tt >= k) for k in (0, 0.011, 0.022)) * 0.5
    put(x * e, at, gain * 0.13)

def fly(at, d, pan0, pan1, gain=1):
    """something large passing the listener"""
    n = int(d * SR); k = np.arange(n) / n; x = lowpass(highpass(noise(d), 180), 2600)
    e = np.exp(-((k - 0.5) / 0.17) ** 2) * np.minimum(1, k * 20) * np.minimum(1, (1 - k) * 20)
    p = pan0 + (pan1 - pan0) * k; i = int(at * SR); m = min(n, N - i)
    L[i:i + m] += (x * e * np.cos((p + 1) * np.pi / 4))[:m] * gain * 0.32
    R[i:i + m] += (x * e * np.sin((p + 1) * np.pi / 4))[:m] * gain * 0.32

DM, BB, F, C = [50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [53, 60, 65, 69, 72], [48, 55, 60, 64, 67]
# the ride: a single rising note under the line
chord([38, 50, 57], 0, 2.2, 0.9, 700, a=0.9, r=0.2)
whoosh(0.7, 2.0, True, 1.0)
for i in range(16): blip(0.12 + i * 0.112, 74 + [0, 3, 7, 10][i % 4], 0.45, np.sin(i * 1.7) * 0.7, 0.1)
# goddess
impact(2.0, 0.95); chord(DM, 2.0, 2.05, 1.5, 1300, a=0.25)
for k in (2.0, 2.75, 3.0, 3.5): kick(k, 0.5)
whoosh(3.2, 4.0, True, 1.0)
# burst, flight, landing
impact(4.0, 1.15); sand(4.0, 6.2, 2.4); sand(4.05, 5.2, 1.6)
chord(BB, 4.0, 2.0, 1.4, 2400, a=0.05); chord(F, 6.0, 1.05, 1.4, 1900)
shimmer(5.95, 1.2, 1.1)
# language
sand(7.0, 8.2, 1.5); chord(C, 7.0, 1.6, 1.2, 1700); shimmer(8.1, 0.8, 0.8)
sand(8.6, 9.65, 1.5); chord(DM, 8.6, 1.4, 1.2, 2000); shimmer(9.6, 0.8, 0.8)
for k in np.arange(6.0, 9.9, 0.5): kick(k, 0.62); hat(k + 0.25, 0.8)
whoosh(9.7, 10.4, True, 1.3)
# red world: full kit
PROG = [(10.5, 38, DM), (11.5, 34, BB), (12.5, 41, F), (13.5, 36, C), (14.5, 38, DM), (15.5, 34, BB), (16.0, 36, C)]
impact(10.45, 0.9)
for i, (at, root, c) in enumerate(PROG):
    end = PROG[i + 1][0] if i + 1 < len(PROG) else 16.9
    chord(c, at, end - at, 1.0, 2600, a=0.005, r=0.1)
    for j, k in enumerate(np.arange(at, end - 0.01, 0.25)):
        if j % 4 != 2: sub(root + (12 if j % 4 == 3 else 0), k, 0.21, 0.95)
for j, k in enumerate(np.arange(10.5, 16.75, 0.5)):
    kick(k, 0.95); hat(k + 0.25, 1.1, j % 4 == 3); hat(k + 0.125, 0.5); hat(k + 0.375, 0.5)
    if j % 2 == 1: clap(k)
for (a, b, p, q) in [(10.4, 11.05, -1, 0.7), (11.55, 12.15, 0.7, -0.7), (12.65, 13.25, -0.7, 0.7), (13.7, 14.35, 0.7, -1)]: fly(a - 0.05, b - a + 0.1, p, q, 1.5)
# the counter: ratchet, then five drums locking left to right
for r in (14.25, 15.1, 15.95):
    thock(r - 0.05, 0.8)
    for j in range(14): key_click(r + 0.02 + 0.36 * (j / 14) ** 1.25, 1.5)
    for i in range(5): clack(r + 0.27 + i * 0.05, 0.75, -0.5 + i * 0.2)
thock(16.72, 1.2); whoosh(16.6, 17.25, True, 1.4)
# the mark
impact(17.25, 1.2); chord([41, 53, 60, 65, 69, 76], 17.25, 2.25, 1.7, 2300, a=0.02, r=1.6)
for i in range(4): blip(17.72 + i * 0.17, 89 + [0, 3, 7, 12][i], 0.9, -0.3 + i * 0.2, 0.25)
fly(17.9, 0.65, 0.2, -0.5, 0.6); shimmer(18.5, 1.0, 1.4)

# ---------------- mix ----------------
def reverb(x, secs=1.8, mix=0.17):
    n = int(secs * SR); tt = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-tt * 3.2); ir = lowpass(ir, 5000); ir /= np.sqrt(np.sum(ir ** 2))
    m = len(x) + n
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
    return x * (1 - mix) + y * mix

L = reverb(L); R = reverb(R)
fade = np.ones(N); fi = int(0.02 * SR); fo = int(0.7 * SR)
fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
L *= fade; R *= fade
peak = max(np.abs(L).max(), np.abs(R).max())
L = np.tanh(L / peak * 1.3) * 0.89; R = np.tanh(R / peak * 1.3) * 0.89
out = np.stack([L, R], 1)
pcm = (out * 32767).astype(np.int16)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("wrote", sys.argv[1], f"{DUR}s")
