"""Dorothy film soundtrack, synthesised from scratch and locked to the picture.

python3 demo/tools/soundtrack.py demo/film/film.wav

B minor, G, D, A at 100 BPM. Pads and bass carry the film; small, precise sound design marks
every cut: pulli blips, the line pulled taut, sand, typing, queries, modules, flaps, a switch.
"""
import sys, wave
import numpy as np

SR = 48000
DUR = 60.0
N = int(SR * DUR)
L = np.zeros(N); R = np.zeros(N)
rng = np.random.default_rng(11)
BPM = 100; BEAT = 60 / BPM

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

# ---------------- music ----------------
CHORDS = {"Bm": [47, 54, 59, 62, 66], "G": [43, 50, 55, 59, 62], "D": [50, 57, 62, 66, 69], "A": [45, 52, 57, 61, 64]}
PROG = ["Bm", "G", "D", "A"]
BAR = BEAT * 4

def pad(chord, at, d, gain):
    sig = np.zeros(int(d * SR))
    for m in CHORDS[chord]:
        f = midi(m + 12)
        sig += saw(f, d, 10, 0.0021) + saw(f, d, 10, -0.0018)
    sig = lowpass(sig, 1400) * env(len(sig), a=1.2, d=0.5, s=0.85, r=1.4)
    put(sig, at, gain * 0.05, -0.25); put(np.roll(sig, 900), at, gain * 0.05, 0.25)

def bass(m, at, d, gain=1):
    f = midi(m)
    sig = (sine(f, d) + 0.35 * lowpass(saw(f, d, 8), 500)) * env(int(d * SR), a=0.005, d=0.15, s=0.6, r=0.08)
    put(sig, at, gain * 0.22)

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

def pluck(m, at, gain=1, pan=0.0):
    d = 0.35; tt = t_(d); f = midi(m)
    sq = np.sign(np.sin(2 * np.pi * f * tt)) * 0.5 + np.sin(2 * np.pi * f * 2 * tt) * 0.2
    sig = lowpass(sq, 2600) * np.exp(-tt * 11)
    put(sig, at, gain * 0.06, pan)

# pads through the whole film, breathing with the scenes
for b in range(int(DUR / BAR) + 1):
    at = b * BAR
    if at > 59.0: break
    g = 0.55
    if at < 5.5: g = 0.35
    if 41.5 < at < 48: g = 0.75     # crisis section: pad carries it alone
    if at >= 54: g = 0.9
    pad(PROG[b % 4], at, BAR + 1.2, g)

# bass and beat: in at the product, out for the crisis, back for the cycle, gone at the logo
ROOT = {"Bm": 35, "G": 31, "D": 38, "A": 33}
def beat_section(a, b, full=True):
    s = int(np.ceil(a / BEAT)); e = int(b / BEAT)
    for k in range(s, e):
        at = k * BEAT
        chord = PROG[int(at // BAR) % 4]
        if k % 4 in (0, 2) or (full and k % 8 == 7): kick(at, 0.9 if k % 4 == 0 else 0.7)
        hat(at + BEAT / 2, 0.9); hat(at, 0.4)
        if full and k % 8 == 6: hat(at + BEAT / 2, 0.7, True)
        bass(ROOT[chord], at, BEAT * 0.45); bass(ROOT[chord] + (12 if k % 2 else 0), at + BEAT / 2, BEAT * 0.4, 0.8)
beat_section(14.6, 41.6, True)
beat_section(48.6, 53.4, False)
# soft heartbeat under the goddess
for k in range(int(6.2 / BEAT), int(12.6 / BEAT), 2):
    kick(k * BEAT, 0.35)

# arpeggio for Dorothy AI (B minor pentatonic, sixteenths)
arp = [71, 74, 76, 78, 81, 78, 76, 74]
for k in range(int(23.0 / (BEAT / 4)), int(33.6 / (BEAT / 4))):
    at = k * BEAT / 4
    if k % 2 == 0: pluck(arp[(k // 2) % len(arp)], at, 0.8, 0.4 * np.sin(k * 0.7))

# ---------------- sound design on the cuts ----------------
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

# S1: dots appear in a ripple, the line draws, then pulls taut
for i, d in enumerate(np.linspace(0, 1.7, 14)):
    blip(0.3 + d * 0.55, 84 + (i % 5) * 2, 0.5, np.sin(i))
whoosh(1.1, 4.3, True, 0.35)
blip(5.2, 100, 0.8, 0, 0.6)
whoosh(4.6, 5.9, True, 0.9)
impact(5.95, 1.0)
# S2: light passes over the words, sand
shimmer(7.6); shimmer(9.0, 1.4, 0.8)
sand(12.6, 15.4, 1.0)
whoosh(12.6, 14.8, False, 0.4)
# S3: callouts, then the dive
for at in (17.6, 18.2, 18.8): blip(at, 93, 0.9, 0.4)
whoosh(21.4, 23.0, True, 0.9); impact(23.0, 0.6)
# S4: typing, send, match
def typing(a, b, n):
    for k in range(n): key_click(a + (b - a) * k / n + rng.random() * 0.02, 0.8 + rng.random() * 0.4)
typing(24.8, 26.15, 28); typing(28.9, 30.25, 18)
for q in (26.3, 30.4):
    whoosh(q, q + 0.9, True, 0.35); blip(q + 1.05, 95, 1.0, 0.5); blip(q + 1.15, 102, 0.7, 0.5)
# S5: modules rise, LEDs, flaps
whoosh(33.6, 35.0, False, 0.5)
for i in range(6): thock(34.4 + i * 0.12, 0.9)
for i in range(6): blip(36.0 + i * 0.18, 96 + i, 0.6, -0.4 + i * 0.16, 0.06)
for i in range(6): clack(40.4 + i * 0.1, 1.0, -0.5 + i * 0.2); clack(40.75 + i * 0.1, 0.7, -0.5 + i * 0.2)
# S6: phone in, the switch
whoosh(41.2, 42.4, False, 0.5)
d = 0.12; tt = t_(d); put(highpass(noise(d), 1200) * np.exp(-tt * 70) + np.sin(2 * np.pi * 220 * tt) * np.exp(-tt * 50), 43.42, 0.45)
put(highpass(noise(0.05), 2500) * np.exp(-t_(0.05) * 150), 43.5, 0.3)
whoosh(46.9, 48.4, True, 0.6)
# S7: a tick at each turn of the ring, then it collapses
for s in range(5): blip(49.4 + (s + 0.62) * (3.8 / 6), 90 + s * 2, 0.8, 0.2)
whoosh(53.0, 54.3, True, 0.9)
impact(54.3, 1.0); shimmer(55.0, 2.4, 1.4); shimmer(56.0, 2.4, 1.0)

# ---------------- mix ----------------
def reverb(x, secs=2.4, mix=0.22):
    n = int(secs * SR); tt = np.arange(n) / SR
    ir = rng.standard_normal(n) * np.exp(-tt * 3.2); ir = lowpass(ir, 5000); ir /= np.sqrt(np.sum(ir ** 2))
    m = len(x) + n
    y = np.fft.irfft(np.fft.rfft(x, m) * np.fft.rfft(ir, m), m)[: len(x)]
    return x * (1 - mix) + y * mix

L = reverb(L); R = reverb(R)
fade = np.ones(N); fi = int(0.3 * SR); fo = int(1.6 * SR)
fade[:fi] = np.linspace(0, 1, fi); fade[-fo:] = np.linspace(1, 0, fo) ** 1.5
L *= fade; R *= fade
peak = max(np.abs(L).max(), np.abs(R).max())
L = np.tanh(L / peak * 1.3) * 0.89; R = np.tanh(R / peak * 1.3) * 0.89
out = np.stack([L, R], 1)
pcm = (out * 32767).astype(np.int16)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
print("wrote", sys.argv[1], f"{DUR}s")
