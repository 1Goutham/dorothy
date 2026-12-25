# Dorothy film

A 60-second product film, built in code. Every frame is a pure function of time, so one engine
gives you both the interactive film and a frame-exact MP4.

```
film/index.html     the interactive film: play, scrub, chapters, sound, pointer parallax
film/film.js        the scene engine (three.js + canvas): eight scenes, all transitions
film/shots/         product captures and the goddess colour, normal and depth maps
film/film.mp3       the soundtrack
tools/soundtrack.py synthesises the soundtrack, cue-locked to the picture
tools/render.cjs    renders every frame headless and encodes the MP4 with sound
```

## Watch it interactively

```bash
cd demo/film && python3 -m http.server 8790
```

Open http://localhost:8790. Space plays, arrow keys jump chapters, drag the timeline to scrub,
M toggles sound.

## Render the MP4

```bash
python3 demo/tools/soundtrack.py demo/out/film.wav
```

```bash
node demo/tools/render.cjs http://localhost:8790/index.html demo/out/film.wav demo/out/dorothy-film.mp4
```

## Scenes

| # | Time | Scene | Transition out |
|---|---|---|---|
| 01 | 0:00 | Thread: pulli dots, a kolam drawn as one line | the line pulls taut, then opens like an aperture |
| 02 | 0:06 | The goddess, lit by a rising light; the headline set by a passing light | she crumbles to sand, revealing the device behind |
| 03 | 0:14 | The product on a display and a phone, with technical callouts | the camera dives into the screen |
| 04 | 0:23 | Dorothy AI: a query flies into the BGE-M3 embedding space | the point cloud collapses onto the modules |
| 05 | 0:34 | Verified help as six hardware modules | split-flap |
| 06 | 0:41 | On device: a network switch flips off | the phone turns edge-on and lies down into a line |
| 07 | 0:48 | The support cycle ring | the ring collapses into a red dot |
| 08 | 0:54 | The Dorothy mark and wordmark | fade |
