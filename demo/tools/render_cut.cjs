// Renders the short cut in parallel chunks at 60 fps with real motion blur, then joins them.
// node demo/tools/render_cut.cjs <cut.html url> <audio.wav> <out.mp4> [workers]
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");
const [url, audio, out, w] = process.argv.slice(2);
const FPS = 60, TOTAL = Math.round(19.5 * FPS), CH = 45, SHUTTER = 0.55 / FPS;
const dir = path.join(path.dirname(path.resolve(out)), "chunks"); fs.mkdirSync(dir, { recursive: true });
const jobs = []; for (let a = 0; a < TOTAL; a += CH) jobs.push(a);
const file = (a) => path.join(dir, String(a).padStart(5, "0") + ".mp4");
const files = jobs.map(file), t0 = Date.now(); let done = 0;
async function worker() {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  p.on("pageerror", (e) => { console.error("pageerror", e.message); process.exitCode = 1; });
  await p.goto(url + "?export"); await p.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });
  while (jobs.length) {
    const a = jobs.shift(), f = file(a);
    if (fs.existsSync(f)) { done++; continue; } // delete a chunk to render it again
    const ff = spawn("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "15", "-threads", "1", "-vf", "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", f + ".part.mp4"], { stdio: ["pipe", "inherit", "inherit"] });
    for (let i = a; i < Math.min(TOTAL, a + CH); i++) {
      const d = await p.evaluate(([t, s]) => window.renderFrameJPEG(t, 0.96, "auto", s), [i / FPS, SHUTTER]);
      if (!ff.stdin.write(Buffer.from(d.slice(d.indexOf(",") + 1), "base64"))) await new Promise((r) => ff.stdin.once("drain", r));
    }
    ff.stdin.end(); await new Promise((r) => ff.on("close", r)); fs.renameSync(f + ".part.mp4", f);
    console.log(`chunk ${++done}/${files.length} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await b.close();
}
(async () => {
  await Promise.all(Array.from({ length: Number(w || os.cpus().length) }, worker));
  const list = path.join(dir, "list.txt"); fs.writeFileSync(list, files.map((f) => `file '${f}'`).join("\n"));
  execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-b:a", "256k", "-af", "volume=1.2dB,alimiter=limit=0.84:level=false", "-ar", "48000", "-movflags", "+faststart", out], { stdio: "inherit" });
  console.log("done", out);
})();
