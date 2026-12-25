// Renders the film frame by frame and encodes it with the soundtrack.
// node demo/tools/render.cjs <film-url> <audio.wav> <out.mp4> [fps]
const { chromium } = require("playwright");
const { spawn } = require("child_process");
(async () => {
  const [url, audio, out, fpsArg] = process.argv.slice(2);
  const FPS = Number(fpsArg || 30), DUR = 60, total = FPS * DUR;
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on("pageerror", (e) => console.error("pageerror", e.message));
  await p.goto(url + "?export", { waitUntil: "load" });
  await p.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });
  const ff = spawn("ffmpeg", [
    "-hide_banner", "-loglevel", "error", "-y",
    "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-i", audio,
    "-map", "0:v", "-map", "1:a",
    "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-profile:v", "high", "-tune", "film",
    "-c:a", "aac", "-b:a", "256k", "-af", "loudnorm=I=-15:TP=-1.0:LRA=9",
    "-movflags", "+faststart", "-shortest", out,
  ], { stdio: ["pipe", "inherit", "inherit"] });
  const t0 = Date.now();
  for (let f = 0; f < total; f++) {
    const data = await p.evaluate((t) => window.renderFrameJPEG(t, 0.95), f / FPS);
    const buf = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if (f % 150 === 0) console.log(`frame ${f}/${total}  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log("done", out, ((Date.now() - t0) / 1000).toFixed(0) + "s");
  await b.close();
})();
