// The Valley of Tinkatoo at night: His workshops in the snow.
// A 3D scene behind the homepage hero. The poster image underneath is what
// shows until this is ready, and what stays if WebGL isn't available.
import * as THREE from './vendor/three.module.min.js';

const holder = document.getElementById('tinkatoo');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function seeded(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = seeded(1225);

function start() {
  // While comparing heroes, ?hero=art shows the illustration instead
  if (document.documentElement.dataset.hero === 'art') return;
  const probe = document.createElement('canvas');
  if (!holder || !(probe.getContext('webgl2') || probe.getContext('webgl'))) return;

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  holder.appendChild(renderer.domElement);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const fogColor = new THREE.Color(0x0e1a33);
  scene.fog = new THREE.FogExp2(fogColor, 0.0095);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 400);

  function tex(canvas, srgb) {
    const t = new THREE.CanvasTexture(canvas);
    if (srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    return t;
  }
  function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  function softDot(size, inner, outer) {
    const c = canvas(size, size);
    const g = c.getContext('2d').createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    const ctx = c.getContext('2d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return tex(c);
  }

  // --------------------------------------------------
  // SKY
  // --------------------------------------------------
  const skyCanvas = canvas(16, 512);
  const sctx = skyCanvas.getContext('2d');
  const sky = sctx.createLinearGradient(0, 0, 0, 512);
  sky.addColorStop(0, '#03060f');
  sky.addColorStop(0.55, '#0b1630');
  sky.addColorStop(0.8, '#1d2a4d');
  sky.addColorStop(1, '#2d3456');
  sctx.fillStyle = sky;
  sctx.fillRect(0, 0, 16, 512);
  scene.background = tex(skyCanvas);

  // Stars across the upper sky
  const starPos = [];
  for (let i = 0; i < 1400; i++) {
    const a = rand() * Math.PI * 2;
    const e = 0.08 + rand() * 1.3;
    starPos.push(Math.cos(a) * Math.cos(e) * 300, Math.sin(e) * 300, Math.sin(a) * Math.cos(e) * 300 - 60);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ color: 0xdfe6ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false })
  );
  scene.add(stars);

  // A faint aurora over the mountains
  const auroraCanvas = canvas(256, 128);
  const actx = auroraCanvas.getContext('2d');
  const ag = actx.createLinearGradient(0, 0, 0, 128);
  ag.addColorStop(0, 'rgba(80, 255, 190, 0)');
  ag.addColorStop(0.6, 'rgba(80, 255, 190, 0.35)');
  ag.addColorStop(1, 'rgba(80, 255, 190, 0)');
  actx.fillStyle = ag;
  actx.fillRect(0, 0, 256, 128);
  const aurora = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 40, 60, 1),
    new THREE.MeshBasicMaterial({ map: tex(auroraCanvas), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide })
  );
  aurora.position.set(10, 75, -200);
  aurora.rotation.x = 0.25;
  scene.add(aurora);
  const auroraBase = aurora.geometry.attributes.position.array.slice();

  // --------------------------------------------------
  // LIGHT
  // --------------------------------------------------
  // Bright moonlight on snow: enough to see red brick and white roofs
  scene.add(new THREE.HemisphereLight(0x7d93d6, 0x2a1d14, 1.25));
  const moon = new THREE.DirectionalLight(0xc3d0ff, 1.5);
  moon.position.set(-40, 60, -30);
  scene.add(moon);

  // --------------------------------------------------
  // GROUND AND MOUNTAINS
  // --------------------------------------------------
  const snowCanvas = canvas(256, 256);
  const nctx = snowCanvas.getContext('2d');
  nctx.fillStyle = '#d9e2f2';
  nctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    nctx.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.5)' : 'rgba(150,165,200,0.18)';
    nctx.fillRect(rand() * 256, rand() * 256, 1 + rand() * 2, 1 + rand() * 2);
  }
  const snowTex = tex(snowCanvas);
  snowTex.wrapS = snowTex.wrapT = THREE.RepeatWrapping;
  snowTex.repeat.set(40, 40);
  const snowMat = new THREE.MeshStandardMaterial({ map: snowTex, color: 0xdfe8ff, roughness: 0.95 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), snowMat);
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x5a6a92, roughness: 1, flatShading: true });
  const peakMat = new THREE.MeshStandardMaterial({ color: 0xe8eeff, roughness: 1, flatShading: true });
  [[-120, -230, 70, 80], [-50, -260, 90, 110], [30, -240, 70, 75], [100, -265, 95, 120], [180, -230, 80, 85], [-190, -215, 70, 70]].forEach(function (m) {
    const g = new THREE.ConeGeometry(m[2], m[3], 7, 1);
    const mountain = new THREE.Mesh(g, mountainMat);
    mountain.position.set(m[0], m[3] / 2 - 2, m[1]);
    mountain.rotation.y = rand() * 3;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(m[2] * 0.36, m[3] * 0.36, 7, 1), peakMat);
    cap.position.y = m[3] * 0.32;
    mountain.add(cap);
    scene.add(mountain);
  });

  // --------------------------------------------------
  // BRICK WORKSHOPS
  // --------------------------------------------------
  // Each facade is painted once: brick, then arched windows, most of them
  // lit. A second canvas holds only the lit glass, for the glow.
  const PX = 28; // canvas pixels per metre
  function facade(wMeters, hMeters, opts) {
    const w = Math.min(1024, Math.round(wMeters * PX));
    const h = Math.min(1024, Math.round(hMeters * PX));
    const c = canvas(w, h);
    const glow = canvas(w, h);
    const ctx = c.getContext('2d');
    const gctx = glow.getContext('2d');
    gctx.fillStyle = '#000';
    gctx.fillRect(0, 0, w, h);
    ctx.fillStyle = opts.mortar || '#3b1d16';
    ctx.fillRect(0, 0, w, h);
    const bh = PX * 0.22;
    const bw = PX * 0.5;
    for (let row = 0, y = 0; y < h; row++, y += bh) {
      for (let x = row % 2 ? -bw / 2 : 0; x < w; x += bw) {
        const shade = 0.82 + rand() * 0.3;
        const base = opts.brick || [158, 60, 40];
        ctx.fillStyle = 'rgb(' + Math.round(base[0] * shade) + ',' + Math.round(base[1] * shade) + ',' + Math.round(base[2] * shade) + ')';
        ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
      }
    }
    // Stone band at each floor
    for (let floor = 1; floor * 3.2 < hMeters - 1; floor++) {
      ctx.fillStyle = '#b9a894';
      ctx.fillRect(0, h - floor * 3.2 * PX, w, PX * 0.22);
    }
    if (opts.windows !== false) {
      const cols = Math.max(1, Math.floor(wMeters / 2.4));
      const gap = w / cols;
      const ww = Math.min(gap * 0.5, PX * 1.25);
      const wh = ww * 1.65;
      for (let floor = 0; floor * 3.2 + 1 < hMeters - 1.2; floor++) {
        const yBottom = h - (floor * 3.2 + 0.7) * PX;
        for (let col = 0; col < cols; col++) {
          const cx = gap * (col + 0.5);
          const lit = rand() < (opts.lit || 0.72);
          const path = new Path2D();
          path.moveTo(cx - ww / 2, yBottom);
          path.lineTo(cx - ww / 2, yBottom - wh + ww / 2);
          path.arc(cx, yBottom - wh + ww / 2, ww / 2, Math.PI, 0);
          path.lineTo(cx + ww / 2, yBottom);
          path.closePath();
          // Stone arch and sill
          ctx.strokeStyle = '#cdbca4';
          ctx.lineWidth = PX * 0.16;
          ctx.stroke(path);
          if (lit) {
            const g = ctx.createLinearGradient(0, yBottom - wh, 0, yBottom);
            g.addColorStop(0, '#ffd98a');
            g.addColorStop(1, '#ff9d45');
            ctx.fillStyle = g;
            gctx.fillStyle = g;
            gctx.fill(path);
          } else {
            ctx.fillStyle = '#1a2133';
          }
          ctx.fill(path);
          // Window bars
          ctx.strokeStyle = 'rgba(40, 30, 20, 0.85)';
          ctx.lineWidth = Math.max(1, PX * 0.06);
          ctx.beginPath();
          ctx.moveTo(cx, yBottom);
          ctx.lineTo(cx, yBottom - wh);
          for (let k = 1; k < 3; k++) {
            ctx.moveTo(cx - ww / 2, yBottom - (wh * k) / 3);
            ctx.lineTo(cx + ww / 2, yBottom - (wh * k) / 3);
          }
          ctx.stroke();
          if (lit) {
            gctx.strokeStyle = '#000';
            gctx.lineWidth = ctx.lineWidth;
            gctx.stroke();
          }
        }
      }
    }
    if (opts.door) {
      const dw = PX * 1.6;
      const dh = PX * 2.6;
      ctx.fillStyle = '#1f3a2c';
      ctx.fillRect(w / 2 - dw / 2, h - dh, dw, dh);
      ctx.fillStyle = '#ffb860';
      ctx.fillRect(w / 2 - dw / 2 + PX * 0.2, h - dh + PX * 0.2, dw - PX * 0.4, PX * 0.5);
      gctx.fillStyle = '#ffb860';
      gctx.fillRect(w / 2 - dw / 2 + PX * 0.2, h - dh + PX * 0.2, dw - PX * 0.4, PX * 0.5);
    }
    return { map: tex(c), glow: tex(glow) };
  }

  function facadeMaterial(f) {
    return new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.glow, emissive: 0xffffff, emissiveIntensity: 1.25, roughness: 0.9 });
  }

  // Snow on the roofs catches a little of the moon and the town's glow
  const snowRoof = new THREE.MeshStandardMaterial({ color: 0xf1f5ff, emissive: 0x3a4466, emissiveIntensity: 0.6, roughness: 0.9 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: 0x1d1a1a, roughness: 0.8 });
  const brickPlain = facade(4, 4, { windows: false });
  const brickMat = new THREE.MeshStandardMaterial({ map: brickPlain.map, roughness: 0.9 });

  // Steam rising from chimneys
  const steamTex = softDot(64, 'rgba(235, 240, 255, 0.9)', 'rgba(235, 240, 255, 0)');
  const puffs = [];
  function chimney(parent, x, y, z, h, r) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r, h, 12), brickMat);
    stack.position.set(x, y + h / 2, z);
    parent.add(stack);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.05, r * 1.05, 0.35, 12), darkTrim);
    rim.position.set(x, y + h, z);
    parent.add(rim);
    for (let i = 0; i < 10; i++) {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false, color: 0xc9d3ee }));
      parent.add(puff);
      puffs.push({ sprite: puff, base: new THREE.Vector3(x, y + h + 0.3, z), age: i / 10, r: r });
    }
  }

  function workshop(o) {
    const g = new THREE.Group();
    const front = facadeMaterial(facade(o.w, o.h, { door: o.door, lit: o.lit }));
    const side = facadeMaterial(facade(o.d, o.h, { lit: o.lit }));
    const body = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.h, o.d), [side, side, darkTrim, darkTrim, front, front]);
    body.position.y = o.h / 2;
    g.add(body);
    if (o.roof === 'saw') {
      // Saw-tooth factory roof with lit north-light glazing
      const teeth = Math.max(2, Math.round(o.w / 3));
      const tw = o.w / teeth;
      const glass = new THREE.MeshStandardMaterial({ color: 0x241a12, emissive: 0xffb45e, emissiveIntensity: 0.9 });
      for (let i = 0; i < teeth; i++) {
        const shape = new THREE.Shape();
        shape.moveTo(0, 0);
        shape.lineTo(tw, 0);
        shape.lineTo(tw, 1.6);
        shape.closePath();
        const tooth = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: o.d, bevelEnabled: false }), [snowRoof, glass]);
        tooth.position.set(-o.w / 2 + i * tw, o.h, -o.d / 2);
        g.add(tooth);
      }
    } else {
      // Pitched roof under snow
      const rise = o.w * 0.32;
      const shape = new THREE.Shape();
      shape.moveTo(-o.w / 2 - 0.3, 0);
      shape.lineTo(o.w / 2 + 0.3, 0);
      shape.lineTo(0, rise);
      shape.closePath();
      const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: o.d + 0.6, bevelEnabled: false }), snowRoof);
      roof.position.set(0, o.h, -o.d / 2 - 0.3);
      g.add(roof);
      const eave = new THREE.Mesh(new THREE.BoxGeometry(o.w + 0.7, 0.25, o.d + 0.7), darkTrim);
      eave.position.y = o.h + 0.05;
      g.add(eave);
    }
    if (o.chimney) chimney(g, o.w * 0.25, o.h, 0, 2.5 + rand() * 2, 0.45);
    g.position.set(o.x, 0, o.z);
    g.rotation.y = o.rot || 0;
    scene.add(g);
    return g;
  }

  // The Tinkatoo Works: the great workshop at the head of the square
  const works = workshop({ w: 22, d: 12, h: 10, x: 6, z: -26, roof: 'saw', door: true, lit: 0.85 });
  chimney(works, -6, 10, -2, 12, 1.0);
  chimney(works, -2, 10, -3, 14, 1.1);

  // Painted enamel sign over the door
  const signCanvas = canvas(1024, 160);
  const gctx = signCanvas.getContext('2d');
  gctx.fillStyle = '#1e3b2e';
  gctx.fillRect(0, 0, 1024, 160);
  gctx.strokeStyle = '#d8b062';
  gctx.lineWidth = 8;
  gctx.strokeRect(10, 10, 1004, 140);
  gctx.fillStyle = '#e9c46a';
  gctx.textAlign = 'center';
  gctx.textBaseline = 'middle';
  gctx.font = '700 84px "Serif Display", Georgia, serif';
  gctx.fillText('THE TINKATOO WORKS', 512, 84);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 1.9),
    new THREE.MeshStandardMaterial({ map: tex(signCanvas), emissiveMap: tex(signCanvas), emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.5 })
  );
  sign.position.set(0, 7.6, 6.02);
  works.add(sign);

  // Clock tower beside the Works, keeping real time
  const tower = new THREE.Group();
  const towerFacade = facadeMaterial(facade(4, 18, { lit: 0.6 }));
  const towerBody = new THREE.Mesh(new THREE.BoxGeometry(4, 18, 4), towerFacade);
  towerBody.position.y = 9;
  tower.add(towerBody);
  const belfry = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.6, 4.6), brickMat);
  belfry.position.y = 19.8;
  tower.add(belfry);
  const copper = new THREE.MeshStandardMaterial({ color: 0x4f8f7a, roughness: 0.6, metalness: 0.3 });
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.5, 6, 4), copper);
  spire.position.y = 24.6;
  spire.rotation.y = Math.PI / 4;
  tower.add(spire);
  const spireSnow = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.4, 4), snowRoof);
  spireSnow.position.y = 26.4;
  spireSnow.rotation.y = Math.PI / 4;
  tower.add(spireSnow);

  const faceCanvas = canvas(256, 256);
  const fctx = faceCanvas.getContext('2d');
  fctx.fillStyle = '#f6e7c1';
  fctx.beginPath();
  fctx.arc(128, 128, 120, 0, Math.PI * 2);
  fctx.fill();
  fctx.strokeStyle = '#2a1d12';
  fctx.lineWidth = 8;
  fctx.stroke();
  fctx.fillStyle = '#2a1d12';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    fctx.save();
    fctx.translate(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
    fctx.rotate(a);
    fctx.fillRect(-4, -12, 8, 24);
    fctx.restore();
  }
  const faceTex = tex(faceCanvas);
  const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, emissiveMap: faceTex, emissive: 0xffe3a8, emissiveIntensity: 0.85, transparent: true });
  const handMat = new THREE.MeshBasicMaterial({ color: 0x1a120b });
  const hands = [];
  [0, Math.PI / 2, Math.PI, -Math.PI / 2].forEach(function (a) {
    const face = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.5, 40), faceMat);
    face.add(disc);
    const hour = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.05), handMat);
    hour.geometry.translate(0, 0.38, 0.03);
    const minute = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2, 0.05), handMat);
    minute.geometry.translate(0, 0.56, 0.05);
    face.add(hour, minute);
    hands.push({ hour: hour, minute: minute });
    face.position.set(Math.sin(a) * 2.32, 19.8, Math.cos(a) * 2.32);
    face.rotation.y = a;
    tower.add(face);
  });
  tower.position.set(-9, 0, -24);
  scene.add(tower);

  // Workshops lining the square, receding into the valley
  [
    { w: 9, d: 8, h: 8, x: -22, z: -8, rot: 0.5, chimney: true },
    { w: 8, d: 7, h: 6.5, x: -26, z: 6, rot: 0.9, chimney: true },
    { w: 10, d: 8, h: 7, x: 24, z: -6, rot: -0.5, chimney: true, roof: 'saw' },
    { w: 8, d: 7, h: 9, x: 27, z: 8, rot: -0.9, chimney: true },
    { w: 7, d: 6, h: 6, x: -18, z: -30, rot: 0.2, chimney: true },
    { w: 9, d: 7, h: 7.5, x: 26, z: -30, rot: -0.25, chimney: true },
    { w: 7, d: 7, h: 6, x: -34, z: -20, rot: 0.6 },
    { w: 8, d: 7, h: 6, x: 38, z: -18, rot: -0.6, chimney: true },
    { w: 6, d: 6, h: 5, x: -40, z: -44, rot: 0.3, chimney: true },
    { w: 7, d: 6, h: 5.5, x: 44, z: -46, rot: -0.3 },
    { w: 6, d: 6, h: 5, x: -12, z: -52, rot: 0.1, chimney: true },
    { w: 6, d: 6, h: 6, x: 22, z: -56, rot: -0.1, chimney: true },
  ].forEach(workshop);

  // --------------------------------------------------
  // GAS LAMPS AROUND THE SQUARE
  // --------------------------------------------------
  const iron = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.6, metalness: 0.4 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffd38a });
  const haloTex = softDot(128, 'rgba(255, 190, 110, 0.75)', 'rgba(255, 150, 60, 0)');
  const lampSpots = [[-11, 4], [12, 4], [-13, -12], [15, -12], [-14, 16], [16, 16]];
  lampSpots.forEach(function (p, i) {
    const lamp = new THREE.Group();
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 4.2, 8), iron);
    post.position.y = 2.1;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.25, 0.7, 6), flameMat);
    head.position.y = 4.4;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.45, 6), iron);
    cap.position.y = 4.95;
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = 4.4;
    halo.scale.setScalar(3.6);
    lamp.add(post, head, cap, halo);
    // A real light on every other lamp keeps the scene light enough to run on phones
    if (i % 2 === 0) {
      const light = new THREE.PointLight(0xffb867, 14, 22, 2);
      light.position.y = 4.4;
      lamp.add(light);
    }
    lamp.position.set(p[0], 0, p[1]);
    scene.add(lamp);
  });

  // --------------------------------------------------
  // THE GREAT TREE IN THE SQUARE
  // --------------------------------------------------
  const tree = new THREE.Group();
  const needles = new THREE.MeshStandardMaterial({ color: 0x1f5a33, roughness: 0.85, flatShading: true });
  const dusting = new THREE.MeshStandardMaterial({ color: 0xe9efff, roughness: 0.9, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x3b2516 }));
  trunk.position.y = 1.2;
  tree.add(trunk);
  const tiers = [[5.2, 5, 2], [4.3, 4.4, 5], [3.4, 3.8, 7.6], [2.5, 3.2, 10], [1.5, 2.6, 12.2]];
  tiers.forEach(function (t) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(t[0], t[1], 10), needles);
    cone.position.y = t[2] + t[1] / 2;
    tree.add(cone);
    // A little snow caught on each tier's tips
    const snow = new THREE.Mesh(new THREE.ConeGeometry(t[0] * 0.55, t[1] * 0.35, 10), dusting);
    snow.position.y = t[2] + t[1] * 0.82;
    tree.add(snow);
  });
  // Strings of coloured bulbs spiralling round the tree
  const BULBS = 170;
  const bulbColors = [0xff3b30, 0xffc845, 0x37d67a, 0x4aa8ff, 0xff8a3d];
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial(), BULBS);
  const bulbBase = [];
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < BULBS; i++) {
    const t = i / BULBS;
    const y = 2.4 + t * 11.6;
    const radius = 5.0 * (1 - (y - 2) / 13) + 0.25;
    const a = t * Math.PI * 2 * 7;
    m4.makeTranslation(Math.cos(a) * radius, y, Math.sin(a) * radius);
    bulbs.setMatrixAt(i, m4);
    const c = new THREE.Color(bulbColors[i % bulbColors.length]);
    bulbBase.push(c);
    bulbs.setColorAt(i, c);
  }
  tree.add(bulbs);
  // A gold star on top
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.45 : 1.05;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i) starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const star = new THREE.Mesh(
    new THREE.ExtrudeGeometry(starShape, { depth: 0.25, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: 0xffd26a, emissive: 0xffc04a, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.3 })
  );
  star.position.y = 15.4;
  tree.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  starGlow.position.y = 15.5;
  starGlow.scale.setScalar(5);
  tree.add(starGlow);
  const treeLight = new THREE.PointLight(0xffc27a, 18, 26, 2);
  treeLight.position.y = 7;
  tree.add(treeLight);
  tree.position.set(17, 0, -6);
  scene.add(tree);
  const twinkle = new THREE.Color();

  // --------------------------------------------------
  // FALLING SNOW
  // --------------------------------------------------
  const FLAKES = reduceMotion ? 0 : 2200;
  const flakePos = new Float32Array(FLAKES * 3);
  const flakeSpeed = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) {
    flakePos[i * 3] = (rand() - 0.5) * 90;
    flakePos[i * 3 + 1] = rand() * 40;
    flakePos[i * 3 + 2] = -50 + rand() * 75;
    flakeSpeed[i] = 1.2 + rand() * 1.6;
  }
  const flakeGeo = new THREE.BufferGeometry();
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  const flakes = new THREE.Points(
    flakeGeo,
    new THREE.PointsMaterial({ map: softDot(32, 'rgba(255,255,255,1)', 'rgba(255,255,255,0)'), size: 0.35, transparent: true, depthWrite: false, opacity: 0.9 })
  );
  scene.add(flakes);

  // --------------------------------------------------
  // CAMERA AND LOOP
  // --------------------------------------------------
  const pointer = { x: 0, y: 0 };
  window.addEventListener('pointermove', function (e) {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  });
  const look = new THREE.Vector3();
  const eased = { x: 0, y: 0 };

  function resize() {
    const w = holder.clientWidth;
    const h = holder.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // Tall screens step back so the square still fits
    camera.fov = w / h < 0.8 ? 52 : 38;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  let visible = true;
  new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
  }).observe(holder);

  let last = performance.now();
  let shown = false;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!visible || document.hidden) {
      last = now;
      return;
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;

    // The camera stands at the foot of the square, swaying a little toward the reader's pointer
    eased.x += (pointer.x - eased.x) * 0.03;
    eased.y += (pointer.y - eased.y) * 0.03;
    const sway = reduceMotion ? 0 : Math.sin(t * 0.12) * 0.8;
    camera.position.set(4 + eased.x * 2.5 + sway, 12 - eased.y * 1.2, 50);
    look.set(3 + eased.x * 1.2, 7, -22);
    camera.lookAt(look);

    // Snow
    if (FLAKES) {
      const p = flakeGeo.attributes.position.array;
      for (let i = 0; i < FLAKES; i++) {
        p[i * 3 + 1] -= flakeSpeed[i] * dt;
        p[i * 3] += Math.sin(t * 0.6 + i) * 0.3 * dt;
        if (p[i * 3 + 1] < 0) p[i * 3 + 1] += 40;
      }
      flakeGeo.attributes.position.needsUpdate = true;
    }

    // Steam
    puffs.forEach(function (puff) {
      puff.age += dt * (reduceMotion ? 0 : 0.12);
      if (puff.age > 1) puff.age -= 1;
      const a = puff.age;
      puff.sprite.position.set(puff.base.x + a * 3.5 + Math.sin(a * 6 + puff.r) * 0.4, puff.base.y + a * 7, puff.base.z - a * 1.5);
      puff.sprite.scale.setScalar(puff.r * 2 + a * 6);
      puff.sprite.material.opacity = 0.45 * Math.sin(Math.PI * a);
    });

    // Aurora ripples slowly
    if (!reduceMotion) {
      const pos = aurora.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = auroraBase[i * 3];
        pos.setY(i, auroraBase[i * 3 + 1] + Math.sin(x * 0.04 + t * 0.25) * 4);
        pos.setZ(i, Math.sin(x * 0.03 + t * 0.18) * 8);
      }
      pos.needsUpdate = true;
      aurora.material.opacity = 0.6 + Math.sin(t * 0.3) * 0.25;
    }

    // The tree's bulbs twinkle, each in its own time
    if (!reduceMotion) {
      for (let i = 0; i < BULBS; i++) {
        const k = 0.55 + 0.45 * Math.sin(t * (1.3 + (i % 7) * 0.31) + i * 1.7);
        twinkle.copy(bulbBase[i]).multiplyScalar(0.4 + k * 0.9);
        bulbs.setColorAt(i, twinkle);
      }
      bulbs.instanceColor.needsUpdate = true;
      star.rotation.y = Math.sin(t * 0.4) * 0.35;
    }

    // The clock keeps local time
    const d = new Date();
    const minutes = d.getMinutes() + d.getSeconds() / 60;
    const hours = (d.getHours() % 12) + minutes / 60;
    hands.forEach(function (h) {
      h.minute.rotation.z = -(minutes / 60) * Math.PI * 2;
      h.hour.rotation.z = -(hours / 12) * Math.PI * 2;
    });

    renderer.render(scene, camera);
    if (!shown) {
      shown = true;
      holder.classList.add('ready');
    }
  }

  requestAnimationFrame(frame);
}

// Wait for the sign's lettering before painting it
document.fonts
  .load('700 84px "Serif Display"')
  .catch(function () {})
  .then(function () {
    try {
      start();
    } catch (err) {
      console.error(err);
    }
  });
