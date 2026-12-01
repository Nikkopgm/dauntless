// Ambiance : ciel physique (diffusion atmosphérique), cycle jour/nuit, soleil/lune, étoiles,
// nuages, brouillard teinté selon la zone et carte d'environnement pour les reflets.
import * as THREE from '../lib/three.module.min.js';
import { Sky } from '../lib/objects/Sky.js';

const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// Palette selon la hauteur du soleil (degrés). Chaque ligne : [élévation, couleurs/valeurs…]
const KEYS = [
  //  elev  soleil     int  ciel(hémi) sol(hémi) hémiInt brouillard  expo
  [-25, 0x8aa0ff, 0.55, 0x4a5a9a, 0x1a1a2a, 0.55, 0x141a33, 0.85],
  [-8, 0x8090e0, 0.45, 0x5a5a9a, 0x2a2030, 0.6, 0x2a2a4a, 0.85],
  [-1, 0xff6a3a, 0.9, 0x9a7aa8, 0x4a3038, 0.75, 0x9a6a78, 0.95],
  [5, 0xff8a40, 2.4, 0xc0a0c8, 0x6a4a40, 1.0, 0xeaa98a, 1.0],
  [14, 0xffc890, 2.9, 0xb8c8ff, 0x6a5a48, 1.1, 0xe8c8b0, 1.0],
  [30, 0xfff0dc, 3.2, 0xb0d0ff, 0x6a6050, 1.15, 0xc8daf0, 0.95],
  [75, 0xffffff, 3.4, 0xa8d0ff, 0x6a6458, 1.2, 0xbcd6f2, 0.92],
];
const ZONE_FOG = {
  village: { col: null, near: 70, far: 300 },
  plains: { col: null, near: 70, far: 300 },
  forest: { col: 0xb4c4e4, near: 55, far: 240, mix: 0.3 },
  marsh: { col: 0x8aa890, near: 22, far: 150, mix: 0.55 },
  volcanic: { col: 0xc0705a, near: 40, far: 210, mix: 0.4 },
};

function sampleKeys(elev) {
  let i = 0;
  while (i < KEYS.length - 2 && elev > KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = clamp01((elev - a[0]) / (b[0] - a[0]));
  const c = (k) => new THREE.Color(a[k]).lerp(new THREE.Color(b[k]), t);
  return { sun: c(1), sunI: lerp(a[2], b[2], t), sky: c(3), ground: c(4), hemiI: lerp(a[5], b[5], t), fog: c(6), expo: lerp(a[7], b[7], t) };
}

function cloudTexture() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const ctx = cv.getContext('2d');
  for (let i = 0; i < 22; i++) {
    const x = 40 + Math.random() * 176, y = 60 + Math.random() * 30 - (Math.abs(x - 128) < 60 ? 22 : 0), r = 18 + Math.random() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.6, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Base plus sombre : donne du volume
  const shade = ctx.createLinearGradient(0, 40, 0, 128);
  shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(60,70,110,0.35)');
  ctx.globalCompositeOperation = 'source-atop'; ctx.fillStyle = shade; ctx.fillRect(0, 0, 256, 128);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createEnvironment({ renderer, scene, quality, startTime = 0.3, dayLength = 840 }) {
  const env = { time: startTime, dayLength, paused: false, night: 0, elev: 0 };

  // --- Ciel
  const sky = new Sky();
  sky.scale.setScalar(1500);
  const su = sky.material.uniforms;
  su.turbidity.value = 4.5; su.rayleigh.value = 1.6; su.mieCoefficient.value = 0.004; su.mieDirectionalG.value = 0.86;
  sky.material.depthWrite = false;
  sky.renderOrder = -2;
  scene.add(sky);

  // --- Étoiles
  const stars = (() => {
    const N = 1600, p = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random(), v = Math.random() * 0.95, th = u * Math.PI * 2, ph = Math.acos(1 - v);
      p[i * 3] = Math.sin(ph) * Math.cos(th) * 700; p[i * 3 + 1] = Math.cos(ph) * 700; p[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 700;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    const s = new THREE.Points(g, m); s.renderOrder = -1; s.frustumCulled = false;
    scene.add(s);
    return s;
  })();

  // --- Lune
  const moon = new THREE.Mesh(new THREE.CircleGeometry(16, 32), new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false, transparent: true, depthWrite: false }));
  moon.renderOrder = -1; scene.add(moon);

  // --- Nuages (panneaux qui font face à la caméra, éclairés par la couleur du soleil)
  const clouds = new THREE.Group();
  {
    const tex = cloudTexture();
    const n = quality === 'low' ? 14 : 30;
    for (let i = 0; i < n; i++) {
      const m = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, opacity: 0.85 });
      const s = new THREE.Sprite(m);
      const a = Math.random() * Math.PI * 2, r = 200 + Math.random() * 420;
      s.position.set(Math.cos(a) * r, 120 + Math.random() * 90, Math.sin(a) * r);
      const w = 120 + Math.random() * 160; s.scale.set(w, w * 0.45, 1);
      s.userData.speed = 1.5 + Math.random() * 2;
      clouds.add(s);
    }
    scene.add(clouds);
  }

  // --- Lumières
  const hemi = new THREE.HemisphereLight(0xc8c0ff, 0x6a4a50, 1.2);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffd6b0, 2.6);
  sun.castShadow = true;
  const sm = quality === 'low' ? 1024 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  const ext = quality === 'low' ? 38 : 50;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 260 });
  sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  scene.fog = new THREE.Fog(0xeab9bd, 70, 300);

  // --- Carte d'environnement (reflets) recalculée quand le soleil a bougé
  const pm = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envSky = new Sky(); envSky.scale.setScalar(100); envScene.add(envSky);
  const envGround = new THREE.Mesh(new THREE.CircleGeometry(60, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a4636 }));
  envGround.position.y = -4; envScene.add(envGround);
  let envRT = null, envTimer = 0, lastEnvElev = 999;
  function refreshEnv(sunDir, ground) {
    const u = envSky.material.uniforms;
    for (const k of ['turbidity', 'rayleigh', 'mieCoefficient', 'mieDirectionalG']) u[k].value = su[k].value;
    u.sunPosition.value.copy(sunDir);
    envGround.material.color.copy(ground).multiplyScalar(0.6);
    const rt = pm.fromScene(envScene, 0, 0.1, 200);
    if (envRT) envRT.dispose();
    envRT = rt;
    scene.environment = rt.texture;
  }

  const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), fogCol = new THREE.Color(), tmp = new THREE.Color();
  env.sunDir = sunDir;
  env.sunColor = new THREE.Color();
  env.light = sun; env.hemi = hemi; env.sky = sky;

  env.update = (dt, camera, focus, zoneW) => {
    if (!env.paused) env.time = (env.time + dt / env.dayLength) % 1;
    // Soleil : lever à 0,25, coucher à 0,75. Il ne monte pas trop haut pour garder de longues ombres.
    const ang = (env.time - 0.25) * Math.PI * 2;
    const elev = Math.sin(ang) * 62, az = ang * 0.9 + 0.6;
    env.elev = elev;
    const er = THREE.MathUtils.degToRad(elev);
    sunDir.set(Math.cos(az) * Math.cos(er), Math.sin(er), Math.sin(az) * Math.cos(er)).normalize();
    moonDir.copy(sunDir).negate(); moonDir.y = Math.max(moonDir.y, 0.25); moonDir.normalize();
    su.sunPosition.value.copy(sunDir);

    const k = sampleKeys(elev);
    const night = clamp01((-elev - 2) / 10);
    env.night = night;
    // Lumière principale : soleil le jour, lune la nuit
    const dir = night > 0.5 ? moonDir : sunDir;
    sun.color.copy(k.sun); sun.intensity = k.sunI * (elev > -2 || night > 0.5 ? 1 : 0.3);
    sun.position.copy(focus).addScaledVector(dir, 120);
    sun.target.position.copy(focus);
    hemi.color.copy(k.sky); hemi.groundColor.copy(k.ground); hemi.intensity = k.hemiI;
    renderer.toneMappingExposure = k.expo;
    env.sunColor.copy(k.sun);

    // Brouillard : couleur de l'horizon, teintée et rapprochée selon la zone
    fogCol.copy(k.fog);
    let near = 0, far = 0, tot = 0;
    for (const z in zoneW) {
      const w = zoneW[z]; if (w <= 0) continue;
      const f = ZONE_FOG[z] || ZONE_FOG.plains;
      near += f.near * w; far += f.far * w; tot += w;
      if (f.col) fogCol.lerp(tmp.setHex(f.col).multiplyScalar(lerp(1, 0.35, night)), Math.min(1, f.mix * w * 1.4));
    }
    scene.fog.color.lerp(fogCol, Math.min(1, dt * 2));
    scene.fog.near = lerp(scene.fog.near, near / tot, Math.min(1, dt));
    scene.fog.far = lerp(scene.fog.far, far / tot, Math.min(1, dt));

    // Ciel, étoiles, lune, nuages suivent la caméra
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    stars.rotation.y = env.time * Math.PI * 2;
    stars.material.opacity = night * 0.95;
    moon.position.copy(camera.position).addScaledVector(moonDir, 600);
    moon.lookAt(camera.position);
    moon.material.opacity = 0.15 + night * 0.85;
    clouds.position.set(camera.position.x * 0.9, 0, camera.position.z * 0.9);
    const cc = tmp.copy(k.sun).lerp(new THREE.Color(0xffffff), clamp01(elev / 40) * 0.6).multiplyScalar(lerp(1, 0.25, night));
    for (const c of clouds.children) {
      c.material.color.copy(cc);
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 620) c.position.x = -620;
    }

    // Reflets : on ne recalcule que si le soleil a assez bougé
    envTimer -= dt;
    if (envTimer <= 0 && Math.abs(elev - lastEnvElev) > (quality === 'low' ? 12 : 4)) {
      envTimer = 1.5; lastEnvElev = elev;
      refreshEnv(night > 0.5 ? moonDir : sunDir, k.ground);
    }
  };
  return env;
}
