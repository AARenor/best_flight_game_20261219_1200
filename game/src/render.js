// Stormscape, aircraft and luminous flight instruments, drawn from live state.
import { FLIGHT, FONT, MONO, RAIDER, RUNWAY, VIEW } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const W = VIEW.width, H = VIEW.height, TAU = Math.PI * 2;
const C = {
  white: '#eaf7f4', pale: '#b3d3d5', muted: '#70999f', cyan: '#6be6e7',
  cyanDim: '#338b95', amber: '#ffc16c', red: '#ff795f', dark: '#07151f',
  panel: 'rgba(5, 20, 29, 0.88)', edge: 'rgba(112, 199, 205, 0.39)',
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const headingDegrees = (angle) => ((angle * 180 / Math.PI) % 360 + 360) % 360;
const hash = (n) => { const v = Math.sin(n * 127.1 + 31.7) * 43758.5453; return v - Math.floor(v); };

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.round((canvas.clientWidth || W) * dpr);
    const height = Math.round((canvas.clientHeight || H) * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    view.scale = Math.min(width / W, height / H);
    view.x = (width - W * view.scale) / 2;
    view.y = (height - H * view.scale) / 2;
  }
  function path(points, fill, stroke, width = 1) {
    if (!points.length || points.some((point) => !point)) return;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function poly(points, fill, stroke, width = 1) {
    if (points.some((point) => !point)) return;
    path(points.map((point) => [point.x, point.y]), fill, stroke, width);
  }
  function line(x1, y1, x2, y2, color, width = 1) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
  }
  function text(value, x, y, size, color = C.white, align = 'left', weight = '600', font = FONT) {
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
    ctx.fillText(String(value), x, y);
  }
  function panel(x, y, w, h, fill = C.panel) {
    path([[x, y + 9], [x + 9, y], [x + w - 13, y], [x + w, y + 13],
      [x + w, y + h - 9], [x + w - 9, y + h], [x + 9, y + h], [x, y + h - 9]], fill, C.edge, 1);
    line(x + 1, y + 17, x + 1, y + 45, C.cyan, 2);
    line(x + w - 30, y + h - 1, x + w - 10, y + h - 1, C.cyanDim, 2);
  }
  function fillBar(x, y, w, fraction, color) {
    ctx.fillStyle = '#142f37'; ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(fraction, 0, 1), 5);
    ctx.fillStyle = 'rgba(4, 17, 24, .45)';
    for (let i = 1; i < 12; i += 1) ctx.fillRect(x + i * w / 12, y, 2, 5);
  }
  function cameraFor(p) {
    const sin = Math.sin(p.heading), cos = Math.cos(p.heading);
    return { x: p.x - sin * VIEW.camBack, y: p.y + VIEW.camUp,
      z: p.z - cos * VIEW.camBack, sin, cos, horizon: 306 + p.pitch * 55 };
  }
  function project(x, y, z, cam) {
    const dx = x - cam.x, dz = z - cam.z;
    const side = dx * cam.cos - dz * cam.sin;
    const depth = dx * cam.sin + dz * cam.cos;
    if (depth < 8) return null;
    const scale = VIEW.fov / depth;
    return { x: W / 2 + side * scale, y: cam.horizon - (y - cam.y) * scale * 0.72, scale, depth };
  }
  function groundQuad(cam, x0, x1, z0, z1, color, height = 0) {
    poly([project(x0, height, z0, cam), project(x1, height, z0, cam),
      project(x1, height, z1, cam), project(x0, height, z1, cam)], color);
  }

  function drawStorm(cam, state) {
    const h = cam.horizon;
    const sky = ctx.createLinearGradient(0, 0, 0, h + 100);
    sky.addColorStop(0, '#050e1d'); sky.addColorStop(0.42, '#122a38');
    sky.addColorStop(0.76, '#35505a'); sky.addColorStop(1, '#547276');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    const glowX = 880 - cam.sin * 160;
    const glow = ctx.createRadialGradient(glowX, h - 92, 0, glowX, h - 92, 300);
    glow.addColorStop(0, 'rgba(138, 202, 205, .18)');
    glow.addColorStop(1, 'rgba(100, 169, 180, 0)');
    ctx.fillStyle = glow; ctx.fillRect(glowX - 300, h - 392, 600, 600);

    // Long broken cloud shelves leave a luminous slit over the horizon.
    for (let layer = 0; layer < 4; layer += 1) {
      const y = 55 + layer * 50 + (h - 306) * 0.15;
      ctx.fillStyle = ['rgba(4, 12, 24, .85)', 'rgba(7, 18, 30, .68)',
        'rgba(15, 32, 43, .56)', 'rgba(25, 45, 54, .38)'][layer];
      ctx.beginPath(); ctx.moveTo(0, y - 70);
      for (let x = 0; x <= W + 80; x += 40) {
        const ridge = Math.sin((x + state.seed * 13 + layer * 97) * 0.009) * 17 +
          Math.sin(x * 0.022 + layer * 2.3) * 9;
        ctx.lineTo(x, y + ridge);
      }
      ctx.lineTo(W, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    }
    // Lightning is intentionally visible but never changes the physics.
    const lx = 1010 - cam.sin * 190;
    const flicker = 0.38 + 0.28 * Math.abs(Math.sin(state.elapsed * 2.1 + state.seed));
    ctx.save(); ctx.globalAlpha = flicker; ctx.shadowColor = '#b7fbff'; ctx.shadowBlur = 18;
    ctx.strokeStyle = '#d7ffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(lx, 92); ctx.lineTo(lx - 24, 136); ctx.lineTo(lx - 9, 137);
    ctx.lineTo(lx - 43, 188); ctx.lineTo(lx - 27, 185); ctx.lineTo(lx - 58, 239); ctx.stroke();
    ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(lx - 24, 136); ctx.lineTo(lx - 65, 160);
    ctx.lineTo(lx - 82, 188); ctx.moveTo(lx - 43, 188); ctx.lineTo(lx - 77, 208); ctx.stroke(); ctx.restore();

    for (let layer = 0; layer < 3; layer += 1) {
      const base = h + 17 + layer * 8;
      ctx.fillStyle = ['#283e46', '#1b343d', '#122e38'][layer];
      ctx.beginPath(); ctx.moveTo(0, base + 42);
      for (let x = 0; x <= W + 35; x += 35) {
        const xx = x + cam.sin * 190 + layer * 145;
        const ridge = Math.sin(xx * 0.006 + layer) * (15 + layer * 5) +
          Math.sin(xx * 0.017 + layer * 2) * 5;
        ctx.lineTo(x, base - 14 + ridge);
      }
      ctx.lineTo(W, base + 42); ctx.lineTo(0, base + 42); ctx.closePath(); ctx.fill();
    }
    const sea = ctx.createLinearGradient(0, h + 25, 0, H);
    sea.addColorStop(0, '#244650'); sea.addColorStop(0.42, '#102f3b'); sea.addColorStop(1, '#071923');
    ctx.fillStyle = sea; ctx.fillRect(0, h + 32, W, H - h - 32);
    line(0, h + 33, W, h + 33, 'rgba(132, 206, 204, .17)');
  }

  function drawSea(cam) {
    const baseZ = Math.floor(cam.z / 95) * 95;
    ctx.lineWidth = 1;
    for (let row = 19; row >= 1; row -= 1) {
      const z = baseZ + row * 95;
      for (let col = -8; col <= 8; col += 1) {
        const x = col * 145 + (hash(row * 71 + col * 11) - 0.5) * 85;
        const a = project(x, 0.5, z, cam), b = project(x + 18 + hash(col + row * 3) * 35, 0.5, z, cam);
        if (!a || !b || a.x < -80 || a.x > W + 80 || a.y > H) continue;
        line(a.x, a.y, b.x, b.y, row % 3 === 0 ? 'rgba(115, 193, 196, .25)' : 'rgba(102, 171, 183, .13)',
          clamp(a.scale * 0.5, 0.6, 2));
      }
    }
  }

  function island(cam, x, z, rx, rz, height) {
    const shore = [
      project(x - rx, 0, z - rz * 0.35, cam), project(x - rx * 0.65, 0, z - rz, cam),
      project(x + rx * 0.55, 0, z - rz * 0.85, cam), project(x + rx, 0, z - rz * 0.1, cam),
      project(x + rx * 0.8, 0, z + rz * 0.7, cam), project(x - rx * 0.5, 0, z + rz, cam),
    ];
    poly(shore, '#112e35', 'rgba(100, 174, 170, .42)', 1.4);
    const ridge = [project(x - rx * 0.86, 2, z - rz * 0.2, cam),
      project(x - rx * 0.52, height * 0.46, z, cam), project(x - rx * 0.17, height, z + rz * 0.12, cam),
      project(x + rx * 0.22, height * 0.7, z + rz * 0.1, cam), project(x + rx * 0.54, height * 0.8, z, cam),
      project(x + rx * 0.9, 2, z - rz * 0.16, cam)];
    poly(ridge, '#17353b', 'rgba(104, 170, 170, .18)', 1);
    const peak = project(x - rx * 0.17, height, z + rz * 0.12, cam);
    const foot = project(x + rx * 0.04, 0, z - rz * 0.1, cam);
    if (peak && foot) line(peak.x, peak.y, foot.x, foot.y, 'rgba(96, 156, 151, .17)');
  }

  function drawIslands(cam) {
    island(cam, -460, 2540, 290, 330, 115);
    island(cam, 590, 2220, 320, 350, 110);
    island(cam, -430, 1430, 300, 290, 125);
    island(cam, 470, 960, 270, 250, 100);
    island(cam, -540, 540, 280, 220, 95);
    const base = project(-430, 0, 1430, cam), top = project(-430, 75, 1430, cam);
    if (base && top && top.depth < 2500) {
      line(base.x, base.y, top.x, top.y, '#86a8a2', clamp(top.scale * 2.5, 1, 5));
      ctx.save(); ctx.shadowColor = C.amber; ctx.shadowBlur = 16;
      ctx.fillStyle = C.amber; ctx.beginPath(); ctx.arc(top.x, top.y, clamp(top.scale * 3, 2, 5), 0, TAU); ctx.fill();
      line(top.x - 21, top.y, top.x + 21, top.y, 'rgba(255, 197, 107, .45)'); ctx.restore();
    }
  }

  function drawRunway(cam) {
    const half = RUNWAY.width / 2;
    for (let z = RUNWAY.end; z > RUNWAY.start; z -= 44) {
      const low = Math.max(RUNWAY.start, z - 44);
      groundQuad(cam, -half - 12, half + 12, low, z, '#1b3338', 0.3);
      groundQuad(cam, -half, half, low, z, '#303b3c', 0.7);
      groundQuad(cam, -half + 3, -half + 5, low, z, '#8eaaa5', 1);
      groundQuad(cam, half - 5, half - 3, low, z, '#8eaaa5', 1);
      if (Math.round((z - RUNWAY.start) / 44) % 2 === 0) groundQuad(cam, -2, 2, low + 5, z - 6, '#d7e3d3', 1.1);
      for (const side of [-1, 1]) {
        const light = project(side * (half + 5), 1.5, low + 4, cam);
        if (!light || light.x < -20 || light.x > W + 20 || light.y > H) continue;
        ctx.save(); ctx.shadowColor = C.cyan; ctx.shadowBlur = 10;
        ctx.fillStyle = '#a4ffef'; ctx.beginPath(); ctx.arc(light.x, light.y, clamp(light.scale * 1.1, 1.2, 4), 0, TAU); ctx.fill(); ctx.restore();
      }
    }
    for (let i = -3; i <= 3; i += 1) {
      if (i !== 0) groundQuad(cam, i * 18 - 4, i * 18 + 4, RUNWAY.start + 14, RUNWAY.start + 42, '#d8e6d9', 1.2);
    }
    const marker = project(0, 2, RUNWAY.start + 80, cam);
    if (marker && marker.depth < 1700) text(RUNWAY.name, marker.x, marker.y, clamp(marker.scale * 19, 12, 38), '#d9e8d8', 'center', '800', MONO);
  }

  function drawGate(cam, gate, current, index, label = '') {
    const at = project(gate.x, gate.y, gate.z, cam);
    if (!at || at.depth > 2200) return;
    const rx = gate.rx * at.scale, ry = gate.ry * at.scale * 0.72;
    if (rx > 800 || at.x + rx < 0 || at.x - rx > W) return;
    ctx.save();
    ctx.globalAlpha = current ? 1 : 0.35;
    ctx.shadowColor = current ? '#4bf4ff' : '#7bcad0'; ctx.shadowBlur = current ? 18 : 6;
    ctx.strokeStyle = current ? '#7cffff' : '#87c9ca'; ctx.lineWidth = current ? clamp(at.scale * 2.2, 2, 7) : 2;
    ctx.beginPath(); ctx.ellipse(at.x, at.y, rx, ry, 0, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(220, 255, 250, .88)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(at.x, at.y, rx * 0.965, ry * 0.965, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = C.amber; ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      const angle = i * Math.PI / 2;
      ctx.beginPath(); ctx.ellipse(at.x, at.y, rx, ry, 0, angle - 0.055, angle + 0.055); ctx.stroke();
    }
    if (current && at.depth > 100) {
      const labelY = Math.max(164, at.y - ry - 22);
      line(at.x, labelY + 9, at.x, at.y - ry, 'rgba(137, 243, 240, .7)');
      text(label || 'GATE 0' + (index + 1), at.x, labelY, 12, C.white, 'center', '800', MONO);
    }
    ctx.restore();
  }

  function drawRaider(cam, raider, time) {
    if (!raider.active) return;
    const at = project(raider.x, raider.y, raider.z, cam);
    if (!at || at.depth > 1500) return;
    const s = clamp(at.scale * 0.23, 0.45, 1.05);
    ctx.save(); ctx.translate(at.x, at.y); ctx.scale(s, s);
    ctx.shadowColor = '#ff875e'; ctx.shadowBlur = 12;
    path([[-55, 8], [-15, -7], [-8, -24], [0, -34], [8, -24], [15, -7],
      [55, 8], [53, 17], [16, 11], [10, 23], [-10, 23], [-16, 11], [-53, 17]],
      '#292d31', '#d98d70', 2);
    ctx.shadowBlur = 0;
    path([[-13, -4], [0, -27], [13, -4], [10, 12], [-10, 12]], '#5a4240', '#ffb28d', 1.4);
    path([[-8, -5], [0, -20], [8, -5], [5, 4], [-5, 4]], '#e26e51');
    ctx.fillStyle = '#ffc17a';
    ctx.beginPath(); ctx.ellipse(-8, 23 + Math.sin(time * 15) * 2, 4, 8, 0, 0, TAU);
    ctx.ellipse(8, 23 + Math.cos(time * 15) * 2, 4, 8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = C.red; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-66, -17); ctx.lineTo(-66, -29); ctx.lineTo(-52, -29);
    ctx.moveTo(66, -17); ctx.lineTo(66, -29); ctx.lineTo(52, -29);
    ctx.moveTo(-66, 23); ctx.lineTo(-66, 35); ctx.lineTo(-52, 35);
    ctx.moveTo(66, 23); ctx.lineTo(66, 35); ctx.lineTo(52, 35); ctx.stroke();
    text('RAIDER', 0, -52, 12, '#ffc29d', 'center', '800', MONO);
    ctx.fillStyle = '#332d2c'; ctx.fillRect(-41, -42, 82, 4);
    ctx.fillStyle = C.red; ctx.fillRect(-41, -42, 82 * raider.hp / RAIDER.maxHp, 4);
    ctx.restore();
  }

  function drawTracers(cam, state) {
    for (const tracer of state.tracers) {
      const a = project(tracer.x, tracer.y, tracer.z, cam);
      const b = project(tracer.tx, tracer.ty, tracer.tz, cam);
      if (!a || !b) continue;
      ctx.save(); ctx.globalAlpha = clamp(tracer.life / tracer.maxLife, 0, 1);
      ctx.shadowColor = tracer.friendly ? C.cyan : C.red; ctx.shadowBlur = 13;
      line(a.x, a.y, b.x, b.y, tracer.friendly ? '#6df9f4' : '#ff825c', 4);
      line(a.x, a.y, b.x, b.y, '#fff3d4', 1.4); ctx.restore();
    }
    for (const number of state.numbers) {
      const at = project(number.x, number.y, number.z, cam);
      if (!at) continue;
      ctx.save(); ctx.globalAlpha = clamp(number.life / number.maxLife, 0, 1);
      ctx.font = '900 25px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = '#07151f'; ctx.strokeText('−' + number.amount, at.x, at.y - 16);
      ctx.fillStyle = number.friendly ? C.cyan : C.red; ctx.fillText('−' + number.amount, at.x, at.y - 16); ctx.restore();
    }
  }

  function drawRain(time, seed) {
    ctx.save(); ctx.strokeStyle = 'rgba(171, 224, 225, .19)'; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 145; i += 1) {
      const x = (hash(i * 5 + seed) * (W + 100) + time * (35 + hash(i + 8) * 40)) % (W + 100) - 50;
      const y = (hash(i * 11 + seed) * H + time * (160 + hash(i + 2) * 120)) % (H + 60) - 30;
      const length = 8 + hash(i * 2) * 17;
      ctx.moveTo(x, y); ctx.lineTo(x - length * 0.36, y + length);
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(199, 245, 242, .1)'; ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const x = i < 4 ? 25 + i * 42 : W - 25 - (i - 4) * 42;
      ctx.beginPath(); ctx.moveTo(x, 360 + i * 10); ctx.lineTo(x - 20, 520 + i * 10); ctx.stroke();
    }
    ctx.restore();
  }

  function drawAircraft(plane, time) {
    ctx.save(); ctx.translate(640, 526 + plane.pitch * 20); ctx.rotate(-plane.roll * 0.42);
    ctx.translate(0, Math.sin(time * 2.4) * 1.1);
    const wing = ctx.createLinearGradient(0, -45, 0, 78);
    wing.addColorStop(0, '#718992'); wing.addColorStop(0.42, '#344f59'); wing.addColorStop(1, '#142d38');
    path([[-42, -38], [-115, -27], [-311, 34], [-324, 58], [-303, 65], [-125, 45],
      [-47, 57], [47, 57], [125, 45], [303, 65], [324, 58], [311, 34], [115, -27], [42, -38]],
      wing, '#89aaae', 2);
    for (const side of [-1, 1]) {
      ctx.save(); ctx.scale(side, 1);
      path([[62, -24], [112, -21], [291, 35], [246, 32], [100, 10], [58, 15]], '#496671', '#71939a', 1);
      path([[219, 21], [251, 30], [249, 48], [217, 46]], '#d9904e');
      path([[264, 31], [300, 40], [298, 48], [264, 45]], '#87c7c4');
      line(92, 20, 197, 42, '#9cb2ac', 1);
      line(157, 2, 199, 18, 'rgba(204, 229, 220, .5)', 1);
      path([[44, 24], [75, 25], [90, 91], [72, 103], [47, 81]], '#203c47', '#77969a', 1.5);
      path([[57, 48], [68, 51], [75, 83], [62, 85]], '#526d73');
      ctx.fillStyle = side < 0 ? '#ff8b6b' : '#7cfff1';
      ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(311, 48, 3.5, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
      ctx.restore();
    }
    // Two swept tail fins and illuminated engine nozzles define the rear silhouette.
    for (const side of [-1, 1]) {
      ctx.save(); ctx.scale(side, 1);
      path([[26, 29], [43, 18], [59, 65], [60, 106], [42, 102], [29, 76]], '#1a3741', '#789399', 1.5);
      path([[38, 34], [48, 32], [54, 60], [44, 59]], '#bd8150');
      const glow = ctx.createRadialGradient(41, 96, 2, 41, 96, 29);
      glow.addColorStop(0, 'rgba(255, 214, 139, .85)'); glow.addColorStop(0.32, 'rgba(255, 146, 70, .5)');
      glow.addColorStop(1, 'rgba(255, 132, 58, 0)');
      ctx.fillStyle = glow; ctx.fillRect(12, 67, 58, 58);
      ctx.fillStyle = '#ffc583'; ctx.beginPath(); ctx.ellipse(41, 96, 8, 5, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    const body = ctx.createLinearGradient(-53, 0, 53, 0);
    body.addColorStop(0, '#203943'); body.addColorStop(0.22, '#59737a'); body.addColorStop(0.5, '#a0aeaa');
    body.addColorStop(0.75, '#4e6a71'); body.addColorStop(1, '#1b3540');
    path([[0, -164], [14, -145], [26, -98], [39, -43], [48, 15], [38, 82], [20, 100],
      [-20, 100], [-38, 82], [-48, 15], [-39, -43], [-26, -98], [-14, -145]], body, '#b0c4bd', 2);
    path([[0, -162], [10, -143], [13, -119], [-13, -119], [-10, -143]], '#ce9c68');
    path([[0, -112], [17, -88], [22, -45], [14, -10], [-14, -10], [-22, -45], [-17, -88]], '#092a36', '#a8d7d2', 2);
    path([[0, -103], [12, -84], [15, -52], [5, -55], [2, -79]], '#376a72');
    path([[-6, -94], [-14, -79], [-17, -49], [-10, -55]], 'rgba(131, 218, 210, .45)');
    line(0, -110, 0, -14, '#91c4bf', 1.3);
    path([[-28, 1], [28, 1], [31, 16], [-31, 16]], '#d7a163');
    path([[-26, 25], [26, 25], [25, 31], [-25, 31]], '#263e44');
    line(-25, 40, 25, 40, 'rgba(225, 233, 207, .55)', 1);
    text('N G  /  04', 0, 65, 8, '#b5c8bf', 'center', '800', MONO);
    if (plane.hull < 45) {
      for (let i = 0; i < 4; i += 1) {
        ctx.fillStyle = 'rgba(18, 26, 30, ' + (0.32 - i * 0.04) + ')';
        ctx.beginPath(); ctx.arc(55 + i * 8, 61 + i * 11 + Math.sin(time * 3 + i) * 4, 6 + i * 2, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawReticle(cam, plane) {
    const x = 640, y = cam.horizon + 6;
    ctx.save(); ctx.strokeStyle = 'rgba(153, 246, 234, .72)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(x - 28, y); ctx.lineTo(x - 10, y); ctx.moveTo(x + 10, y); ctx.lineTo(x + 28, y);
    ctx.moveTo(x, y - 18); ctx.lineTo(x, y - 7); ctx.moveTo(x, y + 7); ctx.lineTo(x, y + 18); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.stroke();
    const shift = plane.pitch * 60;
    line(x - 94, y + 45 + shift, x - 75, y + 45 + shift, 'rgba(137, 220, 214, .42)');
    line(x + 75, y + 45 + shift, x + 94, y + 45 + shift, 'rgba(137, 220, 214, .42)');
    ctx.restore();
  }

  function drawTop(state) {
    path([[0, 0], [W, 0], [W, 74], [912, 74], [894, 60], [386, 60], [370, 74], [0, 74]],
      'rgba(3, 14, 23, .91)', 'rgba(96, 180, 185, .3)', 1);
    path([[23, 17], [53, 17], [59, 23], [59, 52], [53, 58], [23, 58], [17, 52], [17, 23]], '#123b43', '#6bd6d3', 1);
    text('N', 38, 38, 23, C.cyan, 'center', '900');
    text('NIGHTGLASS', 72, 29, 20, C.white, 'left', '900');
    text('// STORM INTERCEPTOR', 73, 50, 10, C.muted, 'left', '800', MONO);
    text('COASTAL DEFENSE  /  03:17', 1248, 22, 10, C.muted, 'right', '800', MONO);
    const remaining = Math.max(0, Math.ceil(state.timeLeft));
    const clock = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
    text('WINDOW', 1110, 47, 10, C.muted, 'right', '800', MONO);
    text(clock, 1248, 45, 25, remaining < 20 ? C.red : C.amber, 'right', '800', MONO);
    const degrees = headingDegrees(state.plane.heading);
    text('HDG', 405, 20, 10, C.muted, 'left', '800', MONO);
    text(String(Math.round(degrees) % 360).padStart(3, '0') + '°', 640, 20, 16, C.cyan, 'center', '900', MONO);
    for (let i = -5; i <= 5; i += 1) {
      const x = 640 + i * 38 - (degrees % 10) * 3.8;
      if (x < 430 || x > 850) continue;
      line(x, 38, x, i % 3 === 0 ? 49 : 44, i === 0 ? C.cyan : C.muted, 1);
      if (i % 3 === 0) {
        const value = (Math.floor(degrees / 10) * 10 + i * 10 + 360) % 360;
        text(value === 0 ? 'N' : String(value).padStart(3, '0'), x, 55, 9, C.pale, 'center', '700', MONO);
      }
    }
    path([[635, 33], [645, 33], [640, 40]], C.amber);
  }

  function drawTitle() {
    panel(22, 103, 310, 384, 'rgba(4, 19, 28, .94)');
    text('OPERATION  /  01', 42, 128, 11, C.cyan, 'left', '800', MONO);
    text('NIGHTGLASS', 40, 168, 34, C.white, 'left', '900');
    text('STORM INTERCEPTOR', 42, 198, 16, C.amber, 'left', '800', MONO);
    line(42, 219, 310, 219, 'rgba(123, 194, 193, .3)');
    text('A raider is crossing the squall line.', 42, 244, 14, C.pale, 'left', '500');
    text('Get through. Bring it down. Come home.', 42, 265, 13, C.pale, 'left', '500');
    const objectives = ['THREAD 3 STORM GATES', 'DISABLE THE RAIDER', 'LAND ON RUNWAY 04'];
    for (let i = 0; i < objectives.length; i += 1) {
      const y = 298 + i * 31;
      text('0' + (i + 1), 42, y, 12, C.cyan, 'left', '900', MONO);
      text(objectives[i], 77, y, 12, C.white, 'left', '800', MONO);
    }
    path([[42, 401], [298, 401], [310, 413], [310, 448], [42, 448]], '#aee9df');
    text('ENTER  /  CLICK TO LAUNCH', 176, 425, 13, '#0b2932', 'center', '900', MONO);
    text('FIRE: F / SPACE / CLICK', 42, 470, 10, C.muted, 'left', '800', MONO);
  }

  function missionTarget(state) {
    if (state.gateIndex < 3) return state.gates[state.gateIndex];
    if (state.raider.active) return state.raider;
    return { x: 0, y: 0, z: RUNWAY.start };
  }

  function drawMission(state) {
    const p = state.plane;
    const target = missionTarget(state);
    const distance = Math.round(Math.hypot(target.x - p.x, target.z - p.z));
    const forward = (target.x - p.x) * Math.sin(p.heading) + (target.z - p.z) * Math.cos(p.heading);
    panel(22, 105, 250, 238);
    text('FLIGHT PLAN', 40, 128, 11, C.cyan, 'left', '900', MONO);
    text('GATES ' + state.gateIndex + '/3', 252, 128, 10, C.muted, 'right', '800', MONO);
    line(40, 146, 252, 146, 'rgba(108, 181, 185, .25)');
    if (state.gateIndex < 3) {
      text('GATE 0' + (state.gateIndex + 1) + '  /  03', 40, 172, 22, C.white, 'left', '900');
      text('THREAD THE LIT RING', 40, 198, 11, C.pale, 'left', '800', MONO);
      text(forward < 0 ? 'TARGET BEHIND · TURN BACK' : 'STAY INSIDE THE CORRIDOR', 40, 218, 10, forward < 0 ? C.amber : C.muted, 'left', '800', MONO);
    } else if (state.raider.active) {
      text('RAIDER LOCK', 40, 172, 21, C.white, 'left', '900');
      text('KEEP TARGET AHEAD', 40, 198, 11, C.pale, 'left', '800', MONO);
      text('HOLD F / SPACE TO FIRE', 40, 218, 10, C.amber, 'left', '800', MONO);
    } else {
      text('RUNWAY 04', 40, 172, 23, C.white, 'left', '900');
      text('DESCEND NEAR 450 M OUT', 40, 198, 10, C.pale, 'left', '800', MONO);
      text('SPD < 108  /  SINK < 21', 40, 218, 10, C.amber, 'left', '800', MONO);
    }
    text('TARGET RANGE', 40, 253, 10, C.muted, 'left', '800', MONO);
    text(distance + ' M', 252, 253, 18, C.cyan, 'right', '900', MONO);
    line(40, 272, 252, 272, 'rgba(108, 181, 185, .25)');
    for (let i = 0; i < 3; i += 1) {
      const x = 54 + i * 65;
      ctx.fillStyle = state.gates[i].passed ? C.cyan : (i === state.gateIndex ? C.amber : '#345660');
      ctx.beginPath(); ctx.arc(x, 304, 5, 0, TAU); ctx.fill();
      text('0' + (i + 1), x + 11, 304, 10, C.pale, 'left', '800', MONO);
      if (i < 2) line(x + 30, 304, x + 54, 304, '#3a626b', 1);
    }
    panel(22, 355, 250, 100);
    text('THREAT TRACK', 40, 377, 10, C.muted, 'left', '800', MONO);
    const threat = state.raider.active ? 'RAIDER IN RANGE' : state.raider.down ? 'RAIDER DISABLED' : 'SCANNING SQUALL';
    text(threat, 40, 400, 14, state.raider.active ? C.red : C.cyan, 'left', '900', MONO);
    if (state.raider.active) {
      fillBar(40, 418, 212, state.raider.hp / RAIDER.maxHp, C.red);
      text('HOLD F TO FIRE', 40, 438, 10, C.amber, 'left', '800', MONO);
    } else text(state.raider.down ? 'AIRSPACE CLEAR' : 'CONTACT AFTER GATE 03', 40, 430, 10, C.muted, 'left', '800', MONO);
  }

  function drawSystems(state) {
    const p = state.plane;
    panel(1008, 105, 250, 238);
    text('AIRFRAME  /  SYSTEMS', 1026, 128, 11, C.cyan, 'left', '900', MONO);
    line(1026, 146, 1240, 146, 'rgba(108, 181, 185, .25)');
    const rows = [
      ['HULL', Math.round(p.hull) + '%', p.hull / 100, p.hull < 40 ? C.red : C.cyan],
      ['FUEL', Math.round(p.fuel) + '%', p.fuel / 100, p.fuel < 25 ? C.red : C.amber],
      ['POWER', Math.round(p.throttle * 100) + '%', p.throttle, C.cyan],
    ];
    for (let i = 0; i < rows.length; i += 1) {
      const y = 170 + i * 51;
      text(rows[i][0], 1026, y, 11, C.pale, 'left', '800', MONO);
      text(rows[i][1], 1240, y, 15, rows[i][3], 'right', '900', MONO);
      fillBar(1026, y + 13, 214, rows[i][2], rows[i][3]);
    }
    line(1026, 308, 1240, 308, 'rgba(108, 181, 185, .25)');
    text(state.decoyTime > 0 ? 'DECOY ACTIVE' : state.decoyReady ? 'E  /  DECOY  −6 FUEL' : 'DECOY RECHARGING',
      1026, 326, 10, state.decoyTime > 0 ? C.amber : C.muted, 'left', '800', MONO);
    panel(1008, 355, 250, 70);
    text('FLIGHT CONDITION', 1026, 378, 10, C.muted, 'left', '800', MONO);
    text(p.stall ? 'STALL  ·  ADD POWER' : p.fuel < 25 ? 'FUEL RESERVE LOW' : 'STORM  /  SEVERE',
      1026, 402, 13, p.stall || p.fuel < 25 ? C.red : C.amber, 'left', '900', MONO);
  }

  function gauge(cx, cy, title, value, unit, fraction, color) {
    ctx.fillStyle = '#071820'; ctx.strokeStyle = '#4d7b80'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 49, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#294951'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 41, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath(); ctx.arc(cx, cy, 41, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * clamp(fraction, 0, 1))); ctx.stroke();
    for (let i = 0; i <= 10; i += 1) {
      const a = Math.PI * (0.75 + i * 0.15), inner = i % 5 === 0 ? 32 : 35;
      line(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner,
        cx + Math.cos(a) * 38, cy + Math.sin(a) * 38, i % 5 === 0 ? C.pale : C.muted, 1);
    }
    text(title, cx, cy - 19, 10, C.muted, 'center', '900', MONO);
    text(value, cx, cy + 2, 23, C.white, 'center', '900', MONO);
    text(unit, cx, cy + 23, 9, C.pale, 'center', '800', MONO);
  }

  function drawInstruments(state) {
    const p = state.plane;
    panel(22, 530, 250, 135, 'rgba(4, 19, 28, .92)');
    gauge(87, 597, 'AIRSPEED', Math.round(p.speed), 'M / S', p.speed / FLIGHT.maxSpeed, p.stall ? C.red : C.cyan);
    text('VELOCITY', 151, 565, 10, C.muted, 'left', '800', MONO);
    text(Math.round(p.speed), 151, 590, 32, C.white, 'left', '900', MONO);
    text(p.stall ? 'STALL' : 'M / SEC', 151, 617, 10, p.stall ? C.red : C.cyan, 'left', '800', MONO);
    text('STALL BELOW 54', 151, 642, 9, C.muted, 'left', '800', MONO);
    panel(1008, 530, 250, 135, 'rgba(4, 19, 28, .92)');
    gauge(1193, 597, 'ALTITUDE', Math.round(p.y), 'M  AGL', p.y / 250, C.amber);
    text('ALTITUDE AGL', 1026, 565, 10, C.muted, 'left', '800', MONO);
    text(Math.round(p.y), 1026, 590, 32, C.white, 'left', '900', MONO);
    text('V/S ' + (p.vy >= 0 ? '+' : '') + Math.round(p.vy) + ' M/S', 1026, 617, 10, C.amber, 'left', '800', MONO);
    text('SAFE SINK < 21', 1026, 642, 9, C.muted, 'left', '800', MONO);
    path([[480, 649], [494, 636], [786, 636], [800, 649], [800, 678], [480, 678]],
      'rgba(4, 19, 28, .92)', 'rgba(100, 185, 189, .45)', 1);
    text('HEADING', 503, 657, 10, C.muted, 'left', '800', MONO);
    text(String(Math.round(headingDegrees(p.heading)) % 360).padStart(3, '0') + '°', 777, 657, 25, C.cyan, 'right', '900', MONO);
  }

  function drawBanner(state) {
    if (state.bannerTimer <= 0 && state.noticeTimer <= 0) return;
    if (state.bannerTimer > 0) {
      const title = state.banner;
      path([[449, 87], [831, 87], [849, 105], [831, 146], [449, 146], [431, 105]],
        'rgba(4, 22, 31, .87)', 'rgba(114, 221, 219, .55)', 1);
      text(title, 640, 107, 17, title.includes('HIT') ? C.red : C.white, 'center', '900', MONO);
      text(state.bannerSub, 640, 128, 10, C.amber, 'center', '800', MONO);
    } else {
      const width = Math.min(490, Math.max(230, state.notice.length * 7.4 + 30));
      panel(640 - width / 2, 88, width, 34, 'rgba(4, 22, 31, .86)');
      text(state.notice, 640, 105, 11, C.pale, 'center', '800', MONO);
    }
  }

  function drawResult(state, best) {
    const won = state.screen === SCREEN_WIN;
    panel(352, 116, 576, 390, 'rgba(3, 17, 26, .96)');
    text(won ? 'MISSION DEBRIEF  /  04' : 'MISSION DEBRIEF  /  SIGNAL LOST', 380, 143, 11, won ? C.cyan : C.red, 'left', '900', MONO);
    text(won ? 'INTERCEPT' : 'FLIGHT', 379, 185, 34, C.white, 'left', '900');
    text(won ? 'COMPLETE' : 'ENDED', 379, 225, 34, won ? C.cyan : C.red, 'left', '900');
    text(won ? 'The raider is down. The coast is clear.' : state.overReason, 380, 259, 14, C.pale, 'left', '600');
    line(380, 280, 900, 280, 'rgba(106, 184, 188, .3)');
    text('STORM GATES', 380, 305, 10, C.muted, 'left', '800', MONO);
    text(state.gateIndex + ' / 3', 380, 331, 20, C.white, 'left', '900', MONO);
    text('RAIDER', 533, 305, 10, C.muted, 'left', '800', MONO);
    text(state.raider.down ? 'DOWN' : 'ACTIVE', 533, 331, 18, state.raider.down ? C.cyan : C.red, 'left', '900', MONO);
    text('LANDING', 692, 305, 10, C.muted, 'left', '800', MONO);
    text(won ? 'GRADE ' + state.landingGrade : '—', 692, 331, 20, C.amber, 'left', '900', MONO);
    text('SCORE  ' + state.score + '    BEST  ' + Math.max(best, state.score), 380, 372, 11, C.pale, 'left', '800', MONO);
    path([[380, 403], [886, 403], [900, 417], [900, 463], [380, 463]], won ? '#aee9df' : '#e49b7e');
    text('ENTER  /  CLICK TO FLY AGAIN', 640, 433, 14, '#09232a', 'center', '900', MONO);
    text('R  /  RESTART', 900, 482, 10, C.muted, 'right', '800', MONO);
  }

  function drawPause() {
    panel(444, 210, 392, 138, 'rgba(3, 17, 26, .97)');
    text('FLIGHT PAUSED', 640, 254, 25, C.white, 'center', '900');
    text('P / ESC TO RESUME', 640, 292, 12, C.cyan, 'center', '900', MONO);
    text('R TO RESTART', 640, 319, 10, C.muted, 'center', '800', MONO);
  }

  function drawFooter() {
    ctx.fillStyle = 'rgba(3, 13, 21, .94)'; ctx.fillRect(0, 687, W, 33);
    line(0, 687, W, 687, 'rgba(105, 191, 192, .4)', 1);
    text('W/S POWER    A/D BANK    I/K CLIMB/DIVE    ARROWS / MOUSE FLY    F / SPACE FIRE    E DECOY    P PAUSE    R RESTART',
      W / 2, 704, 10, C.pale, 'center', '800', MONO);
  }

  function draw(state, best) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#030b13'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const cam = cameraFor(state.plane), time = state.elapsed;
    drawStorm(cam, state);
    drawSea(cam);
    drawIslands(cam);
    drawRunway(cam);
    for (let i = state.gates.length - 1; i >= state.gateIndex; i -= 1) drawGate(cam, state.gates[i], i === state.gateIndex, i);
    if (state.gateIndex === 3 && state.screen !== SCREEN_WIN) {
      drawGate(cam, { x: 0, y: 72, z: RUNWAY.start - 550, rx: 105, ry: 58 }, true, 0, 'RUNWAY 04 / APPROACH');
    }
    drawRaider(cam, state.raider, time);
    drawTracers(cam, state);
    drawRain(time, state.seed);
    drawReticle(cam, state.plane);
    drawAircraft(state.plane, time);
    drawTop(state);
    if (state.screen === SCREEN_TITLE) drawTitle();
    else if (state.screen === SCREEN_PLAY || state.screen === SCREEN_PAUSED) drawMission(state);
    drawSystems(state);
    drawInstruments(state);
    if (state.screen === SCREEN_PLAY || state.screen === SCREEN_PAUSED) drawBanner(state);
    if (state.screen === SCREEN_WIN || state.screen === SCREEN_OVER) drawResult(state, best);
    if (state.screen === SCREEN_PAUSED) drawPause();
    drawFooter();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize };
}
