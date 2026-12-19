// Canvas presentation for Solara: projected desert terrain, a detailed solar
// courier, thermal gates, raider effects and large readable flight instruments.
import { FONT, MISSION, MONO, PALETTE, PLANE, RAIDER, VIEW } from './config.js';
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
    const dx = wx - cam.x, dy = wy - cam.y, dz = wz - cam.z;
    const rx = dx * cam.cos - dz * cam.sin;
    const rz = dx * cam.sin + dz * cam.cos;
    if (rz < 2) return null;
    const f = VIEW.fov / rz;
    return { x: W / 2 + rx * f, y: H * 0.43 - dy * f + cam.pitch * 90,
      scale: f, depth: rz };
  }

  function cameraFor(state) {
    const p = state.plane;
    return { x: p.x - Math.sin(p.heading) * VIEW.camBack,
      y: p.y + VIEW.camUp, z: p.z - Math.cos(p.heading) * VIEW.camBack,
      heading: p.heading, pitch: p.pitch, cos: Math.cos(p.heading), sin: Math.sin(p.heading) };
  }

  function panel(x, y, w, h, edge = PALETTE.panelEdge, alpha = 0.9) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 12, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - 12);
    ctx.lineTo(x + w - 12, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + 12);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function label(text, x, y, size = 16, color = PALETTE.text, align = 'left', font = MONO) {
    ctx.fillStyle = color;
    ctx.font = (size >= 22 ? 'bold ' : '') + size + 'px ' + font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function poly(points, fill, stroke = null, width = 1) {
    if (points.some((p) => !p)) return;
    ctx.beginPath(); ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function drawSky(cam, time) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.43, PALETTE.skyMid);
    sky.addColorStop(0.75, PALETTE.skyLow);
    sky.addColorStop(1, PALETTE.horizon);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const sunX = W * 0.76 - cam.heading * 180;
    const sunY = H * 0.22 + cam.pitch * 75;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255,246,196,0.95)');
    glow.addColorStop(0.25, 'rgba(255,214,143,0.48)');
    glow.addColorStop(1, 'rgba(255,190,120,0)');
    ctx.fillStyle = glow; ctx.fillRect(sunX - 190, sunY - 190, 380, 380);
    ctx.fillStyle = PALETTE.sun; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, TAU); ctx.fill();
    ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = '#ffe7c2';
    for (let i = 0; i < 6; i += 1) {
      const x = ((i * 271 + time * (2 + i)) % (W + 400)) - 200;
      const y = 82 + (i % 3) * 48;
      ctx.beginPath(); ctx.ellipse(x, y, 110 + i * 9, 11 + (i % 2) * 4, -0.05, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 65, y - 8, 62, 9, 0.04, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawMesas(cam) {
    const layers = [
      { base: 0.40, height: 150, width: 330, color: PALETTE.farMesa, drift: 0.10 },
      { base: 0.45, height: 180, width: 290, color: PALETTE.midMesa, drift: 0.20 },
      { base: 0.50, height: 155, width: 250, color: PALETTE.nearMesa, drift: 0.34 },
    ];
    for (let l = 0; l < layers.length; l += 1) {
      const layer = layers[l];
      const offset = cam.heading * W * layer.drift + cam.x * layer.drift + cam.z * layer.drift * 0.12;
      const shift = ((offset % layer.width) + layer.width) % layer.width;
      const base = H * layer.base + cam.pitch * 90;
      for (let i = -2; i < Math.ceil(W / layer.width) + 2; i += 1) {
        const id = i + Math.floor(offset / layer.width);
        const x = i * layer.width - shift;
        const h = layer.height * (0.65 + 0.35 * (0.5 + 0.5 * Math.sin(id * 1.73 + l)));
        const w = layer.width;
        ctx.fillStyle = layer.color;
        ctx.beginPath();
        ctx.moveTo(x, base); ctx.lineTo(x + w * 0.12, base - h * 0.32);
        ctx.lineTo(x + w * 0.25, base - h * 0.38); ctx.lineTo(x + w * 0.34, base - h * 0.88);
        ctx.lineTo(x + w * 0.42, base - h); ctx.lineTo(x + w * 0.67, base - h);
        ctx.lineTo(x + w * 0.75, base - h * 0.82); ctx.lineTo(x + w * 0.84, base - h * 0.76);
        ctx.lineTo(x + w * 0.93, base - h * 0.25); ctx.lineTo(x + w, base);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(55,31,48,0.20)';
        ctx.beginPath(); ctx.moveTo(x + w * 0.42, base - h); ctx.lineTo(x + w * 0.67, base - h);
        ctx.lineTo(x + w * 0.75, base - h * 0.82); ctx.lineTo(x + w * 0.60, base - h * 0.70);
        ctx.lineTo(x + w * 0.52, base); ctx.lineTo(x + w * 0.34, base); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(255,205,147,0.28)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + w * 0.34, base - h * 0.88); ctx.lineTo(x + w * 0.42, base - h);
        ctx.lineTo(x + w * 0.67, base - h); ctx.lineTo(x + w * 0.75, base - h * 0.82); ctx.stroke();
        ctx.strokeStyle = 'rgba(71,38,50,0.25)'; ctx.lineWidth = 1;
        for (let s = 1; s < 4; s += 1) {
          const yy = base - h * (0.18 + s * 0.16);
          ctx.beginPath(); ctx.moveTo(x + w * 0.18, yy); ctx.lineTo(x + w * 0.86, yy + 3); ctx.stroke();
        }
      }
    }
  }

  function terrainPoint(cam, depth, side) {
    const wx = cam.x + Math.sin(cam.heading) * depth + Math.cos(cam.heading) * side;
    const wz = cam.z + Math.cos(cam.heading) * depth - Math.sin(cam.heading) * side;
    return project(wx, terrainHeightAt(wx, wz), wz, cam);
  }

  function drawTerrain(cam) {
    const horizon = H * 0.43 + cam.pitch * 90;
    const ground = ctx.createLinearGradient(0, horizon, 0, H);
    ground.addColorStop(0, '#e7b478'); ground.addColorStop(0.5, PALETTE.sand);
    ground.addColorStop(1, PALETTE.sandDark);
    ctx.fillStyle = ground; ctx.fillRect(0, horizon, W, H - horizon);
    const depths = [900, 650, 460, 330, 240, 170, 120, 85, 58, 38, 24];
    const sides = [-700, -480, -320, -200, -110, 0, 110, 200, 320, 480, 700];
    const rows = depths.map((depth) => sides.map((side) => terrainPoint(cam, depth, side)));
    for (let r = 0; r < rows.length - 1; r += 1) {
      for (let c = 0; c < sides.length - 1; c += 1) {
        const points = [rows[r][c], rows[r][c + 1], rows[r + 1][c + 1], rows[r + 1][c]];
        const light = (r + c) % 4 === 0 ? PALETTE.sandLight : (r + c) % 4 === 1 ? PALETTE.sand : '#cf8e60';
        poly(points, light, 'rgba(130,75,58,0.16)', 1);
      }
      if (r % 2 === 0) {
        ctx.strokeStyle = 'rgba(255,222,158,0.38)'; ctx.lineWidth = 2;
        ctx.beginPath();
        let started = false;
        for (const point of rows[r]) {
          if (!point) { started = false; continue; }
          if (!started) { ctx.moveTo(point.x, point.y); started = true; }
          else ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
      }
    }
    const haze = ctx.createLinearGradient(0, horizon - 20, 0, horizon + 150);
    haze.addColorStop(0, 'rgba(255,218,164,0.65)'); haze.addColorStop(1, 'rgba(255,218,164,0)');
    ctx.fillStyle = haze; ctx.fillRect(0, horizon - 20, W, 170);
  }

  function drawRunway(cam, runway) {
    const half = runway.width / 2;
    function point(x, z) { return project(x, terrainHeightAt(x, z) + 0.22, z, cam); }
    function quad(x1, x2, z1, z2, color) {
      poly([point(x1, z1), point(x2, z1), point(x2, z2), point(x1, z2)], color);
    }
    for (let z = runway.start; z < runway.end; z += 20) {
      const end = Math.min(runway.end, z + 20);
      quad(-half, half, z, end, Math.floor(z / 20) % 2 ? '#263b48' : '#2d4652');
      quad(-half, -half + 1.2, z, end, PALETTE.runwayEdge);
      quad(half - 1.2, half, z, end, PALETTE.runwayEdge);
    }
    for (let z = runway.start + 12; z < runway.end - 10; z += 38) {
      quad(-0.8, 0.8, z, Math.min(runway.end, z + 19), PALETTE.runwayLine);
    }
    for (const z of [runway.start + 8, runway.end - 14]) {
      for (let x = -half + 5; x < half - 4; x += 7) quad(x, x + 3.5, z, z + 6, PALETTE.runwayLine);
    }
    for (let z = runway.start; z < runway.end; z += 40) {
      for (const side of [-half - 3, half + 3]) {
        const light = point(side, z);
        if (light) {
          ctx.fillStyle = '#ffe49a'; ctx.beginPath();
          ctx.arc(light.x, light.y, clamp(light.scale * 0.4, 1.5, 5), 0, TAU); ctx.fill();
        }
      }
    }
    const middle = (runway.start + runway.end) / 2;
    const marker = point(0, middle);
    if (marker && marker.scale > 1.1) {
      label(runway.name, marker.x, marker.y, clamp(marker.scale * 2.5, 18, 36), PALETTE.runwayLine, 'center');
    }
  }

  function drawProps(cam) {
    const props = [
      { x: -72, z: 150, kind: 'solar' }, { x: 78, z: 180, kind: 'solar' },
      { x: -85, z: 980, kind: 'solar' }, { x: 85, z: 1080, kind: 'solar' },
      { x: -150, z: 360, kind: 'rock' }, { x: 170, z: 630, kind: 'rock' },
      { x: -190, z: 840, kind: 'rock' },
    ];
    for (const prop of props) {
      const p = project(prop.x, terrainHeightAt(prop.x, prop.z) + 2, prop.z, cam);
      if (!p || p.scale < 0.5) continue;
      const s = clamp(p.scale * 2.2, 0.5, 2.5);
      ctx.save(); ctx.translate(p.x, p.y); ctx.scale(s, s);
      if (prop.kind === 'solar') {
        ctx.strokeStyle = '#5b4a42'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 18); ctx.stroke();
        poly([{x:-25,y:0},{x:25,y:0},{x:18,y:-14},{x:-18,y:-14}], PALETTE.solar, '#8bd4d2', 1);
        ctx.strokeStyle = PALETTE.solarLight; ctx.lineWidth = 1;
        for (let i = -15; i <= 15; i += 10) { ctx.beginPath(); ctx.moveTo(i, -1); ctx.lineTo(i * 0.75, -13); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(-22, -7); ctx.lineTo(22, -7); ctx.stroke();
      } else {
        ctx.fillStyle = '#80515048';
        ctx.beginPath(); ctx.moveTo(-22, 4); ctx.lineTo(-12, -18); ctx.lineTo(4, -26);
        ctx.lineTo(20, -8); ctx.lineTo(26, 4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#a6674f';
        ctx.beginPath(); ctx.moveTo(-18, 2); ctx.lineTo(-8, -15); ctx.lineTo(3, -20);
        ctx.lineTo(12, -5); ctx.lineTo(18, 2); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawThermalGate(gate, cam, state) {
    const point = project(gate.x, gate.y, gate.z, cam);
    if (!point) return;
    const radius = gate.radius * point.scale;
    if (radius < 4 || radius > 1500) return;
    const color = gate.passed ? PALETTE.gatePassed : gate.index === state.gatesPassed ? PALETTE.gate : PALETTE.gateHot;
    ctx.save(); ctx.translate(point.x, point.y); ctx.scale(1, 0.78);
    const glow = ctx.createRadialGradient(0, 0, radius * 0.3, 0, 0, radius * 1.25);
    glow.addColorStop(0, 'rgba(99,243,212,0)');
    glow.addColorStop(0.75, gate.passed ? 'rgba(123,169,159,0.08)' : 'rgba(99,243,212,0.22)');
    glow.addColorStop(1, 'rgba(99,243,212,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, radius * 1.25, 0, TAU); ctx.fill();
    ctx.fillStyle = gate.passed ? 'rgba(123,169,159,0.05)' : 'rgba(99,243,212,0.07)';
    ctx.beginPath(); ctx.arc(0, 0, radius * 0.88, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(20,43,58,0.8)'; ctx.lineWidth = Math.max(7, radius * 0.13);
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = Math.max(4, radius * 0.065);
    ctx.beginPath(); ctx.arc(0, 0, radius, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#e8fff2'; ctx.lineWidth = Math.max(1.5, radius * 0.018);
    ctx.setLineDash([Math.max(8, radius * 0.18), Math.max(5, radius * 0.1)]);
    ctx.beginPath(); ctx.arc(0, 0, radius * 0.88, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    for (let i = 0; i < 4; i += 1) {
      const a = i * Math.PI / 2;
      ctx.fillStyle = color; ctx.beginPath();
      ctx.arc(Math.cos(a) * radius, Math.sin(a) * radius, clamp(radius * 0.045, 3, 9), 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (!gate.passed && gate.index === state.gatesPassed && radius > 15) {
      const distance = Math.round(Math.hypot(gate.x - state.plane.x, gate.z - state.plane.z));
      const tagX = clamp(point.x, 270, W - 270);
      const tagY = clamp(point.y - radius * 0.78 - 42, 215, H - 210);
      panel(tagX - 112, tagY - 23, 224, 46, color, 0.94);
      label('THERMAL ' + String(gate.index + 1).padStart(2, '0') + '  ·  ' + distance + 'M',
        tagX, tagY - 7, 16, color, 'center');
      label(gate.index === state.gatesPassed ? 'SOLAR +30  /  HEAT -18' : 'STANDBY',
        tagX, tagY + 12, 12, PALETTE.text, 'center');
    }
  }

  function drawRaider(raider, cam, time) {
    if (!raider.active || raider.destroyed) return;
    const point = project(raider.x, raider.y, raider.z, cam);
    if (!point) return;
    const s = clamp(point.scale * 1.8, 0.65, 2.3);
    ctx.save(); ctx.translate(point.x, point.y); ctx.scale(s, s);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
    glow.addColorStop(0, 'rgba(239,91,103,0.35)'); glow.addColorStop(1, 'rgba(239,91,103,0)');
    ctx.fillStyle = glow; ctx.fillRect(-42, -42, 84, 84);
    ctx.strokeStyle = PALETTE.raiderDark; ctx.lineWidth = 3;
    for (const [x, y] of [[-19,-9],[19,-9],[-19,9],[19,9]]) {
      ctx.beginPath(); ctx.ellipse(x, y, 10, 3, time * 9, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x * 0.4, y * 0.4); ctx.lineTo(x, y); ctx.stroke();
    }
    ctx.fillStyle = PALETTE.raider;
    ctx.beginPath(); ctx.moveTo(0,-14); ctx.lineTo(14,0); ctx.lineTo(0,14); ctx.lineTo(-14,0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffdf7a'; ctx.beginPath(); ctx.arc(0, 0, 4 + Math.sin(time * 7), 0, TAU); ctx.fill();
    ctx.restore();
    const width = clamp(94 * s, 70, 170);
    panel(point.x - width / 2, point.y - 42 * s, width, 14, PALETTE.raiderDark, 0.86);
    ctx.fillStyle = PALETTE.raider; ctx.fillRect(point.x - width / 2 + 2, point.y - 42 * s + 2,
      (width - 4) * clamp(raider.hp / RAIDER.maxHp, 0, 1), 10);
    label('RAIDER  ' + Math.max(0, Math.round(raider.hp)) + ' HP', point.x, point.y - 42 * s - 13,
      15, '#ff9a9a', 'center');
  }

  function drawTracers(tracers, cam) {
    for (const tracer of tracers) {
      const a = project(tracer.x, tracer.y, tracer.z, cam);
      const b = project(tracer.tx, tracer.ty, tracer.tz, cam);
      if (!a || !b) continue;
      ctx.save(); ctx.globalAlpha = clamp(tracer.life / tracer.maxLife, 0, 1);
      ctx.strokeStyle = tracer.friendly ? PALETTE.gate : PALETTE.tracer;
      ctx.lineWidth = tracer.friendly ? 4 : 3;
      ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10;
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
      ctx.fillStyle = particle.kind === 'fire' ? '#ff7b42' : particle.kind === 'smoke' ? PALETTE.smoke :
        particle.kind === 'vent' ? '#d9f4ef' : PALETTE.gate;
      ctx.beginPath(); ctx.arc(point.x, point.y, clamp(point.scale * (particle.kind === 'vent' ? 2 : 1.1), 1, 14), 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  function drawDamageNumbers(numbers, cam) {
    for (const number of numbers) {
      const point = project(number.x, number.y, number.z, cam);
      if (!point) continue;
      ctx.save(); ctx.globalAlpha = clamp(number.life / number.maxLife, 0, 1);
      ctx.font = 'bold 27px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = PALETTE.panel;
      const text = '-' + number.amount;
      ctx.strokeText(text, point.x, point.y);
      ctx.fillStyle = number.kind === 'hit' ? PALETTE.gate : PALETTE.warning;
      ctx.fillText(text, point.x, point.y); ctx.restore();
    }
  }

  function drawAircraft(state, time) {
    const p = state.plane;
    const px = W / 2 + p.roll * 22;
    const py = H * 0.665 + p.pitch * 45;
    ctx.save(); ctx.translate(px, py); ctx.rotate(-p.roll * 0.24); ctx.scale(1.08, 1.08);
    if (p.onGround) {
      ctx.fillStyle = 'rgba(63,38,45,0.28)'; ctx.beginPath(); ctx.ellipse(0, 112, 142, 15, 0, 0, TAU); ctx.fill();
    }
    // Wingtip vapor and the broad solar wing make the chase aircraft readable.
    ctx.strokeStyle = 'rgba(255,244,214,0.35)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-188, 12); ctx.lineTo(-245, 28); ctx.moveTo(188, 12); ctx.lineTo(245, 28); ctx.stroke();
    ctx.fillStyle = '#6e3e46';
    ctx.beginPath(); ctx.moveTo(-18,-28); ctx.lineTo(-190,4); ctx.lineTo(-198,25);
    ctx.lineTo(-42,31); ctx.lineTo(0,17); ctx.lineTo(42,31); ctx.lineTo(198,25);
    ctx.lineTo(190,4); ctx.lineTo(18,-28); ctx.closePath(); ctx.fill();
    const wing = ctx.createLinearGradient(0, -30, 0, 32);
    wing.addColorStop(0, '#fff1d2'); wing.addColorStop(0.55, PALETTE.wing); wing.addColorStop(1, '#c88f72');
    ctx.fillStyle = wing;
    ctx.beginPath(); ctx.moveTo(-16,-30); ctx.lineTo(-184,2); ctx.lineTo(-190,17);
    ctx.lineTo(-40,22); ctx.lineTo(0,10); ctx.lineTo(40,22); ctx.lineTo(190,17);
    ctx.lineTo(184,2); ctx.lineTo(16,-30); ctx.closePath(); ctx.fill();
    // Blue photovoltaic cells with fine bus lines, original aircraft livery.
    for (const side of [-1, 1]) {
      ctx.fillStyle = PALETTE.solar;
      ctx.beginPath(); ctx.moveTo(side * 42, -12); ctx.lineTo(side * 164, 5);
      ctx.lineTo(side * 167, 14); ctx.lineTo(side * 45, 10); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = PALETTE.solarLight; ctx.lineWidth = 1;
      for (let i = 0; i < 6; i += 1) {
        const x = side * (55 + i * 19);
        ctx.beginPath(); ctx.moveTo(x, -7 + i * 1.8); ctx.lineTo(x + side * 3, 11); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(side * 45, 0); ctx.lineTo(side * 165, 10); ctx.stroke();
      ctx.fillStyle = PALETTE.plane;
      ctx.beginPath(); ctx.moveTo(side * 174, 3); ctx.lineTo(side * 190, 5);
      ctx.lineTo(side * 190, 17); ctx.lineTo(side * 169, 14); ctx.closePath(); ctx.fill();
    }
    // Twin nacelles and spinning propeller discs.
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#354b58'; ctx.beginPath(); ctx.ellipse(side * 82, 3, 15, 28, side * 0.08, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e9d7b8'; ctx.beginPath(); ctx.ellipse(side * 82, -3, 11, 22, side * 0.08, 0, TAU); ctx.fill();
      ctx.fillStyle = PALETTE.planeDark; ctx.beginPath(); ctx.ellipse(side * 82, -18, 8, 9, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(41, 60, 72,0.65)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(side * 82, -20, 21, 7, time * 9, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#6d5150'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(side * 28, 38); ctx.lineTo(side * 94, 20); ctx.stroke();
    }
    // Tailplane, fin, fuselage and glazed cockpit.
    ctx.fillStyle = '#6e3e46';
    ctx.beginPath(); ctx.moveTo(-15,54); ctx.lineTo(-78,72); ctx.lineTo(-82,84);
    ctx.lineTo(0,78); ctx.lineTo(82,84); ctx.lineTo(78,72); ctx.lineTo(15,54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.wing;
    ctx.beginPath(); ctx.moveTo(-14,51); ctx.lineTo(-75,68); ctx.lineTo(-77,76);
    ctx.lineTo(0,71); ctx.lineTo(77,76); ctx.lineTo(75,68); ctx.lineTo(14,51); ctx.closePath(); ctx.fill();
    const body = ctx.createLinearGradient(-25, 0, 25, 0);
    body.addColorStop(0, PALETTE.planeDark); body.addColorStop(0.35, PALETTE.plane);
    body.addColorStop(0.62, PALETTE.planeLight); body.addColorStop(1, '#a94f49');
    ctx.fillStyle = '#293f4d';
    ctx.beginPath(); ctx.moveTo(0,-116); ctx.lineTo(20,-65); ctx.lineTo(26,38);
    ctx.lineTo(16,91); ctx.lineTo(-16,91); ctx.lineTo(-26,38); ctx.lineTo(-20,-65); ctx.closePath(); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(0,-110); ctx.lineTo(17,-62); ctx.lineTo(22,36);
    ctx.lineTo(13,85); ctx.lineTo(-13,85); ctx.lineTo(-22,36); ctx.lineTo(-17,-62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.glass;
    ctx.beginPath(); ctx.moveTo(0,-88); ctx.lineTo(13,-60); ctx.lineTo(12,-35);
    ctx.lineTo(-12,-35); ctx.lineTo(-13,-60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4b9eaa';
    ctx.beginPath(); ctx.moveTo(1,-84); ctx.lineTo(11,-59); ctx.lineTo(10,-39); ctx.lineTo(1,-40); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fff7df'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0,-83); ctx.lineTo(0,-36); ctx.stroke();
    ctx.fillStyle = '#fff0d0'; ctx.fillRect(-13, 10, 26, 8); ctx.fillRect(-4, 0, 8, 28);
    ctx.fillStyle = PALETTE.planeDark;
    ctx.beginPath(); ctx.moveTo(-10,84); ctx.lineTo(-6,40); ctx.lineTo(0,10);
    ctx.lineTo(6,40); ctx.lineTo(10,84); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f7b47f';
    ctx.beginPath(); ctx.moveTo(0,14); ctx.lineTo(6,42); ctx.lineTo(6,76); ctx.lineTo(0,83); ctx.closePath(); ctx.fill();
    label('SL-09', 0, 94, 11, '#fff0d0', 'center');
    if (p.onGround) {
      ctx.strokeStyle = '#3c4650'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-15,72); ctx.lineTo(-22,105); ctx.moveTo(15,72); ctx.lineTo(22,105); ctx.stroke();
      ctx.fillStyle = '#252f38';
      for (const x of [-22, 22]) { ctx.beginPath(); ctx.arc(x, 106, 7, 0, TAU); ctx.fill(); }
    }
    const blink = Math.sin(time * 5) > 0 ? 1 : 0.35;
    ctx.globalAlpha = blink; ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(-190, 17, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#63f3d4'; ctx.beginPath(); ctx.arc(190, 17, 5, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    if (p.hull < 60) {
      ctx.globalAlpha = 0.45; ctx.fillStyle = '#5d5150';
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath(); ctx.arc(20 + i * 9, 88 + i * 10 + Math.sin(time * 2 + i) * 3, 8 + i * 2, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (state.ventTimer > 0) {
      ctx.strokeStyle = 'rgba(217,244,239,0.85)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-22, 44); ctx.lineTo(-65, 78); ctx.moveTo(22, 44); ctx.lineTo(65, 78); ctx.stroke();
    }
    ctx.restore();
  }

  function drawBar(x, y, w, fraction, name, value, color) {
    label(name, x, y - 12, 15, PALETTE.textDim);
    label(value, x + w, y - 12, 16, color, 'right');
    ctx.fillStyle = '#081c29'; ctx.fillRect(x, y, w, 14);
    ctx.fillStyle = color; ctx.fillRect(x + 2, y + 2, (w - 4) * clamp(fraction, 0, 1), 10);
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, 14);
  }

  function drawGauge(x, y, name, value, unit, fraction, color) {
    panel(x, y, 224, 174, PALETTE.panelEdge, 0.92);
    label(name, x + 18, y + 23, 15, PALETTE.textDim);
    const cx = x + 112, cy = y + 83, radius = 48;
    ctx.strokeStyle = '#39515b'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * clamp(fraction, 0, 1))); ctx.stroke();
    for (let i = 0; i <= 8; i += 1) {
      const a = Math.PI * (0.75 + i * 0.1875);
      ctx.strokeStyle = PALETTE.textDim; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 37, cy + Math.sin(a) * 37);
      ctx.lineTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44); ctx.stroke();
    }
    const needle = Math.PI * (0.75 + 1.5 * clamp(fraction, 0, 1));
    ctx.strokeStyle = PALETTE.text; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(needle) * 34, cy + Math.sin(needle) * 34); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, TAU); ctx.fill();
    label(String(value), cx, y + 145, 28, PALETTE.text, 'center');
    label(unit, x + 202, y + 147, 14, color, 'right');
  }

  function drawHud(state, screen) {
    const p = state.plane;
    const altitude = Math.max(0, p.y - terrainHeightAt(p.x, p.z));
    const heading = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    const directions = ['N','NE','E','SE','S','SW','W','NW'];
    const next = state.gates.find((gate) => !gate.passed);
    panel(22, 18, 340, 106, PALETTE.panelEdge, 0.94);
    label('SOLARA // SUNLINE', 40, 43, 24, PALETTE.text, 'left', FONT);
    label('THERMAL COURIER 09', 40, 68, 15, PALETTE.hud);
    label('GATES', 40, 99, 15, PALETTE.textDim);
    label(state.gatesPassed + ' / ' + MISSION.gateCount, 340, 98, 25, PALETTE.text, 'right');
    for (let i = 0; i < MISSION.gateCount; i += 1) {
      ctx.fillStyle = i < state.gatesPassed ? PALETTE.gate : '#49616a';
      ctx.fillRect(125 + i * 42, 94, 30, 9);
    }
    panel(W / 2 - 170, 18, 340, 92, PALETTE.panelEdge, 0.94);
    label('HEADING', W / 2, 37, 14, PALETTE.textDim, 'center');
    label(directions[Math.round(heading / 45) % 8] + '  ' + String(Math.round(heading) % 360).padStart(3, '0') + '°',
      W / 2, 67, 30, PALETTE.text, 'center');
    ctx.strokeStyle = PALETTE.hud; ctx.lineWidth = 2; ctx.beginPath();
    for (let d = -60; d <= 60; d += 15) {
      const x = W / 2 + d * 1.9; ctx.moveTo(x, 94); ctx.lineTo(x, d === 0 ? 82 : 88);
    }
    ctx.stroke();
    panel(W - 322, 18, 300, 106, PALETTE.panelEdge, 0.94);
    label('TIME LEFT', W - 304, 42, 14, PALETTE.textDim);
    label('SCORE', W - 40, 42, 14, PALETTE.textDim, 'right');
    const seconds = Math.max(0, Math.ceil(state.timeLeft));
    label(Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0'), W - 304, 78, 31,
      state.timeLeft < 20 ? PALETTE.warning : PALETTE.hud);
    label(String(state.score).padStart(6, '0'), W - 40, 78, 25, PALETTE.text, 'right');
    label('SOLAR FLIGHT // OFFLINE', W - 304, 105, 12, PALETTE.textDim);

    drawGauge(22, 184, 'AIRSPEED', Math.round(p.speed * 1.94), 'KT', p.speed / PLANE.maxSpeed, PALETTE.gate);
    drawGauge(W - 246, 184, 'ALTITUDE', Math.round(altitude * 3.28), 'FT', altitude / 220, PALETTE.hud);

    panel(22, 500, 340, 190, PALETTE.panelEdge, 0.94);
    label('FLIGHT SYSTEMS', 40, 523, 16, PALETTE.hud);
    drawBar(40, 560, 304, p.battery / PLANE.maxBattery, 'SOLAR RESERVE', Math.round(p.battery) + '%',
      p.battery < 25 ? PALETTE.warning : PALETTE.gate);
    drawBar(40, 610, 304, p.heat / PLANE.maxHeat, 'CORE HEAT', Math.round(p.heat) + '%',
      p.heat > 80 ? PALETTE.warning : PALETTE.hud);
    drawBar(40, 660, 304, p.hull / PLANE.maxHull, 'HULL', Math.round(p.hull) + '%',
      p.hull < 45 ? PALETTE.warning : PALETTE.good);
    label('VENT', 40, 682, 12, PALETTE.textDim);
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < state.coolant ? PALETTE.gate : '#49616a';
      ctx.fillRect(92 + i * 25, 675, 17, 10);
    }

    panel(W - 362, 500, 340, 190, PALETTE.panelEdge, 0.94);
    let phase = 'THERMAL RUN';
    let objective = next ? 'THERMAL ' + String(next.index + 1).padStart(2, '0') + '  ·  ' +
      Math.round(Math.hypot(next.x - p.x, next.z - p.z)) + 'M' : 'RUNWAY 09  ·  LAND';
    if (screen === SCREEN_WIN) { phase = 'COMPLETE'; objective = 'SUNLINE DELIVERED'; }
    else if (screen === SCREEN_OVER) { phase = 'ABORTED'; objective = 'COURIER LOST'; }
    else if (!next) { phase = 'FINAL APPROACH'; }
    label('MISSION // ' + phase, W - 344, 523, 15, screen === SCREEN_OVER ? PALETTE.warning : PALETTE.hud);
    label(objective, W - 344, 553, 20, PALETTE.text);
    label('WIN  3 GATES + LAND < 132 KT', W - 344, 582, 14, PALETTE.good);
    label('LOSE  TIME / HULL / TERRAIN', W - 344, 605, 14, '#ffb09f');
    const raider = state.raider.destroyed ? 'DOWN' : state.raider.active ? 'ACTIVE  ' + Math.round(state.raider.hp) + ' HP' : 'STANDBY';
    label('RAIDER  //  ' + raider, W - 344, 635, 15,
      state.raider.active && !state.raider.destroyed ? '#ff9a9a' : PALETTE.textDim);
    label('E VENT  ·  F FIRE  ·  0.7S RAIDER CYCLE', W - 344, 662, 13, PALETTE.textDim);
    label('BATTERY +30 / GATE  ·  HEAT -18 / GATE', W - 344, 682, 12, PALETTE.gate);

    panel(W / 2 - 260, 674, 520, 30, PALETTE.panelEdge, 0.9);
    label('W/S THROTTLE  ·  A/D BANK  ·  I/K PITCH  ·  MOUSE STEER', W / 2, 689, 13, PALETTE.text, 'center');
    if (next && screen === SCREEN_PLAY) {
      const angle = Math.atan2(next.x - p.x, next.z - p.z) - p.heading;
      const x = W / 2 + Math.sin(angle) * 190;
      ctx.save(); ctx.translate(x, 174); ctx.rotate(angle); ctx.fillStyle = PALETTE.gate;
      ctx.beginPath(); ctx.moveTo(0,-10); ctx.lineTo(9,8); ctx.lineTo(-9,8); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    const critical = p.heat > 80 || p.stall;
    if (state.messageTimer > 0 && state.message && screen === SCREEN_PLAY && !critical) {
      const warning = p.hull < 35;
      panel(W / 2 - 250, 128, 500, 36, warning ? PALETTE.warning : PALETTE.gate, 0.95);
      label(state.message, W / 2, 146, 16, warning ? PALETTE.warning : PALETTE.gate, 'center');
    }
    if (critical && screen === SCREEN_PLAY) {
      panel(W / 2 - 250, 128, 500, 36, PALETTE.warning, 0.96);
      label(p.stall ? 'STALL // LOWER THE NOSE' : 'HEAT CRITICAL // E TO VENT', W / 2, 146, 16, PALETTE.warning, 'center');
    }
  }

  function drawOverlay(state, screen, best) {
    if (screen === SCREEN_TITLE) {
      panel(W / 2 - 270, 164, 540, 176, PALETTE.hud, 0.95);
      label('SOLARA', W / 2, 198, 44, PALETTE.text, 'center', FONT);
      label('SUNLINE COURIER', W / 2, 234, 21, PALETTE.hud, 'center', FONT);
      label('3 THERMAL GATES  ·  SOLAR + HEAT MANAGEMENT', W / 2, 265, 15, PALETTE.textDim, 'center');
      label('LAND ON RUNWAY 09 BEFORE SUNSET', W / 2, 288, 15, PALETTE.text, 'center');
      ctx.fillStyle = PALETTE.hud; ctx.fillRect(W / 2 - 155, 308, 310, 25);
      label('SPACE / CLICK TO LAUNCH', W / 2, 320, 14, PALETTE.panel, 'center');
    } else if (screen === SCREEN_WIN) {
      panel(W / 2 - 285, 150, 570, 194, PALETTE.good, 0.96);
      label('MISSION COMPLETE  //  RUNWAY 09', W / 2, 176, 16, PALETTE.good, 'center');
      label('SUNLINE DELIVERED', W / 2, 211, 34, PALETTE.text, 'center', FONT);
      label('LANDING GRADE  ' + (state.landingGrade || 'A'), W / 2, 248, 23, PALETTE.hud, 'center');
      label('GATES ' + state.gatesPassed + '/3  ·  HULL ' + Math.round(state.plane.hull) +
        '%  ·  SCORE ' + state.score, W / 2, 279, 16, PALETTE.text, 'center');
      label('BEST ' + (best || 0) + '  ·  SPACE / CLICK TO FLY AGAIN', W / 2, 317, 14, PALETTE.textDim, 'center');
    } else if (screen === SCREEN_OVER) {
      panel(W / 2 - 270, 158, 540, 166, PALETTE.warning, 0.96);
      label('MISSION ABORTED', W / 2, 184, 16, PALETTE.warning, 'center');
      label('COURIER LOST', W / 2, 220, 35, PALETTE.text, 'center', FONT);
      label(state.message || 'The sunline run could not be completed.', W / 2, 255, 16, PALETTE.text, 'center', FONT);
      label('GATES ' + state.gatesPassed + '/3  ·  SCORE ' + state.score, W / 2, 282, 15, PALETTE.textDim, 'center');
      label('SPACE / CLICK TO RETRY', W / 2, 307, 14, PALETTE.warning, 'center');
    } else if (screen === SCREEN_PAUSED) {
      panel(W / 2 - 170, 164, 340, 82, PALETTE.hud, 0.95);
      label('PAUSED', W / 2, 191, 28, PALETTE.text, 'center');
      label('P / ESC TO RESUME', W / 2, 222, 15, PALETTE.hud, 'center');
    }
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.skyTop; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    const cam = cameraFor(state);
    drawSky(cam, state.elapsed);
    drawMesas(cam);
    drawTerrain(cam);
    drawRunway(cam, MISSION.startRunway);
    drawRunway(cam, MISSION.finishRunway);
    drawProps(cam);
    const gates = state.gates.map((gate) => ({ gate, point: project(gate.x, gate.y, gate.z, cam) }))
      .filter((item) => item.point).sort((a, b) => b.point.depth - a.point.depth);
    for (const item of gates) drawThermalGate(item.gate, cam, state);
    drawRaider(state.raider, cam, state.elapsed);
    drawTracers(state.tracers, cam);
    drawParticles(state.particles, cam);
    drawAircraft(state, state.elapsed);
    drawDamageNumbers(state.damageNumbers, cam);
    drawHud(state, screen);
    drawOverlay(state, screen, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
