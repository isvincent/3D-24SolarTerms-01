// =========================================================================
// 0. HELPERS
// =========================================================================
function setLoaderText(msg) {
  const el = document.getElementById('loader-text');
  if (el) el.textContent = msg;
}
const $ = (id) => document.getElementById(id);

// =========================================================================
// 2. ASTRONOMICAL PHYSICS ENGINE
// =========================================================================
const OBLIQUITY = 23.44;
const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

function computeAstronomy(lambdaDeg) {
  const lamRad = lambdaDeg * DEG2RAD;
  const declRad = Math.asin(Math.sin(OBLIQUITY * DEG2RAD) * Math.sin(lamRad));
  const declDeg = declRad * RAD2DEG;

  const phiTaipei = 25.03;
  const phiTropic = 23.44;
  const elevTaipei = 90 - Math.abs(phiTaipei - declDeg);
  const elevTropic = 90 - Math.abs(phiTropic - declDeg);
  const shadowRatio = elevTropic >= 89.6 ? 0.01 : 1 / Math.tan(elevTropic * DEG2RAD);

  const dayHours = dayLengthHours(phiTaipei, declDeg);
  const nightHours = 24 - dayHours;

  return { declDeg, elevTaipei, elevTropic, shadowRatio, dayHours, nightHours };
}

// 某緯度在指定太陽赤緯下的白晝時數（含極晝 24h／極夜 0h）
function dayLengthHours(latDeg, declDeg) {
  let cosH = -Math.tan(latDeg * DEG2RAD) * Math.tan(declDeg * DEG2RAD);
  cosH = Math.max(-1, Math.min(1, cosH));
  return (24 / Math.PI) * Math.acos(cosH);
}

function declinationOf(lambdaDeg) {
  return Math.asin(Math.sin(OBLIQUITY * DEG2RAD) * Math.sin(lambdaDeg * DEG2RAD)) * RAD2DEG;
}

// 節氣「區間」：太陽黃經落在 [節氣黃經, 節氣黃經 + 15°) 即屬於該節氣
function getTermByLambda(lambdaDeg) {
  const norm = ((lambdaDeg % 360) + 360) % 360;
  const idx = Math.floor((((norm - 315) % 360) + 360) % 360 / 15 + 1e-9) % 24;
  return SOLAR_TERMS[idx];
}

// 依日期計算太陽視黃經（低精度天文公式，誤差約 0.01°）
function solarLongitudeForDate(date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const n = jd - 2451545.0;
  const L = (280.460 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * DEG2RAD;
  const lam = L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g);
  return ((lam % 360) + 360) % 360;
}

// 找出下一個節氣的日期（以小時為步長搜尋太陽黃經跨越 15° 倍數的時刻）
function nextTermInfo(fromDate) {
  const start = solarLongitudeForDate(fromDate);
  const nextBoundary = (Math.floor(start / 15) + 1) * 15 % 360;
  const nextTerm = SOLAR_TERMS.find(t => t.lambda === nextBoundary);
  let d = new Date(fromDate.getTime());
  for (let i = 0; i < 24 * 20; i++) {
    d = new Date(d.getTime() + 3600000);
    const lam = solarLongitudeForDate(d);
    let diff = lam - nextBoundary;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    if (diff >= 0) break;
  }
  const days = Math.ceil((d.getTime() - fromDate.getTime()) / 86400000);
  return { term: nextTerm, date: d, days };
}

// =========================================================================
// 3. APP STATE & 5 SCIENTIFIC INQUIRY QUESTS
// =========================================================================
const IS_MOBILE = () => window.innerWidth < 768;
// 低矮橫向手機：高度不足時預設收合面板，讓 3D 場景有足夠空間
const IS_SHORT = () => window.innerHeight < 520;
const defaultLeftOpen = () => window.innerWidth >= 1024 && !IS_SHORT();
const defaultRightOpen = () => window.innerWidth >= 768 && !IS_SHORT();
const STORAGE_KEY = 'solarterms3d.progress.v1';

const state = {
  lambda: 0,
  currentTerm: SOLAR_TERMS[3],
  isOrbitPlaying: false,
  orbitSpeed: 1,
  audioEnabled: false,
  leftOpen: defaultLeftOpen(),
  rightOpen: defaultRightOpen(),
  activeSeasonFilter: 'all',
  activeCameraPreset: 'overview',
  layers: {
    clouds: true,
    lights: true,
    atmo: true,
    snow: true,
    latrings: true,
    labels: true,
    moon: true,
    spin: true
  },
  visitedChars: [],
  quests: [
    { id: 'q1', title: '夏至立竿無影', desc: '切換至「夏至」並前往「臺灣北回歸線觀象台」觀察極短影長', done: false },
    { id: 'q2', title: '冬至北極極光', desc: '切換至「冬至」並前往「北極圈極光觀測站」觀賞極夜極光', done: false },
    { id: 'q3', title: '春分晝夜平分', desc: '親手切換至「春分」或「秋分」，驗證臺北晝夜各約 12 小時', done: false },
    { id: 'q4', title: '拜訪老農夫阿明伯', desc: '點擊農耕村的「阿明伯」了解節氣農諺與收成', done: false },
    { id: 'q5', title: '探索真實地球圖層', desc: '在左側面板切換任一「真實地球圖層」觀察變化', done: false },
    { id: 'q6', title: '同步今日天象', desc: '按下「📅 今日」，讓 3D 太陽回到今天真實的黃經位置', done: false },
    { id: 'q7', title: '節氣小學霸', desc: '在「測驗」分頁答對至少 4 題（共 5 題）', done: false },
    { id: 'q8', title: '環球人物訪談', desc: '拜訪全部 5 位互動人物，聽完他們的解說', done: false }
  ]
};

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      done: state.quests.filter(q => q.done).map(q => q.id),
      visited: state.visitedChars
    }));
  } catch (e) { /* 私密模式等情況下忽略 */ }
}

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved) return;
    state.quests.forEach(q => { q.done = (saved.done || []).includes(q.id); });
    state.visitedChars = Array.isArray(saved.visited) ? saved.visited : [];
  } catch (e) { /* ignore */ }
}
loadProgress();

// =========================================================================
// 4. TONE.JS SEASONAL PENTATONIC AUDIO ENGINE
// =========================================================================
let toneReady = false;
let ambientSynth = null;
let fxSynth = null;
let currentAudioSeason = 'spring';

const SEASON_SCALES = {
  spring: ['C4', 'D4', 'E4', 'G4', 'A4', 'C5'],
  summer: ['D4', 'E4', 'F#4', 'A4', 'B4', 'D5'],
  autumn: ['E4', 'G4', 'A4', 'B4', 'D5', 'E5'],
  winter: ['C4', 'Eb4', 'G4', 'Bb4', 'C5', 'G5']
};

async function initTone() {
  if (toneReady) return;
  if (typeof Tone === 'undefined') { showToast('⚠️ 音效函式庫尚未載入（可能處於離線狀態）'); return; }
  try {
    await Tone.start();
    const reverb = new Tone.Reverb({ decay: 3.0, wet: 0.45 }).toDestination();
    ambientSynth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sine' },
      envelope: { attack: 0.6, decay: 0.8, sustain: 0.3, release: 2.0 },
      volume: -18
    }).connect(reverb);

    fxSynth = new Tone.PolySynth(Tone.TriangleSynth, {
      envelope: { attack: 0.02, decay: 0.25, sustain: 0.1, release: 0.5 },
      volume: -10
    }).connect(reverb);

    const loop = new Tone.Loop((time) => {
      if (!state.audioEnabled) return;
      const scale = SEASON_SCALES[currentAudioSeason] || SEASON_SCALES.spring;
      const note = scale[Math.floor(Math.random() * scale.length)];
      ambientSynth.triggerAttackRelease(note, '2n', time);
    }, '2n');
    Tone.Transport.bpm.value = 72;
    loop.start(0);
    Tone.Transport.start();
    toneReady = true;
  } catch (err) {
    console.warn('Tone.js init skipped:', err);
  }
}

function playFX(type) {
  if (!state.audioEnabled || !toneReady || !fxSynth) return;
  try {
    if (type === 'click') fxSynth.triggerAttackRelease(['C5', 'G5'], '16n');
    else if (type === 'term') fxSynth.triggerAttackRelease(['E5', 'B5'], '8n');
    else if (type === 'reset') fxSynth.triggerAttackRelease(['C4', 'E4', 'G4', 'C5'], '8n');
    else if (type === 'quest') {
      const now = Tone.now();
      fxSynth.triggerAttackRelease('C5', '8n', now);
      fxSynth.triggerAttackRelease('E5', '8n', now + 0.1);
      fxSynth.triggerAttackRelease('G5', '8n', now + 0.2);
      fxSynth.triggerAttackRelease('C6', '4n', now + 0.3);
    }
  } catch (e) {}
}

function speakText(text) {
  if (!('speechSynthesis' in window)) { showToast('⚠️ 此瀏覽器不支援語音朗讀'); return; }
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'zh-TW';
  utter.rate = 1.02;
  window.speechSynthesis.speak(utter);
}

// =========================================================================
// 5. THREE.JS SCENE, CAMERA & CONTROLS
// =========================================================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x020617);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 600);

// RWD：依螢幕長寬比調整全景鏡頭距離，讓直向手機也能看見完整黃道環
function getOverviewPos() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const k = aspect >= 1.2 ? 1 : Math.min(3.0, 1.25 / Math.max(aspect, 0.3));
  return { x: 0, y: 18 * k, z: 42 * k };
}
const ov0 = getOverviewPos();
camera.position.set(ov0.x, ov0.y, ov0.z);

function getPixelRatio() {
  const cap = IS_MOBILE() ? 1.5 : 2;
  return Math.min(window.devicePixelRatio || 1, cap);
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE() || window.devicePixelRatio < 2, powerPreference: 'high-performance' });
} catch (err) {
  document.getElementById('loader-text').textContent = '⚠️ 您的裝置或瀏覽器不支援 WebGL，無法顯示 3D 場景。請更新瀏覽器或開啟硬體加速。';
  throw err;
}
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(getPixelRatio());
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.minDistance = 12.2;
controls.maxDistance = 170;
controls.touches = {
  ONE: THREE.TOUCH.ROTATE,
  TWO: THREE.TOUCH.DOLLY_PAN
};

// Scene Lights (for 3D buildings, characters, moon, space station)
scene.add(new THREE.AmbientLight(0x475569, 0.85));
scene.add(new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.55));
const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.3);
scene.add(sunLight);

// Starfield
(function createStarfield() {
  const geo = new THREE.BufferGeometry();
  const count = IS_MOBILE() ? 1600 : 2600;
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 120 + Math.random() * 180;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const c = new THREE.Color().setHSL(0.55 + Math.random() * 0.18, 0.35, 0.72 + Math.random() * 0.28);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.8, vertexColors: true, transparent: true, opacity: 0.9 })));
})();

// =========================================================================
// 6. HIGH-DETAIL PROCEDURAL FALLBACK + NASA SATELLITE TEXTURES
// =========================================================================
function createFallbackEarthTextures() {
  // 1) Day Map
  const cDay = document.createElement('canvas');
  cDay.width = 1024; cDay.height = 512;
  const ctxD = cDay.getContext('2d');
  const oceanG = ctxD.createLinearGradient(0, 0, 0, 512);
  oceanG.addColorStop(0, '#072a4a');
  oceanG.addColorStop(0.5, '#0b4475');
  oceanG.addColorStop(1, '#072a4a');
  ctxD.fillStyle = oceanG;
  ctxD.fillRect(0, 0, 1024, 512);

  // 2) Water Specular Mask (white = water, black = land)
  const cSpec = document.createElement('canvas');
  cSpec.width = 1024; cSpec.height = 512;
  const ctxS = cSpec.getContext('2d');
  ctxS.fillStyle = '#ffffff';
  ctxS.fillRect(0, 0, 1024, 512);

  // 3) Night City Lights Map
  const cNight = document.createElement('canvas');
  cNight.width = 1024; cNight.height = 512;
  const ctxN = cNight.getContext('2d');
  ctxN.fillStyle = '#000000';
  ctxN.fillRect(0, 0, 1024, 512);

  const continents = [
    { pts: [[515,72],[640,56],[790,68],[895,105],[880,190],[820,238],[755,248],[695,212],[645,222],[560,185],[508,132]], col: '#2d5a3c' }, // Eurasia
    { pts: [[485,195],[582,192],[618,262],[578,365],[525,360],[474,270]], col: '#8c7849' }, // Africa
    { pts: [[105,72],[265,62],[328,124],[272,212],[210,238],[148,175]], col: '#356642' }, // N America
    { pts: [[245,256],[326,274],[342,352],[286,438],[254,392],[236,312]], col: '#2b5e36' }, // S America
    { pts: [[818,316],[914,314],[924,386],[836,392]], col: '#9e6b43' } // Australia
  ];

  continents.forEach(ct => {
    ctxD.fillStyle = ct.col;
    ctxD.beginPath();
    ct.pts.forEach((p, i) => i === 0 ? ctxD.moveTo(p[0], p[1]) : ctxD.lineTo(p[0], p[1]));
    ctxD.closePath();
    ctxD.fill();

    ctxS.fillStyle = '#000000';
    ctxS.beginPath();
    ct.pts.forEach((p, i) => i === 0 ? ctxS.moveTo(p[0], p[1]) : ctxS.lineTo(p[0], p[1]));
    ctxS.closePath();
    ctxS.fill();
  });

  // Taiwan island
  ctxD.fillStyle = '#3f8a4c';
  ctxD.beginPath(); ctxD.ellipse(856, 189, 4, 9, 0.25, 0, Math.PI * 2); ctxD.fill();
  ctxS.fillStyle = '#000000';
  ctxS.beginPath(); ctxS.ellipse(856, 189, 4, 9, 0.25, 0, Math.PI * 2); ctxS.fill();

  // Polar caps on fallback day map
  ctxD.fillStyle = '#e2e8f0';
  ctxD.fillRect(0, 0, 1024, 24);
  ctxD.fillRect(0, 486, 1024, 26);

  // City light clusters
  const hubs = [[856,189],[838,175],[888,168],[782,182],[545,128],[518,136],[268,154],[182,158],[296,338],[892,366],[692,196]];
  hubs.forEach(([hx, hy]) => {
    for (let i = 0; i < 18; i++) {
      const rx = hx + (Math.random() - 0.5) * 32;
      const ry = hy + (Math.random() - 0.5) * 20;
      const rad = 1 + Math.random() * 2.5;
      const g = ctxN.createRadialGradient(rx, ry, 0, rx, ry, rad * 2);
      g.addColorStop(0, 'rgba(255, 224, 130, 0.95)');
      g.addColorStop(1, 'rgba(255, 160, 40, 0)');
      ctxN.fillStyle = g;
      ctxN.beginPath(); ctxN.arc(rx, ry, rad * 2, 0, Math.PI * 2); ctxN.fill();
    }
  });

  // 4) Cloud Layer Fallback
  const cCloud = document.createElement('canvas');
  cCloud.width = 512; cCloud.height = 256;
  const ctxC = cCloud.getContext('2d');
  ctxC.clearRect(0, 0, 512, 256);
  for (let i = 0; i < 130; i++) {
    const x = Math.random() * 512;
    const y = 20 + Math.random() * 216;
    const rx = 14 + Math.random() * 38;
    const ry = 4 + Math.random() * 12;
    const g = ctxC.createRadialGradient(x, y, 1, x, y, rx);
    g.addColorStop(0, 'rgba(255,255,255,0.52)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctxC.fillStyle = g;
    ctxC.beginPath(); ctxC.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctxC.fill();
  }

  return {
    day: new THREE.CanvasTexture(cDay),
    night: new THREE.CanvasTexture(cNight),
    spec: new THREE.CanvasTexture(cSpec),
    clouds: new THREE.CanvasTexture(cCloud)
  };
}

const fallbackTex = createFallbackEarthTextures();

// =========================================================================
// 7. PHOTOREALISTIC SATELLITE EARTH (CUSTOM GLSL SHADER + RAYLEIGH ATMO)
// =========================================================================
const EARTH_R = 10;
const earthTiltGroup = new THREE.Group();
// Tilt North Pole toward +Z by 23.44° so at Summer Solstice (Sun at +Z) North Pole leans toward Sun
earthTiltGroup.rotation.x = OBLIQUITY * DEG2RAD;
scene.add(earthTiltGroup);

const earthSpinGroup = new THREE.Group();
earthSpinGroup.rotation.y = -2.15;
earthTiltGroup.add(earthSpinGroup);

const earthUniforms = {
  uDayMap: { value: fallbackTex.day },
  uNightMap: { value: fallbackTex.night },
  uSpecMap: { value: fallbackTex.spec },
  uSunDir: { value: new THREE.Vector3(1, 0, 0) },
  uSnowLat: { value: 0.78 },
  uShowLights: { value: 1.0 },
  uShowSnow: { value: 1.0 }
};

const earthVertexShader = [
  'varying vec2 vUv;',
  'varying vec3 vWorldNormal;',
  'varying vec3 vWorldPos;',
  'varying float vLocalY;',
  'void main() {',
  '  vUv = uv;',
  '  vLocalY = normalize(position).y;',
  '  vec4 worldPos = modelMatrix * vec4(position, 1.0);',
  '  vWorldPos = worldPos.xyz;',
  '  vWorldNormal = normalize(mat3(modelMatrix) * normal);',
  '  gl_Position = projectionMatrix * viewMatrix * worldPos;',
  '}'
].join('\n');

const earthFragmentShader = [
  'uniform sampler2D uDayMap;',
  'uniform sampler2D uNightMap;',
  'uniform sampler2D uSpecMap;',
  'uniform vec3 uSunDir;',
  'uniform float uSnowLat;',
  'uniform float uShowLights;',
  'uniform float uShowSnow;',
  'varying vec2 vUv;',
  'varying vec3 vWorldNormal;',
  'varying vec3 vWorldPos;',
  'varying float vLocalY;',
  'void main() {',
  '  vec3 N = normalize(vWorldNormal);',
  '  vec3 L = normalize(uSunDir);',
  '  vec3 V = normalize(cameraPosition - vWorldPos);',
  '  float ndl = dot(N, L);',
  '  float dayMix = smoothstep(-0.14, 0.20, ndl);',
  '  vec3 dayCol = texture2D(uDayMap, vUv).rgb;',
  '  vec3 nightCol = texture2D(uNightMap, vUv).rgb;',
  '  float waterMask = texture2D(uSpecMap, vUv).r;',
  '  float landMask = 1.0 - smoothstep(0.25, 0.75, waterMask);',
  '  if (uShowSnow > 0.5) {',
  '    float northSnow = smoothstep(uSnowLat - 0.08, uSnowLat + 0.08, vLocalY) * landMask;',
  '    float southSnow = smoothstep(0.84, 0.94, -vLocalY) * landMask;',
  '    float snowAmt = clamp(northSnow + southSnow, 0.0, 0.85);',
  '    dayCol = mix(dayCol, vec3(0.92, 0.96, 1.0), snowAmt);',
  '  }',
  '  float diffuse = max(ndl, 0.0);',
  '  vec3 H = normalize(L + V);',
  '  float spec = pow(max(dot(N, H), 0.0), 36.0) * waterMask * 0.55 * dayMix;',
  '  vec3 litDay = dayCol * (0.16 + 1.05 * diffuse) + vec3(1.0, 0.95, 0.85) * spec;',
  '  float twilight = exp(-pow(ndl * 6.5, 2.0)) * 0.38;',
  '  vec3 twilightCol = vec3(1.0, 0.42, 0.14) * twilight;',
  '  vec3 litNight = dayCol * 0.045 + nightCol * vec3(1.25, 1.02, 0.65) * uShowLights;',
  '  vec3 color = mix(litNight, litDay, dayMix) + twilightCol;',
  '  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.2);',
  '  color += vec3(0.20, 0.58, 1.0) * rim * (0.28 + 0.42 * dayMix);',
  '  gl_FragColor = vec4(color, 1.0);',
  '}'
].join('\n');

const earthMat = new THREE.ShaderMaterial({
  uniforms: earthUniforms,
  vertexShader: earthVertexShader,
  fragmentShader: earthFragmentShader
});
const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 64, 48), earthMat);
earthSpinGroup.add(earthMesh);

// 3D Cloud Shell
const cloudMat = new THREE.MeshStandardMaterial({
  map: fallbackTex.clouds,
  transparent: true,
  opacity: 0.65,
  depthWrite: false,
  roughness: 0.9
});
const cloudMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R + 0.14, 48, 32), cloudMat);
earthSpinGroup.add(cloudMesh);

// Dual-layer Rayleigh Scattering Fresnel Atmosphere
const atmoMat = new THREE.ShaderMaterial({
  uniforms: {
    uSunDir: earthUniforms.uSunDir
  },
  vertexShader: [
    'varying vec3 vNormal;',
    'varying vec3 vWorldPos;',
    'void main() {',
    '  vNormal = normalize(mat3(modelMatrix) * normal);',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vWorldPos = wp.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}'
  ].join('\n'),
  fragmentShader: [
    'uniform vec3 uSunDir;',
    'varying vec3 vNormal;',
    'varying vec3 vWorldPos;',
    'void main() {',
    '  vec3 N = normalize(vNormal);',
    '  vec3 V = normalize(cameraPosition - vWorldPos);',
    '  float fresnel = pow(0.68 - dot(N, V), 3.0);',
    '  float sunFactor = smoothstep(-0.4, 0.6, dot(N, normalize(uSunDir)));',
    '  vec3 col = vec3(0.24, 0.66, 1.0) * fresnel * (0.35 + 0.85 * sunFactor);',
    '  gl_FragColor = vec4(col, fresnel * 0.85);',
    '}'
  ].join('\n'),
  blending: THREE.AdditiveBlending,
  side: THREE.BackSide,
  transparent: true,
  depthWrite: false
});
const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R + 0.65, 48, 32), atmoMat);
earthTiltGroup.add(atmoMesh);

// Load NASA / Three-Globe High-Res Textures Seamlessly
(function loadNasaTextures() {
  const loader = new THREE.TextureLoader();
  loader.setCrossOrigin('anonymous');
  let loadedCount = 0;
  const badge = document.getElementById('tex-status-badge');

  function markLoaded() {
    loadedCount++;
    if (loadedCount >= 3) {
      badge.textContent = 'NASA 衛星圖已啟用';
      badge.className = 'px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/25 text-emerald-300 border border-emerald-400/40';
    }
  }

  // 鎖定版本，讓 Service Worker 的快取可以長期有效
  const TEX_BASE = 'https://unpkg.com/three-globe@2.31.1/example/img/';
  setLoaderText('正在下載 NASA 衛星貼圖…');
  loader.load(TEX_BASE + 'earth-blue-marble.jpg', (tex) => {
    earthUniforms.uDayMap.value = tex;
    markLoaded();
  }, undefined, () => {
    badge.textContent = '內建擬真地球';
  });

  loader.load(TEX_BASE + 'earth-night.jpg', (tex) => {
    earthUniforms.uNightMap.value = tex;
    markLoaded();
  });

  loader.load(TEX_BASE + 'earth-water.png', (tex) => {
    earthUniforms.uSpecMap.value = tex;
    markLoaded();
  });

  loader.load('https://raw.githubusercontent.com/mrdoob/three.js/r128/examples/textures/planets/earth_clouds_1024.png', (tex) => {
    cloudMat.map = tex;
    cloudMat.needsUpdate = true;
  });
})();

// =========================================================================
// 8. AXIS, LATITUDE RINGS, ECLIPTIC 24 SOLAR TERMS RING, SUN & BEAM
// =========================================================================
function createLabelSprite(text, bgColor, textColor, borderColor, scaleX, scaleY) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 72;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgColor || 'rgba(15,23,42,0.85)';
  ctx.strokeStyle = borderColor || '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(6, 6, 244, 60, 18);
  else ctx.rect(6, 6, 244, 60);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = textColor || '#ffffff';
  ctx.font = 'bold 26px "Noto Sans TC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 38);
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(scaleX || 2.4, scaleY || 0.68, 1);
  return sprite;
}

// Earth Axis Rod
const axisRod = new THREE.Mesh(
  new THREE.CylinderGeometry(0.06, 0.06, EARTH_R * 2.45, 14),
  new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.25 })
);
earthTiltGroup.add(axisRod);
const nLabel = createLabelSprite('北極 N (23.44°)', 'rgba(14,165,233,0.85)', '#fff', '#bae6fd', 2.4, 0.65);
nLabel.position.set(0, EARTH_R + 2.8, 0);
earthTiltGroup.add(nLabel);

// 5 Toggleable Latitude Rings
const latRingsGroup = new THREE.Group();
earthTiltGroup.add(latRingsGroup);
function addLatRing(latDeg, color, opacity) {
  const r = EARTH_R * Math.cos(latDeg * DEG2RAD) + 0.06;
  const y = EARTH_R * Math.sin(latDeg * DEG2RAD);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(r, 0.032, 8, 96),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  latRingsGroup.add(ring);
}
addLatRing(0, 0xfef08a, 0.85);       // 赤道
addLatRing(23.44, 0xfb7185, 0.85);   // 北回歸線
addLatRing(-23.44, 0xfb7185, 0.65);  // 南回歸線
addLatRing(66.56, 0x38bdf8, 0.8);    // 北極圈
addLatRing(-66.56, 0x38bdf8, 0.6);   // 南極圈

// Ecliptic 24 Solar Terms Ring
const ECLIPTIC_R = 25;
const eclipticRing = new THREE.Mesh(
  new THREE.TorusGeometry(ECLIPTIC_R, 0.07, 12, 128),
  new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.42 })
);
eclipticRing.rotation.x = Math.PI / 2;
scene.add(eclipticRing);

const clickableObjects = [];
const termNodes = [];
const termLabels = [];
SOLAR_TERMS.forEach(term => {
  const rad = term.lambda * DEG2RAD;
  const x = ECLIPTIC_R * Math.cos(rad);
  const z = ECLIPTIC_R * Math.sin(rad);
  const col = SEASON_META[term.season].hex;
  const node = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 16), new THREE.MeshBasicMaterial({ color: col }));
  node.position.set(x, 0, z);
  node.userData = { type: 'term', term };
  scene.add(node);
  clickableObjects.push(node);
  termNodes.push(node);

  const lbl = createLabelSprite(term.name, 'rgba(10,18,36,0.84)', '#ffffff', SEASON_META[term.season].color, 1.85, 0.54);
  lbl.position.set(x * 1.11, 0.9, z * 1.11);
  scene.add(lbl);
  termLabels.push(lbl);
});

// 3D Sun & Subsolar Beam
const sunGroup = new THREE.Group();
sunGroup.add(new THREE.Mesh(new THREE.SphereGeometry(2.1, 32, 32), new THREE.MeshBasicMaterial({ color: 0xfef08a })));
const sunHalo = new THREE.Mesh(new THREE.SphereGeometry(2.8, 32, 32), new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.34 }));
sunGroup.add(sunHalo);
scene.add(sunGroup);

const subsolarBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.055, 0.055, 1, 8),
  new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.45 })
);
scene.add(subsolarBeam);

const subsolarRing = new THREE.Mesh(
  new THREE.TorusGeometry(0.55, 0.065, 10, 32),
  new THREE.MeshBasicMaterial({ color: 0xfde047 })
);
scene.add(subsolarRing);

// 3D Moon
const moonPivot = new THREE.Group();
scene.add(moonPivot);
const moonMesh = new THREE.Mesh(
  new THREE.SphereGeometry(1.05, 24, 24),
  new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.9 })
);
moonMesh.position.set(17.5, 2.2, 0);
moonPivot.add(moonMesh);

// Lat/Lon to 3D Surface Helper
function latLonToVec3(latDeg, lonDeg, radius) {
  const r = radius || EARTH_R;
  const phi = (90 - latDeg) * DEG2RAD;
  const theta = (lonDeg + 180) * DEG2RAD;
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta)
  );
}

function placeOnEarth(obj, latDeg, lonDeg) {
  const pos = latLonToVec3(latDeg, lonDeg, EARTH_R + 0.02);
  obj.position.copy(pos);
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pos.clone().normalize());
  earthSpinGroup.add(obj);
  return obj;
}

function createHoloBase(radius, colorHex) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.08, 0.12, 24),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.28 })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.03, 8, 32),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  g.add(disc, ring);
  return g;
}

// =========================================================================
// 9. FLOATING 3D HOLOGRAPHIC BILLBOARDS
// =========================================================================
const billboards = [];
function createHoloBillboard(title, drawFn) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const tex = new THREE.CanvasTexture(c);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(2.3, 1.15, 1);
  billboards.push({ canvas: c, ctx: c.getContext('2d'), tex, title, drawFn });
  return sprite;
}

function updateAllBillboards() {
  const astro = computeAstronomy(state.lambda);
  const term = state.currentTerm;
  billboards.forEach(b => {
    const ctx = b.ctx;
    ctx.clearRect(0, 0, 256, 128);
    ctx.fillStyle = 'rgba(10, 20, 42, 0.84)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(4, 4, 248, 120, 14); ctx.fill(); ctx.stroke(); }
    else { ctx.fillRect(4, 4, 248, 120); ctx.strokeRect(4, 4, 248, 120); }
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 18px "Noto Sans TC", sans-serif';
    ctx.fillText(b.title, 14, 28);
    b.drawFn(ctx, term, astro);
    b.tex.needsUpdate = true;
  });
}

// =========================================================================
// 10. FIVE REALISTIC GEOGRAPHIC SITES
// =========================================================================
const siteGroups = {};
const anim = {
  obsDome: null, gnomonShadow: null, windmill: null, waterwheel: null,
  tractor: null, trees: [], radar: null, anemometer: null, balloon: null,
  aurora: null, stationPivot: null, solarPanels: null, weatherParticles: null
};

// 1) 臺灣北回歸線圭表觀象台 (23.44°N, 121.0°E)
const obsGroup = new THREE.Group();
obsGroup.add(createHoloBase(1.25, 0x38bdf8));
const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.45, 16), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
domeBase.position.set(0.45, 0.28, -0.35);
const domeCap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.4 }));
domeCap.position.y = 0.22;
const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.48, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
scope.position.set(0, 0.4, 0.22); scope.rotation.x = Math.PI / 4;
domeBase.add(domeCap, scope);
obsGroup.add(domeBase);
anim.obsDome = domeBase;

// 3D Gnomon (圭表)
const gnomonBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 1.15), new THREE.MeshStandardMaterial({ color: 0xf1f5f9 }));
gnomonBase.position.set(-0.2, 0.1, 0.35);
const gnomonPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.72, 8), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.7 }));
gnomonPole.position.set(-0.2, 0.46, 0.82);
const gnomonShadow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 1), new THREE.MeshBasicMaterial({ color: 0x020617 }));
gnomonShadow.position.set(-0.2, 0.145, 0.82);
obsGroup.add(gnomonBase, gnomonPole, gnomonShadow);
anim.gnomonShadow = gnomonShadow;

const bb1 = createHoloBillboard('🏛️ 臺灣圭表監測', (ctx, term, astro) => {
  ctx.fillStyle = '#fde047'; ctx.font = 'bold 20px "Noto Sans TC"';
  ctx.fillText(`${term.name} · 仰角 ${astro.elevTropic.toFixed(1)}°`, 14, 64);
  ctx.fillStyle = '#34d399'; ctx.font = '16px "Noto Sans TC"';
  ctx.fillText(`圭表影長比: ${astro.shadowRatio.toFixed(2)}`, 14, 100);
});
bb1.position.set(0, 1.95, 0);
obsGroup.add(bb1);
placeOnEarth(obsGroup, 23.44, 121.0);
siteGroups.observatory = obsGroup;

// 2) 東亞四季農耕微縮村 (32.0°N, 116.0°E)
const farmGroup = new THREE.Group();
farmGroup.add(createHoloBase(1.4, 0x34d399));
const house = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.36, 0.42), new THREE.MeshStandardMaterial({ color: 0xb91c1c }));
house.position.set(-0.42, 0.24, -0.4);
const roof = new THREE.Mesh(new THREE.ConeGeometry(0.6, 0.28, 4), new THREE.MeshStandardMaterial({ color: 0x7c2d12 }));
roof.position.set(-0.42, 0.56, -0.4); roof.rotation.y = Math.PI / 4;
farmGroup.add(house, roof);

// Windmill
const millTower = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 0.85, 8), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
millTower.position.set(0.68, 0.48, -0.3);
const bladeHub = new THREE.Group(); bladeHub.position.set(0, 0.32, 0.16);
for (let i = 0; i < 4; i++) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.5, 0.02), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
  b.position.y = 0.25;
  const p = new THREE.Group(); p.rotation.z = (i * Math.PI) / 2; p.add(b); bladeHub.add(p);
}
millTower.add(bladeHub); farmGroup.add(millTower);
anim.windmill = bladeHub;

// Waterwheel
const wheel = new THREE.Group(); wheel.position.set(0.78, 0.28, 0.4);
wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.035, 8, 16), new THREE.MeshStandardMaterial({ color: 0x92400e })));
for (let i = 0; i < 6; i++) {
  const sp = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.07), new THREE.MeshStandardMaterial({ color: 0xb45309 }));
  sp.rotation.z = (i * Math.PI) / 6; wheel.add(sp);
}
farmGroup.add(wheel); anim.waterwheel = wheel;

// Moving Tractor
const tractor = new THREE.Group();
const trBody = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.15, 0.32), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
trBody.position.y = 0.15;
const trCab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.13, 0.15), new THREE.MeshStandardMaterial({ color: 0x38bdf8 }));
trCab.position.set(0, 0.28, -0.04);
tractor.add(trBody, trCab); farmGroup.add(tractor);
anim.tractor = tractor;

// Seasonal Trees
[[-0.85, 0.25], [-0.15, 0.78], [0.22, -0.78]].forEach(([tx, tz]) => {
  const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0x78350f }));
  tr.position.set(tx, 0.2, tz);
  const fMat = new THREE.MeshStandardMaterial({ color: 0xf472b6 });
  const fol = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25), fMat);
  fol.position.y = 0.25; tr.add(fol); farmGroup.add(tr);
  anim.trees.push(fMat);
});
placeOnEarth(farmGroup, 32.0, 116.0);
siteGroups.farm = farmGroup;

// 3) 西太平洋氣象雷達站 (22.0°N, 128.0°E)
const weatherGroup = new THREE.Group();
weatherGroup.add(createHoloBase(1.15, 0xfb7185));
const wBldg = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.45, 0.55), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
wBldg.position.set(-0.18, 0.28, -0.18);
weatherGroup.add(wBldg);
const radar = new THREE.Group(); radar.position.set(-0.18, 0.68, -0.18);
radar.add(new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), new THREE.MeshStandardMaterial({ color: 0xf8fafc })));
radar.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.05, 0.05), new THREE.MeshBasicMaterial({ color: 0x38bdf8 })));
weatherGroup.add(radar); anim.radar = radar;

const anemoPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.68, 6), new THREE.MeshStandardMaterial({ color: 0x94a3b8 }));
anemoPole.position.set(0.52, 0.38, 0.2);
const anemoSpin = new THREE.Group(); anemoSpin.position.y = 0.34;
for (let i = 0; i < 3; i++) {
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.02), new THREE.MeshStandardMaterial({ color: 0xfacc15 }));
  arm.rotation.y = (i * Math.PI * 2) / 3; anemoSpin.add(arm);
}
anemoPole.add(anemoSpin); weatherGroup.add(anemoPole); anim.anemometer = anemoSpin;

const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 14), new THREE.MeshStandardMaterial({ color: 0xfb7185 }));
balloon.position.set(0.45, 1.25, -0.35);
weatherGroup.add(balloon); anim.balloon = balloon;

const bb2 = createHoloBillboard('📡 西太平洋氣象', (ctx, term, astro) => {
  ctx.fillStyle = '#fb7185'; ctx.font = 'bold 20px "Noto Sans TC"';
  ctx.fillText(`均溫 ${term.temp}°C · ${SEASON_META[term.season].label}`, 14, 64);
  ctx.fillStyle = '#38bdf8'; ctx.font = '15px "Noto Sans TC"';
  ctx.fillText(`晝 ${astro.dayHours.toFixed(1)}h / 夜 ${astro.nightHours.toFixed(1)}h`, 14, 100);
});
bb2.position.set(0, 1.9, 0);
weatherGroup.add(bb2);
placeOnEarth(weatherGroup, 22.0, 128.0);
siteGroups.weather = weatherGroup;

// 4) 北極圈極光觀測站 (69.6°N, 18.9°E 挪威特羅姆瑟)
const arcticGroup = new THREE.Group();
arcticGroup.add(createHoloBase(1.25, 0x34d399));
const geoDome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.48, 1), new THREE.MeshStandardMaterial({ color: 0xf8fafc, flatShading: true }));
geoDome.position.set(-0.2, 0.32, -0.15);
arcticGroup.add(geoDome);
// Snowcat
const snowcat = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.36), new THREE.MeshStandardMaterial({ color: 0xf97316 }));
snowcat.position.set(0.45, 0.14, 0.25);
arcticGroup.add(snowcat);
// Beacon
const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), new THREE.MeshBasicMaterial({ color: 0x34d399 }));
beacon.position.set(0.55, 0.65, -0.35);
arcticGroup.add(beacon);

// 3D Aurora Curtain
const auroraMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.4, side: THREE.DoubleSide });
const auroraMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.05, 24, 1, true, 0, Math.PI * 1.4), auroraMat);
auroraMesh.position.y = 1.35;
arcticGroup.add(auroraMesh);
anim.aurora = auroraMesh;

const bb3 = createHoloBillboard('🌌 特羅姆瑟極光站', (ctx, term, astro) => {
  const polarNight = astro.declDeg < -12;
  const polarDay = astro.declDeg > 12;
  ctx.fillStyle = polarNight ? '#34d399' : (polarDay ? '#fde047' : '#38bdf8');
  ctx.font = 'bold 19px "Noto Sans TC"';
  ctx.fillText(polarNight ? '極夜・極光指數 95%' : (polarDay ? '極晝・永晝日照' : '極地晝夜交替'), 14, 66);
  ctx.fillStyle = '#e2e8f0'; ctx.font = '15px "Noto Sans TC"';
  ctx.fillText(`直射緯度: ${astro.declDeg.toFixed(1)}°`, 14, 100);
});
bb3.position.set(0, 2.25, 0);
arcticGroup.add(bb3);
placeOnEarth(arcticGroup, 69.6, 18.9);
siteGroups.arctic = arcticGroup;

// 5) 低軌天文監測太空站 (LEO Orbiting Station)
const stationPivot = new THREE.Group();
scene.add(stationPivot);
const stationGroup = new THREE.Group();
stationGroup.position.set(14.2, 3.6, 0);
const stCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.0, 16), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, metalness: 0.7, roughness: 0.25 }));
stCore.rotation.z = Math.PI / 2;
stationGroup.add(stCore);
const solarPanels = new THREE.Group();
const pL = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.04, 2.4), new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.65, roughness: 0.2 }));
pL.position.z = 1.6;
const pR = pL.clone(); pR.position.z = -1.6;
solarPanels.add(pL, pR);
stationGroup.add(solarPanels);
stationPivot.add(stationGroup);
anim.stationPivot = stationPivot;
anim.solarPanels = solarPanels;
siteGroups.station = stationGroup;

// Seasonal Weather Particles around Earth
const pCount = 380;
const pGeo = new THREE.BufferGeometry();
const pPos = new Float32Array(pCount * 3);
for (let i = 0; i < pCount; i++) {
  const r = EARTH_R + 1.2 + Math.random() * 5.8;
  const th = Math.random() * Math.PI * 2;
  const ph = Math.acos(2 * Math.random() - 1);
  pPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
  pPos[i * 3 + 1] = r * Math.cos(ph);
  pPos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
}
pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
const pMat = new THREE.PointsMaterial({ color: 0xf9a8d4, size: 0.22, transparent: true, opacity: 0.75 });
const weatherParticles = new THREE.Points(pGeo, pMat);
scene.add(weatherParticles);
anim.weatherParticles = weatherParticles;

// =========================================================================
// 11. FIVE INTERACTIVE 3D CHARACTERS
// =========================================================================
const characters = [];
const charById = {};
function createCharacter(cfg) {
  const g = new THREE.Group();
  const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b });
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 8), legMat);
  legL.position.set(-0.065, 0.13, 0);
  const legR = legL.clone(); legR.position.x = 0.065;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.32, 10), new THREE.MeshStandardMaterial({ color: cfg.shirtColor }));
  torso.position.y = 0.42;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 14), new THREE.MeshStandardMaterial({ color: 0xfde68a }));
  head.position.y = 0.7;
  if (cfg.hatType === 'conical') {
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.11, 12), new THREE.MeshStandardMaterial({ color: 0xd97706 }));
    hat.position.y = 0.82; g.add(hat);
  } else if (cfg.hatType === 'helmet') {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 16), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 }));
    helm.position.y = 0.7; g.add(helm);
  }
  const armMat = new THREE.MeshStandardMaterial({ color: cfg.shirtColor });
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), armMat);
  armL.position.set(-0.16, 0.45, 0); armL.rotation.z = 0.3;
  const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 8), armMat);
  armR.position.set(0.16, 0.48, 0); armR.rotation.z = -0.6;

  const hitbox = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), new THREE.MeshBasicMaterial({ visible: false }));
  hitbox.position.y = 0.48;
  hitbox.userData = { type: 'character', charData: cfg, charGroup: g };
  clickableObjects.push(hitbox);

  const badge = createLabelSprite(`${cfg.icon} ${cfg.name}`, 'rgba(10,18,36,0.88)', '#fde047', '#38bdf8', 1.9, 0.52);
  badge.position.y = 1.18;
  badge.userData = hitbox.userData;
  clickableObjects.push(badge);

  g.add(legL, legR, torso, head, armL, armR, hitbox, badge);
  g.userData = { armR, basePos: cfg.localPos.clone(), phase: Math.random() * 6.28, isFloating: !!cfg.isFloating };
  g.position.copy(cfg.localPos);
  cfg.parent.add(g);
  characters.push(g);
  charById[cfg.id] = { charData: cfg, charGroup: g };
  return g;
}

createCharacter({
  id: 'dr_li', name: '李博士', icon: '👨‍🔬', role: '觀象台天文師｜臺灣北回歸線觀象台',
  shirtColor: 0xf8fafc, hatType: 'none', parent: obsGroup, localPos: new THREE.Vector3(0.38, 0.08, 0.55),
  getDialogue: (term, astro) => `歡迎來到臺灣北回歸線圭表觀象台！目前節氣是「${term.name}」（黃經 ${term.lambda}°），太陽直射緯度在 ${astro.declDeg.toFixed(1)}°。我身旁古天文「圭表」的實體影長比為 ${astro.shadowRatio.toFixed(2)}，正午太陽仰角為 ${astro.elevTropic.toFixed(1)}°。切換到夏至時，你將親眼見證「立竿無影」的奇觀！`
});

createCharacter({
  id: 'uncle_ming', name: '阿明伯', icon: '👨‍🌾', role: '農村老農夫｜東亞四季農耕微縮村',
  shirtColor: 0x16a34a, hatType: 'conical', parent: farmGroup, localPos: new THREE.Vector3(0.22, 0.08, 0.5),
  getDialogue: (term) => `你好呀！現在是「${term.name}」（${term.date}）。咱們老祖先流傳一句農諺：${term.proverb} 此時自然界的三候物候是「${term.phenology.join('、')}」。順應節氣耕作與飲食：${term.custom}`
});

createCharacter({
  id: 'ms_chen', name: '陳小姐', icon: '👩‍💼', role: '氣象預報員｜西太平洋氣象雷達站',
  shirtColor: 0x2563eb, hatType: 'none', parent: weatherGroup, localPos: new THREE.Vector3(0.2, 0.08, 0.48),
  getDialogue: (term, astro) => `各位觀眾好！我是氣象預報員陳小姐。進入「${term.name}」後，臺灣平地均溫約 ${term.temp}°C，臺北白晝長約 ${astro.dayHours.toFixed(1)} 小時。氣候特徵為：${term.climate}`
});

createCharacter({
  id: 'erik', name: '艾瑞克', icon: '🧤', role: '極地探險家｜挪威特羅姆瑟極光站',
  shirtColor: 0xf97316, hatType: 'none', parent: arcticGroup, localPos: new THREE.Vector3(-0.35, 0.08, 0.52),
  getDialogue: (term, astro) => `來自北極圈特羅姆瑟的問候！目前太陽直射 ${astro.declDeg.toFixed(1)}°。冬至前後我們這裡會進入 24 小時極夜，頭頂會綻放最璀璨的極光；而夏至前後則是太陽不落的極晝喔！`
});

createCharacter({
  id: 'capt_lin', name: '林艦長', icon: '👨‍🚀', role: '軌道太空人｜低軌天文監測太空站',
  shirtColor: 0xe2e8f0, hatType: 'helmet', parent: stationGroup, localPos: new THREE.Vector3(0, 0.85, 0.75), isFloating: true,
  getDialogue: (term, astro) => `來自近地軌道的問候！從太空俯瞰真實衛星地球，你可以清楚看見日夜分界線（晨昏線）與夜半球的金色城市燈海。目前是「${term.name}」，地球 23.44° 的傾角正造就南北半球截然相反的四季！`
});

// =========================================================================
// 12. UPDATE WORLD BY SOLAR LONGITUDE
// =========================================================================
let lastSeason = '';
let lastTermId = -1;
function setSolarLongitude(lambdaDeg, opts) {
  const silent = opts && opts.silent;
  const norm = ((lambdaDeg % 360) + 360) % 360;
  state.lambda = norm;
  const term = getTermByLambda(norm);
  state.currentTerm = term;
  const astro = computeAstronomy(norm);

  // Update Sun & Shader SunDir
  const rad = norm * DEG2RAD;
  const sx = ECLIPTIC_R * Math.cos(rad);
  const sz = ECLIPTIC_R * Math.sin(rad);
  sunGroup.position.set(sx, 0, sz);
  sunLight.position.set(sx, 0, sz);
  const sunDir = new THREE.Vector3(sx, 0, sz).normalize();
  earthUniforms.uSunDir.value.copy(sunDir);

  // Dynamic Northern Snowline Latitude (sin of latitude: ~0.60 in winter -> ~0.86 in summer)
  const winterFactor = -Math.sin(rad); // +1 at winter solstice (270°), -1 at summer solstice (90°)
  earthUniforms.uSnowLat.value = 0.74 - winterFactor * 0.14;

  // Subsolar Laser Beam & Ring
  const subPoint = sunDir.clone().multiplyScalar(EARTH_R + 0.08);
  const beamLen = ECLIPTIC_R - EARTH_R - 2.1;
  subsolarBeam.scale.set(1, beamLen, 1);
  subsolarBeam.position.copy(sunDir.clone().multiplyScalar(EARTH_R + beamLen / 2));
  subsolarBeam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDir);
  subsolarRing.position.copy(subPoint);
  subsolarRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), sunDir);

  // Gnomon 3D Shadow Length
  if (anim.gnomonShadow) {
    const sLen = Math.min(0.98, Math.max(0.04, astro.shadowRatio * 0.68));
    anim.gnomonShadow.scale.set(1, 1, sLen);
    anim.gnomonShadow.position.z = 0.82 - sLen / 2;
  }

  // Seasonal Colors
  if (term.season !== lastSeason) {
    lastSeason = term.season;
    currentAudioSeason = term.season;
    const treeColors = { spring: 0xf472b6, summer: 0x16a34a, autumn: 0xf59e0b, winter: 0xf8fafc };
    const partColors = { spring: 0xf9a8d4, summer: 0x60a5fa, autumn: 0xfb923c, winter: 0xffffff };
    anim.trees.forEach(m => m.color.setHex(treeColors[term.season]));
    pMat.color.setHex(partColors[term.season]);
  }

  // Aurora Intensity
  if (anim.aurora) {
    anim.aurora.material.opacity = term.season === 'winter' ? 0.82 : (term.season === 'summer' ? 0.08 : 0.35);
  }

  // Highlight Ecliptic Node
  termNodes.forEach(n => {
    n.scale.setScalar(n.userData.term.id === term.id ? 1.7 : 1.0);
  });

  const termChanged = term.id !== lastTermId;
  lastTermId = term.id;
  if (termChanged || !state.isOrbitPlaying) updateAllBillboards();
  updateHUD(term, astro, termChanged);
  if (!silent) checkQuests();
}

// =========================================================================
// 13. 2D HUD & LIVE CHARTS (HiDPI)
// =========================================================================
function setupHiDPICanvas(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const rect = canvas.getBoundingClientRect();
  const w = Math.max(60, Math.round(rect.width || 110));
  const h = Math.max(40, Math.round(rect.height || 82));
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr;
    canvas.height = h * dpr;
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function updateHUD(term, astro, termChanged) {
  const lam = Math.round(state.lambda) % 360;
  $('badge-term-name').textContent = term.name;
  const sm = SEASON_META[term.season];
  const sb = $('badge-season');
  sb.textContent = sm.label;
  sb.className = `px-1.5 rounded-md text-[10px] font-bold border ${sm.badgeClass}`;
  $('badge-date').textContent = term.date;
  $('badge-lambda').textContent = `黃經 ${lam}°`;

  $('kpi-lambda').textContent = `${lam}°`;
  $('kpi-decl').textContent = `${astro.declDeg >= 0 ? '+' : ''}${astro.declDeg.toFixed(1)}°`;
  $('kpi-elev').textContent = `${astro.elevTropic.toFixed(1)}°`;
  $('kpi-shadow').textContent = astro.shadowRatio.toFixed(2);

  $('lambda-slider').value = lam;
  $('slider-label').textContent = `${lam}°`;

  if (state.rightOpen) {
    renderCities(astro.declDeg);
    drawDayNightChart(astro.dayHours, astro.nightHours);
    drawAnnualChart(state.lambda);
  }

  if (!termChanged) return;

  $('info-en').textContent = term.en;
  $('info-astro').textContent = term.astro;
  $('info-phenology').innerHTML = term.phenology.map(p => `<div>• ${p}</div>`).join('');
  $('info-temp').textContent = term.temp;
  $('info-climate').textContent = term.climate;
  $('info-proverb').textContent = term.proverb;
  $('info-custom').textContent = term.custom;
  const extra = TERM_EXTRA[term.name] || {};
  $('info-food').textContent = extra.food || '—';
  $('info-flower').textContent = extra.flower || '—';
  renderSong(term.name);

  document.querySelectorAll('.term-chip').forEach(el => {
    const active = Number(el.dataset.id) === term.id;
    el.classList.toggle('current', active);
    el.setAttribute('aria-selected', active ? 'true' : 'false');
    if (active && !state.isOrbitPlaying) {
      const strip = $('terms-strip');
      strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    }
  });
}

function renderSong(termName) {
  // 節氣歌每個字依序對應一個節氣（「春雨驚春清穀天」= 立春、雨水、驚蟄、春分、清明、穀雨）
  const order = SOLAR_TERMS.map(t => t.name);
  let idx = 0;
  $('info-song').innerHTML = TERM_SONG.map(line => {
    return '<div>' + [...line].map(ch => {
      if (ch === '，' || ch === '。') return ch;
      const name = order[idx++];
      return `<span class="${name === termName ? 'hl' : ''}" title="${name}">${ch}</span>`;
    }).join('') + '</div>';
  }).join('');
}

function renderCities(declDeg) {
  $('info-cities').innerHTML = WORLD_CITIES.map(c => {
    const h = dayLengthHours(c.lat, declDeg);
    const tag = h >= 23.95 ? '極晝' : (h <= 0.05 ? '極夜' : `${h.toFixed(1)}h`);
    const tagCls = h >= 23.95 ? 'text-amber-300' : (h <= 0.05 ? 'text-sky-300' : 'text-slate-200');
    return `<div class="city-row"><span class="truncate">${c.name}<span class="text-slate-500"> ${Math.abs(c.lat).toFixed(0)}°${c.lat >= 0 ? 'N' : 'S'}</span></span>` +
      `<div class="city-bar"><span style="width:${(h / 24 * 100).toFixed(1)}%"></span></div>` +
      `<span class="text-right font-mono ${tagCls}">${tag}</span></div>`;
  }).join('');
}

function renderToday() {
  const now = new Date();
  const lam = solarLongitudeForDate(now);
  const cur = getTermByLambda(lam);
  const nxt = nextTermInfo(now);
  const fmt = (d) => `${d.getMonth() + 1}月${d.getDate()}日`;
  $('info-today').innerHTML =
    `今天（${fmt(now)}）太陽黃經約 <b class="text-amber-300 font-mono">${lam.toFixed(1)}°</b>，正值「<b class="text-amber-300">${cur.name}</b>」節氣期間。` +
    `<br>距離下一個節氣「<b class="text-sky-300">${nxt.term.name}</b>」（約 ${fmt(nxt.date)}）還有 <b class="text-emerald-300">${nxt.days}</b> 天。`;
  return lam;
}

function drawDayNightChart(dayH, nightH) {
  const { ctx, w, h } = setupHiDPICanvas($('chart-daynight'));
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - 8;
  const dayAngle = (dayH / 24) * Math.PI * 2;

  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#334155'; ctx.lineWidth = 9; ctx.lineCap = 'butt'; ctx.stroke();

  ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + dayAngle);
  ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde047'; ctx.font = 'bold 11px "Noto Sans TC", sans-serif';
  ctx.fillText(`晝 ${dayH.toFixed(1)}h`, cx, cy - 1);
  ctx.fillStyle = '#94a3b8'; ctx.font = '10px "Noto Sans TC", sans-serif';
  ctx.fillText(`夜 ${nightH.toFixed(1)}h`, cx, cy + 12);
}

function drawAnnualChart(currentLambda) {
  const { ctx, w, h } = setupHiDPICanvas($('chart-annual'));
  ctx.clearRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(148,163,184,0.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
  [90, 180, 270].forEach(l => {
    const x = (l / 360) * w;
    ctx.beginPath(); ctx.moveTo(x, 4); ctx.lineTo(x, h - 12); ctx.stroke();
  });

  ctx.beginPath(); ctx.strokeStyle = '#fb7185'; ctx.lineWidth = 2;
  for (let x = 0; x <= w; x += 2) {
    const decl = declinationOf((x / w) * 360);
    const y = h / 2 - (decl / 28) * (h / 2 - 10);
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.beginPath(); ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 1.6;
  for (let x = 0; x <= w; x += 2) {
    const dh = dayLengthHours(25.03, declinationOf((x / w) * 360));
    const y = h / 2 - ((dh - 12) / 3.0) * (h / 2 - 12);
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(148,163,184,0.85)'; ctx.font = '9px "Noto Sans TC", sans-serif'; ctx.textAlign = 'center';
  [['春分', 0], ['夏至', 90], ['秋分', 180], ['冬至', 270]].forEach(([n, l]) => ctx.fillText(n, Math.max(10, (l / 360) * w), h - 1));

  const px = (currentLambda / 360) * w;
  const py = h / 2 - (declinationOf(currentLambda) / 28) * (h / 2 - 10);
  ctx.fillStyle = '#fb7185';
  ctx.beginPath(); ctx.arc(px, py, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
}

function stopOrbit() {
  state.isOrbitPlaying = false;
  $('icon-orbit').textContent = '▶️';
  $('btn-play-orbit').classList.remove('active');
  $('btn-play-orbit').setAttribute('aria-pressed', 'false');
}

function goToTerm(term, opts) {
  stopOrbit();
  playFX('term');
  state.userChangedTerm = true;
  setSolarLongitude(term.lambda);
  if (opts && opts.toast) showToast(`✨ 已切換至「${term.name}」（黃經 ${term.lambda}°）`);
}

function stepTerm(dir) {
  goToTerm(SOLAR_TERMS[(state.currentTerm.id + dir + 24) % 24]);
}

function renderTermsStrip() {
  const strip = $('terms-strip');
  strip.innerHTML = '';
  SOLAR_TERMS.forEach(t => {
    if (state.activeSeasonFilter !== 'all' && t.season !== state.activeSeasonFilter) return;
    const btn = document.createElement('button');
    btn.dataset.id = t.id;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', t.id === state.currentTerm.id ? 'true' : 'false');
    btn.title = `${t.name}｜${t.date}｜黃經 ${t.lambda}°`;
    btn.className = 'term-chip glass-btn' + (t.id === state.currentTerm.id ? ' current' : '');
    btn.innerHTML = `<span class="w-2 h-2 rounded-full" style="background:${SEASON_META[t.season].color}"></span><span>${t.name}</span>`;
    btn.onclick = () => goToTerm(t);
    strip.appendChild(btn);
  });
}

// =========================================================================
// 14. CAMERA PRESETS, QUESTS, QUIZ & RAYCASTER
// =========================================================================
function setSpin(val) {
  state.layers.spin = val;
  const btn = document.querySelector('[data-layer="spin"]');
  if (btn) {
    btn.querySelector('.toggle-switch').classList.toggle('on', val);
    btn.setAttribute('aria-checked', val ? 'true' : 'false');
  }
}

function closePanelsOnMobile() {
  if (IS_MOBILE() && (state.leftOpen || state.rightOpen)) {
    state.leftOpen = false; state.rightOpen = false;
    syncPanelVisibility();
  }
}

function focusCameraPreset(preset) {
  state.activeCameraPreset = preset;
  document.querySelectorAll('.cam-btn').forEach(b => b.classList.toggle('active', b.dataset.cam === preset));

  if (preset === 'overview') {
    playFX('reset');
    const ov = getOverviewPos();
    gsap.to(camera.position, { x: ov.x, y: ov.y, z: ov.z, duration: 1.15, ease: 'power2.inOut' });
    gsap.to(controls.target, { x: 0, y: 0, z: 0, duration: 1.15, ease: 'power2.inOut' });
    return;
  }

  setSpin(false);
  closePanelsOnMobile();
  const targetObj = siteGroups[preset];
  if (!targetObj) return;
  const wp = new THREE.Vector3();
  targetObj.getWorldPosition(wp);
  const dist = (preset === 'station' ? 5.2 : 4.8) * (IS_MOBILE() ? 1.35 : 1);
  const offset = wp.clone().normalize().multiplyScalar(dist);
  const dest = wp.clone().add(offset).add(new THREE.Vector3(0, 1.3, 0));

  playFX('click');
  gsap.to(camera.position, { x: dest.x, y: dest.y, z: dest.z, duration: 1.15, ease: 'power2.inOut' });
  gsap.to(controls.target, { x: wp.x, y: wp.y, z: wp.z, duration: 1.15, ease: 'power2.inOut' });
  checkQuests();
}

function renderQuests() {
  const list = $('quest-list');
  const total = state.quests.length;
  let doneCount = 0;
  list.innerHTML = state.quests.map(q => {
    if (q.done) doneCount++;
    return `<div class="p-2 rounded-xl border ${q.done ? 'bg-emerald-500/20 border-emerald-400/50' : 'bg-slate-800/60 border-slate-700/50'} flex items-start gap-2">
      <span class="text-sm" aria-hidden="true">${q.done ? '✅' : '⬜'}</span>
      <div>
        <div class="font-bold ${q.done ? 'text-emerald-300 line-through' : 'text-slate-100'}">${q.title}<span class="sr-only">${q.done ? '（已完成）' : '（未完成）'}</span></div>
        <div class="text-[11px] text-slate-300">${q.desc}</div>
      </div>
    </div>`;
  }).join('');
  if (doneCount === total) {
    list.innerHTML += `<div class="p-2.5 rounded-xl border border-amber-400/60 bg-amber-500/15 text-amber-200 font-bold text-center">🎓 恭喜！你已成為「二十四節氣天文探究家」！</div>`;
  }
  $('quest-badge').textContent = `${doneCount}/${total}`;
  $('quest-score').textContent = `${doneCount} / ${total}`;
  $('quest-progress-bar').style.width = `${(doneCount / total) * 100}%`;
}

function completeQuest(id) {
  const q = state.quests.find(i => i.id === id);
  if (q && !q.done) {
    q.done = true;
    saveProgress();
    renderQuests();
    playFX('quest');
    showToast(`🎉 完成探究任務：${q.title}！`);
  }
}

function checkQuests() {
  const n = state.currentTerm.name;
  if (n === '夏至' && state.activeCameraPreset === 'observatory') completeQuest('q1');
  if (n === '冬至' && state.activeCameraPreset === 'arctic') completeQuest('q2');
  if ((n === '春分' || n === '秋分') && state.userChangedTerm) completeQuest('q3');
}

// ---- Quiz ----
const quiz = { questions: [], index: 0, score: 0, answered: false };
function startQuiz() {
  const pool = QUIZ_BANK.slice();
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  quiz.questions = pool.slice(0, 5);
  quiz.index = 0; quiz.score = 0; quiz.answered = false;
  renderQuiz();
}

function renderQuiz() {
  const box = $('quiz-box');
  if (quiz.index >= quiz.questions.length) {
    const pass = quiz.score >= 4;
    box.innerHTML = `<div class="text-center space-y-2 py-2">
      <div class="text-3xl">${pass ? '🏅' : '📚'}</div>
      <div class="text-base font-black ${pass ? 'text-emerald-300' : 'text-amber-300'}">得分 ${quiz.score} / ${quiz.questions.length}</div>
      <p class="text-slate-300">${pass ? '太厲害了！你已掌握節氣的天文原理。' : '再接再厲！可以先到「觀念」分頁複習喔。'}</p>
      <button id="quiz-restart" class="glass-btn active px-4 py-1.5 rounded-lg font-bold">再玩一次</button>
    </div>`;
    $('quiz-restart').onclick = () => { playFX('click'); startQuiz(); };
    if (pass) completeQuest('q7');
    return;
  }
  const item = quiz.questions[quiz.index];
  box.innerHTML = `<div class="flex items-center justify-between mb-1.5 gap-2">
      <span class="font-bold text-sky-300">🧠 節氣小測驗</span>
      <span class="font-mono text-slate-300">第 ${quiz.index + 1}/${quiz.questions.length} 題｜得分 ${quiz.score}</span>
    </div>
    <p class="text-sm text-white font-bold leading-relaxed">${item.q}</p>
    <div>${item.opts.map((o, i) => `<button class="quiz-opt glass-btn" data-i="${i}">${String.fromCharCode(65 + i)}. ${o}</button>`).join('')}</div>
    <div id="quiz-feedback" class="mt-2 hidden" aria-live="polite"></div>`;
  quiz.answered = false;
  box.querySelectorAll('.quiz-opt').forEach(btn => {
    btn.onclick = () => {
      if (quiz.answered) return;
      quiz.answered = true;
      const pick = Number(btn.dataset.i);
      const ok = pick === item.a;
      if (ok) quiz.score++;
      playFX(ok ? 'quest' : 'click');
      box.querySelectorAll('.quiz-opt').forEach(b => {
        const i = Number(b.dataset.i);
        if (i === item.a) b.classList.add('correct');
        else if (i === pick) b.classList.add('wrong');
        b.disabled = true;
      });
      const fb = $('quiz-feedback');
      fb.classList.remove('hidden');
      fb.innerHTML = `<p class="${ok ? 'text-emerald-300' : 'text-rose-300'} font-bold">${ok ? '✔ 答對了！' : '✘ 答錯了'}</p>
        <p class="text-slate-300">${item.exp}</p>
        <button id="quiz-next" class="glass-btn active mt-2 px-3 py-1 rounded-lg font-bold">${quiz.index + 1 < quiz.questions.length ? '下一題 ➜' : '看結果'}</button>`;
      $('quiz-next').onclick = () => { quiz.index++; renderQuiz(); };
    };
  });
}

function renderConcepts() {
  $('concept-list').innerHTML = CONCEPTS.map((c, i) => `<details class="info-card group" ${i === 0 ? 'open' : ''}>
      <summary class="cursor-pointer font-bold text-sky-200 list-none flex items-center justify-between gap-2">
        <span>${c.icon} ${c.title}</span><span class="text-slate-500 group-open:rotate-90 transition-transform" aria-hidden="true">▶</span>
      </summary>
      <p class="mt-1.5 text-slate-200">${c.body}</p>
    </details>`).join('');
}

let toastTimer = null;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3000);
}

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

function pickAt(clientX, clientY) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects(clickableObjects, false);
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

let hoverRaf = 0;
renderer.domElement.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || hoverRaf) return;
  const x = e.clientX, y = e.clientY;
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0;
    renderer.domElement.style.cursor = pickAt(x, y).length > 0 ? 'pointer' : 'grab';
  });
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;
  const hits = pickAt(e.clientX, e.clientY);
  if (hits.length > 0) {
    const d = hits[0].object.userData;
    if (d.type === 'term') goToTerm(d.term, { toast: true });
    else if (d.type === 'character') openCharacterModal(d.charData, d.charGroup);
  }
});

let lastFocused = null;
function isOpen(id) { return !$(id).classList.contains('hidden'); }
function openModal(id) {
  lastFocused = document.activeElement;
  $(id).classList.remove('hidden');
  const focusable = $(id).querySelector('button');
  if (focusable) focusable.focus({ preventScroll: true });
}
function closeModal(id) {
  $(id).classList.add('hidden');
  if (lastFocused && lastFocused.focus) lastFocused.focus({ preventScroll: true });
}

function openCharacterModal(charData, charGroup) {
  playFX('click');
  setSpin(false);
  closePanelsOnMobile();
  const wp = new THREE.Vector3();
  charGroup.getWorldPosition(wp);
  const offset = wp.clone().normalize().multiplyScalar(IS_MOBILE() ? 5.2 : 4.0);
  gsap.to(camera.position, { x: wp.x + offset.x, y: wp.y + offset.y + 0.7, z: wp.z + offset.z, duration: 1.0, ease: 'power2.out' });
  gsap.to(controls.target, { x: wp.x, y: wp.y + 0.25, z: wp.z, duration: 1.0, ease: 'power2.out' });

  const astro = computeAstronomy(state.lambda);
  const text = charData.getDialogue(state.currentTerm, astro);
  $('modal-avatar').textContent = charData.icon;
  $('modal-name').textContent = charData.name;
  $('modal-role').textContent = charData.role;
  $('modal-text').textContent = text;
  openModal('char-modal');
  $('modal-tts').onclick = () => speakText(text);

  if (charData.id === 'uncle_ming') completeQuest('q4');
  if (!state.visitedChars.includes(charData.id)) {
    state.visitedChars.push(charData.id);
    saveProgress();
  }
  if (state.visitedChars.length >= 5) completeQuest('q8');
}

function closeCharacterModal() {
  closeModal('char-modal');
  if (window.speechSynthesis) window.speechSynthesis.cancel();
}

// =========================================================================
// 15. UI EVENT BINDINGS
// =========================================================================
function syncPanelVisibility() {
  const L = $('left-panel'), R = $('right-panel');
  L.classList.toggle('closed', !state.leftOpen);
  R.classList.toggle('closed', !state.rightOpen);
  if ('inert' in L) { L.inert = !state.leftOpen; R.inert = !state.rightOpen; }
  $('btn-toggle-left').classList.toggle('active', state.leftOpen);
  $('btn-toggle-right').classList.toggle('active', state.rightOpen);
  $('btn-toggle-left').setAttribute('aria-expanded', state.leftOpen ? 'true' : 'false');
  $('btn-toggle-right').setAttribute('aria-expanded', state.rightOpen ? 'true' : 'false');
  if (state.rightOpen) requestAnimationFrame(() => updateHUD(state.currentTerm, computeAstronomy(state.lambda), false));
}

function togglePanel(side) {
  if (side === 'left') {
    state.leftOpen = !state.leftOpen;
    if (state.leftOpen && IS_MOBILE()) state.rightOpen = false; // 手機一次只開一個抽屜
  } else {
    state.rightOpen = !state.rightOpen;
    if (state.rightOpen && IS_MOBILE()) state.leftOpen = false;
  }
  syncPanelVisibility();
}

function toggleOrbit() {
  state.isOrbitPlaying = !state.isOrbitPlaying;
  $('icon-orbit').textContent = state.isOrbitPlaying ? '⏸️' : '▶️';
  $('btn-play-orbit').classList.toggle('active', state.isOrbitPlaying);
  $('btn-play-orbit').setAttribute('aria-pressed', state.isOrbitPlaying ? 'true' : 'false');
  playFX('click');
}

async function toggleAudio() {
  await initTone();
  if (!toneReady) return;
  state.audioEnabled = !state.audioEnabled;
  $('icon-audio').textContent = state.audioEnabled ? '🔊' : '🔇';
  $('btn-toggle-audio').classList.toggle('active', state.audioEnabled);
  $('btn-toggle-audio').setAttribute('aria-pressed', state.audioEnabled ? 'true' : 'false');
  if (state.audioEnabled) { playFX('reset'); showToast('🎵 已開啟四季五聲音階節氣聲景'); }
}

function syncToday() {
  stopOrbit();
  const lam = renderToday();
  setSolarLongitude(lam, { silent: true });
  playFX('term');
  showToast(`📅 已同步今日：${state.currentTerm.name}（黃經 ${lam.toFixed(1)}°）`);
  completeQuest('q6');
}

$('btn-today').onclick = syncToday;
$('btn-reset-cam').onclick = () => focusCameraPreset('overview');
$('btn-play-orbit').onclick = toggleOrbit;
$('btn-toggle-audio').onclick = toggleAudio;
$('btn-speak').onclick = () => {
  const t = state.currentTerm;
  speakText(`現在為您導覽${t.name}，約在國曆${t.date}。${t.astro} 臺灣農諺說：${t.proverb}`);
};
$('btn-toggle-left').onclick = () => togglePanel('left');
$('btn-toggle-right').onclick = () => togglePanel('right');
document.querySelectorAll('.panel-close[data-close]').forEach(b => {
  b.onclick = () => togglePanel(b.dataset.close);
});
$('btn-help').onclick = () => openModal('help-modal');
$('help-close').onclick = () => closeModal('help-modal');
$('btn-prev-term').onclick = () => stepTerm(-1);
$('btn-next-term').onclick = () => stepTerm(1);
$('btn-reset-quests').onclick = () => {
  if (!confirm('確定要重設所有探究任務進度嗎？')) return;
  state.quests.forEach(q => { q.done = false; });
  state.visitedChars = [];
  saveProgress();
  renderQuests();
  showToast('↺ 任務進度已重設');
};

$('speed-slider').oninput = (e) => {
  state.orbitSpeed = Number(e.target.value);
  $('speed-label').textContent = `${state.orbitSpeed}×`;
};

document.querySelectorAll('.layer-toggle').forEach(btn => {
  btn.onclick = () => {
    const key = btn.dataset.layer;
    state.layers[key] = !state.layers[key];
    const on = state.layers[key];
    btn.querySelector('.toggle-switch').classList.toggle('on', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    if (key === 'clouds') cloudMesh.visible = on;
    if (key === 'lights') earthUniforms.uShowLights.value = on ? 1.0 : 0.0;
    if (key === 'atmo') atmoMesh.visible = on;
    if (key === 'snow') earthUniforms.uShowSnow.value = on ? 1.0 : 0.0;
    if (key === 'latrings') latRingsGroup.visible = on;
    if (key === 'labels') termLabels.forEach(l => { l.visible = on; });
    if (key === 'moon') { moonPivot.visible = on; stationPivot.visible = on; }
    playFX('click');
    if (key !== 'spin') completeQuest('q5');
  };
});

document.querySelectorAll('.cam-btn').forEach(b => { b.onclick = () => focusCameraPreset(b.dataset.cam); });
document.querySelectorAll('.char-jump-btn').forEach(b => {
  b.onclick = () => {
    const entry = charById[b.dataset.char];
    if (entry) openCharacterModal(entry.charData, entry.charGroup);
  };
});

$('lambda-slider').oninput = (e) => {
  stopOrbit();
  state.userChangedTerm = true;
  setSolarLongitude(Number(e.target.value));
};

document.querySelectorAll('.season-filter').forEach(btn => {
  btn.onclick = () => {
    state.activeSeasonFilter = btn.dataset.season;
    document.querySelectorAll('.season-filter').forEach(b => b.classList.toggle('active', b === btn));
    renderTermsStrip();
  };
});

document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.onclick = () => {
    const target = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach(b => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
    $(`tab-${target}`).classList.remove('hidden');
  };
});

$('modal-close').onclick = closeCharacterModal;
$('modal-ok').onclick = closeCharacterModal;
['char-modal', 'help-modal'].forEach(id => {
  $(id).addEventListener('click', (e) => {
    if (e.target.id !== id) return; // 點擊背景遮罩才關閉
    if (id === 'char-modal') closeCharacterModal(); else closeModal(id);
  });
});

// 鍵盤快捷鍵
window.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (e.key === 'Escape') {
    if (isOpen('char-modal')) closeCharacterModal();
    if (isOpen('help-modal')) closeModal('help-modal');
    return;
  }
  if (tag === 'input' || tag === 'textarea' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (isOpen('char-modal') || isOpen('help-modal')) return;
  switch (e.key) {
    case 'ArrowRight': stepTerm(1); e.preventDefault(); break;
    case 'ArrowLeft': stepTerm(-1); e.preventDefault(); break;
    case ' ': if (tag !== 'button' && tag !== 'summary') { toggleOrbit(); e.preventDefault(); } break;
    case 't': case 'T': syncToday(); break;
    case 'r': case 'R': focusCameraPreset('overview'); break;
    case 'l': case 'L': togglePanel('left'); break;
    case 'd': case 'D': togglePanel('right'); break;
    case 'm': case 'M': toggleAudio(); break;
    case '?': openModal('help-modal'); break;
  }
});

// =========================================================================
// 16. ANIMATION LOOP, RESIZE & RWD LAYOUT METRICS
// =========================================================================
const clock = new THREE.Clock();
let firstFrame = true;
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.1);
  const t = clock.getElapsedTime();

  if (state.layers.spin) earthSpinGroup.rotation.y += dt * 0.11;
  if (cloudMesh.visible) cloudMesh.rotation.y += dt * 0.025;

  if (state.isOrbitPlaying) setSolarLongitude(state.lambda + dt * 14 * state.orbitSpeed);

  moonPivot.rotation.y = t * 0.16;
  if (anim.stationPivot) anim.stationPivot.rotation.y = t * 0.12;
  if (anim.solarPanels) anim.solarPanels.rotation.x = Math.sin(t * 0.5) * 0.35;
  if (anim.obsDome) anim.obsDome.rotation.y = Math.sin(t * 0.4) * 0.8;
  if (anim.windmill) anim.windmill.rotation.z -= dt * 2.4;
  if (anim.waterwheel) anim.waterwheel.rotation.z -= dt * 1.8;
  if (anim.tractor) {
    const a = t * 0.7;
    anim.tractor.position.set(Math.cos(a) * 0.6, 0.02, Math.sin(a) * 0.6);
    anim.tractor.rotation.y = -a;
  }
  if (anim.radar) anim.radar.rotation.y += dt * 2.2;
  if (anim.anemometer) anim.anemometer.rotation.y += dt * 5.0;
  if (anim.balloon) anim.balloon.position.y = 1.25 + Math.sin(t * 2.2) * 0.12;
  if (anim.aurora) {
    anim.aurora.rotation.y += dt * 0.32;
    anim.aurora.scale.y = 1 + Math.sin(t * 2.4) * 0.12;
  }

  characters.forEach(c => {
    const ud = c.userData;
    if (ud.armR) ud.armR.rotation.z = -0.6 + Math.sin(t * 3.5 + ud.phase) * 0.35;
    if (ud.isFloating) c.position.y = ud.basePos.y + Math.sin(t * 2 + ud.phase) * 0.14;
  });

  if (anim.weatherParticles) {
    anim.weatherParticles.rotation.y += dt * 0.035;
    anim.weatherParticles.rotation.x = Math.sin(t * 0.2) * 0.04;
  }
  sunHalo.scale.setScalar(1 + Math.sin(t * 3) * 0.05);

  controls.update();
  renderer.render(scene, camera);

  if (firstFrame) {
    firstFrame = false;
    setTimeout(() => $('loader').classList.add('done'), 250);
  }
}

// 依 header / footer 實際高度，設定側邊面板的上下界（RWD 關鍵）
function updateLayoutMetrics() {
  const root = document.documentElement.style;
  root.setProperty('--header-h', `${Math.ceil($('app-header').getBoundingClientRect().height)}px`);
  root.setProperty('--footer-h', `${Math.ceil($('app-footer').getBoundingClientRect().height)}px`);
}
if ('ResizeObserver' in window) {
  const ro = new ResizeObserver(updateLayoutMetrics);
  ro.observe($('app-header'));
  ro.observe($('app-footer'));
}

let lastWasMobile = IS_MOBILE() || IS_SHORT();
let resizeTimer = null;
function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(getPixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  updateLayoutMetrics();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    const nowMobile = IS_MOBILE() || IS_SHORT();
    if (nowMobile !== lastWasMobile) {
      lastWasMobile = nowMobile;
      state.leftOpen = defaultLeftOpen();
      state.rightOpen = defaultRightOpen();
      syncPanelVisibility();
    }
    updateHUD(state.currentTerm, computeAstronomy(state.lambda), false);
  }, 150);
}
window.addEventListener('resize', onResize);
window.addEventListener('orientationchange', () => setTimeout(onResize, 300));

// =========================================================================
// 17. INIT
// =========================================================================
function init() {
  setLoaderText('正在建立 24 節氣黃道與互動場景…');
  syncPanelVisibility();
  updateLayoutMetrics();
  renderConcepts();
  renderQuests();
  startQuiz();
  // 預設顯示「今天」真實的太陽位置
  const lamToday = renderToday();
  state.currentTerm = getTermByLambda(lamToday);
  renderTermsStrip();
  setSolarLongitude(lamToday, { silent: true });
  animate();
  // 字型載入完成後重繪看板與標籤文字，避免停留在備援字型
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => {
      lastTermId = -1;
      setSolarLongitude(state.lambda, { silent: true });
    });
  }
  // 每 10 分鐘更新一次「今日天象」
  setInterval(renderToday, 600000);
}

init();
