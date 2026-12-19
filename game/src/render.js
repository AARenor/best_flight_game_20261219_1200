// Canvas presentation only: projected alpine terrain, chase rescue aircraft and mission HUD.
// All animation uses world elapsed time, so a seeded shot renders the same pixels on every run.
import { DRONE, FONT, MONO, MISSION, PALETTE, PLANE, VIEW } from './config.js';
import { visibilityObscured, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const W = VIEW.width;
const H = VIEW.height;
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

export function createRenderer(canvas, terrainHeightAt) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, ox: 0, oy: 0 };
  const terrainRowA = new Float64Array(17 * 3);
  const terrainRowB = new Float64Array(17 * 3);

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
    const rx = dx * cam.cos - dz * cam.sin;
    const rz = dx * cam.sin + dz * cam.cos;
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
      cos: Math.cos(p.heading),
      sin: Math.sin(p.heading),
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
    gradient.addColorStop(0, '#254c69');
    gradient.addColorStop(0.42, '#75a9ba');
    gradient.addColorStop(0.72, '#c5dcd9');
    gradient.addColorStop(1, '#f3d9b2');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    const sunX = W * 0.75 - cam.heading * 130;
    const sunY = H * 0.24 + cam.pitch * 80;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
    glow.addColorStop(0, 'rgba(255,248,219,0.92)');
    glow.addColorStop(0.22, 'rgba(255,211,160,0.52)');
    glow.addColorStop(1, 'rgba(255,187,133,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 190, sunY - 190, 380, 380);
    ctx.fillStyle = '#fff4d0';
    ctx.beginPath(); ctx.arc(sunX, sunY, 29, 0, TAU); ctx.fill();

    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#f6fbf7';
    for (let i = 0; i < 7; i += 1) {
      const x = ((i * 239 + time * (3 + i)) % (W + 360)) - 180;
      const y = 80 + (i % 3) * 55;
      ctx.beginPath();
      ctx.ellipse(x, y, 92 + i * 8, 10 + (i % 2) * 4, -0.04, 0, TAU);
      ctx.ellipse(x + 54, y - 7, 54, 9, 0.06, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawMountains(cam) {
    const layers = [
      { width: 310, base: 0.52, height: 205, color: '#b5cbd0', snow: '#eaf2eb', drift: 0.12 },
      { width: 280, base: 0.56, height: 220, color: '#7699a8', snow: '#d8e9e9', drift: 0.22 },
      { width: 250, base: 0.60, height: 215, color: '#4e7385', snow: '#c4dbe0', drift: 0.38 },
    ];
    for (const layer of layers) {
      const offset = cam.heading * W * layer.drift + cam.x * layer.drift + cam.z * layer.drift * 0.18;
      const first = Math.floor(offset / layer.width);
      const shift = offset - first * layer.width;
      const base = H * layer.base + cam.pitch * 90;
      for (let i = -2; i < Math.ceil(W / layer.width) + 2; i += 1) {
        const id = i + first;
        const left = i * layer.width - shift;
        const right = left + layer.width * 1.35;
        const peakX = left + layer.width * (0.54 + Math.sin(id * 2.3) * 0.1);
        const peakY = base - layer.height * (0.76 + 0.24 * (0.5 + 0.5 * Math.sin(id * 1.7 + 1)));
        ctx.fillStyle = layer.color;
        ctx.beginPath(); ctx.moveTo(left, base); ctx.lineTo(peakX, peakY);
        ctx.lineTo(right, base); ctx.closePath(); ctx.fill();

        ctx.fillStyle = 'rgba(27,65,84,0.20)';
        ctx.beginPath(); ctx.moveTo(peakX, peakY); ctx.lineTo(right, base);
        ctx.lineTo(peakX + layer.width * 0.08, base); ctx.closePath(); ctx.fill();

        const snowLine = peakY + (base - peakY) * 0.46;
        ctx.fillStyle = layer.snow;
        ctx.beginPath(); ctx.moveTo(peakX, peakY);
        ctx.lineTo(peakX + (right - peakX) * 0.46, snowLine);
        ctx.lineTo(peakX + (right - peakX) * 0.29, snowLine - 8);
        ctx.lineTo(peakX + (right - peakX) * 0.20, snowLine + 7);
        ctx.lineTo(peakX + 3, snowLine - 17);
        ctx.lineTo(peakX - (peakX - left) * 0.18, snowLine + 5);
        ctx.lineTo(peakX - (peakX - left) * 0.32, snowLine - 6);
        ctx.lineTo(peakX - (peakX - left) * 0.46, snowLine);
        ctx.closePath(); ctx.fill();

        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(peakX, peakY + 3);
        ctx.lineTo(peakX + (right - peakX) * 0.16, peakY + (base - peakY) * 0.36);
        ctx.lineTo(peakX + (right - peakX) * 0.12, peakY + (base - peakY) * 0.52);
        ctx.stroke();
      }
    }
  }

  function fillTerrainRow(cam, depth, row) {
    const scale = VIEW.fov / depth;
    for (let i = 0; i <= 16; i += 1) {
      const side = -480 + i * 60;
      const x = cam.x + side * cam.cos + depth * cam.sin;
      const z = cam.z - side * cam.sin + depth * cam.cos;
      const height = terrainHeightAt(x, z);
      const at = i * 3;
      row[at] = W / 2 + side * scale;
      row[at + 1] = H * 0.43 - (height - cam.y) * scale + cam.pitch * 90;
      row[at + 2] = height;
    }
  }

  function drawTerrain(cam) {
    const horizon = H * 0.43 + cam.pitch * 90;
    const ground = ctx.createLinearGradient(0, horizon, 0, H);
    ground.addColorStop(0, '#c5dce1');
    ground.addColorStop(0.45, '#e6efeb');
    ground.addColorStop(1, '#b8d0d5');
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, W, H - horizon);

    let far = terrainRowA;
    let near = terrainRowB;
    fillTerrainRow(cam, 800, far);
    for (let depth = 800; depth >= 40; depth -= 40) {
      fillTerrainRow(cam, Math.max(15, depth - 40), near);
      for (let i = 0; i < 16; i += 1) {
        const a = i * 3;
        const b = a + 3;
        const side = -480 + i * 60;
        const slope = far[a + 2] + far[b + 2] - near[a + 2] - near[b + 2];
        const variation = Math.sin((side + cam.x) * 0.018 + (depth + cam.z) * 0.012);
        ctx.fillStyle = slope > 3 ? '#c1d9df' : slope < -3 ? '#edf3ed' :
          variation > 0.4 ? '#e5efed' : variation < -0.4 ? '#ccdee0' : '#dae9e8';
        ctx.beginPath(); ctx.moveTo(far[a], far[a + 1]); ctx.lineTo(far[b], far[b + 1]);
        ctx.lineTo(near[b], near[b + 1]); ctx.lineTo(near[a], near[a + 1]);
        ctx.closePath(); ctx.fill();

        if ((i + depth / 40) % 3 === 0) {
          ctx.strokeStyle = 'rgba(255,255,255,0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(far[a], far[a + 1]); ctx.lineTo(far[b], far[b + 1]); ctx.stroke();
        }
      }
      const previous = far;
      far = near;
      near = previous;
    }
    const fog = ctx.createLinearGradient(0, horizon - 30, 0, horizon + 170);
    fog.addColorStop(0, 'rgba(197,220,225,0.78)');
    fog.addColorStop(0.45, 'rgba(197,220,225,0.32)');
    fog.addColorStop(1, 'rgba(197,220,225,0)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, horizon - 30, W, 200);
  }

  function drawRunway(cam) {
    const y = terrainHeightAt(0, 0) + 0.2;
    const half = MISSION.runwayWidth / 2;
    const start = -50;
    const end = MISSION.runwayLength;

    function stripe(x1, x2, z1, z2, color) {
      const a = project(x1, y + 0.15, z1, cam);
      const b = project(x2, y + 0.15, z1, cam);
      const c = project(x2, y + 0.15, z2, cam);
      const d = project(x1, y + 0.15, z2, cam);
      if (!a || !b || !c || !d) return;
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y); ctx.closePath(); ctx.fill();
    }

    for (let z = start; z < end; z += 20) {
      stripe(-half, half, z, Math.min(end, z + 20),
        Math.floor(z / 20) % 2 ? '#304854' : '#3a535c');
    }
    for (const side of [-half, half]) {
      for (let z = start; z < end; z += 20) {
        stripe(side - 0.5, side + 0.5, z, Math.min(end, z + 20), '#f3c470');
      }
    }
    for (let z = -40; z < end - 8; z += 30) {
      stripe(-0.75, 0.75, z, Math.min(end, z + 15), '#fff3d4');
    }
    for (const z of [0, end - 25]) {
      for (let x = -half + 4; x < half - 4; x += 6) {
        stripe(x, x + 3, z, z + 6, '#fff3d4');
      }
    }
    for (let z = -40; z < end; z += 40) {
      for (const side of [-half - 3, half + 3]) {
        const light = project(side, y + 1, z, cam);
        if (light) {
          ctx.fillStyle = '#ffdb8d';
          ctx.beginPath(); ctx.arc(light.x, light.y, clamp(light.scale * 0.45, 1.5, 5), 0, TAU); ctx.fill();
        }
      }
    }
    const marker = project(0, y + 0.4, 70, cam);
    if (marker && marker.scale > 1.5) {
      label('27', marker.x, marker.y, clamp(marker.scale * 2.2, 14, 30), '#fff3d4', 'center');
    }
  }

  function drawWeather(whiteout, time) {
    if (whiteout <= 0) return;
    const mist = ctx.createLinearGradient(0, H * 0.18, 0, H);
    mist.addColorStop(0, 'rgba(224,239,239,' + (whiteout * 0.12) + ')');
    mist.addColorStop(0.48, 'rgba(224,239,239,' + (whiteout * 0.48) + ')');
    mist.addColorStop(1, 'rgba(205,226,231,' + (whiteout * 0.18) + ')');
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.globalAlpha = whiteout * 0.42;
    ctx.strokeStyle = '#f7ffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 54; i += 1) {
      const x = ((i * 193 + time * (45 + i % 4 * 13)) % (W + 100)) - 50;
      const y = ((i * 97 + time * (22 + i % 3 * 7)) % (H + 50)) - 25;
      const length = 8 + (i % 4) * 5;
      ctx.moveTo(x, y); ctx.lineTo(x - length, y + length * 0.32);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawFlare(plane, time, intensity) {
    if (intensity <= 0) return;
    const x = W / 2 - 154 + plane.roll * 18;
    const y = H * 0.69 + plane.pitch * 40 + 42;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 205);
    glow.addColorStop(0, 'rgba(255,238,176,' + (intensity * 0.75) + ')');
    glow.addColorStop(0.16, 'rgba(255,148,63,' + (intensity * 0.38) + ')');
    glow.addColorStop(1, 'rgba(255,126,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 205, y - 205, 410, 410);
    ctx.fillStyle = 'rgba(255,241,187,' + intensity + ')';
    ctx.beginPath(); ctx.arc(x, y, 4 + Math.sin(time * 16) * 1.5, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,202,119,' + intensity + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 15, y); ctx.lineTo(x + 15, y);
    ctx.moveTo(x, y - 15); ctx.lineTo(x, y + 15); ctx.stroke();
  }

  function drawRing(ring, cam, state) {
    const point = project(ring.x, ring.y, ring.z, cam);
    if (!point) return;
    const radius = ring.radius * point.scale;
    if (radius < 3 || radius > 1600) return;
    const color = ring.passed ? '#8caab1' : '#ffd477';
    ctx.save();
    const glow = ctx.createRadialGradient(point.x, point.y, radius * 0.35, point.x, point.y, radius * 1.25);
    glow.addColorStop(0, 'rgba(255,209,102,0)');
    glow.addColorStop(0.75, ring.passed ? 'rgba(124,154,164,0.07)' : 'rgba(255,194,88,0.25)');
    glow.addColorStop(1, 'rgba(255,194,88,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(point.x, point.y, radius * 1.25, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(19,43,53,0.75)';
    ctx.lineWidth = Math.max(5, radius * 0.14);
    ctx.beginPath(); ctx.ellipse(point.x, point.y, radius, radius * 0.84, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(3, radius * 0.075);
    ctx.beginPath(); ctx.ellipse(point.x, point.y, radius, radius * 0.84, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = ring.passed ? '#bed0d0' : '#fff3c9';
    ctx.lineWidth = Math.max(1, radius * 0.018);
    ctx.beginPath(); ctx.ellipse(point.x, point.y, radius * 0.95, radius * 0.80, 0, 0, TAU); ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const angle = i * Math.PI / 2;
      const x = point.x + Math.cos(angle) * radius;
      const y = point.y + Math.sin(angle) * radius * 0.84;
      ctx.fillStyle = ring.passed ? '#d4e0dc' : '#fff5cb';
      ctx.beginPath(); ctx.arc(x, y, clamp(radius * 0.045, 3, 8), 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (!ring.passed && radius > 12) {
      const distance = Math.round(Math.hypot(ring.x - state.plane.x, ring.z - state.plane.z));
      const tagX = clamp(point.x, 88, W - 88);
      const tagY = clamp(point.y - radius * 0.84 - 25, 136, H - 80);
      panel(tagX - 82, tagY - 14, 164, 28, color, 0.92);
      label('BEACON ' + String(ring.index + 1).padStart(2, '0') + '  ' + distance + 'M',
        tagX, tagY, 13, '#fff1c8', 'center');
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
    panel(point.x - width / 2, point.y - 30 * scale, width, 13, PALETTE.droneDark, 0.8);
    ctx.fillStyle = PALETTE.drone;
    ctx.fillRect(point.x - width / 2 + 2, point.y - 30 * scale + 2, (width - 4) * clamp(drone.hp / DRONE.maxHp, 0, 1), 9);
    label('JAMMER ' + Math.max(0, Math.round(drone.hp)) + ' HP', point.x, point.y - 30 * scale - 10, 12, PALETTE.drone, 'center');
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

  function drawPlane(plane, time, flare) {
    const px = W / 2 + plane.roll * 18;
    const py = H * 0.69 + plane.pitch * 40;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-plane.roll * 0.3);
    ctx.scale(1.05, 1.05);

    ctx.fillStyle = 'rgba(10,33,45,0.24)';
    ctx.beginPath(); ctx.ellipse(0, 94, 103, 13, 0, 0, TAU); ctx.fill();

    // Undersides, swept main wings and red rescue markings.
    ctx.fillStyle = '#304e5d';
    ctx.beginPath(); ctx.moveTo(-18, -23); ctx.lineTo(-157, 5); ctx.lineTo(-166, 25);
    ctx.lineTo(-38, 29); ctx.lineTo(0, 16); ctx.lineTo(38, 29);
    ctx.lineTo(166, 25); ctx.lineTo(157, 5); ctx.lineTo(18, -23);
    ctx.closePath(); ctx.fill();
    const wings = ctx.createLinearGradient(0, -30, 0, 29);
    wings.addColorStop(0, '#ffffff');
    wings.addColorStop(0.55, '#e8f1ec');
    wings.addColorStop(1, '#a6c2c8');
    ctx.fillStyle = wings;
    ctx.beginPath(); ctx.moveTo(-16, -25); ctx.lineTo(-154, 3); ctx.lineTo(-161, 17);
    ctx.lineTo(-39, 20); ctx.lineTo(0, 9); ctx.lineTo(39, 20);
    ctx.lineTo(161, 17); ctx.lineTo(154, 3); ctx.lineTo(16, -25);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#cc5749';
    ctx.beginPath(); ctx.moveTo(-145, 3); ctx.lineTo(-124, -1); ctx.lineTo(-129, 18); ctx.lineTo(-150, 17); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(145, 3); ctx.lineTo(124, -1); ctx.lineTo(129, 18); ctx.lineTo(150, 17); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#6f929e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-121, 13); ctx.lineTo(-35, 11);
    ctx.moveTo(121, 13); ctx.lineTo(35, 11); ctx.stroke();

    // Twin nacelles and propeller discs make the aircraft readable from behind.
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#345662';
      ctx.beginPath(); ctx.ellipse(side * 68, 0, 14, 25, side * 0.08, 0, TAU); ctx.fill();
      ctx.fillStyle = '#dcebe8';
      ctx.beginPath(); ctx.ellipse(side * 68, -5, 10, 20, side * 0.08, 0, TAU); ctx.fill();
      ctx.fillStyle = '#bb5143';
      ctx.beginPath(); ctx.ellipse(side * 68, -17, 7, 8, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(35,67,77,0.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(side * 68, -18, 18, 7, time * 8, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#6c8c95'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(side * 25, 35); ctx.lineTo(side * 83, 16); ctx.stroke();
    }

    // Tailplane, shaded fuselage, cockpit glazing and raised red tail fin.
    ctx.fillStyle = '#355460';
    ctx.beginPath(); ctx.moveTo(-14, 52); ctx.lineTo(-68, 67); ctx.lineTo(-72, 79);
    ctx.lineTo(0, 75); ctx.lineTo(72, 79); ctx.lineTo(68, 67); ctx.lineTo(14, 52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e7f0eb';
    ctx.beginPath(); ctx.moveTo(-14, 49); ctx.lineTo(-66, 64); ctx.lineTo(-68, 72);
    ctx.lineTo(0, 69); ctx.lineTo(68, 72); ctx.lineTo(66, 64); ctx.lineTo(14, 49);
    ctx.closePath(); ctx.fill();

    const body = ctx.createLinearGradient(-24, 0, 24, 0);
    body.addColorStop(0, '#ad433a');
    body.addColorStop(0.32, '#ee8061');
    body.addColorStop(0.58, '#f5aa7d');
    body.addColorStop(1, '#a7443b');
    ctx.fillStyle = '#284956';
    ctx.beginPath(); ctx.moveTo(0, -102); ctx.lineTo(19, -60); ctx.lineTo(24, 34);
    ctx.lineTo(15, 82); ctx.lineTo(-15, 82); ctx.lineTo(-24, 34); ctx.lineTo(-19, -60);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.moveTo(0, -97); ctx.lineTo(16, -58); ctx.lineTo(21, 33);
    ctx.lineTo(12, 77); ctx.lineTo(-12, 77); ctx.lineTo(-21, 33); ctx.lineTo(-16, -58);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9f4f3';
    ctx.beginPath(); ctx.moveTo(0, -78); ctx.lineTo(12, -55); ctx.lineTo(11, -34);
    ctx.lineTo(-11, -34); ctx.lineTo(-12, -55); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5c9eac';
    ctx.beginPath(); ctx.moveTo(1, -75); ctx.lineTo(11, -54); ctx.lineTo(10, -37); ctx.lineTo(1, -38); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f8faf2'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -74); ctx.lineTo(0, -35); ctx.stroke();

    ctx.fillStyle = '#fff4e5';
    ctx.fillRect(-12, 7, 24, 7);
    ctx.fillRect(-4, -1, 8, 23);
    ctx.fillStyle = '#8f3933';
    ctx.beginPath(); ctx.moveTo(-9, 72); ctx.lineTo(-5, 35); ctx.lineTo(0, 8);
    ctx.lineTo(5, 35); ctx.lineTo(9, 72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f3a47e';
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(5, 37); ctx.lineTo(5, 67); ctx.lineTo(0, 71); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f7f4e9'; ctx.font = 'bold 9px ' + MONO; ctx.textAlign = 'center';
    ctx.fillText('NR-27', 0, 81);

    const blink = Math.sin(time * 5) > 0 ? 1 : 0.4;
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ff7067'; ctx.beginPath(); ctx.arc(-160, 16, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#9bffd0'; ctx.beginPath(); ctx.arc(160, 16, 4, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;

    if (flare > 0) {
      ctx.strokeStyle = 'rgba(255,205,127,' + (flare * 0.9) + ')';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-155, 16); ctx.lineTo(-39, 20); ctx.lineTo(-19, 13); ctx.stroke();
    }
    if (plane.damage > 45) {
      ctx.globalAlpha = 0.4; ctx.fillStyle = '#71858a';
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath(); ctx.arc(18 + i * 7, 73 + i * 8 + Math.sin(time * 2 + i) * 3, 7 + i * 2, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawBar(x, y, w, fraction, name, value, color) {
    label(name, x, y - 10, 13, PALETTE.textDim);
    label(value, x + w, y - 10, 13, color, 'right');
    ctx.fillStyle = '#071a24'; ctx.fillRect(x, y, w, 13);
    ctx.fillStyle = color; ctx.fillRect(x + 2, y + 2, (w - 4) * clamp(fraction, 0, 1), 9);
    ctx.strokeStyle = PALETTE.panelEdge; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, 13);
  }

  function drawInstrument(x, y, name, value, unit, fraction) {
    panel(x, y, 184, 112, PALETTE.panelEdge, 0.91);
    label(name, x + 16, y + 22, 14, PALETTE.textDim);
    label(String(value), x + 16, y + 60, 36, PALETTE.text);
    label(unit, x + 167, y + 67, 14, PALETTE.hud, 'right');
    ctx.fillStyle = '#274451'; ctx.fillRect(x + 16, y + 88, 152, 5);
    ctx.fillStyle = PALETTE.hud; ctx.fillRect(x + 16, y + 88, 152 * clamp(fraction, 0, 1), 5);
  }

  function drawHud(state, screen, whiteout, visibleWhiteout, flares, flareTimer) {
    const p = state.plane;
    const altitude = Math.max(0, p.y - terrainHeightAt(p.x, p.z));
    const heading = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const next = state.rings.find((ring) => !ring.passed);

    panel(20, 18, 310, 114, PALETTE.panelEdge, 0.93);
    label('NORTHSTAR / WHITEOUT', 36, 43, 23, PALETTE.text, 'left', FONT);
    label('ALPINE MEDICAL AIRLIFT', 36, 68, 13, PALETTE.textDim);
    label('BEACONS', 36, 95, 13, PALETTE.hud);
    label(state.ringsPassed + ' / ' + MISSION.ringCount, 312, 95, 17, PALETTE.text, 'right');
    for (let i = 0; i < MISSION.ringCount; i += 1) {
      ctx.fillStyle = i < state.ringsPassed ? PALETTE.hud : '#3d5d68';
      ctx.fillRect(130 + i * 47, 91, 38, 7);
    }

    panel(W / 2 - 145, 18, 290, 92, PALETTE.panelEdge, 0.93);
    label('HEADING', W / 2, 38, 13, PALETTE.textDim, 'center');
    label(directions[Math.round(heading / 45) % 8] + '  /  ' +
      String(Math.round(heading) % 360).padStart(3, '0') + '°', W / 2, 66, 27, PALETTE.text, 'center');
    ctx.strokeStyle = PALETTE.hudDim; ctx.lineWidth = 1;
    ctx.beginPath();
    for (let d = -60; d <= 60; d += 15) {
      const x = W / 2 + d * 1.75;
      ctx.moveTo(x, 91); ctx.lineTo(x, d === 0 ? 82 : 87);
    }
    ctx.stroke();

    panel(W - 300, 18, 280, 114, PALETTE.panelEdge, 0.93);
    label('TIME LEFT', W - 284, 43, 13, PALETTE.textDim);
    label('SCORE', W - 36, 43, 13, PALETTE.textDim, 'right');
    label(Math.ceil(state.timeLeft) + 's', W - 284, 79, 30,
      state.timeLeft < 20 ? PALETTE.hudWarn : PALETTE.hud);
    label(String(state.score).padStart(5, '0'), W - 36, 79, 27, PALETTE.text, 'right');

    drawInstrument(20, 220, 'SPEED', Math.round(p.speed * 1.94), 'KT', p.speed / PLANE.maxSpeed);
    drawInstrument(W / 2 - 92, 220, 'VERT SPEED', p.vy.toFixed(1), 'M/S', (p.vy + 42) / 84);
    drawInstrument(W - 204, 220, 'ALTITUDE', Math.round(altitude * 3.28), 'FT', altitude / 220);

    panel(20, 508, 310, 192, PALETTE.panelEdge, 0.93);
    label('FLIGHT SYSTEMS', 36, 529, 14, PALETTE.hud);
    drawBar(36, 567, 278, p.throttle, 'THROTTLE', Math.round(p.throttle * 100) + '%', PALETTE.hud);
    drawBar(36, 612, 278, p.fuel / PLANE.maxFuel, 'FUEL', Math.round(p.fuel) + '%',
      p.fuel < 25 ? PALETTE.hudWarn : '#8cdbb5');
    drawBar(36, 657, 278, p.damage / PLANE.maxDamage, 'DAMAGE', Math.round(p.damage) + '%', PALETTE.damage);

    panel(W - 344, 508, 324, 192, PALETTE.panelEdge, 0.93);
    let phase = 'BEACON RUN';
    let objective;
    if (screen === SCREEN_WIN) {
      phase = 'COMPLETE';
      objective = 'RELIEF DELIVERED';
    } else if (screen === SCREEN_OVER) {
      phase = 'ABORTED';
      objective = 'AIRCRAFT / MISSION LOST';
    } else if (next) {
      const distance = Math.round(Math.hypot(next.x - p.x, next.y - p.y, next.z - p.z));
      objective = 'BEACON ' + String(next.index + 1).padStart(2, '0') + ' / ' +
        String(MISSION.ringCount).padStart(2, '0') + '  ·  ' + distance + 'M';
    } else {
      phase = 'RETURN TO BASE';
      const runwayZ = 170;
      const runwayY = terrainHeightAt(0, runwayZ) + 1.5;
      const distance = Math.round(Math.hypot(p.x, p.y - runwayY, p.z - runwayZ));
      objective = 'RUNWAY 27  ·  ' + distance + 'M';
    }
    label('MISSION // ' + phase, W - 328, 529, 14,
      screen === SCREEN_OVER ? PALETTE.hudWarn : PALETTE.hud);
    label(objective, W - 328, 556, 18, PALETTE.text);
    label('WIN  3 BEACONS + LAND < 107 KT', W - 328, 582, 12, '#a5e5c1');
    label('LOSE  TIME OUT / AIRCRAFT LOST', W - 328, 603, 12, '#ffb2a1');
    const jammer = state.drone.destroyed ? 'DOWN' :
      state.drone.active ? 'ACTIVE  ' + Math.max(0, Math.round(state.drone.hp)) + ' HP' : 'STANDBY';
    label('JAMMER  //  ' + jammer, W - 328, 629, 13,
      state.drone.active && !state.drone.destroyed ? '#ff8b82' : PALETTE.textDim);
    label('FLARES  ' + String(flares).padStart(2, '0') + '   ·   REVEAL  ' +
      flareTimer.toFixed(1) + 'S', W - 328, 655, 13, PALETTE.text);
    label('WHITEOUT  ' + Math.round(whiteout * 100) + '%   ·   VISIBILITY  ' +
      Math.round((1 - visibleWhiteout) * 100) + '%', W - 328, 679, 12,
      whiteout > 0.35 && flareTimer <= 0 ? PALETTE.hudWarn : PALETTE.textDim);

    panel(W / 2 - 282, 642, 564, 58, PALETTE.panelEdge, 0.9);
    label('W/S THROTTLE  ·  MOUSE STEER  ·  I/K PITCH  ·  A/D ROLL',
      W / 2, 660, 13, PALETTE.text, 'center');
    label('F / LEFT CLICK FIRE  ·  E / RIGHT CLICK FLARE  ·  P PAUSE',
      W / 2, 682, 13, PALETTE.textDim, 'center');

    if (next && screen === SCREEN_PLAY) {
      const angle = Math.atan2(next.x - p.x, next.z - p.z) - p.heading;
      const x = W / 2 + Math.sin(angle) * 180;
      ctx.save(); ctx.translate(x, 190); ctx.rotate(angle); ctx.fillStyle = PALETTE.hud;
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(8, 7); ctx.lineTo(-8, 7); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    if (p.stall && screen === SCREEN_PLAY) {
      panel(W / 2 - 164, 344, 328, 37, PALETTE.hudWarn, 0.95);
      label('STALL  //  LOWER THE NOSE', W / 2, 362, 17, PALETTE.hudWarn, 'center');
    }
    if (screen === SCREEN_PLAY && state.messageTimer > 0 && state.message) {
      panel(W / 2 - 236, 122, 472, 40, PALETTE.hud, 0.94);
      label(state.message, W / 2, 142, 16, PALETTE.hud, 'center');
    }
  }

  function drawOverlay(state, screen, best) {
    if (screen === SCREEN_TITLE) {
      panel(W / 2 - 300, 126, 600, 198, PALETTE.hud, 0.96);
      label('FLIGHT 27  //  ALPINE MEDICAL AIRLIFT', W / 2, 149, 13, PALETTE.hud, 'center');
      label('NORTHSTAR WHITEOUT', W / 2, 184, 36, PALETTE.text, 'center', FONT);
      label('A relief flight through the high mountains.', W / 2, 216, 17, PALETTE.textDim, 'center', FONT);
      label('CLEAR 3 BEACONS  /  LAND BELOW 107 KT', W / 2, 246, 15, PALETTE.text, 'center');
      ctx.fillStyle = PALETTE.hud; ctx.fillRect(W / 2 - 164, 273, 328, 34);
      label('SPACE / CLICK TO LAUNCH', W / 2, 290, 16, '#102a38', 'center');
    } else if (screen === SCREEN_WIN) {
      panel(W / 2 - 300, 126, 600, 192, '#8cdbb5', 0.97);
      label('MISSION COMPLETE  //  RUNWAY 27', W / 2, 151, 14, '#8cdbb5', 'center');
      label('RELIEF DELIVERED', W / 2, 185, 35, PALETTE.text, 'center', FONT);
      label('LANDING GRADE ' + (state.landingGrade || 'A') + '   ·   BEACONS ' +
        state.ringsPassed + '/' + MISSION.ringCount + '   ·   DAMAGE ' +
        Math.round(state.plane.damage) + '%', W / 2, 221, 15, PALETTE.text, 'center');
      label('SCORE ' + state.score + '   ·   BEST ' + (best || 0) + '   ·   FUEL ' +
        Math.round(state.plane.fuel) + '%', W / 2, 250, 15, '#8cdbb5', 'center');
      label('SPACE / CLICK TO FLY AGAIN', W / 2, 288, 15, PALETTE.textDim, 'center');
    } else if (screen === SCREEN_OVER) {
      panel(W / 2 - 280, 126, 560, 168, PALETTE.hudWarn, 0.97);
      label('MISSION ABORTED', W / 2, 150, 14, PALETTE.hudWarn, 'center');
      label('RESCUE FAILED', W / 2, 184, 35, PALETTE.text, 'center', FONT);
      label(state.message || 'The relief flight could not be completed.', W / 2, 219, 17, PALETTE.text, 'center', FONT);
      label('BEACONS ' + state.ringsPassed + '/' + MISSION.ringCount + '   ·   SCORE ' +
        state.score, W / 2, 247, 14, PALETTE.textDim, 'center');
      label('SPACE / CLICK TO RETRY', W / 2, 274, 15, PALETTE.hudWarn, 'center');
    } else if (screen === SCREEN_PAUSED) {
      panel(W / 2 - 170, 126, 340, 82, PALETTE.hud, 0.95);
      label('PAUSED', W / 2, 153, 27, PALETTE.text, 'center');
      label('P / ESC TO RESUME', W / 2, 184, 14, PALETTE.hud, 'center');
    }
  }

  function draw(state, screen, best) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const backdrop = ctx.createLinearGradient(0, 0, 0, canvas.height);
    backdrop.addColorStop(0, '#254c69');
    backdrop.addColorStop(0.42, '#75a9ba');
    backdrop.addColorStop(0.72, '#c5dcd9');
    backdrop.addColorStop(1, '#f3d9b2');
    ctx.fillStyle = backdrop; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    const cam = cameraFor(state);
    const weather = state.weather;
    const whiteout = clamp(weather?.whiteout ?? 0, 0, 1);
    const flareTimer = Math.max(0, weather?.flareTimer ?? 0);
    const flare = clamp(flareTimer * 2, 0, 1);
    const visibleWhiteout = visibilityObscured(weather);
    const flares = weather?.flares ?? 0;
    drawSky(cam, state.elapsed);
    drawMountains(cam);
    drawTerrain(cam);
    drawRunway(cam);
    drawWeather(visibleWhiteout, state.elapsed);
    const rings = state.rings.map((ring) => ({ ring, point: project(ring.x, ring.y, ring.z, cam) }))
      .filter((item) => item.point).sort((a, b) => b.point.depth - a.point.depth);
    for (const item of rings) drawRing(item.ring, cam, state);
    drawDrone(state.drone, cam, state.elapsed);
    drawTracers(state.tracers, cam);
    drawParticles(state.particles, cam);
    drawFlare(state.plane, state.elapsed, flare);
    drawPlane(state.plane, state.elapsed, flare);
    drawDamageNumbers(state.damageNumbers, cam);
    drawHud(state, screen, whiteout, visibleWhiteout, flares, flareTimer);
    drawOverlay(state, screen, best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
