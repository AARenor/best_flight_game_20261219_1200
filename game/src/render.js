// Drawing only: the world state and the current screen in, pixels out. A chase camera
// sits behind and above the plane; the 3D world is projected to the 1280x720 canvas with
// a simple perspective divide. Terrain is drawn as layered mountain silhouettes with a
// ground plane, then rings, the drone, the plane, particles, and finally the HUD.
import { FONT, MONO, MISSION, PALETTE, PLANE, VIEW } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const W = VIEW.width;
const H = VIEW.height;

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
    if (rz < 1) return null;
    const f = VIEW.fov / rz;
    return { x: W / 2 + rx * f, y: H / 2 - dy * f, scale: f, depth: rz };
  }

  function drawSky(cam) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.45, PALETTE.skyMid);
    g.addColorStop(0.75, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.skyHorizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    const sunX = W * 0.72 - cam.heading * 200;
    const sunY = H * 0.28 + cam.pitch * 100;
    const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 120);
    sg.addColorStop(0, PALETTE.sun);
    sg.addColorStop(0.3, 'rgba(255,244,214,0.6)');
    sg.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sunX - 120, sunY - 120, 240, 240);
  }

  function drawMountains(cam) {
    const layers = [
      { color: PALETTE.mountainFar, height: 0.5, speed: 0.15 },
      { color: PALETTE.mountainMid, height: 0.7, speed: 0.3 },
      { color: PALETTE.mountainNear, height: 0.9, speed: 0.5 },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, H);
      const baseY = H * 0.62 + cam.pitch * 80;
      for (let sx = 0; sx <= W; sx += 20) {
        const worldX = (sx - W / 2) / layer.speed + cam.x * layer.speed + cam.z * 0.3;
        const n = Math.sin(worldX * 0.01) * 0.5 + Math.sin(worldX * 0.023 + 1.7) * 0.3 + Math.sin(worldX * 0.047 + 4.2) * 0.2;
        const peak = baseY - Math.abs(n) * H * 0.35 * layer.height - 20;
        ctx.lineTo(sx, peak);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawGround(cam, state) {
    const horizon = H * 0.62 + cam.pitch * 80;
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, horizon, W, H - horizon);
    drawRunway(cam);
    ctx.strokeStyle = PALETTE.groundAlt;
    ctx.lineWidth = 1;
    for (let gz = Math.floor((cam.z - 50) / 40) * 40; gz < cam.z + 400; gz += 40) {
      const p1 = project(cam.x - 200, terrainHeightAt(cam.x - 200, gz), gz, cam);
      const p2 = project(cam.x + 200, terrainHeightAt(cam.x + 200, gz), gz, cam);
      if (p1 && p2) {
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    }
  }

  function drawRunway(cam) {
    const z0 = -60;
    const z1 = MISSION.runwayLength;
    const halfW = MISSION.runwayWidth / 2;
    const y = terrainHeightAt(0, 0) + 0.1;
    const corners = [
      project(-halfW, y, z0, cam),
      project(halfW, y, z0, cam),
      project(halfW, y, z1, cam),
      project(-halfW, y, z1, cam),
    ];
    if (corners.every((c) => c !== null)) {
      ctx.fillStyle = PALETTE.runway;
      ctx.beginPath();
      ctx.moveTo(corners[0].x, corners[0].y);
      for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = PALETTE.runwayLine;
      ctx.lineWidth = 2;
      for (let dz = z0 + 10; dz < z1; dz += 24) {
        const a = project(0, y + 0.1, dz, cam);
        const b = project(0, y + 0.1, dz + 12, cam);
        if (a && b) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = PALETTE.runwayEdge;
      ctx.lineWidth = 1.5;
      for (const side of [-halfW, halfW]) {
        const a = project(side, y + 0.1, z0, cam);
        const b = project(side, y + 0.1, z1, cam);
        if (a && b) {
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
  }

  function drawRing(ring, cam) {
    const p = project(ring.x, ring.y, ring.z, cam);
    if (!p) return;
    const r = ring.radius * p.scale;
    if (r < 2 || r > 2000) return;
    const color = ring.passed ? PALETTE.ringPassed : PALETTE.ring;
    const glow = ring.passed ? 'rgba(42,90,74,0.3)' : 'rgba(52,224,200,0.25)';
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.12);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = ring.passed ? PALETTE.ringPassed : PALETTE.ringGlow;
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    if (!ring.passed && r > 15) {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold ' + Math.max(12, r * 0.3) + 'px ' + MONO;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(ring.index + 1), p.x, p.y);
    }
  }

  function drawPlane(plane, cam) {
    const px = W / 2;
    const py = H * 0.42 + plane.pitch * 60;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(plane.roll * 0.5);
    ctx.scale(1.3, 1.3);

    ctx.fillStyle = PALETTE.planeBody;
    ctx.beginPath();
    ctx.moveTo(0, -38);
    ctx.lineTo(7, -10);
    ctx.lineTo(7, 22);
    ctx.lineTo(0, 34);
    ctx.lineTo(-7, 22);
    ctx.lineTo(-7, -10);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.planeWing;
    ctx.beginPath();
    ctx.moveTo(-48, 2);
    ctx.lineTo(-8, -6);
    ctx.lineTo(8, -6);
    ctx.lineTo(48, 2);
    ctx.lineTo(48, 8);
    ctx.lineTo(8, 4);
    ctx.lineTo(-8, 4);
    ctx.lineTo(-48, 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.planeDark;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(0, 38);
    ctx.lineTo(-12, 34);
    ctx.lineTo(-12, 26);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.lineTo(0, 38);
    ctx.lineTo(12, 34);
    ctx.lineTo(12, 26);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.planeWing;
    ctx.beginPath();
    ctx.moveTo(-20, 30);
    ctx.lineTo(20, 30);
    ctx.lineTo(20, 34);
    ctx.lineTo(-20, 34);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = PALETTE.planeGlass;
    ctx.beginPath();
    ctx.ellipse(0, -18, 5, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    const propAlpha = 0.15 + plane.throttle * 0.25;
    ctx.fillStyle = 'rgba(200,200,210,' + propAlpha.toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(0, -40, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    if (plane.throttle > 0.3) {
      const eg = ctx.createRadialGradient(0, 36, 0, 0, 36, 12);
      eg.addColorStop(0, 'rgba(255,140,50,0.8)');
      eg.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = eg;
      ctx.fillRect(-12, 30, 24, 16);
    }

    if (plane.damage > 50) {
      ctx.fillStyle = 'rgba(60,60,70,0.5)';
      ctx.beginPath();
      ctx.arc(4, 30, 6 + Math.sin(performance.now() * 0.01) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawDrone(drone, cam) {
    if (!drone.active || drone.destroyed) return;
    const p = project(drone.x, drone.y, drone.z, cam);
    if (!p) return;
    const s = clamp(p.scale * 3, 0.3, 3);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);
    ctx.fillStyle = PALETTE.drone;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-8, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.droneDark;
    ctx.lineWidth = 2;
    const spin = performance.now() * 0.02;
    for (const [rx, ry] of [[-12, -6], [12, -6], [-12, 6], [12, 6]]) {
      ctx.beginPath();
      ctx.ellipse(rx, ry, 6, 2, spin, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff3030';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (drone.hp < 60) {
      const bw = 40 * s;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(p.x - bw / 2, p.y - 20 * s, bw, 4);
      ctx.fillStyle = PALETTE.hudWarn;
      ctx.fillRect(p.x - bw / 2, p.y - 20 * s, bw * (drone.hp / 60), 4);
    }
  }

  function drawTracers(tracers, cam) {
    for (const t of tracers) {
      const a = project(t.x, t.y, t.z, cam);
      const b = project(t.tx, t.ty, t.tz, cam);
      if (!a || !b) continue;
      const alpha = t.life / t.maxLife;
      ctx.strokeStyle = t.friendly ? 'rgba(80,255,200,' + alpha + ')' : 'rgba(255,170,51,' + alpha + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  function drawParticles(particles, cam) {
    for (const pt of particles) {
      const p = project(pt.x, pt.y, pt.z, cam);
      if (!p) continue;
      const alpha = Math.max(0, pt.life / pt.maxLife);
      const size = Math.max(1, p.scale * 1.5);
      if (pt.kind === 'fire') {
        ctx.fillStyle = 'rgba(255,119,51,' + alpha + ')';
      } else if (pt.kind === 'smoke') {
        ctx.fillStyle = 'rgba(85,85,102,' + alpha * 0.7 + ')';
      } else {
        ctx.fillStyle = 'rgba(52,224,200,' + alpha + ')';
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawDamageNumbers(damageNumbers, cam) {
    for (const d of damageNumbers) {
      const p = project(d.x, d.y, d.z, cam);
      if (!p) continue;
      const alpha = Math.max(0, d.life / d.maxLife);
      ctx.fillStyle = 'rgba(255,90,60,' + alpha + ')';
      ctx.font = 'bold 20px ' + MONO;
      ctx.textAlign = 'center';
      ctx.fillText('-' + d.amount, p.x, p.y);
    }
  }

  function drawHud(state) {
    const p = state.plane;
    ctx.save();

    ctx.fillStyle = 'rgba(10,26,26,0.75)';
    ctx.fillRect(W / 2 - 200, 8, 400, 30);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(W / 2 - 200, 8, 400, 30);
    const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    ctx.fillStyle = PALETTE.hud;
    ctx.font = 'bold 16px ' + MONO;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const dirName = dirs[Math.round(headingDeg / 45) % 8];
    ctx.fillText(dirName + '  ' + Math.round(headingDeg).toString().padStart(3, '0') + '°', W / 2, 23);
    for (let d = -60; d <= 60; d += 15) {
      const tx = W / 2 + d * 3;
      ctx.strokeStyle = PALETTE.hudDim;
      ctx.beginPath();
      ctx.moveTo(tx, 34);
      ctx.lineTo(tx, 38);
      ctx.stroke();
    }

    drawGauge(70, H / 2, 50, p.speed / PLANE.maxSpeed, 'SPD', Math.round(p.speed * 1.94) + ' kt', PALETTE.hud);

    const alt = Math.max(0, p.y - terrainHeightAt(p.x, p.z));
    drawGauge(W - 70, H / 2, 50, clamp(alt / 200, 0, 1), 'ALT', Math.round(alt * 3.28) + ' ft', PALETTE.hud);

    drawBar(40, H - 80, 200, 20, p.throttle, 'THR', PALETTE.hud);

    const fuelColor = p.fuel < 25 ? PALETTE.hudWarn : PALETTE.fuel;
    drawBar(W - 240, H - 80, 200, 20, p.fuel / PLANE.maxFuel, 'FUEL', fuelColor);

    if (p.damage > 0) {
      const dmgColor = p.damage > 70 ? PALETTE.hudWarn : PALETTE.damage;
      drawBar(W - 240, H - 50, 200, 14, p.damage / PLANE.maxDamage, 'DMG', dmgColor);
    }

    drawHorizon(W / 2, H - 110, p.pitch, p.roll);

    ctx.fillStyle = 'rgba(10,26,26,0.75)';
    ctx.fillRect(12, 8, 180, 30);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(12, 8, 180, 30);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = 'bold 14px ' + MONO;
    ctx.textAlign = 'left';
    ctx.fillText('RINGS ' + state.ringsPassed + '/' + MISSION.ringCount, 22, 23);

    ctx.fillStyle = 'rgba(10,26,26,0.75)';
    ctx.fillRect(W - 192, 8, 180, 30);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(W - 192, 8, 180, 30);
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'right';
    ctx.fillText('SCORE ' + state.score, W - 22, 23);

    const timeColor = state.timeLeft < 20 ? PALETTE.hudWarn : PALETTE.textDim;
    ctx.fillStyle = timeColor;
    ctx.font = '13px ' + MONO;
    ctx.fillText('TIME ' + Math.ceil(state.timeLeft) + 's', W - 22, 52);

    if (p.stall) {
      ctx.fillStyle = PALETTE.hudWarn;
      ctx.font = 'bold 24px ' + MONO;
      ctx.textAlign = 'center';
      ctx.fillText('STALL', W / 2, H / 2 - 80);
    }

    if (state.messageTimer > 0 && state.message) {
      const alpha = Math.min(1, state.messageTimer * 2);
      ctx.fillStyle = 'rgba(10,26,26,' + (0.85 * alpha) + ')';
      ctx.fillRect(W / 2 - 200, H * 0.32, 400, 40);
      ctx.fillStyle = 'rgba(52,224,200,' + alpha + ')';
      ctx.font = 'bold 18px ' + MONO;
      ctx.textAlign = 'center';
      ctx.fillText(state.message, W / 2, H * 0.32 + 26);
    }

    const nextRing = state.rings.find((r) => !r.passed);
    if (nextRing) {
      const dx = nextRing.x - p.x;
      const dz = nextRing.z - p.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const angle = Math.atan2(dx, dz) - p.heading;
      const ax = W / 2 + Math.sin(angle) * 120;
      const ay = H / 2 + 120;
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(angle);
      ctx.fillStyle = PALETTE.ring;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(8, 6);
      ctx.lineTo(-8, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = PALETTE.textDim;
      ctx.font = '12px ' + MONO;
      ctx.textAlign = 'center';
      ctx.fillText(Math.round(dist) + 'm', ax, ay + 24);
    }

    ctx.restore();
  }

  function drawGauge(cx, cy, radius, fraction, label, value, color) {
    ctx.save();
    ctx.fillStyle = 'rgba(10,26,26,0.75)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    const start = Math.PI * 0.75;
    const end = Math.PI * 2.25;
    ctx.strokeStyle = PALETTE.hudDim;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 8, start, end);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 8, start, start + (end - start) * clamp(fraction, 0, 1));
    ctx.stroke();
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '10px ' + MONO;
    ctx.textAlign = 'center';
    ctx.fillText(label, cx, cy - 12);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 14px ' + MONO;
    ctx.fillText(value, cx, cy + 8);
    ctx.restore();
  }

  function drawBar(x, y, w, h, fraction, label, color) {
    ctx.fillStyle = 'rgba(10,26,26,0.75)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y + 2, (w - 4) * clamp(fraction, 0, 1), h - 4);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 11px ' + MONO;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2);
  }

  function drawHorizon(cx, cy, pitch, roll) {
    const size = 38;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, size, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(cx, cy);
    ctx.rotate(-roll * 0.5);
    const offset = pitch * 80;
    ctx.fillStyle = '#2a5a8a';
    ctx.fillRect(-size, -size + offset, size * 2, size);
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(-size, offset, size * 2, size);
    ctx.strokeStyle = PALETTE.text;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-size, offset);
    ctx.lineTo(size, offset);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, size, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.hudWarn;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 20, cy);
    ctx.lineTo(cx - 8, cy);
    ctx.lineTo(cx, cy + 6);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx + 20, cy);
    ctx.stroke();
  }

  function drawPanel(title, lines, prompt) {
    ctx.fillStyle = 'rgba(5,10,15,0.82)';
    ctx.fillRect(0, 0, W, H);
    const pw = 640;
    const ph = 120 + lines.length * 36 + 60;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = PALETTE.hud;
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, pw, ph);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = 'bold 32px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, W / 2, py + 50);
    ctx.font = '16px ' + FONT;
    ctx.fillStyle = PALETTE.text;
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], W / 2, py + 100 + i * 36);
    }
    if (prompt) {
      ctx.fillStyle = PALETTE.hud;
      ctx.font = 'bold 18px ' + MONO;
      ctx.fillText(prompt, W / 2, py + ph - 30);
    }
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050a0f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);

    const p = state.plane;
    const cam = {
      x: p.x - Math.sin(p.heading) * VIEW.camBack,
      y: p.y + VIEW.camUp,
      z: p.z - Math.cos(p.heading) * VIEW.camBack,
      heading: p.heading,
      pitch: p.pitch,
    };

    drawSky(cam);
    drawMountains(cam);
    drawGround(cam, state);

    const sortedRings = [...state.rings].sort((a, b) => b.z - a.z);
    for (const r of sortedRings) drawRing(r, cam);

    drawDrone(state.drone, cam);
    drawTracers(state.tracers, cam);
    drawParticles(state.particles, cam);
    drawPlane(p, cam);
    drawDamageNumbers(state.damageNumbers, cam);

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state);
    }

    if (screen === SCREEN_TITLE) {
      drawPanel('SKYHAULER', [
        'Cargo run over the Cinder Mountains.',
        'Fly through all ' + MISSION.ringCount + ' target rings, then land back on the runway.',
        'W/S throttle · Mouse or I/K pitch · A/D or mouse roll · F fire',
        'Watch your fuel. The drone fires every 0.7 seconds.',
      ], 'PRESS SPACE TO FLY');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The mountains wait.'], 'PRESS P TO RESUME');
    } else if (screen === SCREEN_WIN) {
      drawPanel('MISSION COMPLETE', [
        'All rings cleared and a safe landing.',
        'Score: ' + state.score + '   Time left: ' + Math.ceil(state.timeLeft) + 's',
        'Fuel remaining: ' + Math.round(p.fuel) + '%   Damage: ' + Math.round(p.damage) + '%',
        'Best: ' + best,
      ], 'PRESS SPACE TO FLY AGAIN');
    } else if (screen === SCREEN_OVER) {
      drawPanel('MISSION FAILED', [
        state.message || 'The mountains win this round.',
        'Rings: ' + state.ringsPassed + '/' + MISSION.ringCount + '   Score: ' + state.score,
        'Best: ' + best,
      ], 'PRESS SPACE TO TRY AGAIN');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
