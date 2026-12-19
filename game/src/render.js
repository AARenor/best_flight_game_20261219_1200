// Canvas presentation for Aurora Courier: projected arctic night terrain under an
// animated aurora, a detailed ski-plane, target rings, raider effects, six analog
// flight instruments, a minimap and large readable HUD panels.
import { FONT, MISSION, MONO, PALETTE, PLANE, RAIDER, VIEW } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const W = VIEW.width;
const H = VIEW.height;
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }

export function createRenderer(canvas, terrainHeightAt) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, ox: 0, oy: 0 };
  const stars = [];
  for (let i = 0; i < 140; i += 1) {
    stars.push({ x: (i * 7919) % W, y: (i * 104729) % (H * 0.55), r: 0.5 + ((i * 31) % 10) / 10, p: (i * 13) % 100 });
  }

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

  function panel(x, y, w, h, edge = PALETTE.panelEdge, alpha = 0.88) {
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
    sky.addColorStop(0.4, PALETTE.skyMid);
    sky.addColorStop(0.72, PALETTE.skyLow);
    sky.addColorStop(1, PALETTE.horizon);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    for (const s of stars) {
      const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.8 + s.p));
      ctx.globalAlpha = tw * 0.8;
      ctx.fillStyle = PALETTE.star;
      ctx.beginPath(); ctx.arc(s.x - cam.heading * 40 % W, s.y + cam.pitch * 30, s.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const moonX = W * 0.82 - cam.heading * 120;
    const moonY = H * 0.16 + cam.pitch * 60;
    const mg = ctx.createRadialGradient(moonX, moonY, 5, moonX, moonY, 80);
    mg.addColorStop(0, PALETTE.moonGlow); mg.addColorStop(1, 'transparent');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(moonX, moonY, 80, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.moon; ctx.beginPath(); ctx.arc(moonX, moonY, 22, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e8e0c8'; ctx.beginPath(); ctx.arc(moonX - 6, moonY - 4, 5, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(moonX + 7, moonY + 5, 3, 0, TAU); ctx.fill();
    drawAurora(cam, time);
  }

  function drawAurora(cam, time) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let band = 0; band < 3; band += 1) {
      const baseY = H * (0.18 + band * 0.07);
      const color = band === 0 ? PALETTE.auroraA : band === 1 ? PALETTE.auroraB : PALETTE.auroraC;
      const grad = ctx.createLinearGradient(0, baseY - 60, 0, baseY + 80);
      grad.addColorStop(0, 'transparent');
      grad.addColorStop(0.4, color + '44');
      grad.addColorStop(0.6, color + '66');
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, baseY);
      for (let x = 0; x <= W; x += 20) {
        const wave = Math.sin(x * 0.008 + time * 0.5 + band * 2) * 30 +
          Math.sin(x * 0.003 + time * 0.3 + band) * 50;
        ctx.lineTo(x, baseY + wave - cam.heading * 30);
      }
      ctx.lineTo(W, baseY + 120); ctx.lineTo(0, baseY + 120);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = color + '88'; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 20) {
        const wave = Math.sin(x * 0.008 + time * 0.5 + band * 2) * 30 +
          Math.sin(x * 0.003 + time * 0.3 + band) * 50;
        const y = baseY + wave - cam.heading * 30;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTerrain(cam, state, time) {
    const rows = 26;
    const cols = 30;
    const spanZ = 1400;
    const spanX = 1600;
    for (let r = rows - 1; r >= 0; r -= 1) {
      const z0 = cam.z + (r / rows) * spanZ;
      const z1 = cam.z + ((r + 1) / rows) * spanZ;
      for (let c = 0; c < cols; c += 1) {
        const x0 = cam.x - spanX / 2 + (c / cols) * spanX;
        const x1 = cam.x - spanX / 2 + ((c + 1) / cols) * spanX;
        const h00 = terrainHeightAt(x0, z0);
        const h10 = terrainHeightAt(x1, z0);
        const h01 = terrainHeightAt(x0, z1);
        const h11 = terrainHeightAt(x1, z1);
        const p00 = project(x0, h00, z0, cam);
        const p10 = project(x1, h10, z0, cam);
        const p01 = project(x0, h01, z1, cam);
        const p11 = project(x1, h11, z1, cam);
        if (!p00 || !p10 || !p01 || !p11) continue;
        const avgH = (h00 + h10 + h01 + h11) / 4;
        const snowAmt = clamp((avgH + 20) / 60, 0, 1);
        const shade = 0.3 + snowAmt * 0.7;
        const rC = Math.round(lerp(26, 216, shade));
        const gC = Math.round(lerp(36, 228, shade));
        const bC = Math.round(lerp(64, 240, shade));
        const dist = (p00.depth + p11.depth) / 2;
        const fog = clamp(1 - dist / 1600, 0.15, 1);
        ctx.fillStyle = 'rgb(' + Math.round(rC * fog + 10 * (1 - fog)) + ',' +
          Math.round(gC * fog + 16 * (1 - fog)) + ',' + Math.round(bC * fog + 40 * (1 - fog)) + ')';
        ctx.beginPath();
        ctx.moveTo(p00.x, p00.y); ctx.lineTo(p10.x, p10.y);
        ctx.lineTo(p11.x, p11.y); ctx.lineTo(p01.x, p01.y);
        ctx.closePath(); ctx.fill();
        if (snowAmt > 0.5 && dist < 800) {
          ctx.strokeStyle = 'rgba(240,246,255,' + (0.15 * snowAmt * fog) + ')';
          ctx.lineWidth = 1; ctx.stroke();
        }
      }
    }
    drawRunway(cam, MISSION.startRunway, state);
    drawRunway(cam, MISSION.finishRunway, state);
  }

  function drawRunway(cam, runway, state) {
    const y = terrainHeightAt(0, (runway.start + runway.end) / 2) + 0.3;
    const segments = 12;
    for (let i = 0; i < segments; i += 1) {
      const z0 = runway.start + (i / segments) * (runway.end - runway.start);
      const z1 = runway.start + ((i + 1) / segments) * (runway.end - runway.start);
      const hw = runway.width / 2;
      const p1 = project(-hw, y, z0, cam);
      const p2 = project(hw, y, z0, cam);
      const p3 = project(hw, y, z1, cam);
      const p4 = project(-hw, y, z1, cam);
      if (!p1 || !p2 || !p3 || !p4) continue;
      const isFinish = runway === MISSION.finishRunway;
      poly([p1, p2, p3, p4], isFinish ? '#1a2a1a' : PALETTE.runway);
      if (i % 2 === 0) {
        const m1 = project(-2, y + 0.1, z0, cam);
        const m2 = project(2, y + 0.1, z0, cam);
        const m3 = project(2, y + 0.1, z1, cam);
        const m4 = project(-2, y + 0.1, z1, cam);
        if (m1 && m2 && m3 && m4) poly([m1, m2, m3, m4], PALETTE.runwayLine);
      }
      const e1 = project(-hw, y + 0.1, z0, cam);
      const e2 = project(-hw + 2, y + 0.1, z0, cam);
      const e3 = project(-hw + 2, y + 0.1, z1, cam);
      const e4 = project(-hw, y + 0.1, z1, cam);
      if (e1 && e2 && e3 && e4) poly([e1, e2, e3, e4], PALETTE.runwayEdge);
      const f1 = project(hw - 2, y + 0.1, z0, cam);
      const f2 = project(hw, y + 0.1, z0, cam);
      const f3 = project(hw, y + 0.1, z1, cam);
      const f4 = project(hw - 2, y + 0.1, z1, cam);
      if (f1 && f2 && f3 && f4) poly([f1, f2, f3, f4], PALETTE.runwayEdge);
    }
    const midZ = (runway.start + runway.end) / 2;
    const lp = project(0, y + 8, midZ, cam);
    if (lp && lp.depth < 600) {
      label(runway.name, lp.x, lp.y, Math.max(10, 24 * lp.scale * 0.05), PALETTE.runwayEdge, 'center');
    }
  }

  function drawGates(cam, state, time) {
    for (const gate of state.gates) {
      if (gate.passed) continue;
      const segments = 24;
      const color = gate === state.gates.find((g) => !g.passed) ? PALETTE.gate : PALETTE.gatePassed;
      for (let i = 0; i < segments; i += 1) {
        const a0 = (i / segments) * TAU;
        const a1 = ((i + 1) / segments) * TAU;
        const r = gate.radius;
        const p1 = project(gate.x + Math.cos(a0) * r, gate.y + Math.sin(a0) * r, gate.z, cam);
        const p2 = project(gate.x + Math.cos(a1) * r, gate.y + Math.sin(a1) * r, gate.z, cam);
        if (!p1 || !p2) continue;
        const pulse = 0.6 + 0.4 * Math.sin(time * 3 + i * 0.3);
        ctx.strokeStyle = color;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = Math.max(1, 4 * p1.scale * 0.08);
        ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const cp = project(gate.x, gate.y, gate.z, cam);
      if (cp && cp.depth < 500) {
        const isNext = gate === state.gates.find((g) => !g.passed);
        if (isNext) {
          label('GATE ' + (gate.index + 1), cp.x, cp.y - gate.radius * cp.scale * 0.08 - 20,
            Math.max(10, 18 * cp.scale * 0.06), PALETTE.gate, 'center');
          const dist = Math.round(Math.hypot(state.plane.x - gate.x, state.plane.z - gate.z));
          label(dist + 'M', cp.x, cp.y + gate.radius * cp.scale * 0.08 + 20,
            Math.max(9, 14 * cp.scale * 0.05), PALETTE.textDim, 'center');
        }
      }
    }
  }

  function drawRaider(cam, state, time) {
    const r = state.raider;
    if (!r.active || r.destroyed) return;
    const p = project(r.x, r.y, r.z, cam);
    if (!p || p.depth > 600) return;
    const s = p.scale * 0.08;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);
    const bob = Math.sin(time * 4) * 3;
    ctx.fillStyle = PALETTE.raiderDark;
    ctx.beginPath(); ctx.moveTo(0, -30 + bob); ctx.lineTo(40, 0 + bob); ctx.lineTo(0, 30 + bob); ctx.lineTo(-40, 0 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.raider;
    ctx.beginPath(); ctx.moveTo(0, -22 + bob); ctx.lineTo(30, 0 + bob); ctx.lineTo(0, 22 + bob); ctx.lineTo(-30, 0 + bob); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffdddd';
    ctx.beginPath(); ctx.arc(0, 0 + bob, 8, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff3355';
    ctx.beginPath(); ctx.arc(-50, 0 + bob, 6, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(50, 0 + bob, 6, 0, TAU); ctx.fill();
    const blink = Math.sin(time * 8) > 0 ? 1 : 0.2;
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ff0000';
    ctx.beginPath(); ctx.arc(0, -35 + bob, 4, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
    const hpFrac = r.hp / RAIDER.maxHp;
    const barW = 60 * s;
    ctx.fillStyle = '#220811';
    ctx.fillRect(p.x - barW / 2, p.y - 50 * s, barW, 6 * s);
    ctx.fillStyle = hpFrac > 0.5 ? PALETTE.raider : PALETTE.warning;
    ctx.fillRect(p.x - barW / 2, p.y - 50 * s, barW * hpFrac, 6 * s);
    label('RAIDER', p.x, p.y - 62 * s, Math.max(9, 12 * s), PALETTE.raider, 'center');
  }

  function drawTracers(cam, state) {
    for (const t of state.tracers) {
      const p1 = project(t.x, t.y, t.z, cam);
      const p2 = project(t.tx, t.ty, t.tz, cam);
      if (!p1 || !p2) continue;
      ctx.globalAlpha = clamp(t.life / t.maxLife, 0, 1);
      ctx.strokeStyle = t.friendly ? PALETTE.hudCool : PALETTE.tracer;
      ctx.lineWidth = t.friendly ? 2 : 3;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawDamageNumbers(cam, state) {
    for (const d of state.damageNumbers) {
      const p = project(d.x, d.y, d.z, cam);
      if (!p) continue;
      const alpha = clamp(d.life / d.maxLife, 0, 1);
      const rise = (1 - alpha) * 40;
      ctx.globalAlpha = alpha;
      const col = d.kind === 'hit' ? PALETTE.warning : d.kind === 'gate' ? PALETTE.good : PALETTE.hud;
      label((d.amount > 0 ? '+' : '') + d.amount, p.x, p.y - rise, Math.max(14, 22 * p.scale * 0.06), col, 'center');
    }
    ctx.globalAlpha = 1;
  }

  function drawPlane(cam, state, time) {
    const p = state.plane;
    const px = W / 2;
    const py = H * 0.58 + p.pitch * 50;
    const roll = p.roll;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(roll * 0.3);
    const bob = Math.sin(time * 2.5) * 1.5;
    ctx.translate(0, bob);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 95, 90, 12, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = PALETTE.planeDark;
    ctx.beginPath(); ctx.moveTo(-14, 51); ctx.lineTo(-85, 68); ctx.lineTo(-87, 76);
    ctx.lineTo(0, 71); ctx.lineTo(87, 76); ctx.lineTo(85, 68); ctx.lineTo(14, 51); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.wing;
    ctx.beginPath(); ctx.moveTo(-12, 53); ctx.lineTo(-80, 67); ctx.lineTo(-82, 72);
    ctx.lineTo(0, 68); ctx.lineTo(82, 72); ctx.lineTo(80, 67); ctx.lineTo(12, 53); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#cc3311';
    ctx.fillRect(-80, 68, 20, 4); ctx.fillRect(60, 68, 20, 4);
    const body = ctx.createLinearGradient(-25, 0, 25, 0);
    body.addColorStop(0, PALETTE.planeDark); body.addColorStop(0.35, PALETTE.plane);
    body.addColorStop(0.62, PALETTE.planeLight); body.addColorStop(1, '#cc4422');
    ctx.fillStyle = '#1a2a3a';
    ctx.beginPath(); ctx.moveTo(0, -116); ctx.lineTo(20, -65); ctx.lineTo(26, 38);
    ctx.lineTo(16, 91); ctx.lineTo(-16, 91); ctx.lineTo(-26, 38); ctx.lineTo(-20, -65); ctx.closePath(); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(0, -110); ctx.lineTo(17, -62); ctx.lineTo(22, 36);
    ctx.lineTo(13, 85); ctx.lineTo(-13, 85); ctx.lineTo(-22, 36); ctx.lineTo(-17, -62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.glass;
    ctx.beginPath(); ctx.moveTo(0, -88); ctx.lineTo(13, -60); ctx.lineTo(12, -35);
    ctx.lineTo(-12, -35); ctx.lineTo(-13, -60); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a7a9a';
    ctx.beginPath(); ctx.moveTo(1, -84); ctx.lineTo(11, -59); ctx.lineTo(10, -39); ctx.lineTo(1, -40); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -83); ctx.lineTo(0, -36); ctx.stroke();
    ctx.fillStyle = '#fff0d0'; ctx.fillRect(-13, 10, 26, 8); ctx.fillRect(-4, 0, 8, 28);
    ctx.fillStyle = PALETTE.planeDark;
    ctx.beginPath(); ctx.moveTo(-10, 84); ctx.lineTo(-6, 40); ctx.lineTo(0, 10);
    ctx.lineTo(6, 40); ctx.lineTo(10, 84); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8844';
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(6, 42); ctx.lineTo(6, 76); ctx.lineTo(0, 83); ctx.closePath(); ctx.fill();
    label('AC-07', 0, 94, 11, '#fff0d0', 'center');
    ctx.strokeStyle = '#888888'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-18, 88); ctx.lineTo(-30, 108); ctx.moveTo(18, 88); ctx.lineTo(30, 108); ctx.stroke();
    ctx.fillStyle = '#333333';
    ctx.beginPath(); ctx.ellipse(-32, 110, 14, 5, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(32, 110, 14, 5, 0, 0, TAU); ctx.fill();
    const blinkL = Math.sin(time * 5) > 0 ? 1 : 0.3;
    const blinkR = Math.sin(time * 5 + Math.PI) > 0 ? 1 : 0.3;
    ctx.globalAlpha = blinkL; ctx.fillStyle = '#ff3333';
    ctx.beginPath(); ctx.arc(-200, 17, 5, 0, TAU); ctx.fill();
    ctx.globalAlpha = blinkR; ctx.fillStyle = '#33ff66';
    ctx.beginPath(); ctx.arc(200, 17, 5, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffcc';
    ctx.beginPath(); ctx.arc(0, -115, 4, 0, TAU); ctx.fill();
    const landing = p.onGround || (p.y - terrainHeightAt(p.x, p.z) < 15);
    if (landing) {
      const lg = ctx.createRadialGradient(0, -120, 2, 0, -120, 120);
      lg.addColorStop(0, 'rgba(255,255,200,0.25)'); lg.addColorStop(1, 'transparent');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(0, -120); ctx.lineTo(-80, 200); ctx.lineTo(80, 200); ctx.closePath(); ctx.fill();
    }
    if (p.hull < 60) {
      ctx.globalAlpha = 0.5; ctx.fillStyle = '#556677';
      for (let i = 0; i < 5; i += 1) {
        ctx.beginPath(); ctx.arc(20 + i * 9, 88 + i * 12 + Math.sin(time * 2 + i) * 4, 8 + i * 3, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (p.heat > 70) {
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = '#ff6622';
      for (let i = 0; i < 3; i += 1) {
        ctx.beginPath(); ctx.arc(-10 + i * 10, 90 + Math.sin(time * 5 + i) * 5, 5, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (state.ventTimer > 0) {
      ctx.strokeStyle = 'rgba(200,230,255,0.9)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(-22, 44); ctx.lineTo(-70, 82); ctx.moveTo(22, 44); ctx.lineTo(70, 82); ctx.stroke();
    }
    if (p.throttle > 0.1) {
      const ex = 0, ey = 95;
      const flick = 0.7 + 0.3 * Math.abs(Math.sin(time * 17));
      ctx.globalAlpha = 0.7 * flick;
      const eg = ctx.createRadialGradient(ex, ey, 2, ex, ey, 20 * p.throttle);
      eg.addColorStop(0, '#aaddff'); eg.addColorStop(1, 'transparent');
      ctx.fillStyle = eg;
      ctx.beginPath(); ctx.arc(ex, ey, 20 * p.throttle * flick, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawSnow(cam, state, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    for (let i = 0; i < 60; i += 1) {
      const sx = ((i * 173 + time * 30 * (1 + (i % 3))) % (W + 100)) - 50;
      const sy = ((i * 97 + time * 50 * (1 + (i % 2))) % (H + 100)) - 50;
      const sr = 1 + (i % 3);
      ctx.globalAlpha = 0.3 + (i % 5) * 0.1;
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }

  function drawBar(x, y, w, fraction, name, value, color) {
    label(name, x, y - 12, 14, PALETTE.textDim);
    label(value, x + w, y - 12, 15, color, 'right');
    ctx.fillStyle = '#081420'; ctx.fillRect(x, y, w, 14);
    ctx.fillStyle = color; ctx.fillRect(x + 2, y + 2, (w - 4) * clamp(fraction, 0, 1), 10);
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, 14);
  }

  function drawAnalogGauge(cx, cy, radius, name, value, unit, fraction, color, sublabel) {
    ctx.save();
    ctx.fillStyle = '#0a1420';
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, radius + 4, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#2a3a4a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, radius, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * clamp(fraction, 0, 1))); ctx.stroke();
    for (let i = 0; i <= 10; i += 1) {
      const a = Math.PI * (0.75 + i * 0.15);
      const major = i % 5 === 0;
      ctx.strokeStyle = major ? PALETTE.text : PALETTE.textDim;
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (radius - (major ? 12 : 8)), cy + Math.sin(a) * (radius - (major ? 12 : 8)));
      ctx.lineTo(cx + Math.cos(a) * (radius - 2), cy + Math.sin(a) * (radius - 2));
      ctx.stroke();
    }
    const needle = Math.PI * (0.75 + 1.5 * clamp(fraction, 0, 1));
    ctx.strokeStyle = '#ff4400'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - Math.cos(needle) * 8, cy - Math.sin(needle) * 8);
    ctx.lineTo(cx + Math.cos(needle) * (radius - 10), cy + Math.sin(needle) * (radius - 10)); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1a2a3a'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, TAU); ctx.fill();
    label(name, cx, cy - radius - 14, 12, PALETTE.textDim, 'center');
    label(String(value), cx, cy + radius * 0.5, 20, PALETTE.text, 'center');
    label(unit, cx, cy + radius * 0.5 + 18, 11, color, 'center');
    if (sublabel) label(sublabel, cx, cy + radius + 16, 10, PALETTE.textDim, 'center');
    ctx.restore();
  }

  function drawAttitudeIndicator(cx, cy, radius, pitch, roll) {
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, TAU); ctx.clip();
    ctx.fillStyle = '#1a3a5a'; ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-roll * 0.5);
    ctx.translate(0, pitch * 80);
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(-radius * 2, 0, radius * 4, radius * 2);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-radius * 2, 0); ctx.lineTo(radius * 2, 0); ctx.stroke();
    for (let i = -2; i <= 2; i += 1) {
      if (i === 0) continue;
      const y = i * 20;
      ctx.beginPath(); ctx.moveTo(-15, y); ctx.lineTo(15, y); ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#ffcc00'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - radius * 0.6, cy); ctx.lineTo(cx - radius * 0.2, cy);
    ctx.lineTo(cx - radius * 0.1, cy + 8); ctx.lineTo(cx + radius * 0.1, cy + 8);
    ctx.lineTo(cx + radius * 0.2, cy); ctx.lineTo(cx + radius * 0.6, cy);
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, radius + 2, 0, TAU); ctx.stroke();
    label('ATTITUDE', cx, cy - radius - 14, 12, PALETTE.textDim, 'center');
  }

  function drawMinimap(x, y, size, state) {
    panel(x, y, size, size, PALETTE.panelEdge, 0.92);
    const cx = x + size / 2;
    const cy = y + size / 2;
    const range = 800;
    const scale = (size - 20) / (range * 2);
    ctx.save();
    ctx.beginPath(); ctx.rect(x + 4, y + 4, size - 8, size - 8); ctx.clip();
    ctx.fillStyle = '#0a1a2a'; ctx.fillRect(x, y, size, size);
    ctx.strokeStyle = '#1a3a5a'; ctx.lineWidth = 1;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath(); ctx.arc(cx, cy, (size / 2 - 10) * (i / 4), 0, TAU); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(cx, y + 4); ctx.lineTo(cx, y + size - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 4, cy); ctx.lineTo(x + size - 4, cy); ctx.stroke();
    const p = state.plane;
    for (const gate of state.gates) {
      if (gate.passed) continue;
      const gx = cx + (gate.x - p.x) * scale;
      const gy = cy + (gate.z - p.z) * scale;
      if (gx < x || gx > x + size || gy < y || gy > y + size) continue;
      ctx.fillStyle = PALETTE.gate;
      ctx.beginPath(); ctx.arc(gx, gy, 4, 0, TAU); ctx.fill();
    }
    const fr = MISSION.finishRunway;
    const fx = cx + (0 - p.x) * scale;
    const fy = cy + ((fr.start + fr.end) / 2 - p.z) * scale;
    if (fx >= x && fx <= x + size && fy >= y && fy <= y + size) {
      ctx.fillStyle = PALETTE.runwayEdge;
      ctx.fillRect(fx - 3, fy - 8, 6, 16);
    }
    if (state.raider.active && !state.raider.destroyed) {
      const rx = cx + (state.raider.x - p.x) * scale;
      const ry = cy + (state.raider.z - p.z) * scale;
      if (rx >= x && rx <= x + size && ry >= y && ry <= y + size) {
        ctx.fillStyle = PALETTE.raider;
        ctx.beginPath(); ctx.arc(rx, ry, 4, 0, TAU); ctx.fill();
      }
    }
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-p.heading);
    ctx.fillStyle = PALETTE.planeLight;
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(0, 2); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();
    label('N', cx, y + 12, 11, PALETTE.textDim, 'center');
    label('TACTICAL', x + size / 2, y + size - 10, 10, PALETTE.textDim, 'center');
  }

  function drawMessage(state, time) {
    if (!state.message || state.messageTimer <= 0) return;
    const alpha = clamp(state.messageTimer / 0.5, 0, 1);
    const scale = 1 + Math.max(0, state.messageTimer - 1.8) * 0.3;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(W / 2, H * 0.32);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(5,10,25,0.75)';
    ctx.fillRect(-300, -28, 600, 56);
    ctx.strokeStyle = PALETTE.hud; ctx.lineWidth = 2;
    ctx.strokeRect(-300, -28, 600, 56);
    label(state.message, 0, 0, 28, PALETTE.hud, 'center', FONT);
    ctx.restore();
  }

  function drawBigText(state, time) {
    if (!state.bigText || state.bigTextTimer <= 0) return;
    const alpha = clamp(state.bigTextTimer / 0.4, 0, 1);
    const scale = 1 + Math.max(0, state.bigTextTimer - 1.5) * 0.5;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(W / 2, H * 0.42);
    ctx.scale(scale, scale);
    ctx.font = 'bold 64px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 8; ctx.strokeStyle = '#050a18';
    ctx.strokeText(state.bigText, 0, 0);
    ctx.fillStyle = state.bigTextColor || PALETTE.hud;
    ctx.fillText(state.bigText, 0, 0);
    if (state.bigSubtext) {
      ctx.font = 'bold 24px ' + MONO;
      ctx.lineWidth = 4; ctx.strokeStyle = '#050a18';
      ctx.strokeText(state.bigSubtext, 0, 50);
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(state.bigSubtext, 0, 50);
    }
    ctx.restore();
  }

  function drawHud(state, screen, time) {
    const p = state.plane;
    const altitude = Math.max(0, p.y - terrainHeightAt(p.x, p.z));
    const heading = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    const directions = ['N','NE','E','SE','S','SW','W','NW'];
    const next = state.gates.find((gate) => !gate.passed);
    const speedKt = Math.round(p.speed * 1.94);

    panel(18, 14, 360, 100, PALETTE.panelEdge, 0.92);
    label('AURORA // COURIER', 36, 38, 24, PALETTE.text, 'left', FONT);
    label('ARCTIC NIGHT RUN 07', 36, 62, 14, PALETTE.hudCool);
    label('GATES', 36, 92, 14, PALETTE.textDim);
    label(state.gatesPassed + ' / ' + MISSION.gateCount, 356, 91, 24, PALETTE.text, 'right');
    for (let i = 0; i < MISSION.gateCount; i += 1) {
      ctx.fillStyle = i < state.gatesPassed ? PALETTE.gate : '#2a4a5a';
      ctx.fillRect(110 + i * 46, 86, 34, 10);
    }

    panel(W / 2 - 180, 14, 360, 88, PALETTE.panelEdge, 0.92);
    label('HEADING', W / 2, 32, 13, PALETTE.textDim, 'center');
    label(directions[Math.round(heading / 45) % 8] + '  ' + String(Math.round(heading) % 360).padStart(3, '0') + '°',
      W / 2, 60, 30, PALETTE.text, 'center');
    ctx.strokeStyle = PALETTE.hud; ctx.lineWidth = 2; ctx.beginPath();
    for (let d = -60; d <= 60; d += 15) {
      const x = W / 2 + d * 2.1; ctx.moveTo(x, 90); ctx.lineTo(x, d === 0 ? 78 : 84);
    }
    ctx.stroke();

    panel(W - 378, 14, 360, 100, PALETTE.panelEdge, 0.92);
    label('TIME LEFT', W - 360, 38, 14, PALETTE.textDim);
    const tLeft = Math.max(0, state.timeLeft);
    const tMin = Math.floor(tLeft / 60);
    const tSec = Math.floor(tLeft % 60);
    label(tMin + ':' + String(tSec).padStart(2, '0'), W - 360, 68, 32,
      tLeft < 20 ? PALETTE.warning : PALETTE.text, 'left');
    label('SCORE', W - 36, 38, 14, PALETTE.textDim, 'right');
    label(String(state.score).padStart(6, '0'), W - 36, 68, 28, PALETTE.hud, 'right');

    panel(18, 130, 240, 190, PALETTE.panelEdge, 0.88);
    label('FLIGHT SYSTEMS', 36, 152, 15, PALETTE.hudCool);
    drawBar(36, 182, 200, p.battery / PLANE.maxBattery, 'FUEL', Math.round(p.battery) + '%',
      p.battery < 25 ? PALETTE.warning : PALETTE.good);
    drawBar(36, 222, 200, p.heat / PLANE.maxHeat, 'ENGINE HEAT', Math.round(p.heat) + '%',
      p.heat > 75 ? PALETTE.warning : PALETTE.hud);
    drawBar(36, 262, 200, p.hull / PLANE.maxHull, 'AIRFRAME', Math.round(p.hull) + '%',
      p.hull < 40 ? PALETTE.warning : PALETTE.hudCool);
    drawBar(36, 302, 200, (state.ice || 0) / 100, 'ICE BUILDUP', Math.round(state.ice || 0) + '%',
      (state.ice || 0) > 60 ? PALETTE.iceWarn : PALETTE.ice);

    panel(W - 258, 130, 240, 190, PALETTE.panelEdge, 0.88);
    label('MISSION // NIGHT RUN', W - 240, 152, 15, PALETTE.hudCool);
    if (next) {
      const dist = Math.round(Math.hypot(p.x - next.x, p.z - next.z));
      label('GATE ' + (next.index + 1) + ' AHEAD', W - 240, 182, 16, PALETTE.gate);
      label(dist + 'M  //  ' + Math.round(next.y - p.y) + 'M UP', W - 240, 206, 14, PALETTE.textDim);
    } else {
      label('LAND AT BASE', W - 240, 182, 16, PALETTE.runwayEdge);
      const fz = (MISSION.finishRunway.start + MISSION.finishRunway.end) / 2;
      label(Math.round(Math.hypot(p.x, p.z - fz)) + 'M TO RUNWAY', W - 240, 206, 14, PALETTE.textDim);
    }
    label('WIN: 3 GATES + LAND', W - 240, 238, 12, PALETTE.good);
    label('LOSE: TIME/HULL/TERRAIN', W - 240, 258, 12, PALETTE.warning);
    if (state.raider.active && !state.raider.destroyed) {
      label('RAIDER ACTIVE ' + state.raider.hp + 'HP', W - 240, 288, 13, PALETTE.raider);
    } else if (state.raider.destroyed) {
      label('RAIDER DOWN +500', W - 240, 288, 13, PALETTE.good);
    }

    drawMinimap(W - 258, 336, 240, state);

    const gy = H - 130;
    const gw = 130;
    const gap = 12;
    const totalW = gw * 6 + gap * 5;
    const gx0 = (W - totalW) / 2;
    panel(gx0 - 16, gy - 34, totalW + 32, 164, PALETTE.panelEdge, 0.9);
    drawAnalogGauge(gx0 + gw / 2, gy + 40, 46, 'AIRSPEED', speedKt, 'KT', p.speed / PLANE.maxSpeed,
      p.speed < PLANE.stallSpeed ? PALETTE.warning : PALETTE.hudCool, p.stall ? 'STALL' : '');
    drawAttitudeIndicator(gx0 + gw + gap + gw / 2, gy + 40, 46, p.pitch, p.roll);
    drawAnalogGauge(gx0 + (gw + gap) * 2 + gw / 2, gy + 40, 46, 'ALTITUDE', Math.round(altitude * 3.28), 'FT',
      altitude / 200, PALETTE.hud, 'AGL');
    drawAnalogGauge(gx0 + (gw + gap) * 3 + gw / 2, gy + 40, 46, 'HEADING', Math.round(heading) % 360, 'DEG',
      heading / 360, PALETTE.hudCool, directions[Math.round(heading / 45) % 8]);
    drawAnalogGauge(gx0 + (gw + gap) * 4 + gw / 2, gy + 40, 46, 'V/S', Math.round(p.vy * 196), 'FPM',
      clamp((p.vy + 10) / 20, 0, 1), p.vy < -5 ? PALETTE.warning : PALETTE.good, p.vy < 0 ? 'DOWN' : 'UP');
    drawAnalogGauge(gx0 + (gw + gap) * 5 + gw / 2, gy + 40, 46, 'THROTTLE', Math.round(p.throttle * 100), '%',
      p.throttle, PALETTE.hud, p.throttle > 0.9 ? 'MAX' : '');

    panel(18, H - 58, W - 36, 40, PALETTE.panelEdge, 0.85);
    label('W/S THROTTLE  ·  A/D BANK  ·  I/K PITCH  ·  MOUSE STEER  ·  F FIRE  ·  E VENT HEAT  ·  P PAUSE',
      W / 2, H - 38, 14, PALETTE.textDim, 'center');

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      if (state.message && state.messageTimer > 0) drawMessage(state, time);
      if (state.bigText && state.bigTextTimer > 0) drawBigText(state, time);
    }

    if (screen === SCREEN_TITLE) drawTitleOverlay(state, time);
    if (screen === SCREEN_PAUSED) drawPauseOverlay(state);
    if (screen === SCREEN_WIN) drawWinOverlay(state, time);
    if (screen === SCREEN_OVER) drawOverOverlay(state, time);
  }

  function drawTitleOverlay(state, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,8,24,0.72)'; ctx.fillRect(0, 0, W, H);
    const pulse = 0.85 + 0.15 * Math.sin(time * 2);
    ctx.globalAlpha = pulse;
    label('AURORA COURIER', W / 2, H * 0.32, 72, PALETTE.hudCool, 'center', FONT);
    ctx.globalAlpha = 1;
    label('ARCTIC NIGHT RUN', W / 2, H * 0.32 + 56, 28, PALETTE.hud, 'center', FONT);
    label('Fly the mail run under the northern lights.', W / 2, H * 0.52, 20, PALETTE.text, 'center');
    label('Clear three beacon gates, manage fuel and engine heat,', W / 2, H * 0.52 + 30, 18, PALETTE.textDim, 'center');
    label('evade the raider, then land at Kanger Base before fuel runs out.', W / 2, H * 0.52 + 56, 18, PALETTE.textDim, 'center');
    const blink = Math.sin(time * 3) > -0.3 ? 1 : 0.4;
    ctx.globalAlpha = blink;
    label('PRESS SPACE OR CLICK TO START', W / 2, H * 0.75, 26, PALETTE.hud, 'center', FONT);
    ctx.globalAlpha = 1;
    label('W/S throttle  ·  A/D bank  ·  I/K pitch  ·  mouse steer  ·  F fire  ·  E vent heat',
      W / 2, H * 0.85, 15, PALETTE.textDim, 'center');
    ctx.restore();
  }

  function drawPauseOverlay(state) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,8,24,0.6)'; ctx.fillRect(0, 0, W, H);
    label('PAUSED', W / 2, H * 0.45, 56, PALETTE.text, 'center', FONT);
    label('press P or ESC to resume', W / 2, H * 0.45 + 50, 20, PALETTE.textDim, 'center');
    ctx.restore();
  }

  function drawWinOverlay(state, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(5,20,15,0.78)'; ctx.fillRect(0, 0, W, H);
    const pulse = 0.9 + 0.1 * Math.sin(time * 3);
    ctx.globalAlpha = pulse;
    label('MISSION COMPLETE', W / 2, H * 0.28, 60, PALETTE.good, 'center', FONT);
    ctx.globalAlpha = 1;
    label('Kanger Base, runway 27. The mail is through.', W / 2, H * 0.28 + 50, 22, PALETTE.text, 'center');
    panel(W / 2 - 250, H * 0.48, 500, 180, PALETTE.good, 0.92);
    label('LANDING GRADE', W / 2, H * 0.48 + 30, 16, PALETTE.textDim, 'center');
    label(state.landingGrade || 'B', W / 2, H * 0.48 + 80, 64, PALETTE.medal, 'center', FONT);
    label('SCORE  ' + state.score, W / 2, H * 0.48 + 130, 24, PALETTE.hud, 'center');
    label('TIME BONUS  +' + (state.timeBonus || 0), W / 2, H * 0.48 + 158, 18, PALETTE.textDim, 'center');
    const blink = Math.sin(time * 3) > -0.3 ? 1 : 0.4;
    ctx.globalAlpha = blink;
    label('PRESS SPACE TO FLY AGAIN', W / 2, H * 0.82, 24, PALETTE.hud, 'center', FONT);
    ctx.restore();
  }

  function drawOverOverlay(state, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(30,5,10,0.78)'; ctx.fillRect(0, 0, W, H);
    label(state.overReason || 'MISSION FAILED', W / 2, H * 0.35, 52, PALETTE.warning, 'center', FONT);
    label('SCORE  ' + state.score, W / 2, H * 0.35 + 60, 28, PALETTE.text, 'center');
    label('GATES  ' + state.gatesPassed + ' / ' + MISSION.gateCount, W / 2, H * 0.35 + 95, 20, PALETTE.textDim, 'center');
    const blink = Math.sin(time * 3) > -0.3 ? 1 : 0.4;
    ctx.globalAlpha = blink;
    label('PRESS SPACE TO RETRY', W / 2, H * 0.72, 24, PALETTE.hud, 'center', FONT);
    ctx.restore();
  }

  function draw(state, screen, best, time) {
    resize();
    ctx.save();
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    const cam = cameraFor(state);
    const t = time || state.elapsed || 0;
    drawSky(cam, t);
    drawTerrain(cam, state, t);
    drawGates(cam, state, t);
    drawRaider(cam, state, t);
    drawTracers(cam, state);
    drawPlane(cam, state, t);
    drawDamageNumbers(cam, state);
    drawSnow(cam, state, t);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_WIN || screen === SCREEN_OVER) {
      drawHud(state, screen, t);
    } else if (screen === SCREEN_TITLE) {
      drawHud(state, screen, t);
    }
    ctx.restore();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize };
}
