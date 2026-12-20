// Golden Hour canyon, high-wing salvage aircraft and flown instruments.
import { DRONE, FLIGHT, FONT, MONO, RUNWAY, VIEW } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const W = VIEW.width, H = VIEW.height, TAU = Math.PI * 2;
const C = {
  ink: '#102c35', deep: '#123b44', panel: 'rgba(12, 38, 43, .88)',
  cream: '#fff2d2', pale: '#f5d9a7', muted: '#b7c7b7', cyan: '#8de4d1',
  amber: '#ffc35c', orange: '#e8804f', red: '#ff6f61', line: 'rgba(255, 226, 172, .35)',
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const headingDegrees = (a) => ((a * 180 / Math.PI) % 360 + 360) % 360;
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
    if (!points.length || points.some((p) => !p)) return;
    ctx.beginPath(); ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.lineWidth = width; ctx.strokeStyle = stroke; ctx.stroke(); }
  }
  function poly(points, fill, stroke, width = 1) {
    if (points.some((p) => !p)) return;
    path(points.map((p) => [p.x, p.y]), fill, stroke, width);
  }
  function line(x1, y1, x2, y2, color, width = 1) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke();
  }
  function text(value, x, y, size, color = C.cream, align = 'left', weight = '700', font = FONT) {
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color;
    ctx.fillText(String(value), x, y);
  }
  function panel(x, y, w, h, fill = C.panel, accent = C.amber) {
    path([[x, y + 10], [x + 10, y], [x + w - 14, y], [x + w, y + 14],
      [x + w, y + h - 10], [x + w - 10, y + h], [x + 10, y + h], [x, y + h - 10]],
      fill, C.line, 1.2);
    line(x + 2, y + 18, x + 2, y + 48, accent, 3);
    line(x + w - 34, y + h - 2, x + w - 12, y + h - 2, accent, 2);
  }
  function bar(x, y, w, fraction, color, height = 7) {
    ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fillRect(x, y, w, height);
    ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(fraction, 0, 1), height);
    ctx.fillStyle = 'rgba(10,35,38,.35)';
    for (let i = 1; i < 10; i += 1) ctx.fillRect(x + i * w / 10, y, 2, height);
  }
  function cameraFor(p) {
    const sin = Math.sin(p.heading), cos = Math.cos(p.heading);
    return { x: p.x - sin * VIEW.camBack, y: p.y + VIEW.camUp,
      z: p.z - cos * VIEW.camBack, sin, cos, horizon: 292 + p.pitch * 62 };
  }
  function project(x, y, z, cam) {
    const dx = x - cam.x, dz = z - cam.z;
    const side = dx * cam.cos - dz * cam.sin;
    const depth = dx * cam.sin + dz * cam.cos;
    if (depth < 12) return null;
    const scale = VIEW.fov / depth;
    return { x: W / 2 + side * scale, y: cam.horizon - (y - cam.y) * scale * 0.72, scale, depth };
  }
  function groundQuad(cam, x0, x1, z0, z1, color, y = 0) {
    poly([project(x0, y, z0, cam), project(x1, y, z0, cam),
      project(x1, y, z1, cam), project(x0, y, z1, cam)], color);
  }

  function drawSky(cam, state) {
    const h = cam.horizon;
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#47516f'); sky.addColorStop(0.28, '#b66f69');
    sky.addColorStop(0.55, '#f2ae72'); sky.addColorStop(0.78, '#f7d28e'); sky.addColorStop(1, '#b96f50');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const sunX = 964 - cam.sin * 180, sunY = Math.max(112, h - 112);
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 180);
    glow.addColorStop(0, 'rgba(255,246,190,.95)'); glow.addColorStop(0.18, 'rgba(255,214,126,.48)');
    glow.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 180, sunY - 180, 360, 360);
    ctx.fillStyle = '#fff1b8'; ctx.beginPath(); ctx.arc(sunX, sunY, 35, 0, TAU); ctx.fill();
    for (let i = 0; i < 7; i += 1) {
      const x = ((i * 233 + state.seed * 41 - cam.sin * 240) % 1500) - 100;
      const y = 82 + (i % 3) * 48;
      ctx.fillStyle = 'rgba(255,218,171,' + (0.1 + (i % 2) * 0.05) + ')';
      ctx.beginPath(); ctx.ellipse(x, y, 130 + i * 9, 13 + (i % 2) * 5, -0.08, 0, TAU); ctx.fill();
    }
    // Distant blue mesas give the horizon a recognizable canyon silhouette.
    for (let layer = 0; layer < 3; layer += 1) {
      const base = h + 22 + layer * 22;
      ctx.fillStyle = ['#77566a', '#935e5d', '#b66f58'][layer];
      ctx.beginPath(); ctx.moveTo(0, base + 80);
      for (let x = 0; x <= W + 60; x += 60) {
        const xx = x + cam.sin * (150 + layer * 80) + layer * 71;
        const ridge = Math.sin(xx * 0.008 + layer) * (22 + layer * 7) + Math.sin(xx * 0.021) * 8;
        ctx.lineTo(x, base - 22 + ridge);
      }
      ctx.lineTo(W, base + 80); ctx.lineTo(0, base + 80); ctx.closePath(); ctx.fill();
    }
  }

  function drawCanyon(cam, state) {
    const h = cam.horizon;
    const ground = ctx.createLinearGradient(0, h + 30, 0, H);
    ground.addColorStop(0, '#c47b52'); ground.addColorStop(0.45, '#9e5946'); ground.addColorStop(1, '#4e3540');
    ctx.fillStyle = ground; ctx.fillRect(0, h + 35, W, H - h - 35);
    // A winding river catches the last light between the canyon walls.
    ctx.beginPath(); ctx.moveTo(W * 0.52, h + 34);
    for (let i = 0; i <= 12; i += 1) {
      const y = h + 34 + i * 38;
      const x = W * 0.52 + Math.sin(i * 0.72 + cam.z * 0.001) * (18 + i * 7) - cam.sin * i * 14;
      ctx.lineTo(x, y);
    }
    for (let i = 12; i >= 0; i -= 1) {
      const y = h + 34 + i * 38;
      const x = W * 0.52 + Math.sin(i * 0.72 + cam.z * 0.001) * (18 + i * 7) - cam.sin * i * 14;
      ctx.lineTo(x + 22 + i * 5, y);
    }
    ctx.closePath(); ctx.fillStyle = '#4f9b9a'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,211,139,.45)'; ctx.lineWidth = 2; ctx.stroke();
    // Layered walls, with strata and warm rim light rather than a flat backdrop.
    for (const side of [-1, 1]) {
      const edge = side < 0 ? 0 : W;
      const inner = side < 0 ? 310 : W - 310;
      ctx.beginPath(); ctx.moveTo(edge, h - 10);
      ctx.lineTo(inner + side * -80, h + 30);
      ctx.lineTo(inner + side * 30, H); ctx.lineTo(edge, H); ctx.closePath();
      ctx.fillStyle = side < 0 ? '#74434a' : '#684052'; ctx.fill();
      for (let j = 0; j < 7; j += 1) {
        const y = h + 42 + j *  fifty(j);
        line(edge, y, inner + side * (j * 9), y + 22, j % 2 ? '#a85f50' : '#c47a58', 5);
      }
      ctx.beginPath(); ctx.moveTo(inner + side * -80, h + 30);
      ctx.lineTo(inner + side * 30, H); ctx.lineTo(inner + side * 75, H);
      ctx.lineTo(inner + side * -20, h + 42); ctx.closePath();
      ctx.fillStyle = side < 0 ? '#a85f50' : '#914f4d'; ctx.fill();
      line(inner + side * -80, h + 30, inner + side * 30, H, '#e49a64', 4);
    }
    // Foreground rock shelves and sparse desert scrub.
    for (let i = 0; i < 26; i += 1) {
      const x = hash(i * 9 + state.seed) * W;
      const y = h + 90 + hash(i * 13 + 4) * (H - h - 100);
      const len = 8 + hash(i * 3) * 28;
      line(x, y, x + len, y - 3, 'rgba(255,190,112,.28)', 2);
      if (i % 4 === 0) {
        line(x, y, x - 4, y - 13, '#394c42', 2);
        line(x, y, x + 7, y - 11, '#394c42', 2);
      }
    }
  }
  function fifty(j) { return j * 54; }

  function drawMesa(cam, x, z, w, d, h, color) {
    const top = h, bottom = 0;
    const front = [project(x - w / 2, bottom, z, cam), project(x + w / 2, bottom, z, cam),
      project(x + w / 2, top, z, cam), project(x - w / 2, top, z, cam)];
    const side = [project(x + w / 2, bottom, z, cam), project(x + w / 2, bottom, z + d, cam),
      project(x + w / 2, top, z + d, cam), project(x + w / 2, top, z, cam)];
    const roof = [project(x - w / 2, top, z, cam), project(x + w / 2, top, z, cam),
      project(x + w / 2, top, z + d, cam), project(x - w / 2, top, z + d, cam)];
    poly(side, '#653f49'); poly(front, color, '#d58a5d', 1); poly(roof, '#d18a5d', '#f0b474', 1);
    const a = project(x - w / 2, top * 0.55, z, cam), b = project(x + w / 2, top * 0.55, z, cam);
    if (a && b) line(a.x, a.y, b.x, b.y, 'rgba(255,190,120,.35)', 2);
  }

  function drawRunway(cam) {
    const half = RUNWAY.width / 2;
    // The elevated mesa and its retaining wall make the destination unmistakable.
    groundQuad(cam, -half - 100, half + 100, RUNWAY.start - 80, RUNWAY.end + 80, '#784b49', RUNWAY.y - 2);
    for (let z = RUNWAY.end; z > RUNWAY.start; z -= 55) {
      const low = Math.max(RUNWAY.start, z - 55);
      groundQuad(cam, -half - 9, half + 9, low, z, '#3e4a4b', RUNWAY.y + 1);
      groundQuad(cam, -half, half, low, z, '#59605a', RUNWAY.y + 2);
      groundQuad(cam, -half + 5, -half + 8, low, z, '#f5d58e', RUNWAY.y + 3);
      groundQuad(cam, half - 8, half - 5, low, z, '#f5d58e', RUNWAY.y + 3);
      if (Math.round((z - RUNWAY.start) / 55) % 2 === 0) groundQuad(cam, -3, 3, low + 7, z - 7, '#fff0bd', RUNWAY.y + 3);
      for (const side of [-1, 1]) {
        const p = project(side * (half + 13), RUNWAY.y + 5, low + 5, cam);
        if (!p || p.x < -30 || p.x > W + 30 || p.y > H) continue;
        ctx.save(); ctx.shadowColor = C.amber; ctx.shadowBlur = 14; ctx.fillStyle = '#fff0a6';
        ctx.beginPath(); ctx.arc(p.x, p.y, clamp(p.scale * 1.5, 1.5, 5), 0, TAU); ctx.fill(); ctx.restore();
      }
    }
    for (let i = -3; i <= 3; i += 1) {
      if (i !== 0) groundQuad(cam, i * 25 - 5, i * 25 + 5, RUNWAY.start + 18, RUNWAY.start + 52, '#fff0bd', RUNWAY.y + 4);
    }
    const marker = project(RUNWAY.x, RUNWAY.y + 5, RUNWAY.start + 100, cam);
    if (marker && marker.depth < 2400) text(RUNWAY.name, marker.x, marker.y, clamp(marker.scale * 24, 14, 42), '#fff0bd', 'center', '900', MONO);
  }

  function drawPod(cam, pod, current, index) {
    if (pod.collected) return;
    const at = project(pod.x, pod.y, pod.z, cam);
    if (!at || at.depth > 2600) return;
    const rx = pod.rx * at.scale, ry = pod.ry * at.scale * 0.72;
    if (rx > 900 || at.x + rx < 0 || at.x - rx > W) return;
    ctx.save(); ctx.globalAlpha = current ? 1 : 0.42;
    ctx.shadowColor = current ? C.amber : C.cyan; ctx.shadowBlur = current ? 22 : 8;
    ctx.strokeStyle = current ? '#ffe09a' : '#9de2cf'; ctx.lineWidth = current ? clamp(at.scale * 2.4, 2, 8) : 2;
    ctx.beginPath(); ctx.ellipse(at.x, at.y, rx, ry, 0, 0, TAU); ctx.stroke();
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,248,206,.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(at.x, at.y, rx * 0.94, ry * 0.94, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = C.orange; ctx.lineWidth = 4;
    for (let i = 0; i < 4; i += 1) {
      const a = i * Math.PI / 2;
      ctx.beginPath(); ctx.ellipse(at.x, at.y, rx, ry, 0, a - 0.06, a + 0.06); ctx.stroke();
    }
    // Suspended salvage capsule at the center of the recovery ring.
    ctx.fillStyle = '#254f52'; ctx.strokeStyle = '#ffe0a0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.roundRect(at.x - 13, at.y - 18, 26, 36, 5); ctx.fill(); ctx.stroke();
    line(at.x, at.y - 18, at.x, at.y - ry, '#ffe0a0', 1.5);
    if (current) {
      const labelY = Math.max(152, at.y - ry - 25);
      text('SALVAGE 0' + (index + 1), at.x, labelY, 14, '#fff0bd', 'center', '900', MONO);
      text('HOLD E · ' + Math.round(at.depth) + ' M', at.x, labelY + 20, 11, C.cream, 'center', '800', MONO);
      if (pod.progress > 0) bar(at.x - 55, at.y + ry + 15, 110, pod.progress, C.cyan, 8);
    }
    ctx.restore();
  }

  function drawDrone(cam, drone, time) {
    if (!drone.active) return;
    const at = project(drone.x, drone.y, drone.z, cam);
    if (!at || at.depth > 1600) return;
    const s = clamp(at.scale * 0.25, 0.5, 1.2);
    ctx.save(); ctx.translate(at.x, at.y); ctx.scale(s, s);
    ctx.shadowColor = C.red; ctx.shadowBlur = 14;
    path([[-52, 4], [-18, -8], [-8, -22], [0, -30], [8, -22], [18, -8], [52, 4],
      [48, 15], [15, 9], [9, 22], [-9, 22], [-15, 9], [-48, 15]], '#293c45', '#ff9b73', 2);
    ctx.shadowBlur = 0;
    path([[-12, -3], [0, -23], [12, -3], [9, 11], [-9, 11]], '#a84f4d', '#ffc08a', 1.5);
    ctx.fillStyle = '#ffd27d';
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(side * 42, -2 + Math.sin(time * 18 + side) * 2, 17, 4, 0, 0, TAU); ctx.fill();
      line(side * 42, -2, side * 42, 15, '#d7c69e', 2);
    }
    ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(0, 2, 4, 0, TAU); ctx.fill();
    text('RIVAL DRONE', 0, -45, 12, '#ffd0a0', 'center', '900', MONO);
    ctx.fillStyle = 'rgba(20,30,35,.8)'; ctx.fillRect(-42, -35, 84, 5);
    ctx.fillStyle = C.red; ctx.fillRect(-42, -35, 84 * drone.hp / DRONE.maxHp, 5);
    ctx.restore();
  }

  function drawEffects(cam, state) {
    for (const tracer of state.tracers) {
      const a = project(tracer.x, tracer.y, tracer.z, cam), b = project(tracer.tx, tracer.ty, tracer.tz, cam);
      if (!a || !b) continue;
      ctx.save(); ctx.globalAlpha = clamp(tracer.life / tracer.maxLife, 0, 1);
      ctx.shadowColor = tracer.friendly ? C.cyan : C.red; ctx.shadowBlur = 14;
      line(a.x, a.y, b.x, b.y, tracer.friendly ? '#a4fff0' : '#ff8b6d', 4);
      line(a.x, a.y, b.x, b.y, '#fff4cf', 1.4); ctx.restore();
    }
    for (const number of state.numbers) {
      const at = project(number.x, number.y, number.z, cam);
      if (!at) continue;
      ctx.save(); ctx.globalAlpha = clamp(number.life / number.maxLife, 0, 1);
      ctx.font = '900 27px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 6; ctx.strokeStyle = C.ink; ctx.strokeText('−' + number.amount, at.x, at.y - 18);
      ctx.fillStyle = number.friendly ? C.cyan : C.red; ctx.fillText('−' + number.amount, at.x, at.y - 18); ctx.restore();
    }
  }

  function drawAircraft(plane, time) {
    ctx.save(); ctx.translate(640, 535 + plane.pitch * 22); ctx.rotate(-plane.roll * 0.38);
    ctx.translate(0, Math.sin(time * 2.2) * 1.2);
    // Soft shadow separates the built aircraft from the canyon.
    ctx.fillStyle = 'rgba(20,25,32,.22)'; ctx.beginPath(); ctx.ellipse(0, 112, 250, 24, 0, 0, TAU); ctx.fill();
    const wing = ctx.createLinearGradient(0, -60, 0, 70);
    wing.addColorStop(0, '#f5d89c'); wing.addColorStop(0.45, '#c98b58'); wing.addColorStop(1, '#704b48');
    path([[-38, -48], [-122, -38], [-302, 12], [-330, 38], [-310, 52], [-118, 32],
      [-45, 48], [45, 48], [118, 32], [310, 52], [330, 38], [302, 12], [122, -38], [38, -48]],
      wing, '#ffe0a0', 2.5);
    for (const side of [-1, 1]) {
      ctx.save(); ctx.scale(side, 1);
      path([[64, -34], [118, -29], [292, 15], [250, 14], [102, -4], [60, 4]], '#df9e62', '#ffcf8a', 1.4);
      path([[218, 10], [258, 20], [254, 39], [214, 33]], '#2f6f70');
      path([[272, 22], [309, 31], [307, 43], [270, 38]], '#f4e0a4');
      line(100, 2, 210, 25, '#7e5148', 2);
      line(142, -14, 206, 5, 'rgba(255,239,190,.65)', 2);
      // Wing struts and fixed gear are visible in the chase view.
      line(78, 28, 42, 112, '#3d4a49', 5); line(78, 28, 118, 104, '#3d4a49', 4);
      path([[42, 91], [64, 91], [70, 119], [48, 119]], '#263c42', '#d49a68', 2);
      ctx.fillStyle = '#273b40'; ctx.beginPath(); ctx.arc(57, 123, 13, 0, TAU); ctx.fill();
      ctx.fillStyle = side < 0 ? '#ff7a62' : '#8df4d7'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 14;
      ctx.beginPath(); ctx.arc(316, 38, 4, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
      ctx.restore();
    }
    // Tailplane, fins and cargo sling.
    path([[-26, 62], [-112, 83], [-116, 103], [-24, 91], [24, 91], [116, 103], [112, 83], [26, 62]], '#b87550', '#f2bd7d', 2);
    for (const side of [-1, 1]) {
      ctx.save(); ctx.scale(side, 1);
      path([[22, 52], [42, 40], [58, 103], [56, 139], [37, 131], [25, 91]], '#31565a', '#e5ae73', 2);
      path([[37, 62], [47, 57], [52, 91], [42, 88]], '#e8904f');
      ctx.restore();
    }
    path([[-42, 50], [42, 50], [35, 91], [-35, 91]], '#5b4a45', '#e7b477', 2);
    line(-30, 91, -42, 131, '#d6b77e', 3); line(30, 91, 42, 131, '#d6b77e', 3);
    path([[-34, 125], [34, 125], [27, 153], [-27, 153]], '#2e6565', '#f0c27f', 2);
    text('SALVAGE', 0, 140, 9, '#ffe6ad', 'center', '900', MONO);
    const body = ctx.createLinearGradient(-50, 0, 50, 0);
    body.addColorStop(0, '#6e4848'); body.addColorStop(0.25, '#d3915d'); body.addColorStop(0.5, '#ffe0a0');
    body.addColorStop(0.75, '#c17b54'); body.addColorStop(1, '#613f46');
    path([[0, -174], [15, -150], [28, -91], [43, -25], [45, 54], [28, 105], [16, 119],
      [-16, 119], [-28, 105], [-45, 54], [-43, -25], [-28, -91], [-15, -150]], body, '#ffe2a4', 2.5);
    path([[0, -170], [11, -148], [14, -119], [-14, -119], [-11, -148]], '#2e6567', '#ffe7b0', 1.5);
    path([[0, -110], [19, -83], [23, -39], [13, -4], [-13, -4], [-23, -39], [-19, -83]], '#173f4b', '#a9e1cf', 2);
    path([[0, -101], [13, -79], [15, -48], [4, -53], [2, -77]], '#5b9b98');
    path([[-7, -91], [-15, -75], [-17, -46], [-9, -53]], 'rgba(164,231,211,.5)');
    line(0, -108, 0, -8, '#d5e7c5', 1.5);
    path([[-31, 4], [31, 4], [34, 20], [-34, 20]], '#2f6c6d');
    path([[-28, 29], [28, 29], [26, 37], [-26, 37]], '#f2b65f');
    for (let i = -2; i <= 2; i += 1) line(i * 11, 45, i * 11, 88, 'rgba(108,65,54,.45)', 1);
    text('GH / 07', 0, 72, 10, '#fff0bd', 'center', '900', MONO);
    if (plane.hull < 45) {
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = 'rgba(38,35,38,' + (0.35 - i * 0.045) + ')';
        ctx.beginPath(); ctx.arc(48 + i * 9, 62 + i * 13 + Math.sin(time * 3 + i) * 4, 7 + i * 2, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawReticle(cam, plane) {
    const x = 640, y = cam.horizon + 4;
    ctx.save(); ctx.strokeStyle = 'rgba(255,240,190,.78)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x - 32, y); ctx.lineTo(x - 11, y); ctx.moveTo(x + 11, y); ctx.lineTo(x + 32, y);
    ctx.moveTo(x, y - 20); ctx.lineTo(x, y - 8); ctx.moveTo(x, y + 8); ctx.lineTo(x, y + 20); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.stroke();
    const shift = plane.pitch * 65;
    line(x - 100, y + 48 + shift, x - 76, y + 48 + shift, 'rgba(255,240,190,.5)', 2);
    line(x + 76, y + 48 + shift, x + 100, y + 48 + shift, 'rgba(255,240,190,.5)', 2);
    ctx.restore();
  }

  function drawTop(state) {
    path([[0, 0], [W, 0], [W, 76], [930, 76], [910, 61], [370, 61], [350, 76], [0, 76]],
      'rgba(12,35,42,.94)', C.line, 1);
    path([[20, 15], [54, 15], [62, 23], [62, 53], [54, 61], [20, 61], [14, 53], [14, 23]], '#d88a52', '#ffe0a0', 1.5);
    text('GH', 38, 38, 19, '#fff1c4', 'center', '900', MONO);
    text('GOLDEN HOUR', 76, 28, 21, C.cream, 'left', '900');
    text('// SALVAGE RUN', 77, 51, 11, C.amber, 'left', '800', MONO);
    text('CANYON RECOVERY  /  SORTIE 07', 1248, 22, 11, C.pale, 'right', '800', MONO);
    const remaining = Math.max(0, Math.ceil(state.timeLeft));
    const clock = Math.floor(remaining / 60) + ':' + String(remaining % 60).padStart(2, '0');
    text('WINDOW', 1110, 48, 10, C.muted, 'right', '800', MONO);
    text(clock, 1248, 46, 27, remaining < 20 ? C.red : C.amber, 'right', '900', MONO);
    const degrees = headingDegrees(state.plane.heading);
    text('HDG', 392, 19, 10, C.muted, 'left', '800', MONO);
    text(String(Math.round(degrees) % 360).padStart(3, '0') + '°', 640, 19, 18, C.cyan, 'center', '900', MONO);
    for (let i = -5; i <= 5; i += 1) {
      const x = 640 + i * 39 - (degrees % 10) * 3.9;
      if (x < 425 || x > 855) continue;
      line(x, 37, x, i % 3 === 0 ? 50 : 44, i === 0 ? C.amber : C.muted, 1.2);
      if (i % 3 === 0) {
        const value = (Math.floor(degrees / 10) * 10 + i * 10 + 360) % 360;
        text(value === 0 ? 'N' : String(value).padStart(3, '0'), x, 56, 10, C.pale, 'center', '800', MONO);
      }
    }
    path([[634, 32], [646, 32], [640, 41]], C.amber);
  }

  function drawTitle(state) {
    panel(26, 105, 390, 420, 'rgba(12,38,43,.94)', C.amber);
    text('FLIGHT BRIEF  /  07', 50, 132, 12, C.cyan, 'left', '900', MONO);
    text('GOLDEN HOUR', 48, 177, 35, C.cream, 'left', '900');
    text('SALVAGE RUN', 50, 211, 23, C.amber, 'left', '900', MONO);
    line(50, 235, 390, 235, C.line);
    text('The canyon is closing. Bring home', 50, 261, 15, C.pale, 'left', '600');
    text('three lost pods before the light goes.', 50, 283, 15, C.pale, 'left', '600');
    const objectives = ['RECOVER 3 SALVAGE PODS · HOLD E', 'DISABLE THE RIVAL DRONE · F', 'LAND ON MESA RUNWAY 07'];
    for (let i = 0; i < objectives.length; i += 1) {
      const y = 326 + i * 35;
      text('0' + (i + 1), 50, y, 13, C.cyan, 'left', '900', MONO);
      text(objectives[i], 82, y, 12, C.cream, 'left', '800', MONO);
    }
    path([[50, 454], [382, 454], [394, 466], [394, 505], [50, 505]], '#f5c36d', '#ffe5a6', 1.5);
    text('ENTER  /  CLICK TO LAUNCH', 222, 480, 14, C.ink, 'center', '900', MONO);
    text('W/S THROTTLE · MOUSE / ARROWS FLY', 50, 514, 11, C.muted, 'left', '800', MONO);
    panel(932, 105, 322, 180, 'rgba(12,38,43,.88)', C.cyan);
    text('SALVAGE MANIFEST', 954, 132, 12, C.cyan, 'left', '900', MONO);
    text('3 PODS  ·  1 DRONE', 954, 165, 22, C.cream, 'left', '900', MONO);
    text('Fuel is finite. Decoys cost 6.', 954, 195, 13, C.pale, 'left', '600');
    text('A clean landing preserves your score.', 954, 219, 13, C.pale, 'left', '600');
    text('Q  /  DECOY     P  /  PAUSE', 954, 254, 11, C.amber, 'left', '800', MONO);
  }

  function missionTarget(state) {
    if (state.podIndex < state.pods.length) return state.pods[state.podIndex];
    if (state.drone.active) return state.drone;
    return { x: RUNWAY.x, y: RUNWAY.y, z: RUNWAY.start };
  }

  function drawMission(state) {
    const p = state.plane, target = missionTarget(state);
    const distance = Math.round(Math.hypot(target.x - p.x, target.y - p.y, target.z - p.z));
    panel(22, 104, 264, 252);
    text('SALVAGE PLAN', 42, 129, 12, C.cyan, 'left', '900', MONO);
    text('PODS ' + state.podIndex + ' / 3', 264, 129, 11, C.amber, 'right', '900', MONO);
    line(42, 149, 264, 149, C.line);
    if (state.podIndex < 3) {
      text('POD 0' + (state.podIndex + 1), 42, 178, 25, C.cream, 'left', '900');
      text('HOLD E INSIDE 155 M', 42, 205, 12, C.amber, 'left', '900', MONO);
      text('TRACTOR ' + Math.round((state.pods[state.podIndex].progress || 0) * 100) + '%', 42, 229, 11, C.pale, 'left', '800', MONO);
    } else if (state.drone.active) {
      text('DRONE LOCK', 42, 178, 24, C.cream, 'left', '900');
      text('CENTER TARGET · HOLD F', 42, 205, 12, C.amber, 'left', '900', MONO);
      text('Q DECOY COSTS 6 FUEL', 42, 229, 11, C.pale, 'left', '800', MONO);
    } else {
      text('RUNWAY 07', 42, 178, 25, C.cream, 'left', '900');
      text('DESCEND ON THE MESA', 42, 205, 12, C.amber, 'left', '900', MONO);
      text('SPD < 108 · SINK < 21', 42, 229, 11, C.pale, 'left', '800', MONO);
    }
    text('TARGET RANGE', 42, 266, 10, C.muted, 'left', '800', MONO);
    text(distance + ' M', 264, 266, 20, C.cyan, 'right', '900', MONO);
    line(42, 286, 264, 286, C.line);
    for (let i = 0; i < 3; i += 1) {
      const x = 58 + i *  seventy(i);
      ctx.fillStyle = state.pods[i].collected ? C.cyan : (i === state.podIndex ? C.amber : '#6c7771');
      ctx.beginPath(); ctx.arc(x, 322, 7, 0, TAU); ctx.fill();
      text('0' + (i + 1), x + 13, 322, 11, C.pale, 'left', '800', MONO);
      if (i < 2) line(x + 34, 322, x +  sixty(i), 322, '#8b9a85', 1.5);
    }
    panel(22, 370, 264, 104);
    text('THREAT / DRONE', 42, 394, 11, C.muted, 'left', '800', MONO);
    text(state.drone.active ? 'RIVAL IN RANGE' : state.drone.down ? 'DRONE DISABLED' : 'SCANNING', 42, 420, 15,
      state.drone.active ? C.red : C.cyan, 'left', '900', MONO);
    if (state.drone.active) {
      bar(42, 439, 222, state.drone.hp / DRONE.maxHp, C.red, 7);
      text('F FIRE · Q DECOY', 42, 461, 10, C.amber, 'left', '800', MONO);
    } else text('AIRSPACE CLEAR', 42, 450, 11, C.muted, 'left', '800', MONO);
  }
  function seventy(i) { return i * 72; }
  function sixty(i) { return 72 + i * 72; }

  function drawSystems(state) {
    const p = state.plane;
    panel(994, 104, 264, 252);
    text('AIRFRAME / SYSTEMS', 1014, 129, 12, C.cyan, 'left', '900', MONO);
    line(1014, 149, 1236, 149, C.line);
    const rows = [
      ['HULL', Math.round(p.hull) + '%', p.hull / 100, p.hull < 40 ? C.red : C.cyan],
      ['FUEL', Math.round(p.fuel) + '%', p.fuel / 100, p.fuel < 25 ? C.red : C.amber],
      ['THROTTLE', Math.round(p.throttle * 100) + '%', p.throttle, C.cyan],
    ];
    for (let i = 0; i < rows.length; i += 1) {
      const y = 178 + i * 52;
      text(rows[i][0], 1014, y, 12, C.pale, 'left', '800', MONO);
      text(rows[i][1], 1236, y, 17, rows[i][3], 'right', '900', MONO);
      bar(1014, y + 15, 222, rows[i][2], rows[i][3], 7);
    }
    line(1014, 319, 1236, 319, C.line);
    text(state.decoyTime > 0 ? 'DECOY ACTIVE' : state.decoyReady ? 'Q / DECOY −6 FUEL' : 'DECOY RECHARGING',
      1014, 340, 11, state.decoyTime > 0 ? C.amber : C.muted, 'left', '800', MONO);
    panel(994, 370, 264, 104);
    text('FLIGHT CONDITION', 1014, 394, 11, C.muted, 'left', '800', MONO);
    text(p.stall ? 'STALL · ADD POWER' : p.fuel < 25 ? 'FUEL RESERVE LOW' : 'GOLDEN HOUR / CLEAR',
      1014, 421, 14, p.stall || p.fuel < 25 ? C.red : C.amber, 'left', '900', MONO);
    text('W/S POWER · A/D BANK', 1014, 452, 10, C.pale, 'left', '800', MONO);
  }

  function gauge(cx, cy, title, value, unit, fraction, color) {
    ctx.fillStyle = 'rgba(8,29,35,.94)'; ctx.strokeStyle = '#c58b5d'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 53, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#53666a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, 43, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = color; ctx.beginPath(); ctx.arc(cx, cy, 43, Math.PI * 0.75,
      Math.PI * (0.75 + 1.5 * clamp(fraction, 0, 1))); ctx.stroke();
    for (let i = 0; i <= 10; i += 1) {
      const a = Math.PI * (0.75 + i * 0.15), inner = i % 5 === 0 ? 33 : 37;
      line(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner,
        cx + Math.cos(a) * 41, cy + Math.sin(a) * 41, i % 5 === 0 ? C.pale : C.muted, 1.2);
    }
    const a = Math.PI * (0.75 + 1.5 * clamp(fraction, 0, 1));
    line(cx, cy, cx + Math.cos(a) * 34, cy + Math.sin(a) * 34, color, 2.5);
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, 4, 0, TAU); ctx.fill();
    text(title, cx, cy - 23, 10, C.muted, 'center', '900', MONO);
    text(value, cx, cy + 5, 24, C.cream, 'center', '900', MONO);
    text(unit, cx, cy + 27, 9, C.pale, 'center', '800', MONO);
  }

  function drawInstruments(state) {
    const p = state.plane;
    panel(22, 526, 264, 142, 'rgba(8,29,35,.94)', C.cyan);
    gauge(88, 597, 'AIRSPEED', Math.round(p.speed), 'M / S', p.speed / FLIGHT.maxSpeed, p.stall ? C.red : C.cyan);
    text('VELOCITY', 153, 557, 11, C.muted, 'left', '800', MONO);
    text(Math.round(p.speed), 153, 586, 34, C.cream, 'left', '900', MONO);
    text(p.stall ? 'STALL' : 'M / SEC', 153, 614, 11, p.stall ? C.red : C.cyan, 'left', '800', MONO);
    text('STALL BELOW 54', 153, 642, 10, C.muted, 'left', '800', MONO);
    panel(994, 526, 264, 142, 'rgba(8,29,35,.94)', C.amber);
    gauge(1192, 597, 'ALTITUDE', Math.round(p.y), 'M AGL', p.y / 300, C.amber);
    text('ALTITUDE AGL', 1014, 557, 11, C.muted, 'left', '800', MONO);
    text(Math.round(p.y), 1014, 586, 34, C.cream, 'left', '900', MONO);
    text('V/S ' + (p.vy >= 0 ? '+' : '') + Math.round(p.vy) + ' M/S', 1014, 614, 11, C.amber, 'left', '800', MONO);
    text('SAFE SINK < 21', 1014, 642, 10, C.muted, 'left', '800', MONO);
    path([[458, 642], [474, 628], [806, 628], [822, 642], [822, 668], [458, 668]],
      'rgba(8,29,35,.94)', C.line, 1.2);
    text('HEADING', 482, 648, 11, C.muted, 'left', '800', MONO);
    text(String(Math.round(headingDegrees(p.heading)) % 360).padStart(3, '0') + '°', 798, 648, 27, C.cyan, 'right', '900', MONO);
  }

  function drawBanner(state) {
    if (state.bannerTimer <= 0 && state.noticeTimer <= 0) return;
    if (state.bannerTimer > 0) {
      path([[425, 87], [855, 87], [875, 106], [855, 150], [425, 150], [405, 106]],
        'rgba(12,38,43,.9)', C.amber, 1.4);
      text(state.banner, 640, 109, 19, state.banner.includes('HIT') ? C.red : C.cream, 'center', '900', MONO);
      text(state.bannerSub, 640, 133, 11, C.amber, 'center', '800', MONO);
    } else {
      const width = Math.min(570, Math.max(260, state.notice.length * 7.5 + 34));
      panel(640 - width / 2, 88, width, 38, 'rgba(12,38,43,.9)', C.cyan);
      text(state.notice, 640, 107, 12, C.pale, 'center', '800', MONO);
    }
  }

  function drawResult(state, best) {
    const won = state.screen === SCREEN_WIN;
    panel(354, 102, 572, 326, 'rgba(12,38,43,.95)', won ? C.cyan : C.red);
    text(won ? 'MISSION DEBRIEF  /  07' : 'MISSION DEBRIEF  /  FLIGHT ENDED', 382, 130, 12,
      won ? C.cyan : C.red, 'left', '900', MONO);
    text(won ? 'SALVAGE' : 'FLIGHT', 381, 172, 32, C.cream, 'left', '900');
    text(won ? 'DELIVERED' : 'ENDED', 381, 208, 32, won ? C.cyan : C.red, 'left', '900');
    text(won ? 'Three pods home. The canyon is quiet.' : state.overReason, 382, 240, 14, C.pale, 'left', '600');
    line(382, 261, 898, 261, C.line);
    text('PODS', 382, 286, 11, C.muted, 'left', '800', MONO);
    text(state.podIndex + ' / 3', 382, 312, 21, C.cream, 'left', '900', MONO);
    text('DRONE', 548, 286, 11, C.muted, 'left', '800', MONO);
    text(state.drone.down ? 'DOWN' : 'ACTIVE', 548, 312, 19, state.drone.down ? C.cyan : C.red, 'left', '900', MONO);
    text('LANDING', 714, 286, 11, C.muted, 'left', '800', MONO);
    text(won ? 'GRADE ' + state.landingGrade : '—', 714, 312, 21, C.amber, 'left', '900', MONO);
    text('SCORE  ' + state.score + '    BEST  ' + Math.max(best, state.score), 382, 349, 12, C.pale, 'left', '800', MONO);
    path([[382, 375], [884, 375], [898, 389], [898, 414], [382, 414]], won ? '#f5c36d' : '#e8906d', '#ffe0a0', 1);
    text('ENTER  /  CLICK TO FLY AGAIN', 640, 395, 14, C.ink, 'center', '900', MONO);
  }

  function drawPause() {
    panel(444, 220, 392, 138, 'rgba(12,38,43,.97)', C.cyan);
    text('FLIGHT PAUSED', 640, 260, 26, C.cream, 'center', '900');
    text('P / ESC TO RESUME', 640, 297, 13, C.cyan, 'center', '900', MONO);
    text('R TO RESTART', 640, 326, 11, C.muted, 'center', '800', MONO);
  }

  function drawFooter() {
    ctx.fillStyle = 'rgba(8,27,34,.96)'; ctx.fillRect(0, 684, W, 36);
    line(0, 684, W, 684, C.line, 1);
    text('W/S POWER   A/D BANK   I/K CLIMB/DIVE   ARROWS / MOUSE FLY   E RECOVER   F FIRE   Q DECOY   P PAUSE   R RESTART',
      W / 2, 702, 11, C.pale, 'center', '800', MONO);
  }

  function draw(state, best) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#b96f50'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const cam = cameraFor(state.plane), time = state.elapsed;
    drawSky(cam, state);
    drawCanyon(cam, state);
    drawMesa(cam, -520, 780, 260, 280, 125, '#a85f50');
    drawMesa(cam, 560, 1320, 300, 300, 155, '#b66b52');
    drawMesa(cam, -600, 2100, 340, 300, 180, '#9e5950');
    drawRunway(cam);
    for (let i = state.pods.length - 1; i >= state.podIndex; i -= 1) drawPod(cam, state.pods[i], i === state.podIndex, i);
    drawDrone(cam, state.drone, time);
    drawEffects(cam, state);
    drawReticle(cam, state.plane);
    drawAircraft(state.plane, time);
    drawTop(state);
    if (state.screen === SCREEN_TITLE) drawTitle(state);
    else if (state.screen === SCREEN_PLAY || state.screen === SCREEN_PAUSED) drawMission(state);
    if (state.screen !== SCREEN_TITLE) drawSystems(state);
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
