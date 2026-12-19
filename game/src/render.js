// Daylight estuary presentation. All scenery, aircraft, and instruments are
// drawn from the live simulation using the native Canvas 2D context.
import { DRONE, FONT, MISSION, MONO, PLANE, VIEW } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './world.js';

const W = VIEW.width;
const H = VIEW.height;
const TAU = Math.PI * 2;
const C = {
  ink: '#244541', muted: '#647a6d', paper: '#f5f0d9', line: '#c8c9ae',
  teal: '#267e78', deep: '#183e3c', coral: '#dc7057', red: '#be5548',
  gold: '#e5b762', white: '#fff9e8', dark: '#173a38', sea: '#79b5b1',
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const headingDegrees = (heading) => ((heading * 180 / Math.PI) % 360 + 360) % 360;

export function createRenderer(canvas, terrainHeightAt) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, ox: 0, oy: 0 };
  const cols = 32;
  const terrainRows = [new Float32Array(cols + 1), new Float32Array(cols + 1)];
  const depths = [12, 18, 26, 38, 53, 75, 105, 145, 200, 270, 360,
    470, 610, 780, 980, 1220, 1520, 1900, 2400, 3000];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth || W;
    const ch = canvas.clientHeight || H;
    const width = Math.round(cw * dpr);
    const height = Math.round(ch * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    view.scale = Math.min(width / W, height / H);
    view.ox = (width - W * view.scale) / 2;
    view.oy = (height - H * view.scale) / 2;
  }

  function rounded(x, y, w, h, radius, fill, stroke, lineWidth = 1) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }

  function panel(x, y, w, h, fill = 'rgba(248,245,226,0.95)') {
    rounded(x, y + 3, w, h, 9, 'rgba(37,71,65,0.14)');
    rounded(x, y, w, h, 9, fill, 'rgba(255,255,242,0.8)', 1.5);
  }

  function text(value, x, y, size, color = C.ink, align = 'left', weight = '600', font = FONT) {
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + size + 'px ' + font;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(String(value), x, y);
  }

  function polygon(points, fill, stroke = null, width = 1) {
    if (points.some((point) => !point)) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function shape(points, fill, stroke = null, width = 1) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function cameraFor(plane) {
    const sin = Math.sin(plane.heading);
    const cos = Math.cos(plane.heading);
    return {
      x: plane.x - sin * VIEW.camBack,
      y: plane.y + VIEW.camUp,
      z: plane.z - cos * VIEW.camBack,
      sin, cos,
      horizon: H * 0.39 + plane.pitch * 32,
      heading: plane.heading,
    };
  }

  // Vertical compression gives a useful, readable view of both the aircraft
  // and the broad, low-lying estuary without moving the physical camera.
  function project(x, y, z, cam) {
    const dx = x - cam.x;
    const dz = z - cam.z;
    const rx = dx * cam.cos - dz * cam.sin;
    const depth = dx * cam.sin + dz * cam.cos;
    if (depth < 5) return null;
    const scale = VIEW.fov / depth;
    return { x: W / 2 + rx * scale, y: cam.horizon - (y - cam.y) * scale * 0.48, scale, depth };
  }

  function ground(x, z, cam, lift = 0.3) {
    return project(x, terrainHeightAt(x, z) + lift, z, cam);
  }

  function groundQuad(cam, x0, x1, z0, z1, fill, lift = 0.3) {
    polygon([ground(x0, z0, cam, lift), ground(x1, z0, cam, lift),
      ground(x1, z1, cam, lift), ground(x0, z1, cam, lift)], fill);
  }

  function drawSky(cam) {
    const sky = ctx.createLinearGradient(0, 0, 0, 390);
    sky.addColorStop(0, '#78b8c6');
    sky.addColorStop(0.55, '#b8d7cf');
    sky.addColorStop(1, '#f4e3b8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const sunX = 1050 - Math.sin(cam.heading) * 125;
    const sunY = 145 + (cam.horizon - H * 0.39) * 0.3;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 145);
    glow.addColorStop(0, 'rgba(255,248,213,0.65)');
    glow.addColorStop(1, 'rgba(255,248,213,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 145, sunY - 145, 290, 290);
    ctx.fillStyle = '#fff2c9';
    ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, TAU); ctx.fill();

    ctx.save();
    ctx.fillStyle = 'rgba(255,251,232,0.58)';
    for (let i = 0; i < 7; i += 1) {
      const x = ((i * 219 + 90 - cam.heading * 45) % 1550 + 1550) % 1550 - 120;
      const y = 145 + (i % 3) * 30 + (cam.horizon - H * 0.39) * 0.2;
      ctx.beginPath();
      ctx.ellipse(x, y, 80 + (i % 3) * 12, 10, 0, 0, TAU);
      ctx.ellipse(x - 24, y - 7, 33, 13, 0, 0, TAU);
      ctx.ellipse(x + 22, y - 5, 42, 12, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Soft, layered banks on the far shore establish scale above the waterline.
    for (let layer = 0; layer < 3; layer += 1) {
      const base = cam.horizon - 10 + layer * 10;
      ctx.fillStyle = ['#b2c8bc', '#9fbcae', '#92b2a5'][layer];
      ctx.beginPath(); ctx.moveTo(0, base + 26);
      for (let x = 0; x <= W + 40; x += 40) {
        const u = x + cam.heading * 90;
        const ridge = Math.sin(u * 0.005 + layer * 1.7) * (13 - layer * 2) +
          Math.sin(u * 0.013 + layer) * 5;
        ctx.lineTo(x, base + ridge);
      }
      ctx.lineTo(W, base + 42); ctx.lineTo(0, base + 42); ctx.closePath(); ctx.fill();
    }
    const water = ctx.createLinearGradient(0, cam.horizon, 0, H);
    water.addColorStop(0, '#a7c8bc');
    water.addColorStop(1, '#6ca8a3');
    ctx.fillStyle = water;
    ctx.fillRect(0, cam.horizon + 22, W, H - cam.horizon - 22);
  }

  function channelCenter(z, branch) {
    return branch * 420 + Math.sin(z * 0.004 + branch * 1.3) * 76 + Math.sin(z * 0.0018) * 35;
  }

  function channelWidth(z, branch) {
    return branch === 0 ? 108 + Math.sin(z * 0.006) * 18 : 48 + Math.sin(z * 0.004 + branch) * 12;
  }

  function terrainColor(x, z, depth) {
    let wet = false;
    for (let branch = -1; branch <= 1; branch += 1) {
      if (Math.abs(x - channelCenter(z, branch)) < channelWidth(z, branch)) wet = true;
    }
    const salt = Math.sin(x * 0.009 + Math.sin(z * 0.004)) + Math.cos(z * 0.008 - x * 0.002);
    let rgb;
    if (wet) rgb = salt > 0.8 ? [124, 185, 179] : [104, 170, 170];
    else if (salt > 0.9) rgb = [202, 198, 155];
    else if (salt > -0.5) rgb = [166, 187, 145];
    else rgb = [143, 177, 137];
    const fog = clamp((depth - 350) / 2700, 0, 0.65);
    return 'rgb(' + Math.round(rgb[0] * (1 - fog) + 188 * fog) + ',' +
      Math.round(rgb[1] * (1 - fog) + 205 * fog) + ',' +
      Math.round(rgb[2] * (1 - fog) + 183 * fog) + ')';
  }

  function terrainRow(cam, depth, row) {
    const f = VIEW.fov / depth;
    for (let i = 0; i <= cols; i += 1) {
      const rx = (i / cols * 2 - 1) * depth * 0.72;
      const x = cam.x + rx * cam.cos + depth * cam.sin;
      const z = cam.z - rx * cam.sin + depth * cam.cos;
      row[i] = cam.horizon - (terrainHeightAt(x, z) - cam.y) * f * 0.48;
    }
  }

  function drawTerrain(cam) {
    let far = terrainRows[0];
    let near = terrainRows[1];
    terrainRow(cam, depths[depths.length - 1], far);
    for (let r = depths.length - 2; r >= 0; r -= 1) {
      const d0 = depths[r];
      const d1 = depths[r + 1];
      terrainRow(cam, d0, near);
      const middle = (d0 + d1) * 0.5;
      for (let i = 0; i < cols; i += 1) {
        const rx = ((i + 0.5) / cols * 2 - 1) * middle * 0.72;
        const x = cam.x + rx * cam.cos + middle * cam.sin;
        const z = cam.z - rx * cam.sin + middle * cam.cos;
        const sx0 = W / 2 + (i / cols * 2 - 1) * 0.72 * VIEW.fov;
        const sx1 = W / 2 + ((i + 1) / cols * 2 - 1) * 0.72 * VIEW.fov;
        ctx.fillStyle = terrainColor(x, z, middle);
        ctx.beginPath(); ctx.moveTo(sx0, far[i]); ctx.lineTo(sx1, far[i + 1]);
        ctx.lineTo(sx1, near[i + 1]); ctx.lineTo(sx0, near[i]); ctx.closePath(); ctx.fill();
      }
      const previous = far; far = near; near = previous;
    }
    drawChannels(cam);
    drawRunway(cam, MISSION.startRunway);
    drawRunway(cam, MISSION.finishRunway);
  }

  function drawChannels(cam) {
    const start = Math.floor((cam.z - 300) / 48) * 48;
    const end = start + 3000;
    for (let branch = -1; branch <= 1; branch += 1) {
      for (let z1 = end; z1 > start; z1 -= 48) {
        const z0 = z1 - 48;
        const c0 = channelCenter(z0, branch), c1 = channelCenter(z1, branch);
        const w0 = channelWidth(z0, branch), w1 = channelWidth(z1, branch);
        const a = ground(c0 - w0, z0, cam, 0.45);
        const b = ground(c0 + w0, z0, cam, 0.45);
        const c = ground(c1 + w1, z1, cam, 0.45);
        const d = ground(c1 - w1, z1, cam, 0.45);
        if (!a || !b || !c || !d) continue;
        polygon([a, b, c, d], branch === 0 ? '#78b7b2' : '#82bbb2');
        ctx.strokeStyle = 'rgba(237,229,187,0.68)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(d.x, d.y);
        ctx.moveTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke();
      }
      for (let z = start; z < end; z += 144) {
        const center = channelCenter(z, branch);
        const offset = Math.sin(z * 0.019 + branch) * channelWidth(z, branch) * 0.55;
        const a = ground(center + offset - 9, z, cam, 0.65);
        const b = ground(center + offset + 9, z, cam, 0.65);
        if (!a || !b || a.depth > 1250) continue;
        ctx.strokeStyle = 'rgba(239,249,225,0.55)';
        ctx.lineWidth = clamp(a.scale * 0.5, 1, 3);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
  }

  function drawRunway(cam, runway) {
    const half = runway.width / 2;
    const step = 22;
    for (let z = runway.end; z > runway.start; z -= step) {
      const z0 = Math.max(runway.start, z - step);
      groundQuad(cam, -half - 12, half + 12, z0, z, '#b9b18b', 0.55);
      groundQuad(cam, -half, half, z0, z, '#727a70', 0.8);
      groundQuad(cam, -half + 1, -half + 2.2, z0, z, '#e3dfc5', 1);
      groundQuad(cam, half - 2.2, half - 1, z0, z, '#e3dfc5', 1);
      if (Math.round((z - runway.start) / step) % 2 === 0) {
        groundQuad(cam, -1.15, 1.15, z0 + 4, Math.min(z0 + 15, z), '#f8f2d5', 1.1);
      }
    }
    for (let i = -3; i <= 3; i += 1) {
      if (i === 0) continue;
      const x = i * (half - 5) / 3;
      groundQuad(cam, x - 1.7, x + 1.7, runway.start + 9, runway.start + 20, '#f5efd7', 1.2);
      groundQuad(cam, x - 1.7, x + 1.7, runway.end - 20, runway.end - 9, '#f5efd7', 1.2);
    }
    const sign = ground(0, runway.start + 32, cam, 1.4);
    if (sign && sign.depth > 70 && sign.depth < 650) {
      text(runway.name, sign.x, sign.y, clamp(sign.scale * 8, 11, 34), '#f2ead3', 'center', '800', MONO);
    }
  }

  function drawGauge(cam, gauge) {
    const baseY = terrainHeightAt(gauge.x, gauge.z);
    const base = project(gauge.x, baseY + 1, gauge.z, cam);
    const top = project(gauge.x, baseY + 36, gauge.z, cam);
    if (!base || !top || base.depth > 1800) return;
    const s = clamp(base.scale * 0.45, 0.55, 3.4);
    ctx.strokeStyle = '#e9e9d1'; ctx.lineWidth = 4 * s;
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.strokeStyle = '#4d746b'; ctx.lineWidth = 1.4 * s;
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    for (let i = 1; i <= 3; i += 1) {
      const y = base.y + (top.y - base.y) * i / 4;
      ctx.strokeStyle = '#d77961'; ctx.lineWidth = 2 * s;
      ctx.beginPath(); ctx.moveTo(base.x - 3 * s, y); ctx.lineTo(base.x + 3 * s, y); ctx.stroke();
    }
    rounded(top.x - 8 * s, top.y - 7 * s, 16 * s, 10 * s, 2 * s, C.coral, C.white, 1);
    ctx.fillStyle = '#f9f0cf'; ctx.beginPath(); ctx.arc(top.x, top.y - 3 * s, 2 * s, 0, TAU); ctx.fill();
  }

  function drawPontoon(cam, target) {
    const x = target.x, z = target.z;
    groundQuad(cam, x - 21, x + 21, z - 11, z + 11, '#e9d7af', 1.3);
    groundQuad(cam, x - 23, x + 23, z - 13, z - 10, '#c76e55', 1.5);
    groundQuad(cam, x - 23, x + 23, z + 10, z + 13, '#c76e55', 1.5);
    const base = project(x, terrainHeightAt(x, z) + 2, z, cam);
    const head = project(x, terrainHeightAt(x, z) + 12, z, cam);
    if (!base || !head || base.depth > 1700) return;
    const s = clamp(base.scale * 0.42, 0.5, 3);
    ctx.strokeStyle = '#405b51'; ctx.lineWidth = 3 * s;
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(head.x, head.y + 3 * s); ctx.stroke();
    ctx.fillStyle = C.coral;
    ctx.beginPath(); ctx.arc(head.x, head.y, 3.5 * s, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff4d9'; ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.arc(base.x + 9 * s, base.y - 3 * s, 4 * s, 0, TAU); ctx.stroke();
  }

  function drawWaypoint(cam, state) {
    let target, title, action;
    if (state.phase === 0) {
      target = state.gauge; title = 'TIDE GAUGE'; action = 'SURVEY AREA';
    } else if (state.phase === 1) {
      target = state.target; title = 'PONTOON'; action = 'DROP ZONE';
    } else if (state.phase === 2) {
      target = { x: 0, y: terrainHeightAt(0, MISSION.finishRunway.start + 60) + 14,
        z: MISSION.finishRunway.start + 60 };
      title = 'LEVEE AIRSTRIP'; action = 'LAND 27';
    } else return;
    const marker = project(target.x, target.y + (state.phase === 1 ? 18 : 0), target.z, cam);
    if (!marker || marker.x < 305 || marker.x > 975 || marker.y < 115 || marker.y > 510) return;
    const x = marker.x, y = marker.y;
    ctx.strokeStyle = C.white; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y - 28); ctx.stroke();
    shape([[x, y + 8], [x + 8, y], [x, y - 8], [x - 8, y]], C.coral, C.white, 2);
    rounded(x - 77, y - 69, 154, 38, 6, 'rgba(31,72,68,0.93)', 'rgba(255,255,240,0.8)');
    text(title, x, y - 57, 14, C.white, 'center', '800');
    text(action, x, y - 42, 11, '#c5e1cf', 'center', '700', MONO);
  }

  function drawDrone(cam, drone, time) {
    if (!drone.active || drone.destroyed) return;
    const at = project(drone.x, drone.y, drone.z, cam);
    if (!at || at.depth > 1600) return;
    const s = clamp(at.scale * 0.085, 0.55, 1.4);
    ctx.save(); ctx.translate(at.x, at.y + Math.sin(time * 4) * 2); ctx.scale(s, s);
    ctx.strokeStyle = '#304e4a'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-26, -4); ctx.lineTo(26, -4); ctx.stroke();
    ctx.fillStyle = 'rgba(238,247,224,0.45)';
    ctx.beginPath(); ctx.ellipse(-31, -8, 22, 6, 0, 0, TAU); ctx.ellipse(31, -8, 22, 6, 0, 0, TAU); ctx.fill();
    shape([[-22, -9], [0, -18], [22, -9], [18, 9], [0, 17], [-18, 9]], '#384e4a', C.white, 2);
    shape([[-12, -9], [0, -13], [12, -9], [10, 4], [-10, 4]], '#e17d61');
    ctx.fillStyle = '#ffe0a6'; ctx.beginPath(); ctx.arc(0, 2, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#264640'; ctx.fillRect(-28, -33, 56, 6);
    ctx.fillStyle = '#e98167'; ctx.fillRect(-27, -32, 54 * clamp(drone.hp / DRONE.maxHp, 0, 1), 4);
    text('DRONE', 0, -43, 13, C.white, 'center', '800', MONO);
    ctx.restore();
  }

  function drawTracers(cam, tracers) {
    for (const tracer of tracers) {
      const a = project(tracer.x, tracer.y, tracer.z, cam);
      const b = project(tracer.tx, tracer.ty, tracer.tz, cam);
      if (!a || !b) continue;
      ctx.save(); ctx.globalAlpha = clamp(tracer.life / tracer.maxLife, 0, 1);
      ctx.strokeStyle = tracer.friendly ? '#ecf7d8' : '#f27c5c'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = '#fff9d8'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    }
  }

  function drawParticles(cam, particles) {
    for (const particle of particles) {
      const at = project(particle.x, particle.y, particle.z, cam);
      if (!at || at.depth > 1500) continue;
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      const size = clamp(particle.size * at.scale * 0.3, 1.5, 20);
      ctx.save();
      ctx.globalAlpha = alpha * 0.8;
      if (particle.kind === 'canister') {
        rounded(at.x - size * 0.55, at.y - size, size * 1.1, size * 2, size * 0.35, '#f3e7c7', '#b95c4a', 2);
        ctx.fillStyle = '#db755a';
        ctx.fillRect(at.x - size * 0.5, at.y - size * 0.2, size, size * 0.4);
      } else if (particle.kind === 'splash') {
        ctx.strokeStyle = '#faffec'; ctx.lineWidth = Math.max(1.5, size * 0.25);
        ctx.beginPath(); ctx.arc(at.x, at.y, size, 0, TAU); ctx.stroke();
      } else if (particle.kind === 'smoke') {
        ctx.fillStyle = '#e2e7d4';
        ctx.beginPath(); ctx.arc(at.x, at.y, size, 0, TAU); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawPlane(state, time) {
    const p = state.plane;
    const altitude = p.y - terrainHeightAt(p.x, p.z);
    const x = W / 2, y = H * 0.61 + p.pitch * 24;
    if (altitude < 24) {
      ctx.fillStyle = 'rgba(36,67,55,' + (0.18 * (1 - clamp(altitude / 24, 0, 1))) + ')';
      ctx.beginPath(); ctx.ellipse(x + 8, y + 100, 145, 18, 0, 0, TAU); ctx.fill();
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(-p.roll * 0.48);
    ctx.translate(0, p.onGround ? 0 : Math.sin(time * 2.5) * 1.2);

    // The broad utility wing, seen from above and behind.
    shape([[-219, -5], [-208, -29], [-90, -53], [-39, -57], [39, -57],
      [90, -53], [208, -29], [219, -5], [211, 5], [82, 10], [38, 22],
      [-38, 22], [-82, 10], [-211, 5]], '#869588', '#314c46', 3);
    const wing = ctx.createLinearGradient(0, -55, 0, 12);
    wing.addColorStop(0, '#fff5db'); wing.addColorStop(0.65, '#e9e1c4'); wing.addColorStop(1, '#c5c8ae');
    shape([[-216, -10], [-205, -31], [-91, -51], [-38, -54], [38, -54], [91, -51],
      [205, -31], [216, -10], [207, 0], [81, 5], [35, 17], [-35, 17], [-81, 5], [-207, 0]], wing, '#506a5c', 2);
    shape([[-216, -10], [-205, -31], [-177, -36], [-180, -1], [-207, 0]], '#d8745b');
    shape([[216, -10], [205, -31], [177, -36], [180, -1], [207, 0]], '#d8745b');
    ctx.strokeStyle = 'rgba(83,111,93,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-171, -2); ctx.lineTo(-98, -6); ctx.moveTo(171, -2); ctx.lineTo(98, -6); ctx.stroke();
    ctx.fillStyle = '#fff8db'; ctx.beginPath(); ctx.arc(-211, -9, 3, 0, TAU); ctx.arc(211, -9, 3, 0, TAU); ctx.fill();
    ctx.fillStyle = '#db6852'; ctx.beginPath(); ctx.arc(-212, -9, 2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#73b69d'; ctx.beginPath(); ctx.arc(212, -9, 2, 0, TAU); ctx.fill();

    // Two independent booms run aft from the engines to the joined tail.
    for (const side of [-1, 1]) {
      ctx.save(); ctx.scale(side, 1);
      shape([[69, -58], [91, -57], [100, -41], [96, 2], [95, 71], [89, 88],
        [73, 88], [68, 70], [66, 4], [63, -39]], '#6b7b6c', '#314c46', 2.5);
      shape([[71, -58], [89, -57], [96, -40], [92, 3], [92, 68], [87, 79],
        [76, 79], [72, 68], [71, 3], [66, -40]], '#e5ddc2');
      shape([[71, -51], [88, -51], [92, -41], [90, -25], [70, -25]], '#d7775e');
      ctx.strokeStyle = '#a1aa94'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(81, 3); ctx.lineTo(81, 65); ctx.stroke();
      ctx.restore();
    }
    shape([[-90, 62], [-54, 57], [54, 57], [90, 62], [94, 78], [53, 75],
      [-53, 75], [-94, 78]], '#f1e7c9', '#526b5c', 2);
    shape([[-91, 64], [-72, 62], [-72, 76], [-93, 78]], '#d7775e');
    shape([[91, 64], [72, 62], [72, 76], [93, 78]], '#d7775e');
    for (const side of [-1, 1]) {
      ctx.save(); ctx.scale(side, 1);
      shape([[68, 67], [72, 34], [77, 21], [87, 18], [92, 34], [94, 72], [89, 91], [75, 91]],
        '#ebdfc4', '#526b5c', 2);
      shape([[75, 35], [78, 24], [86, 22], [90, 35], [91, 49], [74, 49]], '#d97459');
      shape([[75, 78], [89, 78], [88, 88], [76, 88]], '#c7c4a8');
      ctx.restore();
    }

    // Central cabin and cockpit glazing.
    shape([[0, -118], [16, -106], [27, -74], [29, -30], [24, 17], [16, 51],
      [0, 64], [-16, 51], [-24, 17], [-29, -30], [-27, -74], [-16, -106]], '#526d60', '#314c46', 2.5);
    const fuselage = ctx.createLinearGradient(-28, 0, 28, 0);
    fuselage.addColorStop(0, '#c9c6a9'); fuselage.addColorStop(0.3, '#fff4d7');
    fuselage.addColorStop(0.68, '#f4e8cc'); fuselage.addColorStop(1, '#bfc3aa');
    shape([[0, -115], [14, -103], [24, -73], [26, -30], [21, 17], [14, 48],
      [0, 59], [-14, 48], [-21, 17], [-26, -30], [-24, -73], [-14, -103]], fuselage);
    shape([[0, -115], [12, -102], [17, -88], [-17, -88], [-12, -102]], '#da765b');
    shape([[-20, -74], [-13, -88], [13, -88], [20, -74], [19, -49], [-19, -49]], '#365f5d', '#eff0d8', 2);
    shape([[1, -85], [12, -84], [17, -72], [16, -53], [1, -53]], '#85b3a5');
    shape([[-15, -73], [-11, -81], [-2, -84], [-2, -53], [-16, -53]], '#719d91');
    ctx.strokeStyle = '#e6e5cd'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -87); ctx.lineTo(0, -49); ctx.moveTo(-19, -64); ctx.lineTo(19, -64); ctx.stroke();
    shape([[-19, -34], [19, -34], [18, -24], [-18, -24]], '#db795c');
    shape([[-7, -16], [7, -16], [7, 12], [15, 12], [15, 23], [7, 23],
      [7, 31], [-7, 31], [-7, 23], [-15, 23], [-15, 12], [-7, 12]], '#df795b');
    text('SILT  09', 0, 43, 8, '#5e7668', 'center', '800', MONO);

    // Spinning propellers sit above the wing so their twin-engine layout reads clearly.
    for (const side of [-1, 1]) {
      ctx.save(); ctx.translate(side * 81, -56);
      ctx.fillStyle = 'rgba(217,235,219,0.34)'; ctx.strokeStyle = 'rgba(65,94,83,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.ellipse(0, 0, 22, 19, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.rotate(p.throttle > 0.05 ? time * (8 + p.throttle * 15) : 0.4);
      ctx.fillStyle = '#52645a';
      for (let blade = 0; blade < 3; blade += 1) {
        ctx.rotate(TAU / 3);
        ctx.beginPath(); ctx.ellipse(0, -10, 2.8, 11, 0, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = '#efb272'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
      ctx.restore();
    }
    if (p.onGround) {
      ctx.fillStyle = '#354c45';
      ctx.beginPath(); ctx.ellipse(-80, 90, 5, 10, 0, 0, TAU); ctx.ellipse(80, 90, 5, 10, 0, 0, TAU); ctx.fill();
    }
    if (p.hull < 50) {
      ctx.fillStyle = 'rgba(77,96,79,0.42)';
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath(); ctx.arc(34 + i * 7, 49 + i * 11 + Math.sin(time * 3 + i) * 3, 4 + i * 2, 0, TAU); ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawDamage(cam, numbers) {
    for (const number of numbers) {
      const at = project(number.x, number.y, number.z, cam);
      if (!at) continue;
      const alpha = clamp(number.life / number.maxLife, 0, 1);
      const y = at.y - (1 - alpha) * 35;
      ctx.save(); ctx.globalAlpha = alpha;
      ctx.font = '800 28px ' + MONO; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = '#fff5d8';
      const sign = number.kind === 'score' || number.kind === 'bonus' ? '+' : '−';
      const value = sign + Math.abs(number.amount);
      ctx.strokeText(value, at.x, y);
      ctx.fillStyle = number.kind === 'friendly' ? C.teal : C.red;
      ctx.fillText(value, at.x, y); ctx.restore();
    }
  }

  function drawTop(state) {
    panel(20, 16, 264, 72);
    rounded(30, 26, 45, 50, 6, C.teal);
    ctx.strokeStyle = '#f9f3da'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(39, 51); ctx.lineTo(66, 51); ctx.moveTo(52.5, 36); ctx.lineTo(52.5, 66); ctx.stroke();
    ctx.fillStyle = C.coral; ctx.beginPath(); ctx.arc(52.5, 51, 4, 0, TAU); ctx.fill();
    text('SILTWING', 88, 40, 26, C.ink, 'left', '800');
    text('FLOODLINE DISPATCH', 88, 64, 13, C.muted, 'left', '800', MONO);

    const timeLeft = Math.max(0, Math.ceil(state.timeLeft));
    const time = Math.floor(timeLeft / 60) + ':' + String(timeLeft % 60).padStart(2, '0');
    const phase = ['SURVEY', 'DROP', 'LAND', 'COMPLETE'][clamp(state.phase, 0, 3)];
    const heading = String(Math.round(headingDegrees(state.plane.heading)) % 360).padStart(3, '0') + '°';
    const tiles = [
      ['TIME LEFT', time, state.timeLeft < 20 ? C.red : C.ink],
      ['FLIGHT PHASE', phase, C.teal],
      ['AIRSPEED', Math.round(state.plane.speed) + ' M/S', C.ink],
      ['HEADING', heading, C.ink],
    ];
    for (let i = 0; i < tiles.length; i += 1) {
      const x = 296 + i * 168;
      panel(x, 16, 156, 72);
      text(tiles[i][0], x + 13, 35, 12, C.muted, 'left', '800', MONO);
      text(tiles[i][1], x + 13, 63, 24, tiles[i][2], 'left', '800');
    }
    panel(968, 16, 292, 72, 'rgba(34,83,76,0.95)');
    text('COASTAL AIR SERVICE', 985, 35, 12, '#a9d2bb', 'left', '800', MONO);
    text('RESCUE FLIGHT  /  01', 985, 63, 21, '#fff6db', 'left', '800');
    ctx.fillStyle = '#e8b861'; ctx.beginPath(); ctx.arc(1237, 52, 5, 0, TAU); ctx.fill();
  }

  function drawConditions(y) {
    panel(20, y, 278, 76, 'rgba(247,243,222,0.94)');
    text('WIN', 35, y + 23, 14, C.teal, 'left', '900', MONO);
    text('Survey, drop, then land', 84, y + 23, 15, C.ink, 'left', '700');
    text('LOSE', 35, y + 52, 14, C.red, 'left', '900', MONO);
    text('Time, fuel, hull or crash', 84, y + 52, 15, C.ink, 'left', '700');
  }

  function drawMission(state) {
    const p = state.plane;
    const phase = clamp(state.phase, 0, 2);
    const names = ['SURVEY', 'DELIVER', 'RECOVER'];
    const titles = ['TIDE GAUGE', 'STRANDED PONTOON', 'LEVEE AIRSTRIP'];
    const descriptions = [
      ['Hold near the mast', 'at a safe altitude.'],
      ['Release a flotation canister', 'with SPACE or click.'],
      ['Touch down on runway 27', 'Below 92 M/S, sink under 14.'],
    ];
    const target = phase === 0 ? state.gauge : phase === 1 ? state.target :
      { x: 0, z: (MISSION.finishRunway.start + MISSION.finishRunway.end) / 2 };
    const distance = Math.round(Math.hypot(p.x - target.x, p.z - target.z));
    panel(20, 110, 278, 256);
    rounded(34, 125, 35, 28, 5, C.coral);
    text('0' + (phase + 1), 51.5, 139, 16, C.white, 'center', '900', MONO);
    text('MISSION  /  ' + names[phase], 80, 139, 14, C.muted, 'left', '800', MONO);
    text(titles[phase], 35, 179, phase === 1 ? 22 : 25, C.ink, 'left', '800');
    text(descriptions[phase][0], 35, 211, 16, C.ink, 'left', '500');
    text(descriptions[phase][1], 35, 234, 16, C.ink, 'left', '500');
    ctx.fillStyle = '#d3d5bc'; ctx.fillRect(35, 254, 248, 1);
    text('DISTANCE', 35, 275, 12, C.muted, 'left', '800', MONO);
    text(distance + ' M', 282, 275, 22, C.teal, 'right', '800', MONO);
    if (phase === 0) {
      rounded(35, 294, 247, 7, 3, '#d8decb');
      rounded(35, 294, Math.max(1, 247 * clamp(state.surveyProgress, 0, 1)), 7, 3, C.teal);
      text('SURVEY ' + Math.round(clamp(state.surveyProgress, 0, 1) * 100) + '%', 35, 319, 12, C.muted, 'left', '800', MONO);
    } else if (phase === 1) {
      text('CANISTERS  ' + state.canisters + ' / 2', 35, 310, 14, C.teal, 'left', '800', MONO);
      if (state.dropResult === 'miss') text('MISSED — TRY AGAIN', 35, 333, 13, C.red, 'left', '800', MONO);
    } else {
      text('REDUCE SPEED + SINK', 35, 310, 13, C.teal, 'left', '800', MONO);
      text('KEEP INSIDE THE STRIP', 35, 333, 13, C.muted, 'left', '800', MONO);
    }
    if (phase === 0) {
      text('01  SCAN     02  DROP     03  LAND', 35, 344, 11, C.muted, 'left', '800', MONO);
    }
    drawConditions(379);
  }

  function drawTitle() {
    panel(20, 110, 310, 300, 'rgba(248,245,226,0.96)');
    text('THE ESTUARY IS RISING', 37, 135, 13, C.teal, 'left', '900', MONO);
    text('SILTWING', 35, 174, 38, C.ink, 'left', '900');
    text('FLOODLINE DISPATCH', 36, 206, 21, C.coral, 'left', '900');
    text('One aircraft. One last rescue.', 37, 237, 16, C.ink, 'left', '500');
    text('01  SURVEY THE TIDE GAUGE', 37, 266, 14, C.ink, 'left', '800', MONO);
    text('02  DROP A FLOTATION CANISTER', 37, 291, 14, C.ink, 'left', '800', MONO);
    text('03  LAND ON THE LEVEE', 37, 316, 14, C.ink, 'left', '800', MONO);
    rounded(36, 344, 278, 46, 6, C.coral);
    text('SPACE / CLICK TO FLY', 175, 367, 17, C.white, 'center', '900', MONO);
    drawConditions(424);
  }

  function drawResult(state, won, best) {
    panel(20, 110, 310, 275, 'rgba(248,245,226,0.97)');
    rounded(36, 126, 48, 27, 5, won ? C.teal : C.red);
    text(won ? 'OK' : 'SOS', 60, 139.5, 14, C.white, 'center', '900', MONO);
    text(won ? 'DISPATCH COMPLETE' : 'FLIGHT ENDED', 94, 140, 13, C.muted, 'left', '900', MONO);
    text(won ? 'RESCUE' : 'MISSION', 36, 180, 34, C.ink, 'left', '900');
    text(won ? 'COMPLETE' : 'INCOMPLETE', 36, 215, 30, won ? C.teal : C.red, 'left', '900');
    text(won ? 'The pontoon crew is safe.' : (state.overReason || 'The dispatch could not be completed.'),
      36, 247, 15, C.ink, 'left', '600');
    text(won ? 'LANDING  ' + (state.landingGrade || '—') : 'SCORE', 36, 277, 14, C.muted, 'left', '800', MONO);
    text(String(state.score), 310, 277, 22, C.ink, 'right', '900', MONO);
    text(won ? 'TIME BONUS  +' + state.timeBonus : 'BEST  ' + Math.max(best || 0, state.score),
      36, 302, 13, C.teal, 'left', '800', MONO);
    rounded(36, 323, 278, 43, 6, won ? C.teal : C.coral);
    text('SPACE / CLICK TO FLY AGAIN', 175, 345, 14, C.white, 'center', '900', MONO);
    drawConditions(399);
  }

  function bar(x, y, width, title, value, fraction, color) {
    text(title, x, y, 13, C.muted, 'left', '800', MONO);
    text(value, x + width, y, 15, color, 'right', '900', MONO);
    rounded(x, y + 11, width, 8, 4, '#d7dfcd');
    rounded(x, y + 11, Math.max(1, width * clamp(fraction, 0, 1)), 8, 4, color);
  }

  function drawSystems(state) {
    const p = state.plane;
    panel(992, 110, 268, 236);
    text('AIRCRAFT SYSTEMS', 1009, 133, 14, C.ink, 'left', '900', MONO);
    text('SW-09', 1242, 133, 12, C.muted, 'right', '800', MONO);
    bar(1009, 164, 232, 'FUEL', Math.round(p.fuel) + '%', p.fuel / PLANE.maxFuel, p.fuel < 25 ? C.red : C.teal);
    bar(1009, 207, 232, 'HULL', Math.round(p.hull) + '%', p.hull / PLANE.maxHull, p.hull < 40 ? C.red : C.teal);
    bar(1009, 250, 232, 'THROTTLE', Math.round(p.throttle * 100) + '%', p.throttle, C.coral);
    ctx.fillStyle = '#d3d5bc'; ctx.fillRect(1009, 280, 232, 1);
    const alert = state.drone.active && !state.drone.destroyed;
    ctx.fillStyle = alert ? C.coral : C.teal;
    ctx.beginPath(); ctx.arc(1015, 311, 5, 0, TAU); ctx.fill();
    text(alert ? 'DRONE ACTIVE  ·  F TO FIRE' : state.drone.destroyed ? 'AIRSPACE CLEAR' : 'AIRSPACE MONITORED',
      1028, 311, 12, alert ? C.red : C.teal, 'left', '900', MONO);
    if (p.stall) {
      rounded(992, 358, 268, 46, 7, C.red);
      text('STALL  ·  ADD THROTTLE', 1126, 381, 15, C.white, 'center', '900', MONO);
    }
  }

  function gauge(cx, cy, title, value, unit, fraction, accent) {
    ctx.fillStyle = '#d6d5bd'; ctx.strokeStyle = '#879b88'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, cy, 56, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#244743';
    ctx.beginPath(); ctx.arc(cx, cy, 49, 0, TAU); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#536e60';
    ctx.beginPath(); ctx.arc(cx, cy, 43, Math.PI * 0.75, Math.PI * 2.25); ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.beginPath(); ctx.arc(cx, cy, 43, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * clamp(fraction, 0, 1))); ctx.stroke();
    for (let i = 0; i <= 10; i += 1) {
      const a = Math.PI * (0.75 + i * 0.15);
      const r = i % 5 === 0 ? 33 : 37;
      ctx.strokeStyle = i % 5 === 0 ? '#f5edcf' : '#a2bb9f'; ctx.lineWidth = i % 5 === 0 ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40); ctx.stroke();
    }
    text(title, cx, cy - 23, 15, '#a6d4bb', 'center', '900', MONO);
    text(value, cx, cy + 2, 29, '#fff7df', 'center', '900', MONO);
    text(unit, cx, cy + 27, 13, '#c2d6be', 'center', '800', MONO);
  }

  function drawInstruments(state) {
    const p = state.plane;
    const altitude = Math.max(0, p.y - terrainHeightAt(p.x, p.z));
    const heading = headingDegrees(p.heading);
    panel(422, 542, 436, 132, 'rgba(246,242,221,0.91)');
    gauge(494, 608, 'ALT', Math.round(altitude), 'M  AGL', altitude / 180, '#e9b86c');
    gauge(640, 608, 'SPD', Math.round(p.speed), 'M / S', p.speed / PLANE.maxSpeed,
      p.stall ? '#ef7f67' : '#80c6a9');
    gauge(786, 608, 'HDG', String(Math.round(heading) % 360).padStart(3, '0'), 'DEGREES', heading / 360, '#e9b86c');
  }

  function drawControls() {
    rounded(20, 683, 1240, 27, 6, 'rgba(30,70,65,0.9)');
    text('W/S POWER  ·  A/D OR ←→ BANK  ·  I/K OR ↑↓ PITCH  ·  MOUSE STEER  ·  SPACE / CLICK DROP  ·  F FIRE  ·  E SMOKE  ·  P PAUSE',
      W / 2, 697, 15, '#f8f3da', 'center', '800', MONO);
  }

  function drawNotice(state) {
    const notice = state.messageTimer > 0 ? state.message : state.bigTextTimer > 0 ? state.bigText : '';
    if (!notice) return;
    const width = Math.min(380, Math.max(180, notice.length * 10 + 35));
    rounded(W / 2 - width / 2, 101, width, 36, 6, 'rgba(30,73,68,0.92)');
    text(notice, W / 2, 119, 15, C.white, 'center', '900', MONO);
  }

  function drawPause() {
    panel(464, 170, 352, 116, 'rgba(248,245,226,0.97)');
    text('FLIGHT PAUSED', 640, 208, 28, C.ink, 'center', '900');
    text('PRESS P OR ESC TO RESUME', 640, 246, 15, C.teal, 'center', '800', MONO);
  }

  function draw(state, screen, best, time) {
    resize();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#183e3c'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    const cam = cameraFor(state.plane);
    const t = time || state.elapsed || 0;
    drawSky(cam);
    drawTerrain(cam);
    drawGauge(cam, state.gauge);
    drawPontoon(cam, state.target);
    if (screen !== SCREEN_TITLE && screen !== SCREEN_WIN && screen !== SCREEN_OVER) drawWaypoint(cam, state);
    drawDrone(cam, state.drone, t);
    drawTracers(cam, state.tracers);
    drawParticles(cam, state.particles);
    drawPlane(state, t);
    drawDamage(cam, state.damageNumbers);
    drawTop(state);
    if (screen === SCREEN_TITLE) drawTitle();
    else if (screen === SCREEN_WIN) drawResult(state, true, best);
    else if (screen === SCREEN_OVER) drawResult(state, false, best);
    else drawMission(state);
    drawSystems(state);
    drawInstruments(state);
    drawControls();
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawNotice(state);
    if (screen === SCREEN_PAUSED) drawPause();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, resize };
}
