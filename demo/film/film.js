/*
 * Dorothy, product film.
 * Every frame is a pure function of time: render(t). The same engine drives the interactive
 * player (scrub, chapters, parallax) and the frame-exact MP4 export.
 */
import * as THREE from "./vendor/three.module.min.js";

export const W = 1920, H = 1080, FPS = 30, DURATION = 60;
const RED = 0xe1251b, RED_CSS = "#e1251b", INK = "#f3f1ee", DIM = "#7d7a76";

export const CHAPTERS = [
  { id: "01", name: "THREAD", t: 0 },
  { id: "02", name: "MORE THAN SEEN", t: 6.2 },
  { id: "03", name: "THE PRODUCT", t: 14.6 },
  { id: "04", name: "DOROTHY AI", t: 23.0 },
  { id: "05", name: "VERIFIED HELP", t: 34.8 },
  { id: "06", name: "ON DEVICE", t: 41.8 },
  { id: "07", name: "THE CYCLE", t: 48.0 },
  { id: "08", name: "DOROTHY", t: 54.4 },
];

/* ---------------- maths ---------------- */
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const ease = {
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  out: (x) => 1 - Math.pow(1 - x, 3),
  in: (x) => x * x * x,
  expoInOut: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2),
  expoOut: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  back: (x) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  spring: (x) => (x >= 1 ? 1 : 1 - Math.exp(-6.5 * x) * Math.cos(10.5 * x)),
};
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ---------------- setup ---------------- */
export async function createFilm(stage, { exportMode = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: exportMode, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x070707, 1);
  const ui = document.createElement("canvas");
  ui.width = W; ui.height = H;
  const g = ui.getContext("2d");
  stage.append(renderer.domElement, ui);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, W / H, 0.05, 200);

  /* soft studio reflections for the metal and glass */
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 8), new THREE.MeshBasicMaterial({ color: 0x050505, side: THREE.BackSide })));
  const box = (w, h, x, y, z, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m); };
  box(14, 4, -6, 8, 6, new THREE.Color(3.2, 3.1, 3.0));
  box(4, 10, 10, 2, -2, new THREE.Color(1.4, 1.4, 1.5));
  box(6, 3, -9, -2, -6, new THREE.Color(1.6, 0.25, 0.18));
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.05).texture;

  scene.add(new THREE.HemisphereLight(0xffffff, 0x120404, 0.5));
  const key = new THREE.DirectionalLight(0xfff3e8, 2.2); key.position.set(-4, 6, 6); scene.add(key);
  const rim = new THREE.PointLight(RED, 40, 30, 1.6); rim.position.set(5, -2, -3); scene.add(rim);

  /* ---------------- assets ---------------- */
  const loader = new THREE.TextureLoader();
  const tex = (url, srgb = true) => new Promise((res, rej) => loader.load(url, (t) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8; res(t);
  }, undefined, rej));
  const [tColor, tNormal, tDepth, tHero, tHeroSand, tHome, tChat, tMHero, tMChat] = await Promise.all([
    tex("shots/color.webp"), tex("shots/normal.webp", false), tex("shots/depth.webp", false),
    tex("shots/hero.jpg"), tex("shots/hero-sand.jpg"), tex("shots/home-full.jpg"), tex("shots/chat.jpg"),
    tex("shots/mobile-hero.jpg"), tex("shots/mobile-chat.jpg"),
  ]);
  await Promise.all(["500 64px Poppins", "600 64px Poppins", "300 64px Poppins", "400 20px 'JetBrains Mono'", "500 20px 'JetBrains Mono'", "400 30px 'Noto Sans Tamil'"].map((f) => document.fonts.load(f, "Aaதமிழ்")));

  /* ---------------- helpers ---------------- */
  function rrect(w, h, r) {
    const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  function slab(w, h, d, r, mat) {
    const geo = new THREE.ExtrudeGeometry(rrect(w, h, r), { depth: d, bevelEnabled: true, bevelThickness: d * 0.3, bevelSize: Math.min(r * 0.45, d * 0.35), bevelSegments: 5, curveSegments: 14 });
    geo.translate(0, 0, -d / 2);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }
  function screenGeo(w, h, r) {
    const geo = new THREE.ShapeGeometry(rrect(w, h, r), 14);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    return geo;
  }
  const screenMat = (t) => new THREE.MeshBasicMaterial({ map: t, toneMapped: false, transparent: true });
  const aluminium = new THREE.MeshPhysicalMaterial({ color: 0x2a2a2d, metalness: 0.85, roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const glassBlack = new THREE.MeshPhysicalMaterial({ color: 0x050505, metalness: 0.2, roughness: 0.08, clearcoat: 1 });
  function canvasTex(w, h, draw) {
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    draw(c.getContext("2d"), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  }
  const mono = (px, weight = 400) => `${weight} ${px}px 'JetBrains Mono', monospace`;
  const sans = (px, weight = 500) => `${weight} ${px}px Poppins, sans-serif`;
  const tamil = (px, weight = 400) => `${weight} ${px}px 'Noto Sans Tamil', sans-serif`;

  /* ============ S1 · THREAD: pulli dots and a kolam line ============ */
  const s1 = new THREE.Group(); scene.add(s1);
  class Kolam extends THREE.Curve {
    getPoint(t, o = new THREE.Vector3()) {
      const a = t * Math.PI * 2, R = 4, r = 1, d = 2.35, k = (R - r) / r;
      return o.set((R - r) * Math.cos(a) + d * Math.cos(k * a), (R - r) * Math.sin(a) - d * Math.sin(k * a), 0.42 * Math.sin(8 * a)).multiplyScalar(0.36);
    }
  }
  const kolamGeo = new THREE.TubeGeometry(new Kolam(), 1400, 0.038, 16, true);
  const kolam = new THREE.Mesh(kolamGeo, new THREE.MeshPhysicalMaterial({ color: RED, roughness: 0.35, metalness: 0.1, clearcoat: 0.7, sheen: 0.4, sheenColor: new THREE.Color(0xff7a6a) }));
  s1.add(kolam);
  const dotPos = [];
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (Math.abs(i) + Math.abs(j) <= 6 && (i + j) % 2 === 0) dotPos.push([i * 0.29, j * 0.29]);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf3f1ee, roughness: 0.35, emissive: 0x222222 }), dotPos.length);
  s1.add(dots);
  s1.rotation.z = Math.PI / 4;
  const kolamIdx = kolamGeo.index.count;

  /* ============ S2 · the goddess, lit, then sand ============ */
  const s2 = new THREE.Group(); scene.add(s2);
  const GA = 1024 / 1063, GH = 3.1;
  const gU = {
    uColor: { value: tColor }, uNormal: { value: tNormal }, uDepth: { value: tDepth },
    uLight: { value: new THREE.Vector3(0, -1, 0.5) }, uAmt: { value: 0 }, uDis: { value: 0 },
  };
  const goddess = new THREE.Mesh(new THREE.PlaneGeometry(GA * GH, GH, 220, 228), new THREE.ShaderMaterial({
    uniforms: gU, transparent: true,
    vertexShader: `uniform sampler2D uDepth; varying vec2 vUv; void main(){ vUv=uv; vec3 p=position; p.z+=texture2D(uDepth,uv).r*0.2; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0); }`,
    fragmentShader: `
      uniform sampler2D uColor; uniform sampler2D uNormal; uniform sampler2D uDepth; uniform vec3 uLight; uniform float uAmt; uniform float uDis; varying vec2 vUv;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x),u.y); }
      void main(){
        vec4 c=texture2D(uColor,vUv); float a=smoothstep(0.3,0.75,c.a)*smoothstep(0.0,0.14,vUv.y); if(a<0.01) discard;
        vec3 n=normalize(texture2D(uNormal,vUv).xyz*2.0-1.0); float d=texture2D(uDepth,vUv).r; vec3 L=normalize(uLight);
        float wrap=(max(dot(n,L),0.0)+0.3)/1.3; float alb=pow(c.r,1.05);
        float sheen=pow(max(dot(n,normalize(L+vec3(0,0,1))),0.0),14.0)*0.14;
        vec3 col=vec3(1.0,0.975,0.95)*alb*(0.55+0.6*wrap)+sheen*alb;
        vec2 lp=vec2(0.5,0.55)+L.xy*vec2(0.32,0.3); vec2 dp=(vUv-lp)*vec2(1.0,0.85);
        col*=mix(0.6,1.05,exp(-dot(dp,dp)*2.4)); col*=mix(0.86,1.0,d); col*=uAmt;
        col+=vec3(0.88,0.15,0.1)*texture2D(uDepth,vUv).g*alb*0.16*uAmt;
        float s=vUv.x*0.45+(1.0-vUv.y)*0.55; float g=vn(vUv*vec2(300.0,300.0))*0.5+vn(vUv*48.0)*0.5;
        float cut=uDis*1.5-0.2; float k=s+g*0.3;
        if(uDis>0.0){ float keep=smoothstep(cut-0.006,cut+0.006,k); float lip=(1.0-smoothstep(0.0,0.03,k-cut))*keep; col=mix(col,col*0.35,lip*0.8); col+=vec3(0.5,0.25,0.1)*lip*0.25; a*=keep; if(a<0.01) discard; }
        gl_FragColor=vec4(col,a);
        #include <colorspace_fragment>
      }`,
  }));
  s2.add(goddess);
  const haloU = { uT: { value: 0 }, uDraw: { value: 0 }, uAlpha: { value: 1 } };
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.ShaderMaterial({
    uniforms: haloU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uT; uniform float uDraw; uniform float uAlpha; varying vec2 vUv;
      float h(float n){ return fract(sin(n)*43758.5453); } float n1(float x){ float i=floor(x), f=fract(x); return mix(h(i),h(i+1.0),f*f*(3.0-2.0*f)); }
      void main(){ vec2 p=vUv-0.5; float r=length(p); float a=atan(p.x,-p.y); float t=(a+3.14159)/6.28318;
        float drawn=smoothstep(uDraw,uDraw-0.02,abs(t-0.5)*2.0); float R=0.415;
        float fl=n1(t*70.0+uT*0.9)*0.7+n1(t*160.0-uT*1.7)*0.3; float tongue=0.012*smoothstep(0.35,1.0,fl);
        float line=exp(-abs(r-R)*700.0); float flame=exp(-max(r-R,0.0)/max(tongue,0.001)*2.2)*step(R,r)*smoothstep(0.35,1.0,fl)*0.55; float glow=exp(-abs(r-R)*30.0)*0.12;
        float fade=smoothstep(0.02,0.2,t)*smoothstep(0.98,0.8,t);
        float v=(line*0.85+flame*0.6+glow)*drawn*fade*uAlpha; vec3 col=mix(vec3(0.88,0.14,0.1),vec3(1.0,0.72,0.5),clamp(line*0.6+flame*0.5,0.0,1.0)); gl_FragColor=vec4(col*v,v); }`,
  }));
  halo.position.set(0, 0.18, -0.25);
  s2.add(halo);

  /* sand: grains born where the stone gives way, falling with weight. Deterministic in time. */
  const gImg = (() => { const c = document.createElement("canvas"); c.width = 256; c.height = 266; const x = c.getContext("2d"); x.drawImage(tColor.image, 0, 0, 256, 266); return x.getImageData(0, 0, 256, 266).data; })();
  const SAND = exportMode ? 22000 : 16000;
  const sandBase = new Float32Array(SAND * 3), sandVel = new Float32Array(SAND * 3), sandBirth = new Float32Array(SAND), sandLum = new Float32Array(SAND), sandSize = new Float32Array(SAND);
  {
    const R = rng(7); let n = 0;
    while (n < SAND) {
      const u = R(), v = 0.14 + R() * 0.86;
      const px = Math.floor(u * 255), py = Math.floor((1 - v) * 265);
      const a = gImg[(py * 256 + px) * 4 + 3] / 255;
      if (a < 0.5) continue;
      sandBase[n * 3] = (u - 0.5) * GA * GH; sandBase[n * 3 + 1] = (v - 0.5) * GH; sandBase[n * 3 + 2] = 0.04 + R() * 0.06;
      sandVel[n * 3] = (R() - 0.35) * 0.5; sandVel[n * 3 + 1] = R() * 0.45; sandVel[n * 3 + 2] = 0.2 + R() * 0.7;
      const s = u * 0.45 + (1 - v) * 0.55;
      sandBirth[n] = clamp((s + 0.2 + R() * 0.12) / 1.5);
      sandLum[n] = Math.pow(gImg[(py * 256 + px) * 4] / 255, 1.05);
      sandSize[n] = 1.4 + Math.pow(R(), 3) * 3.2;
      n++;
    }
  }
  const sandGeo = new THREE.BufferGeometry();
  const sandPos = new Float32Array(SAND * 3), sandAlpha = new Float32Array(SAND);
  sandGeo.setAttribute("position", new THREE.BufferAttribute(sandPos, 3));
  sandGeo.setAttribute("aAlpha", new THREE.BufferAttribute(sandAlpha, 1));
  sandGeo.setAttribute("aLum", new THREE.BufferAttribute(sandLum, 1));
  sandGeo.setAttribute("aSize", new THREE.BufferAttribute(sandSize, 1));
  const sand = new THREE.Points(sandGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `attribute float aAlpha; attribute float aLum; attribute float aSize; varying float vA; varying float vL; void main(){ vA=aAlpha; vL=aLum; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=aSize*(5.0/-mv.z); }`,
    fragmentShader: `varying float vA; varying float vL; void main(){ if(vA<0.01) discard; vec2 d=gl_PointCoord-0.5; float r=dot(d,d); if(r>0.25) discard; vec3 n=normalize(vec3(d*2.0,sqrt(max(0.0,0.25-r))*2.0)); float l=max(dot(n,normalize(vec3(-0.5,0.7,0.6))),0.0); gl_FragColor=vec4(vec3(1.0,0.96,0.92)*(0.25+vL*(0.4+0.9*l)),vA*smoothstep(0.25,0.12,r));
      #include <colorspace_fragment>
    }`,
  }));
  sand.frustumCulled = false;
  s2.add(sand);
  s2.position.set(1.45, -0.05, 0);

  /* ============ S3 · the product on devices ============ */
  const s3 = new THREE.Group(); scene.add(s3);
  const DW = 3.2, DH = 2.0;
  const display = new THREE.Group();
  display.add(slab(DW + 0.08, DH + 0.08, 0.05, 0.07, aluminium));
  const dGlass = new THREE.Mesh(screenGeo(DW + 0.04, DH + 0.04, 0.055), glassBlack); dGlass.position.z = 0.042; display.add(dGlass);
  const dScreenMat = screenMat(tHero);
  const dScreen = new THREE.Mesh(screenGeo(DW - 0.04, DH - 0.04, 0.035), dScreenMat); dScreen.position.z = 0.044; display.add(dScreen);
  const dScreen2Mat = screenMat(tHeroSand); dScreen2Mat.opacity = 0;
  const dScreen2 = new THREE.Mesh(dScreen.geometry, dScreen2Mat); dScreen2.position.z = 0.045; display.add(dScreen2);
  s3.add(display);
  const PW = 0.78, PH = PW * (1948 / 900) * 0.985;
  const phone = new THREE.Group();
  phone.add(slab(PW + 0.06, PH + 0.06, 0.08, 0.13, aluminium));
  const pGlass = new THREE.Mesh(screenGeo(PW + 0.03, PH + 0.03, 0.11), glassBlack); pGlass.position.z = 0.066; phone.add(pGlass);
  const pScreen = new THREE.Mesh(screenGeo(PW, PH, 0.1), screenMat(tMHero)); pScreen.position.z = 0.068; phone.add(pScreen);
  s3.add(phone);

  /* ============ S4 · Dorothy AI: chat and the embedding space ============ */
  const s4 = new THREE.Group(); scene.add(s4);
  const CW = 1.75, CHh = CW * (1624 / 1400);
  const chatPanel = new THREE.Group();
  chatPanel.add(slab(CW + 0.06, CHh + 0.06, 0.04, 0.06, aluminium));
  const chatMat = screenMat(tChat);
  const chatScreen = new THREE.Mesh(screenGeo(CW, CHh, 0.045), chatMat); chatScreen.position.z = 0.034; chatPanel.add(chatScreen);
  s4.add(chatPanel);
  const CLUSTERS = [
    { name: "IDENTITY", ta: "அடையாளம்" }, { name: "SHELTER", ta: "தங்குமிடம்" }, { name: "WELLBEING", ta: "நலம்" }, { name: "RIGHTS", ta: "உரிமை" },
    { name: "EDUCATION", ta: "கல்வி" }, { name: "WORK", ta: "வேலை" }, { name: "HEALTH", ta: "மருத்துவம்" }, { name: "COMMUNITY", ta: "சமூகம்" },
  ];
  const PER = 24, NP = CLUSTERS.length * PER;
  const cloudBase = new Float32Array(NP * 3), clusterCenters = [];
  {
    const R = rng(21);
    CLUSTERS.forEach((c, k) => {
      const phi = Math.acos(1 - (2 * (k + 0.5)) / CLUSTERS.length), th = k * 2.39996;
      const cx = Math.sin(phi) * Math.cos(th) * 1.1, cy = Math.cos(phi) * 0.82, cz = Math.sin(phi) * Math.sin(th) * 1.1;
      clusterCenters.push(new THREE.Vector3(cx, cy, cz));
      for (let i = 0; i < PER; i++) {
        const gauss = () => (R() + R() + R() - 1.5) * 0.25;
        const n = k * PER + i;
        cloudBase[n * 3] = cx + gauss(); cloudBase[n * 3 + 1] = cy + gauss(); cloudBase[n * 3 + 2] = cz + gauss();
      }
    });
  }
  const cloudGeo = new THREE.BufferGeometry();
  const cloudPos = new Float32Array(NP * 3), cloudGlow = new Float32Array(NP), cloudA = new Float32Array(NP).fill(1);
  cloudGeo.setAttribute("position", new THREE.BufferAttribute(cloudPos, 3));
  cloudGeo.setAttribute("aGlow", new THREE.BufferAttribute(cloudGlow, 1));
  cloudGeo.setAttribute("aA", new THREE.BufferAttribute(cloudA, 1));
  const cloudU = { uAlpha: { value: 1 } };
  const cloud = new THREE.Points(cloudGeo, new THREE.ShaderMaterial({
    uniforms: cloudU, transparent: true, depthWrite: false,
    vertexShader: `attribute float aGlow; attribute float aA; varying float vG; varying float vA; void main(){ vG=aGlow; vA=aA; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=(12.0+aGlow*22.0)*(4.0/-mv.z); }`,
    fragmentShader: `uniform float uAlpha; varying float vG; varying float vA; void main(){ float r=length(gl_PointCoord-0.5); if(r>0.5) discard; float core=smoothstep(0.5,0.18,r); vec3 c=mix(vec3(0.9,0.88,0.85),vec3(1.0,0.22,0.16),vG); gl_FragColor=vec4(c,core*(0.55+0.45*vG)*uAlpha*vA);
      #include <colorspace_fragment>
    }`,
  }));
  cloud.frustumCulled = false;
  s4.add(cloud);
  const query = new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.35, 0.25), toneMapped: false }));
  s4.add(query);
  const linkGeo = new THREE.BufferGeometry(); const linkPos = new Float32Array(6 * 3);
  linkGeo.setAttribute("position", new THREE.BufferAttribute(linkPos, 3));
  const links = new THREE.LineSegments(linkGeo, new THREE.LineBasicMaterial({ color: RED, transparent: true, opacity: 0.9 }));
  links.frustumCulled = false;
  s4.add(links);
  const cloudPivot = new THREE.Vector3(1.6, -0.12, 0);

  /* ============ S5 · verified help as hardware modules ============ */
  const s5 = new THREE.Group(); scene.add(s5);
  const MODS = [
    { n: "112", l: "EMERGENCY", s: "POLICE · FIRE · AMBULANCE", ta: "அவசரம்" },
    { n: "14416", l: "TELE-MANAS", s: "MENTAL HEALTH · 24×7", ta: "மனநலம்" },
    { n: "15100", l: "LEGAL AID", s: "NALSA · FREE", ta: "சட்ட உதவி" },
    { n: "ID", l: "TRANSGENDER CARD", s: "NATIONAL PORTAL", ta: "அடையாள அட்டை" },
    { n: "GG", l: "GARIMA GREH", s: "SHELTER HOMES", ta: "தங்குமிடம்" },
    { n: "TN", l: "WELFARE BOARD", s: "EST. 2008 · FIRST IN INDIA", ta: "நல வாரியம்" },
  ];
  const graphite = new THREE.MeshPhysicalMaterial({ color: 0x1d1d1f, metalness: 0.35, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.4 });
  const knobMat = new THREE.MeshPhysicalMaterial({ color: 0xd9d6d0, metalness: 0.6, roughness: 0.25 });
  const modules = MODS.map((m, i) => {
    const grp = new THREE.Group();
    const body = slab(1.0, 1.0, 0.22, 0.09, graphite); grp.add(body);
    const face = new THREE.Mesh(screenGeo(0.92, 0.92, 0.07), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, map: canvasTex(640, 640, (c, w, h) => {
      c.fillStyle = "#1b1b1d"; c.fillRect(0, 0, w, h);
      c.strokeStyle = "rgba(255,255,255,0.09)"; c.lineWidth = 2;
      for (let x = 40; x < w; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
      c.fillStyle = "#8a8783"; c.font = mono(26, 500); c.fillText(String(i + 1).padStart(2, "0"), 40, 64);
      c.fillStyle = "#f3f1ee"; c.font = mono(28, 500); c.fillText(m.l, 40, 112);
      c.fillStyle = "#8a8783"; c.font = mono(20); c.fillText(m.s, 40, 146);
      c.fillStyle = "#f3f1ee"; c.font = sans(m.n.length > 3 ? 132 : 168, 500); c.fillText(m.n, 36, 470);
      c.fillStyle = "#8a8783"; c.font = tamil(30); c.fillText(m.ta, 40, 560);
      c.fillStyle = RED_CSS; c.font = mono(20, 700); c.fillText("● OFFICIAL SOURCE", 360, 64);
    }) }));
    face.position.z = 0.178; grp.add(face);
    const knob = new THREE.Group();
    const kb = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.09, 40), knobMat); kb.rotation.x = Math.PI / 2; knob.add(kb);
    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.06, 0.005), new THREE.MeshBasicMaterial({ color: 0x111111 })); notch.position.set(0, 0.04, 0.047); knob.add(notch);
    knob.position.set(0.3, 0.12, 0.222); grp.add(knob);
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.2, 0.03, 0.02), toneMapped: false }));
    led.position.set(0.39, 0.39, 0.18); grp.add(led);
    const col = i % 3, row = Math.floor(i / 3);
    grp.userData = { knob, led, home: new THREE.Vector3((col - 1) * 1.18, (0.5 - row) * 1.18, 0) };
    s5.add(grp);
    return grp;
  });
  s5.rotation.set(-0.95, 0, 0);
  s5.position.set(0.55, -0.05, 0);
  s5.updateMatrixWorld(true);
  modules.forEach((m) => { m.userData.world = m.userData.home.clone().applyMatrix4(s5.matrixWorld); });

  /* ============ S6 · on device: phone and a network switch ============ */
  const s6 = new THREE.Group(); scene.add(s6);
  const phone2 = new THREE.Group();
  phone2.rotation.order = "ZYX";
  phone2.add(slab(PW + 0.06, PH + 0.06, 0.08, 0.13, aluminium));
  const p2g = new THREE.Mesh(screenGeo(PW + 0.03, PH + 0.03, 0.11), glassBlack); p2g.position.z = 0.066; phone2.add(p2g);
  const p2s = new THREE.Mesh(screenGeo(PW, PH, 0.1), screenMat(tMChat)); p2s.position.z = 0.068; phone2.add(p2s);
  s6.add(phone2);
  const toggle = new THREE.Group();
  toggle.add(slab(0.95, 0.5, 0.16, 0.1, graphite));
  const tFace = new THREE.Mesh(screenGeo(0.88, 0.44, 0.07), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, map: canvasTex(704, 352, (c, w, h) => {
    c.fillStyle = "#1b1b1d"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#8a8783"; c.font = mono(24, 500); c.fillText("NETWORK", 32, 52);
    c.fillStyle = "#8a8783"; c.font = mono(18); c.fillText("CRISIS MODE", 520, 52);
    c.strokeStyle = "rgba(255,255,255,0.18)"; c.lineWidth = 3; c.beginPath(); c.roundRect(32, 96, w - 64, 170, 85); c.stroke();
    c.font = mono(24, 700); c.fillStyle = "#f3f1ee"; c.fillText("ON", 64, 320); c.fillStyle = RED_CSS; c.textAlign = "right"; c.fillText("OFF", w - 64, 320);
  }) }));
  tFace.position.z = 0.13; toggle.add(tFace);
  const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 40), knobMat); lever.rotation.x = Math.PI / 2; toggle.add(lever);
  s6.add(toggle);

  /* ============ S7 · the support cycle ring ============ */
  const s7 = new THREE.Group(); scene.add(s7);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.009, 12, 240), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.25, 0.2), toneMapped: false }));
  s7.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.004, 8, 200), new THREE.MeshBasicMaterial({ color: 0x555555 }));
  s7.add(ring2);
  const STEPS = ["DISCOVER", "ASK", "VERIFIED HELP", "OPPORTUNITY", "CONNECT", "GIVE BACK"];
  const nodes = STEPS.map((sName, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.35), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, map: canvasTex(496, 208, (c, w, h) => {
      c.fillStyle = "#151516"; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 34); c.fill();
      c.strokeStyle = "rgba(255,255,255,0.22)"; c.lineWidth = 3; c.stroke();
      c.fillStyle = "#8a8783"; c.font = mono(26, 500); c.fillText(String(i + 1).padStart(2, "0"), 36, 78);
      c.fillStyle = "#f3f1ee"; c.font = sans(40, 500); c.fillText(sName.charAt(0) + sName.slice(1).toLowerCase(), 36, 152);
    }) }));
    s7.add(m);
    return m;
  });
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.34, 64), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform float uA; varying vec2 vUv; void main(){ float r=length(vUv-0.5)*2.0; float a=exp(-r*r*3.0)*uA; gl_FragColor=vec4(vec3(0.9,0.12,0.08)*a,a); }`,
  }));
  s7.add(core);

  /* ---------------- overlay assets ---------------- */
  const grain = (() => {
    const c = document.createElement("canvas"); c.width = 512; c.height = 512; const x = c.getContext("2d");
    const d = x.createImageData(512, 512); const R = rng(3);
    for (let i = 0; i < d.data.length; i += 4) { const v = R() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); return c;
  })();
  const scratch = document.createElement("canvas"); scratch.width = W; scratch.height = H;
  const sx = scratch.getContext("2d");
  function textBlock(lines, w, h) {
    const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d");
    x.textBaseline = "alphabetic";
    lines.forEach((l) => {
      x.font = l.font; let cx = l.x;
      (l.runs || [[l.text, l.color || INK]]).forEach(([s, col]) => { x.fillStyle = col; x.fillText(s, cx, l.y); cx += x.measureText(s).width; });
    });
    return c;
  }
  const T = {
    headline: textBlock([
      { font: sans(86, 600), x: 0, y: 90, text: "Your life is more" },
      { font: sans(86, 600), x: 0, y: 192, runs: [["than what ", INK], ["the", RED_CSS]] },
      { font: sans(86, 600), x: 0, y: 294, runs: [["world sees.", RED_CSS]] },
    ], 900, 330),
    kural: textBlock([
      { font: tamil(30), x: 0, y: 40, text: "பிறப்பொக்கும் எல்லா உயிர்க்கும்", color: "#bdb9b4" },
      { font: tamil(30), x: 0, y: 92, text: "சிறப்பொவ்வா செய்தொழில் வேற்றுமை யான்", color: "#bdb9b4" },
      { font: mono(18), x: 0, y: 150, text: "THIRUKKURAL 972  ·  ALL LIVES ARE EQUAL BY BIRTH", color: DIM },
    ], 900, 170),
    product: textBlock([
      { font: sans(64, 600), x: 0, y: 70, text: "One calm place." },
      { font: sans(64, 600), x: 0, y: 150, runs: [["Built for ", INK], ["everyone.", RED_CSS]] },
    ], 800, 180),
    ai: textBlock([
      { font: sans(58, 600), x: 0, y: 64, text: "Ask in Tamil." },
      { font: sans(58, 600), x: 0, y: 136, runs: [["Answers you can ", INK], ["trust.", RED_CSS]] },
    ], 760, 170),
    help: textBlock([
      { font: sans(60, 600), x: 0, y: 66, text: "Verified help." },
      { font: sans(60, 600), x: 0, y: 140, runs: [["Every source, ", INK], ["checked.", RED_CSS]] },
    ], 760, 170),
    device: textBlock([
      { font: sans(58, 600), x: 0, y: 64, text: "In a crisis, it answers" },
      { font: sans(58, 600), x: 0, y: 136, runs: [["on your ", INK], ["device.", RED_CSS]] },
      { font: mono(18), x: 0, y: 196, text: "NOTHING SENT  ·  ESC ESC LEAVES INSTANTLY", color: DIM },
    ], 820, 220),
    cycle: textBlock([
      { font: sans(58, 600), x: 0, y: 64, text: "From finding help" },
      { font: sans(58, 600), x: 0, y: 136, runs: [["to becoming ", INK], ["help.", RED_CSS]] },
    ], 760, 170),
  };

  /* light-pass reveal: a band of light crosses the words and leaves them lit */
  function lightReveal(img, x, y, p, { out = 0, scale = 1 } = {}) {
    if (p <= 0 || out >= 1) return;
    const w = img.width * scale, h = img.height * scale;
    const edge = 0.18;
    const front = lerp(-edge, 1 + edge, p);
    sx.clearRect(0, 0, w + 4, h + 4);
    sx.globalCompositeOperation = "source-over";
    sx.drawImage(img, 0, 0, w, h);
    sx.globalCompositeOperation = "destination-in";
    const gr = sx.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "rgba(0,0,0,1)");
    gr.addColorStop(clamp(front - edge * 0.25), "rgba(0,0,0,1)");
    gr.addColorStop(clamp(front + edge * 0.25), "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(0,0,0,0)");
    sx.fillStyle = gr; sx.fillRect(0, 0, w, h);
    if (out > 0) { // leaving: the light lifts away from the left
      const go = lerp(-edge, 1 + edge, out);
      const g2 = sx.createLinearGradient(0, 0, w, 0);
      g2.addColorStop(0, "rgba(0,0,0,0)"); g2.addColorStop(clamp(go - edge * 0.25), "rgba(0,0,0,0)");
      g2.addColorStop(clamp(go + edge * 0.25), "rgba(0,0,0,1)"); g2.addColorStop(1, "rgba(0,0,0,1)");
      sx.fillStyle = g2; sx.fillRect(0, 0, w, h);
    }
    sx.globalCompositeOperation = "source-over";
    g.drawImage(scratch, 0, 0, w, h, x, y, w, h);
    // the light itself, a warm band sliding over the type
    const band = (q) => {
      if (q <= 0 || q >= 1) return;
      const bx = lerp(-edge, 1 + edge, q) * w;
      sx.clearRect(0, 0, w + 4, h + 4);
      sx.drawImage(img, 0, 0, w, h);
      sx.globalCompositeOperation = "source-in";
      const b = sx.createLinearGradient(bx - w * 0.09, 0, bx + w * 0.09, 0);
      b.addColorStop(0, "rgba(255,190,150,0)"); b.addColorStop(0.5, "rgba(255,226,200,0.95)"); b.addColorStop(1, "rgba(255,190,150,0)");
      sx.fillStyle = b; sx.fillRect(0, 0, w, h);
      sx.globalCompositeOperation = "source-over";
      g.save(); g.globalCompositeOperation = "lighter"; g.drawImage(scratch, 0, 0, w, h, x, y, w, h); g.restore();
    };
    band(p); if (out > 0) band(out);
  }

  /* TE-style HUD */
  function tc(t) { const f = Math.floor((t % 1) * FPS); const s = Math.floor(t); return `00:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}:${String(f).padStart(2, "0")}`; }
  function hud(t, alpha = 1) {
    g.save(); g.globalAlpha = alpha;
    g.strokeStyle = "rgba(243,241,238,0.5)"; g.lineWidth = 1.5;
    const m = 44, L = 18;
    [[m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1]].forEach(([x, y, a, b]) => {
      g.beginPath(); g.moveTo(x, y + L * b); g.lineTo(x, y); g.lineTo(x + L * a, y); g.stroke();
    });
    g.font = mono(15, 500); g.fillStyle = "rgba(243,241,238,0.72)"; g.textBaseline = "middle";
    g.fillText("DOROTHY  /  FILM 01", 76, 58);
    const ch = [...CHAPTERS].reverse().find((c) => t >= c.t) || CHAPTERS[0];
    g.fillText(`${ch.id} / 08   ${ch.name}`, 76, H - 58);
    g.textAlign = "right";
    g.fillText(tc(t), W - 76, 58);
    g.fillStyle = (Math.floor(t * 2) % 2 === 0) ? RED_CSS : "rgba(225,37,27,0.35)";
    g.beginPath(); g.arc(W - 76 - g.measureText(tc(t)).width - 22, 58, 5, 0, Math.PI * 2); g.fill();
    // progress cells
    const cw = 22, gap = 6, x0 = W - 76 - (cw * 8 + gap * 7);
    CHAPTERS.forEach((c, i) => {
      const next = CHAPTERS[i + 1] ? CHAPTERS[i + 1].t : DURATION;
      const k = clamp((t - c.t) / (next - c.t));
      g.fillStyle = "rgba(243,241,238,0.18)"; g.fillRect(x0 + i * (cw + gap), H - 62, cw, 8);
      g.fillStyle = k >= 1 ? "rgba(243,241,238,0.75)" : RED_CSS; g.fillRect(x0 + i * (cw + gap), H - 62, cw * k, 8);
    });
    g.textAlign = "left";
    g.restore();
  }
  function label(x, y, text, { color = "rgba(243,241,238,0.85)", size = 15, align = "left", alpha = 1 } = {}) {
    g.save(); g.globalAlpha = alpha; g.font = mono(size, 500); g.fillStyle = color; g.textAlign = align; g.textBaseline = "middle"; g.fillText(text, x, y); g.restore();
  }
  const v3 = new THREE.Vector3();
  function project(obj, local) {
    v3.copy(local); obj.localToWorld(v3); v3.project(camera);
    return { x: (v3.x * 0.5 + 0.5) * W, y: (-v3.y * 0.5 + 0.5) * H, z: v3.z };
  }
  /* technical leader line: a dot on the object, an elbow, a label */
  function callout(p, dx, dy, letter, text, k) {
    if (k <= 0) return;
    const ex = p.x + dx, ey = p.y + dy, ex2 = ex + (dx > 0 ? 70 : -70);
    const len1 = Math.hypot(dx, dy), len2 = 70, tot = len1 + len2, d = tot * ease.out(clamp(k * 1.3));
    g.save(); g.strokeStyle = "rgba(243,241,238,0.8)"; g.lineWidth = 1.4;
    g.beginPath(); g.arc(p.x, p.y, 5, 0, Math.PI * 2); g.stroke();
    g.fillStyle = RED_CSS; g.beginPath(); g.arc(p.x, p.y, 2.2, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(p.x, p.y);
    if (d < len1) g.lineTo(p.x + dx * (d / len1), p.y + dy * (d / len1));
    else { g.lineTo(ex, ey); g.lineTo(ex + (ex2 - ex) * ((d - len1) / len2), ey); }
    g.stroke();
    const tk = clamp((k - 0.55) / 0.45);
    if (tk > 0) {
      const tx = dx > 0 ? ex2 + 14 : ex2 - 14;
      g.globalAlpha = tk;
      g.font = mono(15, 700); g.fillStyle = RED_CSS; g.textAlign = dx > 0 ? "left" : "right"; g.textBaseline = "middle";
      g.fillText(letter, tx, ey);
      const lw = g.measureText(letter + "  ").width;
      g.font = mono(15, 500); g.fillStyle = INK;
      const shown = text.slice(0, Math.ceil(text.length * tk));
      g.fillText(shown, dx > 0 ? tx + lw : tx - lw, ey);
    }
    g.restore();
  }

  /* ---------------- render ---------------- */
  const pointer = { x: 0, y: 0 };
  const look = new THREE.Vector3();
  function cam(px, py, pz, tx, ty, tz, roll = 0) {
    camera.position.set(px + pointer.x * 0.18, py - pointer.y * 0.1, pz);
    look.set(tx, ty, tz);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(look);
  }

  function render(t) {
    t = clamp(t, 0, DURATION);
    g.clearRect(0, 0, W, H);
    [s1, s2, s3, s4, s5, s6, s7].forEach((s) => (s.visible = false));
    rim.intensity = 40;

    /* ===== S1 THREAD 0 to 6.2 ===== */
    if (t < 5.9) {
      s1.visible = true;
      const m = new THREE.Matrix4();
      dotPos.forEach(([x, y], i) => {
        const d = Math.hypot(x, y);
        const k = ease.back(seg(t, 0.3 + d * 0.55, 0.9 + d * 0.55));
        const pull = ease.in(seg(t, 4.7, 5.5));
        m.makeScale(k * (1 - pull), k * (1 - pull), k * (1 - pull)).setPosition(x, y, 0);
        dots.setMatrixAt(i, m);
      });
      dots.instanceMatrix.needsUpdate = true;
      const draw = ease.inOut(seg(t, 1.1, 4.3));
      kolamGeo.setDrawRange(0, Math.floor((kolamIdx * draw) / 3) * 3);
      // pull taut: the loops flatten into one red line
      const pull = ease.inOut(seg(t, 4.6, 5.6));
      s1.scale.set(1 + pull * 2.2, 1 - pull * 0.985, 1 - pull * 0.9);
      s1.rotation.z = Math.PI / 4 * (1 - pull) + t * 0.05 * (1 - pull);
      const orbit = ease.inOut(seg(t, 0, 5));
      cam(Math.sin(orbit * 0.9) * 1.4 * (1 - pull), -2.2 * (1 - orbit) * (1 - pull), lerp(6.4, 5.2, orbit), 0, 0, 0);
      // caption
      label(W / 2, H - 150, "A SUPPORT ECOSYSTEM FOR TRANSGENDER PEOPLE  ·  TAMIL NADU", { align: "center", alpha: seg(t, 2.6, 3.4) * (1 - seg(t, 4.4, 4.9)), color: "rgba(243,241,238,0.7)" });
      label(W / 2, H - 120, "ONE UNBROKEN LINE, DRAWN AROUND EVERY DOT", { align: "center", alpha: seg(t, 3.0, 3.8) * (1 - seg(t, 4.4, 4.9)), color: DIM, size: 13 });
    }

    /* ===== S2 GODDESS 5.9 to 15.4 ===== */
    if (t > 5.4 && t < 15.6) {
      s2.visible = true;
      const lt = t - 5.9;
      const light = ease.inOut(seg(t, 6.0, 9.2));
      gU.uAmt.value = light;
      const sweep = seg(t, 6.0, 12.5);
      gU.uLight.value.set(lerp(-0.9, 0.7, ease.inOut(sweep)), lerp(-1.1, 0.55, ease.out(seg(t, 6, 9.5))), 0.7);
      haloU.uT.value = t; haloU.uDraw.value = ease.inOut(seg(t, 7.2, 10.2));
      // the crumble: stone gives way and pours down, revealing the device behind
      const dis = seg(t, 12.6, 15.0);
      gU.uDis.value = dis;
      haloU.uAlpha.value = 1 - seg(t, 12.8, 14.2);
      for (let i = 0; i < SAND; i++) {
        const bt = 12.6 + sandBirth[i] * 2.4;
        const dt = t - bt;
        if (dt <= 0 || dt > 2.6) { sandAlpha[i] = 0; continue; }
        sandPos[i * 3] = sandBase[i * 3] + sandVel[i * 3] * dt;
        sandPos[i * 3 + 1] = sandBase[i * 3 + 1] + sandVel[i * 3 + 1] * dt - 2.6 * dt * dt;
        sandPos[i * 3 + 2] = sandBase[i * 3 + 2] + sandVel[i * 3 + 2] * dt;
        sandAlpha[i] = clamp(dt / 0.05) * (1 - clamp((dt - 1.4) / 1.2));
      }
      sandGeo.attributes.position.needsUpdate = true; sandGeo.attributes.aAlpha.needsUpdate = true;
      const push = ease.inOut(seg(t, 5.9, 13.5));
      cam(lerp(0.3, -0.1, push), lerp(-0.25, 0.05, push), lerp(6.9, 6.1, push), lerp(0.25, 0.35, push), 0, 0);
      // headline lit by a passing light, then the light lifts it away
      const hp = seg(t, 7.6, 9.8), ho = seg(t, 12.7, 13.9);
      lightReveal(T.headline, 150, 320, hp, { out: ho });
      lightReveal(T.kural, 152, 690, seg(t, 9.0, 11.0), { out: seg(t, 12.9, 14.0) });
      // aperture: black jaws open from the red line
      const ap = ease.expoInOut(seg(t, 5.9, 6.9));
      if (ap < 1) {
        const half = (H / 2) * ap;
        g.fillStyle = "#070707"; g.fillRect(0, 0, W, H / 2 - half); g.fillRect(0, H / 2 + half, W, H / 2 - half);
        const glow = 1 - ap;
        g.fillStyle = `rgba(225,37,27,${0.9 * glow + 0.1})`;
        g.fillRect(0, H / 2 - half - 1.5, W, 3); g.fillRect(0, H / 2 + half - 1.5, W, 3);
      }
    }
    // S1 to S2 bridge: the taut line before the jaws open
    if (t >= 5.2 && t < 5.9) {
      const k = ease.out(seg(t, 5.2, 5.7));
      g.fillStyle = "#070707"; g.fillRect(0, 0, W, H);
      g.fillStyle = RED_CSS; g.fillRect(W / 2 - (W / 2) * k, H / 2 - 1.5, W * k, 3);
      g.save(); g.globalCompositeOperation = "lighter"; g.fillStyle = "rgba(225,37,27,0.18)"; g.fillRect(W / 2 - (W / 2) * k, H / 2 - 10, W * k, 20); g.restore();
    }

    /* ===== S3 PRODUCT 13.6 to 23 ===== */
    if (t > 13.4 && t < 23.0) {
      s3.visible = true;
      const k = ease.inOut(seg(t, 13.4, 17.5));
      display.position.set(lerp(0.9, 0.3, k), lerp(-0.4, -0.2, k), lerp(-3.5, 0, k));
      display.rotation.set(lerp(0.25, 0.04, k), lerp(-0.55, -0.24, k) + Math.sin(t * 0.3) * 0.02, 0);
      phone.position.set(lerp(3.6, 2.15, ease.out(seg(t, 15.2, 18.2))), lerp(-1.6, -0.62, ease.out(seg(t, 15.2, 18.2))), 0.9);
      phone.rotation.set(0.08, -0.5 + Math.sin(t * 0.4) * 0.03, 0.04);
      // the screen: hero, the sand effect, then a scroll through the whole page
      dScreen2Mat.opacity = seg(t, 17.4, 17.9) * (1 - seg(t, 18.9, 19.3));
      const scroll = ease.inOut(seg(t, 19.2, 21.8));
      const vf = (1600 * DH / DW) / 4000;
      if (t < 19.2) { dScreenMat.map = tHero; tHero.repeat.set(1, 1); tHero.offset.set(0, 0); }
      else { dScreenMat.map = tHome; tHome.repeat.set(1, vf); tHome.offset.set(0, (1 - vf) * (1 - scroll)); }
      // dive into the screen
      const dive = ease.expoInOut(seg(t, 21.6, 23.0));
      const dWorld = new THREE.Vector3(); display.getWorldPosition(dWorld);
      cam(lerp(lerp(-0.1, 0.25, k), dWorld.x, dive), lerp(lerp(0.05, 0.2, k), dWorld.y, dive), lerp(lerp(6.1, 6.6, k), dWorld.z + 2.85, dive), lerp(lerp(0.35, 0.55, k), dWorld.x, dive), lerp(0, dWorld.y, dive), dWorld.z);
      if (dive > 0) display.rotation.set(lerp(display.rotation.x, 0, dive), lerp(display.rotation.y, 0, dive), 0);
      if (dive > 0.55) { dScreenMat.map = tChat; tChat.repeat.set(1, (DH / DW) / (1624 / 1400)); tChat.offset.set(0, 1 - (DH / DW) / (1624 / 1400)); }
      phone.position.x += dive * 2.5;
      // reveal from behind the sand
      dScreenMat.opacity = seg(t, 13.4, 15.0);
      // copy and callouts
      const cOut = seg(t, 21.2, 21.7);
      lightReveal(T.product, 150, 120, seg(t, 16.2, 17.6), { out: cOut, scale: 0.9 });
      const pA = project(dScreen, new THREE.Vector3(0.95, 0.25, 0));
      const pB = project(dScreen, new THREE.Vector3(-1.05, -0.12, 0));
      const pC = project(phone, new THREE.Vector3(0.1, -0.7, 0.06));
      const fade = 1 - cOut;
      if (fade > 0) {
        g.save(); g.globalAlpha = fade;
        callout(pA, 120, -150, "A", "3D RELIEF  ·  CRUMBLES TO SAND ON TOUCH", seg(t, 17.6, 18.8));
        callout(pB, -110, 170, "B", "TAMIL + ENGLISH THROUGHOUT", seg(t, 18.2, 19.4));
        callout(pC, 90, 120, "C", "EVERY SCREEN, EVERY PHONE", seg(t, 18.8, 20.0));
        g.restore();
      }
    }

    /* ===== S4 DOROTHY AI 22.4 to 35.2 ===== */
    if (t >= 23.0 && t < 35.4) {
      s4.visible = true;
      // the chat panel arrives from the dive: full frame, then settles left
      const settle = ease.expoInOut(seg(t, 23.0, 24.4));
      chatPanel.position.set(lerp(0.15, -1.45, settle), lerp(0.05, -0.02, settle), 0);
      chatPanel.rotation.set(0, lerp(0, 0.18, settle), 0);
      chatPanel.scale.set(lerp((DW - 0.04) / CW, 1, settle), lerp((DH - 0.04) / CHh, 1, settle), 1);
      tChat.repeat.set(1, lerp((DH / DW) / (1624 / 1400), 1, settle)); tChat.offset.set(0, lerp(1 - (DH / DW) / (1624 / 1400), 0, settle));
      chatMat.map = tChat;
      // embedding space
      const appear = ease.out(seg(t, 23.6, 25.0));
      const morph = ease.inOut(seg(t, 33.6, 35.0));
      const rot = (t - 23) * 0.12;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      cloudU.uAlpha.value = appear * (1 - seg(t, 34.7, 35.3));
      const q1 = 26.3, q2 = 30.4;
      const near1 = [0, 1, 2], near2 = [PER, PER + 1, PER + 2];
      for (let i = 0; i < NP; i++) {
        const x = cloudBase[i * 3], y = cloudBase[i * 3 + 1], z = cloudBase[i * 3 + 2];
        let wx = cloudPivot.x + (x * cr + z * sr) * appear, wy = cloudPivot.y + y * appear, wz = cloudPivot.z + (-x * sr + z * cr) * appear;
        if (morph > 0) { // collapse to where the modules will rise
          const mh = modules[i % 6].userData.world;
          const j = ((i * 7919) % 97) / 97 - 0.5, j2 = ((i * 104729) % 89) / 89 - 0.5;
          wx = lerp(wx, mh.x + j * 0.7, morph); wy = lerp(wy, mh.y + j2 * 0.5, morph); wz = lerp(wz, mh.z + 0.15, morph);
        }
        cloudPos[i * 3] = wx; cloudPos[i * 3 + 1] = wy; cloudPos[i * 3 + 2] = wz;
        let glow = 0;
        if (near1.includes(i)) glow = seg(t, q1 + 1.0, q1 + 1.4) * (1 - seg(t, q2, q2 + 0.4));
        if (near2.includes(i)) glow = seg(t, q2 + 1.0, q2 + 1.4) * (1 - seg(t, 33.4, 33.8));
        cloudGlow[i] = glow;
      }
      cloudGeo.attributes.position.needsUpdate = true; cloudGeo.attributes.aGlow.needsUpdate = true;
      // queries fly from the typing field into the space
      const fieldX = 1180, fieldY = 880;
      const fly = (q, target) => {
        const k1 = ease.inOut(seg(t, q + 0.35, q + 1.05));
        const tp = new THREE.Vector3(cloudBase[target * 3], cloudBase[target * 3 + 1], cloudBase[target * 3 + 2]);
        const w = new THREE.Vector3(cloudPivot.x + (tp.x * cr + tp.z * sr) + 0.18, cloudPivot.y + tp.y + 0.12, cloudPivot.z + (-tp.x * sr + tp.z * cr));
        const start = new THREE.Vector3((fieldX / W) * 2 - 1, -((fieldY / H) * 2 - 1), 0.5).unproject(camera);
        return { pos: start.lerp(w, k1), k: k1 };
      };
      query.visible = false; links.visible = false;
      const showQ = (q, nearIdx, end) => {
        if (t < q || t > end) return;
        const f = fly(q, nearIdx[0]);
        query.visible = true; query.position.copy(f.pos); query.scale.setScalar(0.6 + 0.4 * Math.sin(t * 6) * 0.2 + f.k * 0.4);
        const lk = seg(t, q + 1.05, q + 1.5);
        if (lk > 0) {
          links.visible = true; links.material.opacity = 0.85 * (1 - seg(t, end - 0.4, end));
          nearIdx.forEach((n, j) => {
            linkPos[j * 6] = f.pos.x; linkPos[j * 6 + 1] = f.pos.y; linkPos[j * 6 + 2] = f.pos.z;
            linkPos[j * 6 + 3] = lerp(f.pos.x, cloudPos[n * 3], lk); linkPos[j * 6 + 4] = lerp(f.pos.y, cloudPos[n * 3 + 1], lk); linkPos[j * 6 + 5] = lerp(f.pos.z, cloudPos[n * 3 + 2], lk);
          });
          linkGeo.attributes.position.needsUpdate = true;
        }
      };
      showQ(q1, near1, q2 - 0.1);
      showQ(q2, near2, 33.6);
      cam(lerp(0.15, 0.1, settle), lerp(0.05, 0.05, settle), lerp(2.85, lerp(6.9, 6.4, ease.inOut(seg(t, 24.4, 33))), settle), lerp(0.15, 0.1, settle), lerp(0.05, 0.02, settle), 0);
      // cluster labels
      CLUSTERS.forEach((c, k) => {
        const cc = clusterCenters[k];
        const p = { x: cloudPivot.x + (cc.x * cr + cc.z * sr) * appear, y: cloudPivot.y + cc.y * appear + 0.36, z: cloudPivot.z + (-cc.x * sr + cc.z * cr) * appear };
        const s = new THREE.Vector3(p.x, p.y, p.z).project(camera);
        const hot = (k === 0 && t > q1 + 1 && t < q2) || (k === 1 && t > q2 + 1 && t < 33.6);
        const a = appear * (1 - morph) * (0.45 + 0.55 * (0.5 + 0.5 * s.z * -1 + 0.5));
        label((s.x * 0.5 + 0.5) * W, (-s.y * 0.5 + 0.5) * H, c.name, { align: "center", alpha: clamp(a), color: hot ? RED_CSS : "rgba(243,241,238,0.7)", size: 13 });
      });
      // the typing field
      const fieldIn = seg(t, 24.6, 25.2) * (1 - seg(t, 33.2, 33.6));
      if (fieldIn > 0) {
        g.save(); g.globalAlpha = fieldIn;
        g.strokeStyle = "rgba(243,241,238,0.35)"; g.lineWidth = 1.2; g.beginPath(); g.roundRect(fieldX - 10, fieldY - 32, 600, 64, 32); g.stroke();
        label(fieldX + 18, fieldY, "ASK", { color: RED_CSS, size: 13 });
        const typeQ = (q, text, isTa) => {
          if (t < q - 1.5 || t > q + 0.5) return;
          const gs = [...new Intl.Segmenter("ta", { granularity: "grapheme" }).segment(text)].map((x) => x.segment);
          const n = Math.floor(gs.length * seg(t, q - 1.5, q - 0.15));
          const collapse = ease.in(seg(t, q, q + 0.4));
          g.save(); g.font = isTa ? tamil(24) : mono(20, 500); g.fillStyle = INK; g.textBaseline = "middle";
          const str = gs.slice(0, n).join("");
          const wd = g.measureText(str).width;
          g.translate(fieldX + 74, fieldY); g.scale(1 - collapse, 1); g.fillText(str, 0, 0);
          g.restore();
          if (t < q && Math.floor(t * 3) % 2 === 0) { g.fillStyle = RED_CSS; g.fillRect(fieldX + 76 + wd, fieldY - 13, 2, 26); }
        };
        typeQ(q1, "how do I get a trans ID card", false);
        typeQ(q2, "எனக்கு தங்க இடம் வேண்டும்", true);
        g.restore();
      }
      // readouts, spec-sheet style
      const ro = (q, lines, end) => {
        const k = seg(t, q + 1.3, q + 1.7) * (1 - seg(t, end - 0.4, end));
        if (k <= 0) return;
        lines.forEach((l, i) => label(1120, 150 + i * 28, l.slice(0, Math.ceil(l.length * clamp(seg(t, q + 1.3 + i * 0.12, q + 1.8 + i * 0.12)))), { alpha: k, color: i === 0 ? RED_CSS : "rgba(243,241,238,0.85)", size: 16 }));
      };
      ro(q1, ["MATCH  IDENTITY / CERTIFICATE", "COSINE  0.82   0.79   0.71", "SOURCE  NATIONAL PORTAL, MOSJE", "REVIEWED  2026-11-01"], q2);
      ro(q2, ["MATCH  SHELTER / GARIMA GREH", "COSINE  0.80   0.77   0.69", "ANSWER IN  TAMIL", "SOURCE  PIB, MOSJE"], 33.6);
      const spec = seg(t, 24.0, 24.8) * (1 - seg(t, 33.4, 33.9));
      ["MODEL   BAAI / BGE-M3", "DIM     1024", "LANG    TA · EN", "RANK    DENSE + BM25", "STORE   NOTHING"].forEach((l, i) => label(1600, 150 + i * 24, l, { alpha: spec * 0.8, size: 13, color: "rgba(243,241,238,0.75)" }));
      lightReveal(T.ai, 150, 120, seg(t, 24.2, 25.6), { out: seg(t, 32.8, 33.6), scale: 0.82 });
      chatPanel.position.x -= ease.in(seg(t, 33.2, 34.4)) * 3.2;
    }

    /* ===== S5 VERIFIED HELP 33.4 to 42.2 ===== */
    if (t > 33.6 && t < 42.4) {
      s5.visible = true;
      modules.forEach((mod, i) => {
        const h = mod.userData.home;
        const rise = ease.spring(seg(t, 34.4 + i * 0.12, 35.6 + i * 0.12));
        mod.position.set(h.x, h.y, lerp(-0.3, 0, rise));
        mod.scale.set(1, 1, Math.max(0.02, rise));
        mod.userData.knob.rotation.z = -ease.out(seg(t, 35.8 + i * 0.15, 37.0 + i * 0.15)) * (1.2 + i * 0.5);
        const on = seg(t, 36.0 + i * 0.18, 36.1 + i * 0.18);
        const blink = on * (0.75 + 0.25 * Math.sin(t * 5 + i));
        mod.userData.led.material.color.setRGB(0.2 + 2.0 * blink, 0.03 + 0.3 * blink, 0.02 + 0.22 * blink);
        // split-flap exit
        const flip = ease.inOut(seg(t, 40.4 + i * 0.1, 41.3 + i * 0.1));
        mod.rotation.x = flip * Math.PI;
      });
      const cz = ease.inOut(seg(t, 33.6, 41));
      const cb5 = ease.inOut(seg(t, 33.6, 35.4));
      cam(lerp(0.1, lerp(0.3, -0.2, cz), cb5), lerp(0.05, lerp(-0.6, -0.4, cz), cb5), lerp(6.4, lerp(6.6, 6.0, cz), cb5), lerp(0.1, 0.55, cb5), lerp(0.02, 0, cb5), 0);
      lightReveal(T.help, 150, 150, seg(t, 35.0, 36.4), { out: seg(t, 40.4, 41.2), scale: 0.86 });
      label(152, 330, "SIX OFFICIAL SERVICES  ·  ONE TAP TO CALL", { alpha: seg(t, 36.4, 36.9) * (1 - seg(t, 40.4, 40.8)), color: DIM, size: 14 });
    }

    /* ===== S6 ON DEVICE 41.4 to 48.6 ===== */
    if (t > 41.2 && t < 48.8) {
      s6.visible = true;
      const inK = ease.expoOut(seg(t, 41.3, 42.6));
      const turn = ease.inOut(seg(t, 46.9, 47.8));
      phone2.position.set(lerp(3.0, 1.35, inK), lerp(-0.2, -0.05, inK), 0);
      phone2.rotation.set(0.04, lerp(-1.2, -0.28, inK) + Math.sin(t * 0.5) * 0.03 - turn * (Math.PI / 2 - 0.28), 0);
      phone2.scale.setScalar(1.32);
      toggle.position.set(-1.25, -0.62, 0.5);
      toggle.rotation.set(-0.3, 0.32, 0);
      toggle.visible = t < 47.2;
      const flip = ease.spring(seg(t, 43.4, 44.2));
      lever.position.set(lerp(-0.25, 0.25, flip), 0.03, 0.17);
      const tIn = ease.out(seg(t, 42.0, 42.8));
      toggle.scale.setScalar(1.55 * tIn * (1 - seg(t, 46.6, 47.1)));
      const cb6 = ease.inOut(seg(t, 41.2, 42.6));
      cam(lerp(-0.2, 0, cb6), lerp(-0.4, 0.05, cb6), lerp(6.0, 6.2, cb6), lerp(0.55, 0.2, cb6), 0, 0);
      lightReveal(T.device, 150, 140, seg(t, 42.6, 44.0), { out: seg(t, 46.4, 47.2), scale: 0.86 });
      if (t > 43.6 && t < 44.4) { const p = project(lever, new THREE.Vector3()); const k = seg(t, 43.6, 44.4); g.save(); g.strokeStyle = `rgba(225,37,27,${1 - k})`; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 20 + k * 90, 0, Math.PI * 2); g.stroke(); g.restore(); }
      // the phone, edge-on, lies down into a line that becomes the ring
      const lay = ease.inOut(seg(t, 47.6, 48.4));
      phone2.rotation.z = -lay * Math.PI / 2;
      phone2.position.x = lerp(phone2.position.x, 0.4, ease.inOut(seg(t, 46.9, 48.2)));
      if (t > 48.2) s6.visible = false;
    }

    /* ===== S7 CYCLE 47.6 to 54.8 ===== */
    if (t > 48.1 && t < 55) {
      s7.visible = true;
      const open = ease.inOut(seg(t, 48.1, 49.4));
      const collapse = ease.in(seg(t, 53.4, 54.5));
      s7.position.set(0.4 + -0.4 * collapse, 0, 0);
      s7.rotation.set(lerp(-Math.PI / 2, -1.05, open), 0, 0);
      const u7 = seg(t, 49.4, 53.2) * 6;
      const step = Math.min(5, Math.floor(u7));
      const turnK = ease.inOut(clamp((u7 - step - 0.62) / 0.38));
      const spin = -(step + (step < 5 ? turnK : 0)) * (Math.PI * 2 / 6) - collapse * Math.PI * 3;
      const sc = lerp(0.57, 1, open) * (1 - collapse * 0.995);
      s7.scale.setScalar(sc);
      ring.rotation.z = spin;
      nodes.forEach((n, i) => {
        const a = (i / 6) * Math.PI * 2 + spin - Math.PI / 2;
        n.position.set(Math.cos(a) * 1.82, Math.sin(a) * 1.82, 0.12);
        n.quaternion.copy(camera.quaternion);
        const parentQ = new THREE.Quaternion(); s7.getWorldQuaternion(parentQ); n.quaternion.premultiply(parentQ.invert());
        const front = i === step;
        n.material.opacity = open * (front ? 1 : 0.55) * (1 - collapse);
        n.scale.setScalar(front ? 1.22 : 0.92);
      });
      core.material.uniforms.uA.value = open * (0.6 + 0.4 * Math.sin(t * 2)) + collapse * 2;
      const cb7 = ease.inOut(seg(t, 48.1, 49.4));
      cam(0, lerp(0.05, 0.4, cb7), lerp(6.2, 6.0, cb7), lerp(0.2, 0.1, cb7), lerp(0, -0.1, cb7), 0);
      lightReveal(T.cycle, 150, 150, seg(t, 49.2, 50.6), { out: seg(t, 53.0, 53.8), scale: 0.86 });
      label(152, 330, `STEP ${String(step + 1).padStart(2, "0")}  ·  ${STEPS[step]}`, { alpha: seg(t, 49.6, 50.0) * (1 - seg(t, 53.0, 53.4)), color: RED_CSS, size: 15 });
    }

    /* ===== S8 DOROTHY 54 to 60 ===== */
    if (t > 54.2) {
      const cx = W / 2, cy = H / 2 - 40;
      const grow = ease.spring(seg(t, 54.3, 55.3));
      const R = 64 * grow;
      const glide = ease.inOut(seg(t, 55.2, 56.2));
      const mx = lerp(cx, cx - 300, glide), my = lerp(H / 2, cy, glide);
      g.save();
      g.fillStyle = RED_CSS; g.beginPath(); g.arc(mx, my, R, 0, Math.PI * 2); g.fill();
      // four loops of the mark, drawn as one line
      const dk = ease.inOut(seg(t, 54.9, 56.2));
      g.strokeStyle = "#fff"; g.lineWidth = 7.5; g.lineCap = "round";
      const loops = [[0, -21], [21, 0], [0, 21], [-21, 0]];
      loops.forEach(([ox, oy], i) => {
        const k = clamp(dk * 4 - i);
        if (k <= 0) return;
        g.beginPath(); g.arc(mx + ox * grow, my + oy * grow, 17 * grow, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); g.stroke();
      });
      if (dk > 0.98) { g.fillStyle = "#fff"; g.beginPath(); g.arc(mx, my, 6.5, 0, Math.PI * 2); g.fill(); }
      g.restore();
      // wordmark set by a passing light
      if (!T.word) T.word = textBlock([{ font: sans(150, 600), x: 0, y: 140, text: "Dorothy" }], 640, 180);
      lightReveal(T.word, cx - 200, cy - 118, seg(t, 55.9, 57.0));
      label(cx, cy + 130, "FREE  ·  PRIVATE  ·  VERIFIED", { align: "center", alpha: seg(t, 56.6, 57.2), size: 17, color: "rgba(243,241,238,0.85)" });
      if (!T.tag) T.tag = textBlock([{ font: sans(30, 400), x: 0, y: 34, runs: [["Your life is more than what ", "#bdb9b4"], ["the world sees.", RED_CSS]] }], 820, 50);
      lightReveal(T.tag, cx - 362, cy + 170, seg(t, 57.0, 58.2));
      label(cx, cy + 270, "DOROTHY.IN", { align: "center", alpha: seg(t, 57.8, 58.4), size: 15, color: DIM });
    }

    // atmosphere: vignette and grain over everything
    const vg = g.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,0.55)");
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
    hud(t, 1 - seg(t, 58.6, 59.4) * 0.6);
    g.save(); g.globalAlpha = 0.045; g.globalCompositeOperation = "overlay";
    const ox = Math.floor((t * 977) % 512), oy = Math.floor((t * 613) % 512);
    for (let x = -ox; x < W; x += 512) for (let y = -oy; y < H; y += 512) g.drawImage(grain, x, y);
    g.restore();
    // open from black, close to black
    const fade = Math.max(1 - seg(t, 0, 0.5), seg(t, 59.2, 60));
    if (fade > 0) { g.fillStyle = `rgba(7,7,7,${fade})`; g.fillRect(0, 0, W, H); }

    renderer.render(scene, camera);
  }

  /* composite for export */
  const out = document.createElement("canvas"); out.width = W; out.height = H;
  const og = out.getContext("2d");
  function frame(t) {
    render(t);
    og.drawImage(renderer.domElement, 0, 0); og.drawImage(ui, 0, 0);
    return out;
  }

  return { render, frame, pointer };
}
