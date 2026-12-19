// Canvas presentation only: projected alpine terrain, chase rescue aircraft and mission HUD.
// All animation uses world elapsed time, so a seeded shot renders the same pixels on every run.
import { DRONE, FONT, MONO, MISSION, PALETTE, PLANE, VIEW } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const W = VIEW.width;
const H = VIEW.height;
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function createRenderer(canvas, terrainHeightAt) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, ox: 0, oy: 0 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || W;
    const ch = canvas.clientHeight || H;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    const scale = Math.min(cw / W, ch / H);
    view.scale = scale * dpr;
    view.ox = (canvas.width - W * view.scale) / 2;
    view.oy = (canvas.height - H * view.scale) / 2;
  }

  function project(wx, wy, wz, cam) {
    const dx = wx - cam.x;
    const dy = wy - cam.y;
    const dz = wz - cam.z;
    const cos = Math.cos(-cam.heading);
    const sin = Math.sin(-cam.heading);
    const rx = dx * cos - dz * sin;
    const rz = dx * sin + dz * cos;
    if (rz < 2) return null;
    const f = VIEW.fov / rz;
    return { x: W / 2 + rx * f, y: H * 0.43 - dy * f + cam.pitch * 90, scale: f, depth: rz };
  }

  function cameraFor(state) {
    const p = state.plane;
    return {
      x: p.x - Math.sin(p.heading) * VIEW.camBack,
      y: p.y + VIEW.camUp,
      z: p.z - Math.cos(p.heading) * VIEW.camBack,
      heading: p.heading,
      pitch: p.pitch,
    };
  }

  function panel(x, y, w, h, edge = PALETTE.panelEdge, alpha = 0.88) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 12, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w, y + h - 12);
    ctx.lineTo(x + w - 12, y + h);
    ctx.lineTo(x, y + h);
    ctx.lineTo(x, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function label(text, x, y, size = 14, color = PALETTE.text, align = 'left', font = MONO) {
    ctx.fillStyle = color;
    ctx.font = (size >= 20 ? 'bold ' : '') + size + 'px ' + font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function drawSky(cam, time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, H);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.42, PALETTE.skyMid);
    gradient.addColorStop(0.72, PALETTE.skyLow);
    gradient.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 12; i += 1) {
      const x = (i * 173 + 41) % W;
      const y = 36 + (i * 31) % 150;
      ctx.beginPath();
      ctx.ellipse(x, y, 46 + (i % 3) * 15, 7 + (i % 2) * 3, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    const sunX = W * 0.73 - cam.heading * 130;
    const sunY = H * 0.25 + cam.pitch * 80;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 150);
    glow.addColorStop(0, 'rgba(255,244,205,0.95)');
    glow.addColorStop(0.22, 'rgba(255,207,139,0.48)');
    glow.addColorStop(1, 'rgba(255,174,116,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 34, 0, TAU);
    ctx.fill();

    for (let i = 0; i < 7; i += 1) {
      const x = ((i * 239 + time * (4 + i)) % (W + 300)) - 150;
      const y = 116 + (i % 3) * 54 + Math.sin(i * 2.1) * 18;
      ctx.save();
      ctx.globalAlpha = 0.2 + (i % 2) * 0.06;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(x, y, 92 + i * 7, 13 + (i % 2) * 5, -0.08, 0, TAU);
      ctx.ellipse(x + 54, y - 9, 58, 12, 0.08, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMountains(cam) {
    const layers = [
      { color: PALETTE.mountainFar, base: 0.47, amp: 0.23, freq: 0.008, shift: 0.11 },
      { color: PALETTE.mountainMid, base: 0.55, amp: 0.28, freq: 0.013, shift: 0.23 },
      { color: PALETTE.mountainNear, base: 0.64, amp: 0.25, freq: 0.021, shift: 0.39 },
    ];
    for (const layer of layers) {
      const baseY = H * layer.base + cam.pitch * 90;
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let sx = -20; sx <= W + 20; sx += 16) {
        const world = sx * layer.shift + cam.x * layer.shift + cam.z * 0.17;
        const n = Math.sin(world * layer.freq) * 0.55 +
          Math.sin(world * layer.freq * 2.7 + 1.4) * 0.3 +
          Math.sin(world * layer.freq * 5.1 + 3.2) * 0.15;
        const peak = baseY - Math.abs(n) * H * layer.amp - 12;
        ctx.lineTo(sx, peak);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.strokeStyle = '#f4fbff';
    ctx.lineWidth = 3;
    for (let i = 0; i < 9; i += 1) {
      const x = 70 + i * 137 - (cam.x * 0.08) % 137;
      const y = H * 0.43 + (i % 3) * 22;
      ctx.beginPath();
      ctx.moveTo(x - 28, y + 30);
      ctx.lineTo(x, y);
      ctx.lineTo(x + 24, y + 30);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTerrain(cam) {
    const horizon = H * 0.43 + cam.pitch * 90;
    const ground = ctx.createLinearGradient(0, horizon, 0, H);
    ground.addColorStop(0, PALETTE.groundAlt);
    ground.addColorStop(0.35, PALETTE.groundLight);
    ground.addColorStop(1, PALETTE.ground);
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, W, H - horizon);

    const first = Math.floor((cam.z + 24) /  forty()) *  forty();
    const rows = [];
    for (let z = first; z < cam.z + 760; z +=  forty()) rows.push(z);
    for (let row = rows.length - 1; row > 0; row -= 1) {
      const far = rows[row];
      const near = rows[row - 1];
      for (let x = -300; x < 300; x += 60) {
        const a = project(x, terrainHeightAt(x, far), far, cam);
        const b = project(x + 60, terrainHeightAt(x + 60, far), far, cam);
        const c = project(x + 60, terrainHeightAt(x + 60, near), near, cam);
        const d = project(x, terrainHeightAt(x, near), near, cam);
        if (!a || !b || !c || !d) continue;
        const shade = Math.sin(x * 0.037 + far * 0.021) * 0.5 + 0.5;
        ctx.fillStyle = shade > 0.55 ? PALETTE.groundLight : shade > 0.25 ? PALETTE.groundAlt : PALETTE.ground;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.lineTo(d.x, d.y);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1;
    for (const z of rows) {
      let previous = null;
      for (let x = -300; x <= 300; x += 60) {
        const point = project(x, terrainHeightAt(x, z) + 0.3, z, cam);
        if (point && previous) {
          ctx.beginPath(); ctx.moveTo(previous.x, previous.y); ctx.lineTo(point.x, point.y); ctx.stroke();
        }
        previous = point;
      }
    }
    ctx.restore();
  }

  function forty() { return 40; }

  function drawRunway(cam) {
    const y = terrainHeightAt(0, 0) + 0.18;
    const half = MISSION.runwayWidth / 2;
    const start = Math.max(-80, cam.z + 3);
    const end = MISSION.runwayLength;
    if (end <= start) return;
    for (let z = start; z < end; z += 20) {
      const z2 = Math.min(end, z + 20);
      const a = project(-half, y, z, cam);
      const b = project(half, y, z, cam);
      const c = project(half, y, z2, cam);
      const d = project(-half, y, z2, cam);
      if (!a || !b || !c || !d) continue;
      ctx.fillStyle = Math.floor(z / 20) % 2 ? '#4c5b60' : PALETTE.runway;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
    }
    ctx.save();
    ctx.strokeStyle = PALETTE.runwayEdge;
    ctx.lineWidth = 2;
    for (const side of [-half, half]) {
      for (let z = start; z < end; z += 20) {
        const a = project(side, y + 0.2, z, cam);
        const b = project(side, y + 0.2, Math.min(end, z + 20), cam);
        if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
    }
    ctx.strokeStyle = PALETTE.runwayLine;
    ctx.lineWidth = 3;
    for (let z = Math.max(start, 8); z < end - 8; z +=  thirty()) {
      const a = project(0, y + 0.25, z, cam);
      const b = project(0, y + 0.25, Math.min(end, z + 15), cam);
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    for (let z = Math.max(start, 10); z < end; z += 40) {
      for (const side of [-half - 3, half + 3]) {
        const light = project(side, y + 1, z, cam);
        if (light) {
          ctx.fillStyle = '#ffd76e';
          ctx.beginPath(); ctx.arc(light.x, light.y, clamp(light.scale * 0.45, 1.5, 5), 0, TAU); ctx.fill();
        }
      }
    }
    ctx.restore();
    const marker = project(0, y + 0.4, Math.max(start + 20, 70), cam);
    if (marker && marker.scale > 1.5) label('27', marker.x, marker.y, clamp(marker.scale * 2.2, 12, 30), PALETTE.runwayLine, 'center');
  }

  function thirty() { return 30; }

  function drawRing(ring, cam, state) {
    const point = project(ring.x, ring.y, ring.z, cam);
    if (!point) return;
    const radius = ring.radius * point.scale;
    if (radius < 3 || radius > 1600) return;
    const color = ring.passed ? PALETTE.ringPassed : PALETTE.ring;
    ctx.save();
    const glow = ctx.createRadialGradient(point.x, point.y, radius * 0.2, point.x, point.y, radius * 1.35);
    glow.addColorStop(0, 'rgba(255,209,102,0.03)');
    glow.addColorStop(0.72, ring.passed ? 'rgba(124,154,164,0.10)' : 'rgba(255,209,102,0.22)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(point.x, point.y, radius * 1.35, 0, TAU); ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, radius * 0.1);
    ctx.beginPath(); ctx.ellipse(point.x, point.y, radius, radius * 0.84, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = ring.passed ? PALETTE.ringPassed : PALETTE.ringGlow;
    ctx.lineWidth = Math.max(1, radius * 0.035);
    ctx.setLineDash([radius * 0.16, radius * 0.1]);
    ctx.beginPath(); ctx.ellipse(point.x, point.y, radius * 0.78, radius * 0.65, 0, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 4; i += 1) {
      const angle = i * Math.PI / 2;
      const x1 = point.x + Math.cos(angle) * radius * 0.9;
      const y1 = point.y + Math.sin(angle) * radius * 0.75;
      const x2 = point.x + Math.cos(angle) * radius * 1.12;
      const y2 = point.y + Math.sin(angle) * radius * 0.94;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.restore();
    if (!ring.passed && radius > 12) {
      const distance = Math.round(Math.hypot(ring.x - state.plane.x, ring.z - state.plane.z));
      panel(point.x - 62, point.y - radius - 42, 124, 28, color, 0.82);
      label('BEACON ' + String(ring.index + 1).padStart(2, '0') + '  ' + distance + 'm', point.x, point.y - radius - 28, 13, color, 'center');
      label(String(ring.index + 1), point.x, point.y, clamp(radius * 0.34, 16, 34), PALETTE.text, 'center');
    }
  }

  function drawDrone(drone, cam, time) {
    if (!drone.active || drone.destroyed) return;
    const point = project(drone.x, drone.y, drone.z, cam);
    if (!point) return;
    const scale = clamp(point.scale * 2.4, 0.45, 2.5);
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = PALETTE.droneDark;
    ctx.lineWidth = 2;
    const spin = time * 8;
    for (const [x, y] of [[-15,-7],[15,-7],[-15,7],[15,7]]) {
      ctx.beginPath(); ctx.ellipse(x, y, 8, 2.5, spin, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x * 0.45, y * 0.45); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.fillStyle = PALETTE.drone;
    ctx.beginPath(); ctx.moveTo(0,-11); ctx.lineTo(11,0); ctx.lineTo(0,11); ctx.lineTo(-11,0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffdf7a';
    ctx.beginPath(); ctx.arc(0, 0, 3 + Math.sin(time * 6) * 0.7, 0, TAU); ctx.fill();
    ctx.restore();
    const width = 74 * scale;
    panel(point.x - width / 2, point.y -  thirty() * scale, width, 13, PALETTE.droneDark, 0.8);
    ctx.fillStyle = PALETTE.drone;
    ctx.fillRect(point.x - width / 2 + 2, point.y -  thirty() * scale + 2, (width - 4) * clamp(drone.hp / DRONE.maxHp, 0, 1), 9);
    label('JAMMER ' + Math.max(0, Math.round(drone.hp)) + ' HP', point.x, point.y -  thirty() * scale - 10, 12, PALETTE.drone, 'center');
  }

  function drawTracers(tracers, cam) {
    for (const tracer of tracers) {
      const a = project(tracer.x, tracer.y, tracer.z, cam);
      const b = project(tracer.tx, tracer.ty, tracer.tz, cam);
      if (!a || !b) continue;
      ctx.save();
      ctx.globalAlpha = clamp(tracer.life / tracer.maxLife, 0, 1);
      ctx.strokeStyle = tracer.friendly ? PALETTE.hud : PALETTE.tracer;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles(particles, cam) {
    for (const particle of particles) {
      const point = project(particle.x, particle.y, particle.z, cam);
      if (!point) continue;
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.kind === 'fire' ? PALETTE.fire : particle.kind === 'smoke' ? PALETTE.smoke : PALETTE.hud;
      ctx.beginPath(); ctx.arc(point.x, point.y, clamp(point.scale * 1.3, 1, 12), 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawDamageNumbers(numbers, cam) {
    for (const number of numbers) {
      const point = project(number.x, number.y, number.z, cam);
      if (!point) continue;
      ctx.save(); ctx.globalAlpha = clamp(number.life / number.maxLife, 0, 1);
      ctx.font = 'bold 24px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = PALETTE.panel; ctx.strokeText('-' + number.amount, point.x, point.y);
      ctx.fillStyle = PALETTE.damage; ctx.fillText('-' + number.amount, point.x, point.y);
      ctx.restore();
    }
  }

  function drawPlane(plane, time) {
    const px = W / 2 + plane.roll * 18;
    const py = H * 0.60 + plane.pitch * 44;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-plane.roll * 0.3);
    ctx.scale(1.12, 1.12);
    ctx.save(); ctx.globalAlpha = 0.28; ctx.fillStyle = '#050e18';
    ctx.beginPath(); ctx.ellipse(0, 76, 92, 15, 0, 0, TAU); ctx.fill(); ctx.restore();
    if (plane.throttle > 0.08) {
      const flame = ctx.createLinearGradient(0, 48, 0, 92);
      flame.addColorStop(0, 'rgba(255,238,170,0.9)'); flame.addColorStop(1, 'rgba(255,107,65,0)');
      ctx.fillStyle = flame;
      ctx.beginPath(); ctx.moveTo(-8, 48); ctx.lineTo(0, 88 + plane.throttle * 16); ctx.lineTo(8, 48); ctx.closePath(); ctx.fill();
    }
    const wing = ctx.createLinearGradient(-100, 0, 100, 0);
    wing.addColorStop(0, '#d7e5e7'); wing.addColorStop(0.5, PALETTE.planeWing); wing.addColorStop(1, '#d7e5e7');
    ctx.fillStyle = wing;
    ctx.beginPath(); ctx.moveTo(-104, 4); ctx.lineTo(-22,-13); ctx.lineTo(22,-13); ctx.lineTo(104,4);
    ctx.lineTo(104,15); ctx.lineTo(22,7); ctx.lineTo(-22,7); ctx.lineTo(-104,15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.planeDark;
    ctx.fillRect(-96, 10, 58, 4); ctx.fillRect(38, 10, 58, 4);
    ctx.fillStyle = PALETTE.planeBody;
    ctx.beginPath(); ctx.moveTo(0,-74); ctx.lineTo(13,-40); ctx.lineTo(15,28); ctx.lineTo(8,58);
    ctx.lineTo(-8,58); ctx.lineTo(-15,28); ctx.lineTo(-13,-40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.moveTo(0,-70); ctx.lineTo(5,-38); ctx.lineTo(0,-28); ctx.lineTo(-5,-38); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.planeGlass;
    ctx.beginPath(); ctx.ellipse(0, -35, 8, 14, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, -35, 8, Math.PI, TAU); ctx.stroke();
    ctx.fillStyle = PALETTE.planeWing;
    ctx.beginPath(); ctx.moveTo(-44,40); ctx.lineTo(44,40); ctx.lineTo(44,48); ctx.lineTo(-44,48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.planeDark;
    ctx.beginPath(); ctx.moveTo(0,32); ctx.lineTo(0,62); ctx.lineTo(-13,52); ctx.lineTo(-13,40); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0,32); ctx.lineTo(0,62); ctx.lineTo(13,52); ctx.lineTo(13,40); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d1495b';
    ctx.fillRect(-72, 18, 22, 12); ctx.fillRect(50, 18, 22, 12);
    ctx.fillRect(-3, -4, 6, 20); ctx.fillRect(-10, 3, 20, 6);
    ctx.fillStyle = PALETTE.text; ctx.font = 'bold 10px ' + MONO; ctx.textAlign = 'center'; ctx.fillText('NR-27', 0, 22);
    const blink = Math.sin(time * 5) > 0 ? 1 : 0.35;
    ctx.save(); ctx.globalAlpha = blink; ctx.fillStyle = '#ff5b62'; ctx.beginPath(); ctx.arc(-103, 8, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#65ffb0'; ctx.beginPath(); ctx.arc(103, 8, 4, 0, TAU); ctx.fill(); ctx.restore();
    if (plane.damage > 45) {
      ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = PALETTE.smoke;
      for (let i = 0; i < 4; i += 1) { ctx.beginPath(); ctx.arc(12 + i * 5, 58 + i * 9 + Math.sin(time * 2 + i) * 3, 7 + i * 2, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
    ctx.restore();
    label('NR-27  RESCUE', px, py + 100, 12, PALETTE.textDim, 'center');
  }

  function drawGauge(cx, cy, radius, fraction, name, value, color) {
    panel(cx - radius - 12, cy - radius - 12, radius * 2 + 24, radius * 2 + 24, PALETTE.panelEdge, 0.78);
    ctx.save();
    ctx.strokeStyle = PALETTE.hudDim; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, radius - 7, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, radius - 7, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * clamp(fraction, 0, 1)); ctx.stroke();
    for (let i = 0; i <= 10; i += 1) {
      const angle = Math.PI * 0.75 + Math.PI * 1.5 * i / 10;
      const inner = radius - 17; const outer = radius - 11;
      ctx.strokeStyle = PALETTE.textDim; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer); ctx.stroke();
    }
    const needle = Math.PI * 0.75 + Math.PI * 1.5 * clamp(fraction, 0, 1);
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needle) * (radius - 22), cy + Math.sin(needle) * (radius - 22)); ctx.stroke();
    ctx.restore();
    label(name, cx, cy - 22, 12, PALETTE.textDim, 'center');
    label(value, cx, cy + 10, 20, PALETTE.text, 'center');
  }

  function drawBar(x, y, w, fraction, name, value, color) {
    label(name, x, y - 9, 12, PALETTE.textDim);
    label(value, x + w, y - 9, 12, color, 'right');
    ctx.fillStyle = '#07151d'; ctx.fillRect(x, y, w, 14);
    ctx.fillStyle = color; ctx.fillRect(x + 2, y + 2, (w - 4) * clamp(fraction, 0, 1), 10);
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, 14);
  }

  function drawHorizon(cx, cy, radius, pitch, roll) {
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, radius, 0, TAU); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(-roll * 0.45);
    const offset = pitch * 70;
    ctx.fillStyle = '#6b9fc4'; ctx.fillRect(-radius * 1.5, -radius * 1.5 + offset, radius * 3, radius * 1.5);
    ctx.fillStyle = '#e8f1ed'; ctx.fillRect(-radius * 1.5, offset, radius * 3, radius * 1.5);
    ctx.strokeStyle = PALETTE.text; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-radius, offset); ctx.lineTo(radius, offset); ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = PALETTE.hud; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, radius, 0, TAU); ctx.stroke();
    ctx.strokeStyle = PALETTE.hudWarn; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(cx - 25, cy); ctx.lineTo(cx - 9, cy); ctx.lineTo(cx, cy + 7); ctx.lineTo(cx + 9, cy); ctx.lineTo(cx + 25, cy); ctx.stroke();
  }

  function drawHud(state) {
    const p = state.plane;
    const altitude = Math.max(0, p.y - terrainHeightAt(p.x, p.z));
    const heading = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    const directions = ['N','NE','E','SE','S','SW','W','NW'];
    panel(20, 18, 326, 86);
    label('NORTHSTAR RESCUE', 36, 43, 23, PALETTE.hud);
    label('ALPINE MEDICAL RELIEF  //  RUN 27', 36, 67, 12, PALETTE.textDim);
    for (let i = 0; i < MISSION.ringCount; i += 1) {
      ctx.fillStyle = i < state.ringsPassed ? PALETTE.hud : PALETTE.panelEdge;
      ctx.fillRect(36 + i * 66, 84, 52, 7);
    }
    label('BEACONS ' + state.ringsPassed + '/' + MISSION.ringCount, 330, 88, 11, PALETTE.textDim, 'right');

    panel(W / 2 - 190, 18, 380, 66);
    label(directions[Math.round(heading / 45) % 8] + '  ' + String(Math.round(heading) % 360).padStart(3, '0') + '°', W / 2, 43, 22, PALETTE.text, 'center');
    for (let d = -60; d <= 60; d += 15) {
      const x = W / 2 + d * 2.5;
      ctx.strokeStyle = PALETTE.hudDim; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 61); ctx.lineTo(x, 70); ctx.stroke();
    }
    label('HEADING', W / 2, 78, 10, PALETTE.textDim, 'center');

    panel(W - 306, 18, 286, 86);
    label('SCORE', W - 288, 40, 12, PALETTE.textDim);
    label(String(state.score).padStart(5, '0'), W - 36, 40, 23, PALETTE.text, 'right');
    label('TIME', W - 288, 72, 12, PALETTE.textDim);
    label(Math.ceil(state.timeLeft) + 's', W - 36, 72, 21, state.timeLeft < 20 ? PALETTE.hudWarn : PALETTE.fuel, 'right');

    drawGauge(88, 314, 61, p.speed / PLANE.maxSpeed, 'SPEED', Math.round(p.speed * 1.94) + ' kt', PALETTE.hud);
    drawGauge(W - 88, 314, 61, altitude / 220, 'ALTITUDE', Math.round(altitude * 3.28) + ' ft', PALETTE.hud);

    panel(22, 548, 314, 150);
    label('FLIGHT SYSTEMS', 38, 570, 13, PALETTE.hud);
    drawBar(38, 600, 280, p.throttle, 'THROTTLE', Math.round(p.throttle * 100) + '%', PALETTE.hud);
    drawBar(38, 638, 280, p.fuel / PLANE.maxFuel, 'FUEL', Math.round(p.fuel) + '%', p.fuel < 25 ? PALETTE.hudWarn : PALETTE.fuel);
    drawBar(38, 676, 280, p.damage / PLANE.maxDamage, 'DAMAGE', Math.round(p.damage) + '%', PALETTE.damage);

    drawHorizon(W / 2, 625, 57, p.pitch, p.roll);
    label('ATTITUDE', W / 2, 694, 11, PALETTE.textDim, 'center');

    panel(W - 352, 548, 330, 150);
    label('MISSION // NORTHSTAR RELIEF', W - 334, 570, 13, PALETTE.hud);
    const next = state.rings.find((ring) => !ring.passed);
    if (state.screen === SCREEN_WIN) {
      label('MISSION COMPLETE  ·  GRADE ' + (state.landingGrade || 'A'), W - 334, 600, 15, PALETTE.hud);
      label('Relief delivered  ·  runway 27 secured.', W - 334, 624, 12, PALETTE.textDim, 'left', FONT);
    } else if (next) {
      const distance = Math.round(Math.hypot(next.x - p.x, next.z - p.z));
      label('NEXT  BEACON ' + String(next.index + 1).padStart(2, '0') + '  ·  ' + distance + 'm', W - 334, 600, 16, PALETTE.text);
      label('Fly the amber beacon; watch ridge clearance.', W - 334, 624, 12, PALETTE.textDim, 'left', FONT);
    } else {
      label('ALL BEACONS CLEAR  ·  RETURN TO 27', W - 334, 600, 15, PALETTE.fuel);
      label('Reduce throttle and settle on runway 27.', W - 334, 624, 12, PALETTE.textDim, 'left', FONT);
    }
    label(state.drone.destroyed ? 'JAMMER  //  DOWN' : state.drone.active ? 'JAMMER  //  ACTIVE ' + Math.round(state.drone.hp) + ' HP' : 'JAMMER  //  STANDBY', W - 334, 654, 12, state.drone.active && !state.drone.destroyed ? PALETTE.drone : PALETTE.textDim);
    label('W/S THR  ·  MOUSE/I-K PITCH  ·  A-D ROLL  ·  F FIRE', W - 334, 680, 10, PALETTE.textDim);

    if (next) {
      const angle = Math.atan2(next.x - p.x, next.z - p.z) - p.heading;
      const x = W / 2 + Math.sin(angle) * 150;
      const y = 154;
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = PALETTE.hud;
      ctx.beginPath(); ctx.moveTo(0,-10); ctx.lineTo(8,7); ctx.lineTo(-8,7); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    if (p.stall) label('STALL  //  LOWER THE NOSE', W / 2, 246, 22, PALETTE.hudWarn, 'center');
    if (state.messageTimer > 0 && state.message) {
      panel(W / 2 - 236, 122, 472, 40, PALETTE.hud, 0.9);
      label(state.message, W / 2, 142, 16, PALETTE.hud, 'center');
    }
  }

  function drawOverlay(state, screen, best) {
    if (screen === SCREEN_TITLE) {
      panel(W / 2 - 282, 126, 564, 116, PALETTE.hud, 0.9);
      label('NORTHSTAR RESCUE', W / 2, 151, 28, PALETTE.hud, 'center', FONT);
      label('Clear three medical beacons, then land the relief plane on runway 27.', W / 2, 181, 15, PALETTE.text, 'center', FONT);
      label('W/S throttle  ·  mouse or I/K pitch  ·  A/D roll  ·  F fire', W / 2, 205, 12, PALETTE.textDim, 'center');
      label('SPACE / CLICK TO LAUNCH', W / 2, 228, 14, PALETTE.fuel, 'center');
    } else if (screen === SCREEN_WIN) {
      panel(W / 2 - 280, 126, 560, 150, PALETTE.hud, 0.92);
      label('RELIEF DELIVERED', W / 2, 153, 27, PALETTE.hud, 'center', FONT);
      label('RUNWAY 27  //  MISSION COMPLETE', W / 2, 181, 15, PALETTE.text, 'center');
      label('SCORE ' + state.score + '   ·   FUEL ' + Math.round(state.plane.fuel) + '%   ·   TIME ' + Math.ceil(state.timeLeft) + 's   ·   BEST ' + best, W / 2, 207, 14, PALETTE.fuel, 'center');
      label('LANDING GRADE ' + (state.landingGrade || 'A') + '   ·   DAMAGE ' + Math.round(state.plane.damage) + '%   ·   BEACONS ' + state.ringsPassed + '/' + MISSION.ringCount, W / 2, 232, 13, PALETTE.text, 'center');
      label('SPACE / CLICK TO FLY AGAIN', W / 2, 258, 13, PALETTE.textDim, 'center');
    } else if (screen === SCREEN_OVER) {
      panel(W / 2 - 260, 126, 520, 112, PALETTE.hudWarn, 0.92);
      label('RESCUE FAILED', W / 2, 153, 27, PALETTE.hudWarn, 'center', FONT);
      label(state.message || 'The alpine terrain wins this round.', W / 2, 183, 16, PALETTE.text, 'center', FONT);
      label('BEACONS ' + state.ringsPassed + '/' + MISSION.ringCount + '  ·  SCORE ' + state.score + '  ·  SPACE TO RETRY', W / 2, 214, 13, PALETTE.textDim, 'center');
    } else if (screen === SCREEN_PAUSED) {
      panel(W / 2 - 170, 126, 340, 70, PALETTE.hud, 0.9);
      label('PAUSED', W / 2, 153, 25, PALETTE.hud, 'center');
      label('P / ESC TO RESUME', W / 2, 180, 13, PALETTE.textDim, 'center');
    }
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.skyTop; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    const cam = cameraFor(state);
    drawSky(cam, state.elapsed);
    drawMountains(cam);
    drawTerrain(cam);
    drawRunway(cam);
    const rings = state.rings.map((ring) => ({ ring, point: project(ring.x, ring.y, ring.z, cam) }))
      .filter((item) => item.point).sort((a, b) => b.point.depth - a.point.depth);
    for (const item of rings) drawRing(item.ring, cam, state);
    drawDrone(state.drone, cam, state.elapsed);
    drawTracers(state.tracers, cam);
    drawParticles(state.particles, cam);
    drawPlane(state.plane, state.elapsed);
    drawDamageNumbers(state.damageNumbers, cam);
    drawHud(state);
    drawOverlay(state, screen, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
