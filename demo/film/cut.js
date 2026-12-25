/*
 * Dorothy, the short cut (19.5 s).
 * Every frame is a pure function of time. Motion blur is real: several moments inside each
 * frame's shutter are rendered in linear light and averaged.
 */
import * as THREE from "./vendor/three.module.min.js";

export const W = 1920, H = 1080, DURATION = 19.5;
export const CHAPTERS = [
  { id: "1", name: "LINE", t: 0 },
  { id: "2", name: "GODDESS", t: 2 },
  { id: "3", name: "SAND TO WORDS", t: 4 },
  { id: "4", name: "LANGUAGE", t: 7 },
  { id: "5", name: "PRODUCT", t: 10.4 },
  { id: "6", name: "HELP", t: 14 },
  { id: "7", name: "DOROTHY", t: 17.2 },
];

const FOV = 30, TAN = Math.tan((FOV * Math.PI) / 360);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const io3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const io5 = (x) => (x < 0.5 ? 16 * x ** 5 : 1 - Math.pow(-2 * x + 2, 5) / 2);
const o3 = (x) => 1 - (1 - x) ** 3;
const o5 = (x) => 1 - (1 - x) ** 5;
const i3 = (x) => x ** 3;
// a mechanical settle: arrives fast, overshoots a hair, rests
const settle = (x) => (x >= 1 ? 1 : 1 - Math.exp(-7 * x) * Math.cos(9 * x) * (1 - x));
function rng(s) { return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* beats */
const BURST = 4.0, TO_TAMIL = 7.0, TO_ENGLISH = 8.6;
const DIVE1 = [9.95, 10.45];
const PASS = [[10.4, 11.05], [11.55, 12.15], [12.65, 13.25], [13.7, 14.35]];
const ROLL = [14.25, 15.1, 15.95];
const DIVE2 = [16.8, 17.25];

export async function createFilm(stage, { exportMode = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  stage.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.02, 100);

  /* studio */
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 8), new THREE.MeshBasicMaterial({ color: 0x151515, side: THREE.BackSide })));
  const soft = (w, h, x, y, z, v) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
  soft(14, 5, -4, 10, 5, 4); soft(3, 12, 11, 1, 3, 3); soft(3, 12, -11, 0, 1, 2);
  const envTex = new THREE.PMREMGenerator(renderer).fromScene(env, 0.03).texture;
  scene.environment = envTex;
  const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-3, 6, 7); scene.add(key);

  const loader = new THREE.TextureLoader();
  const tex = (u, srgb = true) => new Promise((res, rej) => loader.load(u, (t) => { if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; res(t); }, undefined, rej));
  const [tColor, tNormal, tDepth, tMHero, tMChat] = await Promise.all([
    tex("shots/color.webp"), tex("shots/normal.webp", false), tex("shots/depth.webp", false), tex("shots/mobile-hero.jpg"), tex("shots/mobile-chat.jpg"),
  ]);
  await Promise.all([["600 64px Poppins", "Aa"], ["500 64px Poppins", "Aa"], ["400 64px Poppins", "Aa"], ["500 64px 'Noto Sans Tamil'", "தமிழ்"]].map(([f, s]) => document.fonts.load(f, s)));

  const RED = new THREE.Color(0xe1251b), INK = new THREE.Color(0xf3f1ee), BLACK = new THREE.Color(0x070707), PAPER = new THREE.Color(0xe4e0d9);

  /* ---- background: two colours divided by whatever object is crossing the frame ---- */
  const bgU = { uA: { value: BLACK.clone() }, uB: { value: BLACK.clone() }, uX: { value: -10 }, uV: { value: 1 } };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: bgU, depthTest: false, depthWrite: false,
    vertexShader: "void main(){ gl_Position=vec4(position.xy,0.999,1.0); }",
    fragmentShader: `uniform vec3 uA,uB; uniform float uX; uniform float uV; void main(){ vec2 p=gl_FragCoord.xy/vec2(${W}.0,${H}.0); vec3 c=gl_FragCoord.x>uX?uB:uA; float v=length((p-vec2(0.5,0.55))*vec2(1.25,1.0)); gl_FragColor=vec4(c*mix(1.0,1.12-0.55*v*v,uV),1.0); }`,
  }));
  bg.renderOrder = -100; bg.frustumCulled = false; scene.add(bg);

  /* ============ 1 · the line: a kolam whose loops can relax into a circle ============ */
  const SEG = 1500, RAD = 18;
  const tubeGeo = new THREE.BufferGeometry();
  {
    const at = new Float32Array((SEG + 1) * (RAD + 1) * 3), idx = [];
    let n = 0;
    for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) { at[n++] = i / SEG; at[n++] = (j / RAD) * Math.PI * 2; at[n++] = 0; }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < RAD; j++) { const a = i * (RAD + 1) + j, b = a + RAD + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    tubeGeo.setAttribute("position", new THREE.BufferAttribute(at, 3)); tubeGeo.setIndex(idx);
  }
  const kU = { uD: { value: 2.35 }, uS: { value: 0.36 }, uZ: { value: 0.42 }, uR: { value: 0.045 }, uTip: { value: 0 }, uHeat: { value: 0 }, uAlpha: { value: 1 }, uSpin: { value: 0 } };
  const kolam = new THREE.Mesh(tubeGeo, new THREE.ShaderMaterial({
    uniforms: kU, side: THREE.DoubleSide, transparent: true,
    vertexShader: `uniform float uD,uS,uZ,uR,uSpin; varying vec3 vN; varying vec3 vP; varying float vT;
      vec3 c(float t){ float a=t*6.2831853+uSpin; return vec3(3.0*cos(a)+uD*cos(3.0*a),3.0*sin(a)-uD*sin(3.0*a),uZ*sin(8.0*a))*uS; }
      void main(){ float t=position.x; vT=t; vec3 p=c(t); vec3 T=normalize(c(t+0.0004)-c(t-0.0004)); vec3 B=normalize(cross(T,vec3(0,0,1))); vec3 N=cross(B,T);
        vec3 n=cos(position.y)*B+sin(position.y)*N; vec4 mv=modelViewMatrix*vec4(p+n*uR,1.0); vN=normalMatrix*n; vP=mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTip,uHeat,uAlpha; varying vec3 vN; varying vec3 vP; varying float vT;
      void main(){ if(vT>uTip) discard; vec3 n=normalize(vN); vec3 v=normalize(-vP); if(dot(n,v)<0.0) n=-n; vec3 l=normalize(vec3(-0.45,0.8,0.55));
        float d=max(dot(n,l),0.0); float s=pow(max(dot(n,normalize(l+v)),0.0),70.0); float f=pow(1.0-max(dot(n,v),0.0),3.0);
        vec3 col=vec3(0.75,0.018,0.010)*(0.16+0.95*d)+vec3(1.0,0.85,0.8)*s*0.9+vec3(0.9,0.05,0.03)*f*0.5;
        float tip=step(uTip,0.999); float e=uTip-vT; col+=vec3(3.4,0.75,0.28)*exp(-e*620.0)*tip+vec3(0.55,0.05,0.02)*exp(-e*130.0)*tip; col=mix(col,vec3(2.4,0.30,0.16),uHeat);
        gl_FragColor=vec4(col,uAlpha); }`,
  }));
  kolam.frustumCulled = false; scene.add(kolam);
  const kPoint = (t, d = 2.35, sc = 0.36) => { const a = t * Math.PI * 2; return new THREE.Vector3(3 * Math.cos(a) + d * Math.cos(3 * a), 3 * Math.sin(a) - d * Math.sin(3 * a), 0.42 * Math.sin(8 * a)).multiplyScalar(sc); };
  const dotList = [];
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) if (Math.abs(i) + Math.abs(j) <= 10 && (i + j) % 2 === 0) dotList.push([i * 0.29, j * 0.29]);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.034, 36, 24), new THREE.MeshStandardMaterial({ color: 0xf3f1ee, roughness: 0.35 }), dotList.length);
  dots.frustumCulled = false; scene.add(dots);

  /* ============ 2 · the goddess ============ */
  const GA = 1024 / 1063, GH = 4.05, GY = -0.12;
  const gU = { uColor: { value: tColor }, uNormal: { value: tNormal }, uDepth: { value: tDepth }, uL: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uCut: { value: -1 } };
  const goddess = new THREE.Mesh(new THREE.PlaneGeometry(GA * GH, GH, 200, 208), new THREE.ShaderMaterial({
    uniforms: gU, transparent: true,
    vertexShader: "uniform sampler2D uDepth; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; p.z+=texture2D(uDepth,uv).r*0.3; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }",
    fragmentShader: `uniform sampler2D uColor,uNormal,uDepth; uniform vec3 uL; uniform float uAmt,uCut; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec4 c=texture2D(uColor,vUv); float a=smoothstep(0.35,0.75,c.a)*smoothstep(0.0,0.13,vUv.y); if(a<0.01) discard;
        vec3 n=normalize(texture2D(uNormal,vUv).xyz*2.0-1.0); vec4 d=texture2D(uDepth,vUv); vec3 L=normalize(uL);
        float w=(max(dot(n,L),0.0)+0.22)/1.22; vec2 q=vUv-(vec2(0.5,0.55)+L.xy*vec2(0.42,0.4)); float pool=exp(-dot(q,q)*3.4);
        vec3 col=vec3(1.0,0.965,0.93)*pow(c.r,1.12)*(0.28+1.05*w)*mix(0.26,1.6,pool)*mix(0.8,1.0,d.r)*uAmt;
        col+=vec3(0.9,0.06,0.035)*d.g*(0.25+c.r)*0.55*uAmt;
        float s=vUv.x*0.6+(1.0-vUv.y)*0.4+(vn(vUv*vec2(26.0))-0.5)*0.10+(vn(vUv*260.0)-0.5)*0.07;
        if(s<uCut) discard; col+=vec3(3.2,1.1,0.45)*exp(-(s-uCut)*70.0)*step(0.0,uCut)*c.r;
        gl_FragColor=vec4(col,a*smoothstep(0.0,0.35,uAmt)); }`,
  }));
  goddess.position.y = GY; scene.add(goddess);

  /* ============ 3, 4 · one body of sand, four shapes ============ */
  const N = exportMode ? 130000 : 70000;
  const R = rng(5);
  const measure = document.createElement("canvas").getContext("2d");
  // a line of type as a crisp plane and as a set of points, in exactly the same place
  function typeset(lines, width, y = 0) {
    const px = 2600, c = document.createElement("canvas");
    const lh = lines[0].lh || 1.12, size = lines[0].size;
    measure.font = lines[0].font(size);
    const widths = lines.map((l) => { measure.font = l.font(size); return l.runs.reduce((s, r) => s + measure.measureText(r[0]).width, 0); });
    const max = Math.max(...widths), k = (px * 0.98) / max, fs = size * k;
    c.width = px; c.height = Math.ceil(fs * (lh * lines.length + 0.55));
    const x = c.getContext("2d", { willReadFrequently: true });
    let dot = null;
    lines.forEach((l, i) => {
      x.font = l.font(fs); let cx = (px - widths[i] * k) / 2; const by = fs * (1.0 + i * lh);
      l.runs.forEach(([s, red]) => {
        x.fillStyle = red ? "#e1251b" : "#f3f1ee"; x.fillText(s, cx, by); const w = x.measureText(s).width;
        if (s === ".") { const m = x.measureText(s); dot = [cx + (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2, by - (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2, m.actualBoundingBoxAscent / 2]; }
        cx += w;
      });
    });
    const u = width / px, hh = c.height * u;
    const d = x.getImageData(0, 0, px, c.height).data, ink = [];
    for (let i = 0; i < px * c.height; i += 1) if (d[i * 4 + 3] > 140) ink.push(i);
    const pts = new Array(N);
    for (let i = 0; i < N; i++) { const q = ink[Math.floor(R() * ink.length)], qx = q % px, qy = Math.floor(q / px); pts[i] = [(qx + R() - px / 2) * u, y + hh / 2 - (qy + R()) * u, (R() - 0.5) * 0.02, d[q * 4 + 1] < 128 ? 1 : 0]; }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    const mU = { uMap: { value: t }, uIn: { value: 0 }, uOut: { value: -1 } };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, hh), new THREE.ShaderMaterial({
      uniforms: mU, transparent: true, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "uniform sampler2D uMap; uniform float uIn,uOut; varying vec2 vUv; void main(){ vec4 c=texture2D(uMap,vUv); float a=c.a*smoothstep(vUv.x-0.12,vUv.x+0.12,uIn)*(1.0-smoothstep(vUv.x-0.05,vUv.x+0.05,uOut)); if(a<0.004) discard; gl_FragColor=vec4(c.rgb,a); }",
    }));
    mesh.position.y = y; mesh.renderOrder = 3; mesh.visible = false; scene.add(mesh);
    return { pts, mesh, u: mU, width, dot: dot && new THREE.Vector3((dot[0] - px / 2) * u, y + hh / 2 - dot[1] * u, 0), dotR: dot && dot[2] * u };
  }
  const pop = (s) => `600 ${s}px Poppins, sans-serif`, tam = (s) => `500 ${s}px 'Noto Sans Tamil', sans-serif`;
  const HEAD = typeset([{ font: pop, size: 200, lh: 1.16, runs: [["Your life is more than", 0]] }, { font: pop, runs: [["what ", 0], ["the world sees.", 1]] }], 6.1);
  const TAMIL = typeset([{ font: tam, size: 200, runs: [["உங்கள் மொழியில் ", 0], ["கேளுங்கள்", 1]] }], 6.3);
  const ASK = typeset([{ font: pop, size: 200, runs: [["Ask in your language", 0], [".", 1]] }], 6.1);

  const gImg = (() => { const c = document.createElement("canvas"); c.width = 512; c.height = 532; const x = c.getContext("2d"); x.drawImage(tColor.image, 0, 0, 512, 532); return x.getImageData(0, 0, 512, 532).data; })();
  const gPts = [];
  while (gPts.length < N) {
    const u = R(), v = R(), o = (Math.min(531, Math.floor((1 - v) * 532)) * 512 + Math.floor(u * 512)) * 4;
    if (gImg[o + 3] < 128 || v < 0.05) continue;
    gPts.push([(u - 0.5) * GA * GH, GY + (v - 0.5) * GH, 0.1 + R() * 0.12, Math.pow(gImg[o] / 255, 2.2), u * 0.6 + (1 - v) * 0.4]);
  }
  // match grains by where they are across the frame, so the sand flows instead of scrambling
  const bySide = (pts, w) => pts.map((p) => [p[0] + (R() - 0.5) * w * 0.22, p]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const sets = [bySide(gPts, GA * GH), bySide(HEAD.pts, 6.1), bySide(TAMIL.pts, 6.3), bySide(ASK.pts, 6.1)];
  const geo = new THREE.BufferGeometry();
  sets.forEach((s, k) => { const a = new Float32Array(N * 3); s.forEach((p, i) => { a[i * 3] = p[0]; a[i * 3 + 1] = p[1]; a[i * 3 + 2] = p[2]; }); geo.setAttribute(k ? `p${k}` : "position", new THREE.BufferAttribute(a, 3)); });
  {
    const col = new Float32Array(N * 4), rnd = new Float32Array(N * 4), del = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      col[i * 4] = sets[0][i][3]; col[i * 4 + 1] = sets[1][i][3]; col[i * 4 + 2] = sets[2][i][3]; col[i * 4 + 3] = sets[3][i][3];
      for (let j = 0; j < 4; j++) rnd[i * 4 + j] = R();
      del[i * 3] = sets[0][i][4]; del[i * 3 + 1] = sets[1][i][0] / 6.1 + 0.5; del[i * 3 + 2] = sets[2][i][0] / 6.3 + 0.5;
    }
    geo.setAttribute("aCol", new THREE.BufferAttribute(col, 4)); geo.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 4)); geo.setAttribute("aDel", new THREE.BufferAttribute(del, 3));
  }
  const S = { b: [BURST, 0.85, 1.25], t: [TO_TAMIL, 0.35, 0.85], e: [TO_ENGLISH, 0.3, 0.75] };
  const sU = { T: { value: 0 }, uB: { value: new THREE.Vector3(...S.b) }, uT: { value: new THREE.Vector3(...S.t) }, uE: { value: new THREE.Vector3(...S.e) }, uPx: { value: H / (2 * TAN) }, uFade: { value: 1 } };
  const sand = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: sU, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 p1,p2,p3; attribute vec4 aCol,aRnd; attribute vec3 aDel; uniform float T,uPx; uniform vec3 uB,uT,uE; varying vec3 vC; varying float vA;
      float pr(vec3 s,float d,float j){ return clamp((T-s.x-d*s.y-j*0.10)/s.z,0.0,1.0); }
      float ez(float x){ return x<0.5?8.0*x*x*x*x:1.0-pow(-2.0*x+2.0,4.0)/2.0; }
      vec3 flow(vec3 p){ return vec3(sin(p.y*1.7+p.z*2.3+T*0.9)+0.5*sin(p.y*4.1-T),sin(p.x*1.5-p.z*1.9+1.3+T*0.7)+0.5*cos(p.x*3.7+T*1.1),cos(p.x*1.9+p.y*1.4+0.7)); }
      void main(){
        float a=pr(uB,aDel.x,aRnd.x), b=pr(uT,aDel.y,aRnd.y), c=pr(uE,aDel.z,aRnd.z);
        vec3 p=mix(mix(mix(position,p1,ez(a)),p2,ez(b)),p3,ez(c));
        float wa=sin(3.14159*a), wb=sin(3.14159*b), wc=sin(3.14159*c); float w=wa+wb*0.62+wc*0.5;
        vec3 f=flow(p*0.8+aRnd.xyz*0.55); p+=f*vec3(0.62,0.5,0.7)*w; p.y-=wa*wa*0.35; p.z+=wa*(aRnd.w*aRnd.w*3.2)+(wb+wc)*aRnd.w*0.9;
        vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv;
        float big=pow(aRnd.w,6.0); float sz=mix(0.0105+0.010*aRnd.y,0.013+big*0.035,clamp(w,0.0,1.0)); gl_PointSize=max(1.15,sz*uPx/-mv.z);
        vec3 ink=vec3(0.896,0.880,0.855), red=vec3(0.752,0.0185,0.0110);
        vec3 stone=vec3(1.0,0.96,0.91)*(aCol.x*1.15+0.02); vec3 t1=mix(ink,red,aCol.y),t2=mix(ink,red,aCol.z),t3=mix(ink,red,aCol.w);
        vC=mix(mix(mix(stone,t1,smoothstep(0.35,0.9,a)),t2,smoothstep(0.3,0.8,b)),t3,smoothstep(0.3,0.8,c));
        float glint=pow(0.5+0.5*sin(T*(9.0+20.0*aRnd.y)+aRnd.x*40.0),10.0); vC*=mix(1.0,0.45+0.75*aRnd.z+2.2*glint*step(0.8,aRnd.y),clamp(w*1.4,0.0,1.0));
        vC+=vec3(2.6,0.75,0.25)*step(0.82,aRnd.z)*exp(-a*9.0)*step(0.001,a);
        vA=step(0.0001,a);
      }`,
    fragmentShader: "uniform float uFade; varying vec3 vC; varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float r=dot(d,d); if(vA<0.5||r>0.25) discard; gl_FragColor=vec4(vC,uFade*smoothstep(0.25,0.12,r)); }",
  }));
  sand.frustumCulled = false; sand.renderOrder = 4; scene.add(sand);

  /* ============ 5 · the phone, and the words it uncovers ============ */
  function rrect(w, h, r, s = new THREE.Shape(), ox = 0, oy = 0) {
    const x = ox - w / 2, y = oy - h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s;
  }
  const flat = (w, h, r) => { const s = new THREE.ShapeGeometry(rrect(w, h, r), 20), p = s.attributes.position, u = s.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return s; };
  const PW = 0.86, PH = (PW * 1948) / 900;
  const phone = new THREE.Group();
  const bodyGeo = new THREE.ExtrudeGeometry(rrect(PW + 0.035, PH + 0.035, 0.135), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 6, curveSegments: 20 });
  bodyGeo.translate(0, 0, -0.025);
  phone.add(new THREE.Mesh(bodyGeo, new THREE.MeshPhysicalMaterial({ color: 0x55555a, metalness: 1, roughness: 0.24 })));
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x060606, metalness: 0, roughness: 0.12, clearcoat: 1 });
  const fr = new THREE.Mesh(flat(PW + 0.05, PH + 0.05, 0.14), glass); fr.position.z = 0.0465; phone.add(fr);
  const scr = new THREE.Mesh(flat(PW, PH, 0.12), new THREE.MeshBasicMaterial({ map: tMHero })); scr.position.z = 0.0475; phone.add(scr);
  const back = new THREE.Mesh(flat(PW + 0.05, PH + 0.05, 0.14), glass); back.rotation.y = Math.PI; back.position.z = -0.0465; phone.add(back);
  const cv = (w, h, f) => { const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const markTex = cv(512, 512, (x) => { x.fillStyle = "#e1251b"; x.beginPath(); x.arc(256, 256, 250, 0, 7); x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 29; [[0, -82], [82, 0], [0, 82], [-82, 0]].forEach(([a, b]) => { x.beginPath(); x.arc(256 + a, 256 + b, 66, 0, 7); x.stroke(); }); x.fillStyle = "#fff"; x.beginPath(); x.arc(256, 256, 25, 0, 7); x.fill(); });
  const bm = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), new THREE.MeshBasicMaterial({ map: markTex, transparent: true })); bm.rotation.y = Math.PI; bm.position.set(0, 0.1, -0.0485); phone.add(bm);
  phone.scale.setScalar(1.72); scene.add(phone);

  // words sit in the world behind the phone; which side of the phone you are on decides what you see
  function word(big, small) {
    const t = cv(2000, 800, (x) => { x.fillStyle = "#fbf6f0"; x.font = "600 420px Poppins"; x.textBaseline = "alphabetic"; const k = Math.min(1, 1960 / x.measureText(big).width); x.font = `600 ${420 * k}px Poppins`; x.fillText(big, 8, 440); x.font = "500 92px Poppins"; x.fillText(small, 26, 650); });
    const u = { uMap: { value: t }, uL: { value: -1e4 }, uR: { value: 1e5 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 1.64), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
      fragmentShader: "uniform sampler2D uMap; uniform float uL,uR; varying vec2 vUv; void main(){ if(gl_FragCoord.x<uL||gl_FragCoord.x>uR) discard; vec4 c=texture2D(uMap,vUv); if(c.a<0.004) discard; gl_FragColor=c; }" }));
    m.renderOrder = -10; m.visible = false; scene.add(m); return { m, u };
  }
  const words = [word("Private.", "Your questions are never stored."), word("Verified.", "Every answer shows its source."), word("Free.", "For everyone. Always.")];

  /* ============ 6 · a counter that dials help ============ */
  const box = new THREE.Group(); scene.add(box);
  const plastic = new THREE.MeshPhysicalMaterial({ color: 0xfaf8f4, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5 });
  const BW = 5.3, BH = 2.7, BD = 0.7;
  const sh = rrect(BW, BH, 0.3);
  const DX = -0.62, DY = 0.38, DWW = 3.55, DWH = 1.12, LY = -0.78, LH = 0.52;
  sh.holes.push(rrect(DWW, DWH, 0.12, new THREE.Path(), DX, DY), rrect(DWW, LH, 0.12, new THREE.Path(), DX, LY));
  const bg1 = new THREE.ExtrudeGeometry(sh, { depth: BD, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.04, bevelSegments: 6, curveSegments: 18 }); bg1.translate(0, 0, -BD);
  box.add(new THREE.Mesh(bg1, plastic));
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(BW * 0.95, BH * 0.92), new THREE.MeshBasicMaterial({ color: 0x0a0a0a })); pit.position.z = -BD * 0.9; box.add(pit);
  const FACES = 12, SYM = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "", ""];
  const boxInv = { value: new THREE.Matrix4() };
  function drum(w, r, n, draw, tw, th, win) {
    const t = cv(tw, th * n, (x, a, b) => { x.fillStyle = "#141414"; x.fillRect(0, 0, a, b); for (let k = 0; k <= n; k++) { x.save(); x.translate(a / 2, b - k * th); draw(x, k % n, a, th); x.restore(); } });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const M = 96, pos = [], nor = [], uv = [], ix = [];
    for (let i = 0; i <= M; i++) { const f = (i / M) * Math.PI * 2; for (const s of [-0.5, 0.5]) { pos.push(s * w, Math.sin(f) * r, Math.cos(f) * r); nor.push(0, Math.sin(f), Math.cos(f)); uv.push(s + 0.5, i / M); } if (i < M) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); gg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); gg.setIndex(ix);
    const mat = new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.42, clearcoat: 0.3 });
    mat.onBeforeCompile = (q) => { q.uniforms.uInv = boxInv; q.uniforms.uWin = { value: win };
      q.vertexShader = q.vertexShader.replace("#include <common>", "#include <common>\nuniform mat4 uInv; varying vec2 vBx;").replace("#include <project_vertex>", "#include <project_vertex>\nvBx=(uInv*modelMatrix*vec4(transformed,1.0)).yz;");
      q.fragmentShader = q.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec2 uWin; varying vec2 vBx;").replace("void main() {", "void main() {\n if(abs(vBx.x-uWin.x)>uWin.y||vBx.y<-0.6) discard;"); };
    return new THREE.Mesh(gg, mat);
  }
  const DR = 1.42, drums = [];
  for (let i = 0; i < 5; i++) {
    const d = drum(0.675, DR, FACES, (x, k) => { x.fillStyle = "#f6f2ec"; x.font = "600 300px Poppins"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(SYM[k], 0, 16); }, 300, 330, new THREE.Vector2(DY, 0.75));
    d.position.set(DX + (i - 2) * 0.7, DY, -DR + 0.0); box.add(d); drums.push(d);
  }
  const LABELS = ["Emergency", "Mental health, 24×7", "Free legal aid"];
  const lab = drum(3.46, 0.8, 12, (x, k) => { if (k < 3) { x.fillStyle = "#ff5a4e"; x.font = "500 104px Poppins"; x.textAlign = "left"; x.textBaseline = "middle"; x.fillText(LABELS[k], -590, 6); } }, 1260, 152, new THREE.Vector2(LY, 0.36));
  lab.position.set(DX, LY, -0.8); box.add(lab);
  const btn = new THREE.Group(); btn.position.set(1.86, 0.38, 0.05); box.add(btn);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.52, 0.08, 72), new THREE.MeshPhysicalMaterial({ color: 0xd2cec6, roughness: 0.3, metalness: 0.5 })); collar.rotation.x = Math.PI / 2; btn.add(collar);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.22, 72), new THREE.MeshPhysicalMaterial({ color: RED, roughness: 0.38, clearcoat: 0.6, emissive: RED, emissiveIntensity: 0.12 })); cap.rotation.x = Math.PI / 2; btn.add(cap);
  const print = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.3), new THREE.MeshBasicMaterial({ transparent: true, map: cv(800, 200, (x) => { x.fillStyle = "#1a1a1a"; x.font = "600 96px Poppins"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("Call", 400, 100); }) })); print.position.set(1.86, -0.78, 0.053); box.add(print);
  const NUM = [[10, 10, 1, 1, 2], [1, 4, 4, 1, 6], [1, 5, 1, 0, 0]];
  const pitch = 2 * Math.PI / FACES;

  // until the phone has passed, the counter exists only on the side it has uncovered
  const cut = new THREE.Plane(new THREE.Vector3(1, 0, 0), 1e4); renderer.localClippingEnabled = true;
  box.traverse((o) => { if (o.material) o.material.clippingPlanes = [cut]; });

  /* ============ 7 · overlays in pixels: the red disc, the mark, the wordmark ============ */
  const discU = { uC: { value: new THREE.Vector2(W / 2, H / 2) }, uR: { value: 0 }, uK: { value: 0 }, uFill: { value: 0 } };
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: discU, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: "void main(){ gl_Position=vec4(position.xy,0.0,1.0); }",
    fragmentShader: `uniform vec2 uC; uniform float uR,uK; float arc(vec2 p,vec2 c,float k){ vec2 d=(p-c); float r=length(d); float a=atan(d.x,d.y)/6.2831853; a=fract(a+1.0); float ring=1.0-smoothstep(0.052,0.064,abs(r-0.264)); return ring*step(a,k); }
      void main(){ vec2 p=gl_FragCoord.xy-uC; float r=length(p); float a=1.0-smoothstep(uR-1.0,uR+1.0,r); if(a<0.003) discard; vec3 c=vec3(0.752,0.0185,0.0110); vec2 q=p/max(uR,1.0); float m=0.0;
        for(int i=0;i<4;i++){ float f=float(i)*1.5707963; m=max(m,arc(q,vec2(sin(f),cos(f))*0.328,clamp(uK*2.2-float(i)*0.4,0.0,1.0))); } m=max(m,(1.0-smoothstep(0.09,0.105,length(q)))*smoothstep(0.75,1.0,uK));
        gl_FragColor=vec4(mix(c,vec3(1.0),m),a); }` }));
  disc.renderOrder = 100; disc.frustumCulled = false; scene.add(disc);
  function sprite(w, h, draw) {
    const u = { uMap: { value: cv(w * 2, h * 2, (x) => { x.scale(2, 2); draw(x, w, h); }) }, uP: { value: new THREE.Vector2() }, uClip: { value: -1 }, uA: { value: 1 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: `uniform vec2 uP; varying vec2 vUv; void main(){ vUv=uv; vec2 q=uP+(position.xy)*vec2(${w}.0,${h}.0); gl_Position=vec4(q/vec2(${W / 2}.0,${H / 2}.0)-1.0,0.0,1.0); }`,
      fragmentShader: "uniform sampler2D uMap; uniform float uClip,uA; varying vec2 vUv; void main(){ if(gl_FragCoord.x<uClip) discard; vec4 c=texture2D(uMap,vUv); gl_FragColor=vec4(c.rgb,c.a*uA); }" }));
    m.renderOrder = 90; m.frustumCulled = false; m.visible = false; scene.add(m); return { m, u };
  }
  const wordmark = sprite(760, 260, (x, w, h) => { x.fillStyle = "#f3f1ee"; x.font = "600 190px Poppins"; x.textBaseline = "alphabetic"; x.letterSpacing = "-5px"; x.fillText("Dorothy", 6, 178); });
  const url = sprite(900, 70, (x, w) => { x.fillStyle = "#a9a5a0"; x.font = "400 34px Poppins"; x.textAlign = "center"; x.fillText("dorothy.in", w / 2, 46); });

  /* ---------------- camera ---------------- */
  const pointer = { x: 0, y: 0 }, look = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), va = new THREE.Vector3();
  const cam = (x, y, z, tx, ty, tz, roll = 0) => { camera.position.set(x + pointer.x * 0.25, y - pointer.y * 0.15, z); camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.lookAt(look.set(tx, ty, tz)); };
  const px = (v) => { va.copy(v).project(camera); return [(va.x * 0.5 + 0.5) * W, (va.y * 0.5 + 0.5) * H]; };
  const M4 = new THREE.Matrix4();

  function pose(t) {
    t = clamp(t, 0, DURATION);
    [kolam, dots, goddess, sand, phone, box, HEAD.mesh, TAMIL.mesh, ASK.mesh, wordmark.m, url.m, disc].forEach((o) => (o.visible = false));
    words.forEach((w) => (w.m.visible = false));
    discU.uK.value = 0;
    bgU.uA.value.copy(BLACK); bgU.uB.value.copy(BLACK); bgU.uX.value = -10; bgU.uV.value = 1;
    scene.environmentIntensity = 1; key.intensity = 1.6;

    /* 1 to 4: black world */
    if (t < DIVE1[1]) {
      // the ride: just above the line, chasing its burning tip, then up and out
      const ride = 0.015 + 0.44 * (0.55 * t / 1.7 + 0.45 * i3(clamp(t / 1.7)));
      const pull = io5(seg(t, 1.05, 2.35));
      if (t < 5.4) {
        kolam.visible = true;
        const relax = io3(seg(t, 1.75, 2.75));
        kU.uD.value = lerp(2.35, 0, relax); kU.uS.value = lerp(0.36, 0.605, relax); kU.uZ.value = lerp(0.42, 0, relax);
        kU.uTip.value = t < 2.0 ? Math.min(1, ride + 0.035 + 0.52 * io3(seg(t, 0.95, 2.0))) : 1;
        kU.uHeat.value = 0.75 * seg(t, 2.2, 2.9); kU.uR.value = lerp(lerp(0.024, 0.045, io3(seg(t, 1.0, 1.9))), 0.011, relax);
        kU.uSpin.value = 0;
        const blow = o3(seg(t, BURST - 0.02, 5.2));
        kolam.scale.setScalar(1 + blow * 1.1); kolam.position.set(0, 0.12 * relax, -0.55 * io3(seg(t, 1.6, 2.1)));
        kU.uAlpha.value = 1 - seg(t, BURST + 0.1, 5.1);
      }
      if (t < 2.7) {
        dots.visible = true; const gone = io3(seg(t, 1.8, 2.5));
        dotList.forEach(([x, y], i) => { const s = 1 - gone; dots.setMatrixAt(i, M4.makeScale(s, s, s).setPosition(x * (1 + gone * 0.7), y * (1 + gone * 0.7), 0)); });
        dots.instanceMatrix.needsUpdate = true;
      }
      if (t > 1.7 && t < 5.2) {
        goddess.visible = true;
        const l = seg(t, 1.9, 3.9);
        gU.uAmt.value = o3(seg(t, 1.9, 2.9)) * 1.05;
        gU.uL.value.set(lerp(-1.3, 0.75, io3(l)), lerp(-0.7, 0.6, o3(l)), 0.62);
        gU.uCut.value = t < BURST ? -1 : (t - BURST) / S.b[1];
      }
      if (t > BURST) { sand.visible = true; sU.T.value = t; sU.uFade.value = 1; }
      const crisp = (o, s, next) => { const land = s[0] + s[2] + 0.08; if (t > land - 0.1 && t < (next ? next[0] + next[1] + 0.4 : 99)) { o.mesh.visible = true; o.u.uIn.value = ((t - land) / (s[1] + 0.15)) * 1.3 - 0.13; o.u.uOut.value = next ? ((t - next[0]) / next[1]) * 1.1 - 0.05 : -1; } };
      crisp(HEAD, S.b, S.t); crisp(TAMIL, S.t, S.e); crisp(ASK, S.e, null);

      // camera: ride pose blended into the wide pose, then one long push that never stops
      const wide = () => {
        const a = seg(t, 1.6, BURST + 0.4), b = io3(seg(t, BURST - 0.1, 5.9)), d = t - 5.5;
        cam(lerp(lerp(0.9, -0.55, io3(a)), 0, b), lerp(lerp(-0.35, 0.1, a), 0, b) , lerp(lerp(8.9, 7.7, o3(a)), 8.35, b) - Math.max(0, d) * 0.07, 0, 0, 0, lerp(-0.02, 0, b));
      };
      if (pull < 1) {
        wide(); const wp = camera.position.clone(); qb.copy(camera.quaternion);
        const p = kPoint(ride), q = kPoint(ride + 0.045), dir = q.clone().sub(p).normalize(), side = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
        const cp = p.clone().addScaledVector(dir, -0.34).addScaledVector(side, 0.11 + 0.05 * Math.sin(t * 2.2)); cp.z += 0.27;
        camera.position.copy(cp); camera.up.set(0, 0, 1).addScaledVector(side, 0.35).normalize(); camera.lookAt(q.addScaledVector(dir, 0.1)); qa.copy(camera.quaternion);
        camera.position.lerpVectors(cp, wp, pull); camera.quaternion.slerpQuaternions(qa, qb, io3(seg(t, 1.0, 2.15)));
      } else wide();

      // into the full stop: the dot of the sentence becomes the next world
      const d1 = seg(t, DIVE1[0], DIVE1[1]);
      if (d1 > 0) {
        const k = i3(d1); camera.position.lerp(va.set(ASK.dot.x, ASK.dot.y, 1.4), k * 0.9);
        camera.updateMatrixWorld(); const [cx, cy] = px(ASK.dot);
        disc.visible = true; discU.uC.value.set(cx, cy); discU.uR.value = (ASK.dotR * H) / (2 * TAN * camera.position.z) * 1.02 + 2600 * d1 ** 5;
      }
      camera.updateMatrixWorld();
    }

    /* 5: red world, cut by a phone */
    if (t >= DIVE1[1] - 0.001 && t < PASS[3][1] + 0.1) {
      cam(0, 0, 8, 0, 0, 0);
      const XR = 1.75;
      const rests = [[-6.2, XR], [XR, -XR], [-XR, XR], [XR, -6.4]];
      let i = 0; PASS.forEach((p, k) => { if (t >= p[0]) i = k; });
      const raw = seg(t, PASS[i][0], PASS[i][1]), k = io3(raw), [a, b] = rests[i];
      const right = b > a, hold = Math.max(0, t - PASS[i][1]);
      phone.visible = raw < 1 || i < 3;
      const near = i === 3 ? Math.sin(Math.PI * Math.min(1, raw * 1.1)) : Math.sin(Math.PI * raw) * 0.32;
      phone.position.set(lerp(a, b, k) + (right ? 1 : -1) * hold * 0.06, 0, near * 4.0);
      if (i === 3) { // swing out toward us first, then cross as one full-height shutter
        const c0 = seg(raw, 0.3, 1), c = c0 * c0 * (3 - 2 * c0); phone.position.set(lerp(lerp(a, 2.15, io3(seg(raw, 0, 0.32))), -2.9, c), 0, 4.4 * io3(seg(raw, 0, 0.32)));
      }
      const face = (x) => (x > 0 ? -0.42 : 0.42);
      phone.rotation.set(0, lerp(i === 0 ? 0.42 : face(a), face(b), k) + (right ? 1 : -1) * Math.PI * 2 * k + hold * 0.07 * (right ? 1 : -1), 0);
      const chat = (n) => n === 1; // the screen changes while its back is turned
      scr.material.map = (raw < 0.5 ? chat(i - 1) : chat(i)) ? tMChat : tMHero;
      camera.updateMatrixWorld(); phone.updateMatrixWorld();
      const [sx] = px(phone.position);
      bgU.uA.value.copy(RED); bgU.uB.value.copy(RED); bgU.uV.value = 0.55;
      if (i === 3) { bgU.uB.value.copy(PAPER); bgU.uX.value = raw < 0.32 ? 1e5 : sx;
        const d = va.copy(phone.position).sub(camera.position); cut.normal.set(-d.z, 0, d.x).normalize(); cut.constant = -cut.normal.dot(camera.position); }
      words.forEach((w, n) => {
        const isNew = n === i, isOld = n === i - 1; if (!isNew && !isOld) return;
        w.m.visible = true; w.m.position.set((n === 1 ? 1.45 : -1.25) + (t - PASS[n][1]) * (n === 1 ? 0.05 : -0.05), 0, 0);
        w.u.uL.value = -1e4; w.u.uR.value = 1e5;
        if (raw < 1) { if (isNew) w.u[right ? "uR" : "uL"].value = sx; else w.u[right ? "uL" : "uR"].value = sx; }
        else if (isOld) w.m.visible = false;
      });
    }

    /* 6: paper world, the counter */
    if (t >= PASS[3][0] && t < DIVE2[1]) {
      box.visible = t > PASS[3][0] + 0.32 * (PASS[3][1] - PASS[3][0]); if (t >= PASS[3][1]) cut.constant = 1e4;
      const inn = o5(seg(t, 13.9, 14.95));
      if (t >= PASS[3][1]) { bgU.uA.value.copy(PAPER); bgU.uB.value.copy(PAPER); bgU.uV.value = 0.6; }
      const drift = t - 14.2;
      box.position.set(lerp(3.4, 0, inn), 0, lerp(-3, 0, inn));
      box.rotation.set(lerp(0.1, 0.16, inn), lerp(-1.1, -0.30, inn) + drift * 0.13, 0);
      const ang = (d, i) => { // which face is forward, including the spins between numbers
        let v = 10; NUM.forEach((n, k) => { const x = seg(t, ROLL[k] + i * 0.045, ROLL[k] + 0.42 + i * 0.075); const target = n[i] + 12 * (k + 1) * 1; if (x > 0) v = lerp(v, target, settle(x)); }); return v;
      };
      box.updateMatrixWorld(); boxInv.value.copy(box.matrixWorld).invert();
      scene.environmentIntensity = 1.35; key.intensity = 3.4;
      drums.forEach((d, i) => { d.rotation.x = ang(d, i) * pitch; });
      let l = -1; ROLL.forEach((r, k) => { l = lerp(l, k, settle(seg(t, r + 0.05, r + 0.55))); }); lab.rotation.x = l * pitch;
      let press = 0; [...ROLL, DIVE2[0] - 0.12].forEach((r) => { press = Math.max(press, Math.sin(Math.PI * seg(t, r - 0.12, r + 0.16))); });
      cap.position.z = 0.12 - press * 0.09;
      const d2 = seg(t, DIVE2[0], DIVE2[1]);
      if (t >= PASS[3][1]) cam(0, 0.05 * io3(seg(t, PASS[3][1], 15.4)), 8 - (t - PASS[3][1]) * 0.22, 0, 0, 0);
      cap.material.emissiveIntensity = 0.12 + 0.75 * o3(seg(d2, 0, 0.35));
      if (d2 > 0) {
        camera.updateMatrixWorld(); box.updateMatrixWorld(); const w = cap.getWorldPosition(new THREE.Vector3());
        camera.position.lerp(new THREE.Vector3(w.x, w.y, w.z + 1.6), i3(d2) * 0.92); camera.updateMatrixWorld(); const [cx, cy] = px(w);
        if (d2 > 0.35) { disc.visible = true; discU.uC.value.set(cx, cy); discU.uR.value = 2500 * ((d2 - 0.35) / 0.65) ** 3; }
      }
      camera.updateMatrixWorld();
    }

    /* 7: the dot, the mark, the name */
    if (t >= DIVE2[1]) {
      cam(0, 0, 8, 0, 0, 0); disc.visible = true;
      const shrink = o5(seg(t, DIVE2[1], 18.0)), glide = io5(seg(t, 17.85, 18.6));
      const r = lerp(1250, 92, shrink), x = lerp(W / 2, 590, glide), y = H / 2 + 10;
      discU.uC.value.set(x, y); discU.uR.value = r; discU.uK.value = io3(seg(t, 17.65, 18.45));
      if (glide > 0) { wordmark.m.visible = true; wordmark.u.uP.value.set(lerp(W / 2 - 330, 1096, glide), y - 6); wordmark.u.uClip.value = x; }
      const ua = o3(seg(t, 18.5, 18.9)); if (ua > 0) { url.m.visible = true; url.u.uA.value = ua; url.u.uP.value.set(W / 2, y - 200); }
    }
  }

  /* ---------------- linear light: shutter, bloom, finish ---------------- */
  const HF = { type: THREE.HalfFloatType, depthBuffer: false };
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: exportMode ? 0 : 4 });
  const acc = new THREE.WebGLRenderTarget(W, H, HF);
  const b1 = new THREE.WebGLRenderTarget(W / 4, H / 4, HF), b2 = new THREE.WebGLRenderTarget(W / 4, H / 4, HF);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(); quad.frustumCulled = false; qs.add(quad); const qc = new THREE.Camera();
  const VS = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.0,1.0); }";
  const mAdd = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, w: { value: 1 } }, vertexShader: VS, fragmentShader: "uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor=vec4(min(texture2D(t,vUv).rgb,vec3(12.0))*w,1.0); }", blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false });
  const mBright = new THREE.ShaderMaterial({ uniforms: { t: { value: acc.texture } }, vertexShader: VS, fragmentShader: "uniform sampler2D t; varying vec2 vUv; void main(){ vec3 c=texture2D(t,vUv).rgb; gl_FragColor=vec4(max(c-0.92,0.0),1.0); }", depthTest: false });
  const mBlur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: VS, fragmentShader: "uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec3 s=vec3(0.0); float w=0.0; for(int i=-9;i<=9;i++){ float k=exp(-float(i*i)/30.0); s+=texture2D(t,vUv+d*float(i)).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.0); }", depthTest: false });
  const mOut = new THREE.ShaderMaterial({ uniforms: { t: { value: acc.texture }, b: { value: b1.texture }, s: { value: 0 }, f: { value: 1 } }, vertexShader: VS, fragmentShader: `uniform sampler2D t,b; uniform float s,f; varying vec2 vUv; float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+s)*43758.5453); }
    void main(){ vec3 c=texture2D(t,vUv).rgb+texture2D(b,vUv).rgb*0.55; c*=f; c=mix(c,1.0-exp(-(c-0.75)*2.2)*0.25-0.0,step(0.75,c)); c=mix(12.92*c,1.055*pow(max(c,0.0),vec3(1.0/2.4))-0.055,step(0.0031308,c)); c+=(h(gl_FragCoord.xy)-0.5)*0.012; gl_FragColor=vec4(c,1.0); }`, depthTest: false });
  renderer.autoClear = false;
  const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, qc); };

  // how many moments a frame needs: a lot while something crosses the frame, few at rest
  const FAST = [[0.9, 2.2, 14], [BURST, 5.6, 10], [DIVE1[0], DIVE1[1], 16], ...PASS.map(([a, b]) => [a, b, 24]), [13.85, 14.6, 20], ...ROLL.map((r) => [r, r + 0.35, 16]), [DIVE2[0], 17.8, 14], [17.85, 18.6, 20]];
  const samples = (t) => FAST.reduce((m, [a, b, k]) => (t >= a - 0.02 && t <= b + 0.02 ? Math.max(m, k) : m), 6);
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  function render(t, K = 1, shutter = 0) {
    if (K === "auto") K = samples(t);
    renderer.setRenderTarget(acc); renderer.setClearColor(0, 0); renderer.clear();
    for (let k = 0; k < K; k++) {
      pose(t + (K > 1 ? ((k + 0.5) / K - 0.5) * shutter : 0));
      if (K > 1) camera.setViewOffset(W, H, halton(k + 1, 2) - 0.5, halton(k + 1, 3) - 0.5, W, H); else camera.clearViewOffset();
      renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, camera); camera.clearViewOffset();
      mAdd.uniforms.w.value = 1 / K; pass(mAdd, acc);
    }
    pass(mBright, b1);
    for (const s of [1, 2.2]) { mBlur.uniforms.t.value = b1.texture; mBlur.uniforms.d.value.set((s * 4) / W, 0); pass(mBlur, b2); mBlur.uniforms.t.value = b2.texture; mBlur.uniforms.d.value.set(0, (s * 4) / H); pass(mBlur, b1); }
    mOut.uniforms.s.value = (t * 60) % 97; mOut.uniforms.f.value = o3(seg(t, 0, 0.25)) * (1 - seg(t, 19.2, 19.5));
    pass(mOut, null);
  }
  return { render, pointer, frame(t, K, shutter) { render(t, K, shutter); return renderer.domElement; } };
}
