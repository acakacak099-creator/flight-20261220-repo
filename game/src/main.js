// TIDELINE POST — Dawn Mail over the Thousand Reefs
// A bush-seaplane campaign: 10 sorties, 7 island strips, 14 refits, 3 storm fronts.
// Thread the tide-rings, mind fuel and damage, land or divert, and keep the career log.
import { STRIPS, ISLANDS, SORTIES, REFITS, stripById, ringRoute, terrainHeight } from './world.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize); resize();

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const fmt = (n) => Math.round(n).toString();

// ---------- campaign state ----------
const career = {
  cash: 90, sortie: 0, refits: new Set(), log: [], medals: [],
  ringsTotal: 0, landings: [], sortiesFlown: 0,
};
const has = (id) => career.refits.has(id);

let screen = 'title'; // title | briefing | flying | result | refit | log | ending
let plane = null, mission = null, buttons = [], message = '', msgT = 0;
let shotMode = new URLSearchParams(location.search).get('shot');

function newPlane(strip) {
  return {
    x: strip.x - Math.sin(strip.hdg) * strip.len * 0.32,
    y: strip.y + Math.cos(strip.hdg) * strip.len * 0.32,
    alt: terrainHeight(strip.x, strip.y) + 2,
    hdg: strip.hdg, speed: 0, vs: 0, pitch: 0, roll: 0, throttle: 0,
    fuel: has('tank') ? 145 : 100,
    damage: { engine: 0, wing: 0, hull: 0, tail: 0, floats: 0 },
    airborne: false, gear: 'floats',
  };
}

function startSortie(i) {
  const s = SORTIES[i];
  const from = stripById(s.from);
  plane = newPlane(from);
  mission = {
    def: s, index: i, rings: ringRoute(s.from, s.to, s.rings, i + 3),
    leg: 0, // medevac: 0 outbound, 1 return
    time: 0, dropped: false, diverted: false, stormX: null, gust: 0,
    events: [], grade: null, finished: false,
  };
  if (s.kind === 'storm') {
    const a = stripById(s.from), b = stripById(s.to);
    mission.stormX = (a.x + b.x) / 2; mission.stormY = (a.y + b.y) / 2;
  }
  screen = 'flying';
  say(`${s.title}: ${from.name} → ${stripById(s.to).name}. Throttle up (Shift), rotate at 55 kt.`);
}

function say(t) { message = t; msgT = 6; }
function event(t) { if (mission) mission.events.push(t); say(t); }

// ---------- input ----------
const keys = {};
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Space' && screen === 'flying') tryDrop();
  if (e.code === 'KeyV' && screen === 'flying') divert();
  if (e.code === 'Enter') advance();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
let mouse = { x: 0, y: 0, down: false };
cv.addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
cv.addEventListener('pointerdown', (e) => {
  mouse.down = true;
  for (const b of buttons) {
    if (e.clientX >= b.x && e.clientX <= b.x + b.w && e.clientY >= b.y && e.clientY <= b.y + b.h) { b.fn(); return; }
  }
});
window.addEventListener('pointerup', () => { mouse.down = false; });

function advance() {
  if (screen === 'title') screen = 'briefing';
  else if (screen === 'briefing') startSortie(career.sortie);
  else if (screen === 'result') screen = career.sortie >= SORTIES.length ? 'ending' : 'refit';
  else if (screen === 'refit') screen = 'briefing';
  else if (screen === 'ending') { career.sortie = 0; career.cash = 90; career.refits.clear(); career.log = []; screen = 'title'; }
}

function targetStrip() {
  const s = mission.def;
  if (s.kind === 'medevac' && mission.leg === 1) return stripById(s.from);
  return stripById(s.to);
}

function divert() {
  if (!mission || mission.diverted) return;
  // Divert to the nearest strip that is not the destination.
  let best = null, bd = 1e18;
  for (const st of STRIPS) {
    if (st.id === targetStrip().id) continue;
    const d = Math.hypot(st.x - plane.x, st.y - plane.y);
    if (d < bd) { bd = d; best = st; }
  }
  mission.diverted = true; mission.divertTo = best;
  event(`Diverting to ${best.name}. Half pay, whole aeroplane.`);
}

function tryDrop() {
  const s = mission.def;
  if (s.kind !== 'drop' || mission.dropped) return;
  const ring = mission.rings[mission.rings.length - 1];
  const d = Math.hypot(ring.x - plane.x, ring.y - plane.y);
  mission.dropped = true;
  if (d < 420 && Math.abs(plane.alt - ring.alt) < 260) {
    ring.done = true; career.ringsTotal++;
    event('Mail buoy away — splashdown inside the ring. Now bring her home to the strip.');
  } else {
    event('Buoy away… wide of the ring. The village will fish it out. Land to finish.');
  }
}

// ---------- flight model ----------
function step(dt) {
  if (screen !== 'flying' || !plane) return;
  const p = plane, s = mission.def;
  mission.time += dt; msgT = Math.max(0, msgT - dt);

  if (keys.ShiftLeft || keys.ShiftRight || keys.KeyW) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
  if (keys.ControlLeft || keys.KeyS) p.throttle = clamp(p.throttle - dt * 0.7, 0, 1);
  const pitchIn = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
  const rollIn = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
  const mouseSteer = mouse.down ? clamp((mouse.x - W / 2) / (W / 3), -1, 1) : 0;

  const stall = (has('flaps') ? 38 : 45);
  const thrust = (has('engine') ? 1.2 : 1) * (has('prop') ? 1.12 : 1);
  const drag = 0.011 * p.speed + (has('sails') ? 0.0016 : 0.0024) * p.speed * Math.abs(p.roll);
  const accel = p.throttle * 14 * thrust - drag * 10 - Math.sin(p.pitch) * 9.8;
  p.speed = clamp(p.speed + accel * dt, 0, 118);

  p.roll = lerp(p.roll, clamp(rollIn + mouseSteer, -1, 1) * 0.85, dt * 3.2);
  const pitchTarget = pitchIn * 0.42 + (has('trim') ? 0 : -0.02);
  p.pitch = lerp(p.pitch, pitchTarget, dt * 2.6);

  const ground = terrainHeight(p.x, p.y);
  const agl = p.alt - ground;
  if (!p.airborne) {
    p.alt = ground + 2; p.vs = 0;
    if (p.speed > stall + 8 && pitchIn > 0) { p.airborne = true; event('Airborne. Rings ahead — thread them in order.'); }
  } else {
    const lift = clamp((p.speed - stall) / 30, -1, 1);
    p.vs = Math.sin(p.pitch) * p.speed * 0.62 + lift * 2.2 - (p.speed < stall ? (stall - p.speed) * 0.22 : 0);
    p.alt += p.vs * dt;
    const turn = Math.tan(p.roll) * 9.8 / Math.max(28, p.speed) * (has('gyro') ? 1.05 : 1);
    p.hdg += turn * dt;
  }
  // wind + gusts + storm
  const windA = 2.2 + mission.index * 0.35;
  let gust = Math.sin(mission.time * 1.7 + p.x * 0.001) * s.wind * 0.14;
  let inStorm = false;
  if (mission.stormX !== null && mission.stormX !== undefined) {
    const sd = Math.hypot(p.x - mission.stormX, p.y - mission.stormY);
    inStorm = sd < 2400;
    if (inStorm) {
      gust += Math.sin(mission.time * 6.3) * (has('gyro') ? 2.2 : 4.6);
      if (Math.random() < dt * 0.05) damagePart('wing', 4, 'Lightning kissed the wing spar.');
      if (Math.random() < dt * 0.04) damagePart('tail', 4, 'Hail hammered the tailplane.');
    }
  }
  mission.inStorm = inStorm; mission.gust = gust;
  p.x += (Math.sin(p.hdg) * p.speed + Math.sin(windA) * s.wind * 0.55) * dt;
  p.y += (-Math.cos(p.hdg) * p.speed - Math.cos(windA) * s.wind * 0.55) * dt;
  if (p.airborne) p.alt += gust * dt * 0.35;

  // fuel
  const burn = p.throttle * (has('engine') ? 0.62 : 0.78) * dt;
  p.fuel = Math.max(0, p.fuel - burn);
  if (p.fuel <= 0 && p.throttle > 0) { p.throttle = 0; event('Tanks dry. Glide her in — a strip, a beach, anywhere flat.'); }
  if (has('pump')) for (const k in p.damage) p.damage[k] = Math.max(0, p.damage[k] - dt * 0.12);

  // rings, in order
  const ring = mission.rings.find((r) => !r.done);
  if (ring && p.airborne) {
    const d = Math.hypot(ring.x - p.x, ring.y - p.y);
    if (d < ring.r + 30 && Math.abs(p.alt - ring.alt) < 120) {
      ring.done = true; career.ringsTotal++;
      event(`Tide-ring threaded (${mission.rings.filter((r) => r.done).length}/${mission.rings.length}).`);
    }
  }

  // ground contact
  if (p.airborne && p.alt <= ground + 2.5) touchdown(ground);
  if (p.alt < 1) p.alt = 1;
}

function damagePart(part, amt, why) {
  const real = has('hull') ? amt / 2 : amt;
  plane.damage[part] = clamp(plane.damage[part] + real, 0, 100);
  if (why) event(why);
}

function touchdown(ground) {
  const p = plane;
  const dest = mission.diverted ? mission.divertTo : targetStrip();
  const dStrip = Math.hypot(dest.x - p.x, dest.y - p.y);
  const align = Math.abs(angDiff(p.hdg, dest.hdg));
  const onStrip = dStrip < dest.len * 0.62 && (align < 0.55 || align > Math.PI - 0.55);
  const sink = -p.vs;
  p.airborne = false; p.alt = ground + 2;

  if (!onStrip) {
    if (p.speed > 62 || sink > 7) { damagePart('floats', 26); damagePart('hull', 18); event('Hard arrival off-strip. The reef keeps a souvenir.'); }
    else event('Down off-strip. Taxi to a strip to finish the sortie, or take off again.');
    p.speed *= 0.55;
    if (totalDamage() > 240) finishSortie(false, 'Airframe written off on the reef.');
    return;
  }
  // graded landing
  let grade, note;
  if (sink < 1.6 && p.speed < 58) { grade = 'S'; note = 'Greased it. The keeper applauds with both hands.'; }
  else if (sink < 3 && p.speed < 70) { grade = 'A'; note = 'Firm, honest arrival.'; }
  else if (sink < 5) { grade = 'B'; note = 'Bounced once. The mail survived.'; damagePart('floats', has('skids') ? 3 : 8); }
  else { grade = 'C'; note = 'Arrived like a dropped piano.'; damagePart('floats', has('skids') ? 8 : 18); damagePart('hull', 8); }
  career.landings.push(grade);
  p.speed *= 0.4; p.throttle = 0;

  const s = mission.def;
  if (s.kind === 'medevac' && mission.leg === 0 && !mission.diverted) {
    mission.leg = 1;
    event(`Patient aboard at ${dest.name}. Grade ${grade}. Now home — throttle up and rotate.`);
    return;
  }
  finishSortie(true, `${note} Landing grade ${grade} at ${dest.name}.`, grade);
}

function totalDamage() { return Object.values(plane.damage).reduce((a, b) => a + b, 0); }

function finishSortie(ok, note, grade) {
  if (mission.finished) return;
  mission.finished = true;
  const s = mission.def;
  const ringsDone = mission.rings.filter((r) => r.done).length;
  let pay = 0;
  if (ok) {
    pay = Math.round(s.pay * (0.45 + 0.55 * ringsDone / s.rings) * (mission.diverted ? 0.5 : 1) * (has('crates') ? 1.25 : 1));
    if (grade === 'S') pay += 15;
  }
  const repair = Math.round(totalDamage() * 0.35);
  career.cash += pay - repair;
  career.sortiesFlown++;
  const line = `${s.title}: ${ok ? 'delivered' : 'lost'} · rings ${ringsDone}/${s.rings} · pay $${pay} · repairs $${repair}`;
  career.log.push(line);
  mission.result = { ok, note, pay, repair, ringsDone, grade: grade || '—' };
  if (ok && ringsDone === s.rings && !career.medals.includes('Ringmaster')) career.medals.push('Ringmaster');
  if (ok && grade === 'S' && !career.medals.includes('Silk Hands')) career.medals.push('Silk Hands');
  if (mission.diverted && ok && !career.medals.includes('Prudent Pilot')) career.medals.push('Prudent Pilot');
  career.sortie++;
  screen = 'result';
}

// ---------- rendering ----------
function project(x, y, alt) {
  // Chase camera behind the plane; returns screen pos + scale, or null if behind.
  const p = plane;
  const dx = x - p.x, dy = y - p.y;
  const fwd = dx * Math.sin(p.hdg) - dy * Math.cos(p.hdg);
  const side = dx * Math.cos(p.hdg) + dy * Math.sin(p.hdg);
  if (fwd < 30) return null;
  const horizon = H * 0.46 - p.pitch * H * 0.55 + clamp(p.vs, -8, 8) * 2;
  const scale = 900 / fwd;
  return {
    x: W / 2 + side * scale,
    y: horizon + (p.alt - alt) * scale * 0.9 + fwd * 0.012,
    s: scale, fwd,
  };
}

function drawSky(night, storm) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (night) { g.addColorStop(0, '#0a1226'); g.addColorStop(0.55, '#1c2b4a'); g.addColorStop(1, '#2c3d5e'); }
  else if (storm) { g.addColorStop(0, '#3a4653'); g.addColorStop(0.55, '#6b7683'); g.addColorStop(1, '#8d97a1'); }
  else { g.addColorStop(0, '#7fb2d9'); g.addColorStop(0.45, '#f2c98a'); g.addColorStop(0.62, '#f7e3b0'); g.addColorStop(1, '#3e7d8c'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun / moon
  ctx.fillStyle = night ? '#e8ecf4' : '#fff3c4';
  ctx.beginPath(); ctx.arc(W * 0.78, H * 0.16, night ? 22 : 34, 0, 7); ctx.fill();
  if (!night) { ctx.fillStyle = 'rgba(255,220,150,0.35)'; ctx.beginPath(); ctx.arc(W * 0.78, H * 0.16, 58, 0, 7); ctx.fill(); }
  // sea
  const horizon = H * 0.46 - (plane ? plane.pitch * H * 0.55 : 0);
  const sg = ctx.createLinearGradient(0, horizon, 0, H);
  sg.addColorStop(0, night ? '#12233c' : storm ? '#39525e' : '#4d97a8');
  sg.addColorStop(1, night ? '#0a1626' : storm ? '#24383f' : '#1f5f74');
  ctx.fillStyle = sg; ctx.fillRect(0, horizon, W, H - horizon);
  // whitecaps
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 42; i++) {
    const t = ((i * 173 + (plane ? plane.y * 0.02 : 0)) % 100) / 100;
    const yy = horizon + 14 + t * t * (H - horizon - 20);
    const xx = ((i * 389) % Math.max(1, W));
    const len = 8 + t * 46;
    ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + len, yy); ctx.stroke();
  }
}

function drawWorld() {
  const night = mission && mission.def.kind === 'night';
  const storm = mission && mission.inStorm;
  drawSky(night, storm);
  if (!plane) return;
  // islands far to near
  const sorted = [...ISLANDS].sort((a, b) =>
    Math.hypot(b.x - plane.x, b.y - plane.y) - Math.hypot(a.x - plane.x, a.y - plane.y));
  for (const isl of sorted) {
    const c = project(isl.x, isl.y, 0);
    if (!c || c.fwd > 26000) continue;
    const rw = isl.r * c.s, rh = Math.max(4, isl.h * c.s * 0.9 + isl.r * c.s * 0.16);
    // reef shallows
    ctx.fillStyle = night ? 'rgba(40,90,110,0.55)' : 'rgba(120,220,205,0.5)';
    ctx.beginPath(); ctx.ellipse(c.x, c.y, rw * 1.25, rh * 0.42, 0, 0, 7); ctx.fill();
    // sand + green dome
    ctx.fillStyle = night ? '#4a4234' : '#e8d29a';
    ctx.beginPath(); ctx.ellipse(c.x, c.y, rw, rh * 0.4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = night ? '#1d3527' : '#3f7d4a';
    ctx.beginPath();
    ctx.moveTo(c.x - rw * 0.92, c.y);
    ctx.quadraticCurveTo(c.x, c.y - rh * 2.1, c.x + rw * 0.92, c.y);
    ctx.closePath(); ctx.fill();
    // palms
    if (c.fwd < 9000) {
      ctx.strokeStyle = night ? '#14261c' : '#2c5c36'; ctx.lineWidth = Math.max(1, c.s * 2.4);
      for (let i = 0; i < isl.palms; i++) {
        const px = c.x + Math.sin(i * 12.9898) * rw * 0.72;
        const py = c.y - Math.abs(Math.cos(i * 7.13)) * rh * 0.9;
        const ph = 26 * c.s * 3;
        ctx.beginPath(); ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + ph * 0.2, py - ph * 0.7, px + ph * 0.34, py - ph); ctx.stroke();
        ctx.beginPath();
        for (let f = -2; f <= 2; f++) {
          ctx.moveTo(px + ph * 0.34, py - ph);
          ctx.quadraticCurveTo(px + ph * 0.34 + f * ph * 0.3, py - ph * 1.18, px + ph * 0.34 + f * ph * 0.48, py - ph * 0.92);
        }
        ctx.stroke();
      }
    }
  }
  // strips
  for (const st of STRIPS) drawStrip(st, night);
  // storm front wall
  if (mission && mission.stormX !== null && mission.stormX !== undefined) {
    const c = project(mission.stormX, mission.stormY, 500);
    if (c) {
      const w = 4800 * c.s;
      const g = ctx.createLinearGradient(c.x - w / 2, 0, c.x + w / 2, 0);
      g.addColorStop(0, 'rgba(50,58,70,0)'); g.addColorStop(0.5, 'rgba(42,50,64,0.78)'); g.addColorStop(1, 'rgba(50,58,70,0)');
      ctx.fillStyle = g; ctx.fillRect(c.x - w / 2, H * 0.05, w, H * 0.55);
      ctx.fillStyle = 'rgba(255,240,180,0.9)';
      if (Math.sin(performance.now() / 90) > 0.86) {
        ctx.beginPath();
        let lx = c.x + Math.sin(performance.now()) * w * 0.2, ly = H * 0.18;
        ctx.moveTo(lx, ly);
        for (let i = 0; i < 5; i++) { lx += (Math.sin(i * 7.7) * 26); ly += H * 0.07; ctx.lineTo(lx, ly); }
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,244,190,0.95)'; ctx.stroke();
      }
    }
  }
  // rings
  if (mission) {
    mission.rings.forEach((ring, i) => {
      const c = project(ring.x, ring.y, ring.alt);
      if (!c) return;
      const next = mission.rings.find((r) => !r.done) === ring;
      const rr = Math.max(6, ring.r * c.s);
      ctx.lineWidth = clamp(rr * 0.09, 2, 12);
      ctx.strokeStyle = ring.done ? 'rgba(120,255,170,0.5)' : next ? '#ffd94d' : 'rgba(255,255,255,0.75)';
      if (has('lamp') && next) { ctx.shadowColor = '#ffd94d'; ctx.shadowBlur = 22; }
      ctx.beginPath(); ctx.arc(c.x, c.y, rr, 0, 7); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#10202e'; ctx.font = `bold ${clamp(rr * 0.5, 10, 30)}px system-ui`;
      ctx.textAlign = 'center'; ctx.fillText(String(i + 1), c.x, c.y + rr * 0.18);
    });
  }
  drawPlane(night);
  if (storm) drawRain();
}

function drawStrip(st, night) {
  const dx = Math.sin(st.hdg), dy = -Math.cos(st.hdg);
  const px = Math.cos(st.hdg), py = Math.sin(st.hdg);
  const corners = [
    [st.x - dx * st.len / 2 - px * 34, st.y - dy * st.len / 2 - py * 34],
    [st.x + dx * st.len / 2 - px * 34, st.y + dy * st.len / 2 - py * 34],
    [st.x + dx * st.len / 2 + px * 34, st.y + dy * st.len / 2 + py * 34],
    [st.x - dx * st.len / 2 + px * 34, st.y - dy * st.len / 2 + py * 34],
  ].map(([x, y]) => project(x, y, terrainHeight(st.x, st.y) + 3));
  if (corners.some((c) => !c)) return;
  ctx.fillStyle = night ? '#3c4149' : '#5a5f57';
  ctx.beginPath();
  corners.forEach((c, i) => i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y));
  ctx.closePath(); ctx.fill();
  // threshold bars + centreline + lanterns
  for (let i = 0; i <= 8; i++) {
    const t = i / 8 - 0.5;
    const c = project(st.x + dx * st.len * t, st.y + dy * st.len * t, terrainHeight(st.x, st.y) + 4);
    if (!c) continue;
    ctx.fillStyle = i % 2 ? '#f4f1e4' : '#ffd94d';
    const w = clamp(26 * c.s, 2, 60);
    ctx.fillRect(c.x - w / 2, c.y - 2, w, clamp(3 * c.s, 1, 7));
    if (night || st.kind === 'lighthouse') {
      ctx.fillStyle = '#ffca6a'; ctx.shadowColor = '#ffca6a'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(c.x - w * 1.4, c.y, clamp(3.4 * c.s, 1.5, 6), 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(c.x + w * 1.4, c.y, clamp(3.4 * c.s, 1.5, 6), 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  const label = project(st.x, st.y, terrainHeight(st.x, st.y) + 120);
  if (label && label.fwd < 14000) {
    ctx.fillStyle = 'rgba(8,24,36,0.72)';
    ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
    const w = ctx.measureText(st.name).width + 16;
    ctx.fillRect(label.x - w / 2, label.y - 14, w, 20);
    ctx.fillStyle = '#ffe9b0'; ctx.fillText(st.name, label.x, label.y);
  }
}

function drawPlane(night) {
  const p = plane;
  const cx = W / 2, cy = H * 0.68 + Math.sin(performance.now() / 420) * 3 - p.pitch * 60;
  const s = Math.min(W, H) / 640;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.roll * 0.72); ctx.scale(s, s);
  // tailplane + fin, nearest the chase camera
  ctx.fillStyle = '#b8452e';
  ctx.beginPath(); ctx.moveTo(-96, 62); ctx.lineTo(96, 62); ctx.lineTo(84, 82); ctx.lineTo(-84, 82); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-7, 78); ctx.lineTo(7, 78); ctx.lineTo(4, 18); ctx.lineTo(-16, 26); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2e7cb'; ctx.fillRect(-3, 34, 6, 34);
  // wings
  const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
  wingGrad.addColorStop(0, '#e8e0c8'); wingGrad.addColorStop(0.5, '#f7efD8'); wingGrad.addColorStop(1, '#e0d4b4');
  ctx.fillStyle = wingGrad;
  ctx.beginPath(); ctx.moveTo(-268, -34); ctx.lineTo(-40, -52); ctx.lineTo(40, -52); ctx.lineTo(268, -34); ctx.lineTo(258, -8); ctx.lineTo(-258, -8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b8452e';
  ctx.fillRect(-268, -36, 44, 26); ctx.fillRect(224, -36, 44, 26);
  // fuselage
  const body = ctx.createLinearGradient(0, -70, 0, 60);
  body.addColorStop(0, '#f2e7cb'); body.addColorStop(0.6, '#d9c69a'); body.addColorStop(1, '#a98f5f');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(0, -6, 46, 78, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#b8452e'; ctx.fillRect(-46, 18, 92, 14);
  // cockpit glass + pilot
  ctx.fillStyle = night ? '#ffd98a' : '#9fd4e8';
  ctx.beginPath(); ctx.ellipse(0, -52, 30, 26, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a3d28'; ctx.beginPath(); ctx.arc(0, -50, 11, 0, 7); ctx.fill();
  ctx.fillStyle = '#31465c'; ctx.fillRect(-13, -62, 26, 8);
  // mail sacks
  ctx.fillStyle = '#8a6f45';
  ctx.beginPath(); ctx.ellipse(-30, 44, 17, 13, 0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(30, 44, 17, 13, -0.4, 0, 7); ctx.fill();
  // floats + struts
  ctx.strokeStyle = '#6b5636'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-26, 40); ctx.lineTo(-58, 96); ctx.moveTo(26, 40); ctx.lineTo(58, 96); ctx.stroke();
  ctx.fillStyle = '#7a4a30';
  ctx.beginPath(); ctx.ellipse(-62, 104, 52, 13, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(62, 104, 52, 13, 0, 0, 7); ctx.fill();
  // prop blur
  if (p.throttle > 0.03) {
    ctx.strokeStyle = `rgba(240,240,230,${0.16 + p.throttle * 0.3})`; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, -118, 58, 0, 7); ctx.stroke();
    const a = performance.now() / 22;
    ctx.strokeStyle = 'rgba(60,44,30,0.75)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * -56, -118 + Math.sin(a) * -56);
    ctx.lineTo(Math.cos(a) * 56, -118 + Math.sin(a) * 56); ctx.stroke();
  }
  ctx.fillStyle = '#31465c'; ctx.beginPath(); ctx.arc(0, -118, 13, 0, 7); ctx.fill();
  // nav lights
  ctx.fillStyle = '#ff4444'; ctx.shadowColor = '#ff4444'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(-262, -22, 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#44ff88'; ctx.shadowColor = '#44ff88';
  ctx.beginPath(); ctx.arc(262, -22, 6, 0, 7); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.restore();
}

function drawRain() {
  ctx.strokeStyle = 'rgba(210,225,240,0.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = (i * 197 + performance.now() * 0.55) % (W + 80) - 40;
    const y = (i * 331 + performance.now() * 1.15) % H;
    ctx.moveTo(x, y); ctx.lineTo(x - 9, y + 26);
  }
  ctx.stroke();
}

// ---------- HUD ----------
function panel(x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(7,22,34,${alpha})`;
  ctx.strokeStyle = 'rgba(255,217,77,0.55)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}
function text(t, x, y, size = 16, color = '#f4ecd8', align = 'left', bold = false) {
  ctx.fillStyle = color; ctx.font = `${bold ? 'bold ' : ''}${size}px system-ui`;
  ctx.textAlign = align; ctx.fillText(t, x, y);
}
function button(x, y, w, h, label, fn, hot = false) {
  const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
  ctx.fillStyle = hot || hover ? '#b8452e' : 'rgba(20,48,68,0.92)';
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill(); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 6, 16, '#fff6dd', 'center', true);
  buttons.push({ x, y, w, h, fn });
}

function drawHUD() {
  const p = plane, s = mission.def;
  const dest = mission.diverted ? mission.divertTo : targetStrip();
  const dist = Math.hypot(dest.x - p.x, dest.y - p.y);
  const brg = Math.atan2(dest.x - p.x, -(dest.y - p.y));
  const hdgDeg = ((p.hdg * 180 / Math.PI) % 360 + 360) % 360;

  // top strip: sortie + objective
  panel(16, 14, Math.min(560, W - 32), 74);
  text(`SORTIE ${mission.index + 1}/10 · ${s.title}`, 32, 40, 17, '#ffd94d', 'left', true);
  const ringsDone = mission.rings.filter((r) => r.done).length;
  text(`→ ${dest.name}  ${(dist / 1000).toFixed(1)} km · rings ${ringsDone}/${s.rings}${mission.diverted ? ' · DIVERTED' : ''}${s.kind === 'drop' && !mission.dropped ? ' · SPACE drops the buoy' : ''}`, 32, 66, 15);

  // compass
  const cw = 340, cx0 = W / 2 - cw / 2;
  panel(cx0, 14, cw, 46);
  for (let d = -60; d <= 60; d += 15) {
    const deg = Math.round((hdgDeg + d) / 15) * 15;
    const x = W / 2 + (deg - hdgDeg) * 2.6;
    if (x < cx0 + 8 || x > cx0 + cw - 8) continue;
    const norm = ((deg % 360) + 360) % 360;
    const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] || (norm % 30 === 0 ? String(norm / 10) : '·');
    text(label, x, 42, 13, Math.abs(deg - hdgDeg) < 8 ? '#ffd94d' : '#cfe0ea', 'center', true);
  }
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.moveTo(W / 2 - 7, 16); ctx.lineTo(W / 2 + 7, 16); ctx.lineTo(W / 2, 26); ctx.closePath(); ctx.fill();
  // objective arrow
  const rel = angDiff(brg, p.hdg);
  ctx.save(); ctx.translate(W / 2 + 196, 37); ctx.rotate(rel);
  ctx.fillStyle = '#7dffb0'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill();
  ctx.restore();

  // left instruments: speed / altitude tapes
  panel(16, H - 196, 196, 182);
  text('AIRSPEED', 32, H - 168, 12, '#9fc3d8', 'left', true);
  text(`${fmt(p.speed * 1.94)} kt`, 32, H - 136, 30, p.speed * 1.94 < 88 && p.airborne ? '#ff9a7a' : '#fff6dd', 'left', true);
  text('ALTITUDE', 32, H - 104, 12, '#9fc3d8', 'left', true);
  text(`${fmt(p.alt * 3.28)} ft`, 32, H - 72, 30, '#fff6dd', 'left', true);
  text(`VS ${p.vs >= 0 ? '+' : ''}${fmt(p.vs * 197)} fpm · HDG ${fmt(hdgDeg)}°`, 32, H - 42, 14, '#cfe0ea');

  // right: throttle, fuel, damage
  panel(W - 232, H - 196, 216, 182);
  text('THROTTLE', W - 216, H - 168, 12, '#9fc3d8', 'left', true);
  ctx.fillStyle = '#22384c'; ctx.fillRect(W - 216, H - 160, 184, 14);
  ctx.fillStyle = '#ffd94d'; ctx.fillRect(W - 216, H - 160, 184 * p.throttle, 14);
  text('FUEL', W - 216, H - 122, 12, '#9fc3d8', 'left', true);
  ctx.fillStyle = '#22384c'; ctx.fillRect(W - 216, H - 114, 184, 14);
  ctx.fillStyle = p.fuel < 22 ? '#ff6a4d' : '#7dd87d';
  ctx.fillRect(W - 216, H - 114, 184 * clamp(p.fuel / (has('tank') ? 145 : 100), 0, 1), 14);
  text('DAMAGE', W - 216, H - 76, 12, '#9fc3d8', 'left', true);
  const parts = Object.entries(p.damage);
  parts.forEach(([name, v], i) => {
    const x = W - 216 + i * 38;
    ctx.fillStyle = '#22384c'; ctx.fillRect(x, H - 68, 30, 34);
    ctx.fillStyle = v > 55 ? '#ff6a4d' : v > 25 ? '#ffb84d' : '#7dd87d';
    ctx.fillRect(x, H - 68 + 34 * (1 - v / 100), 30, 34 * v / 100);
    text(name.slice(0, 3).toUpperCase(), x + 15, H - 22, 9, '#cfe0ea', 'center', true);
  });

  // minimap
  const mw = 168, mh = 168, mx = W - mw - 16, my = 14;
  panel(mx, my, mw, mh, 0.66);
  const mapX = (x) => mx + mw / 2 + x * 0.0062;
  const mapY = (y) => my + 18 + (y + 20500) * 0.0062;
  for (const isl of ISLANDS) {
    ctx.fillStyle = 'rgba(90,160,110,0.8)';
    ctx.beginPath(); ctx.arc(mapX(isl.x), mapY(isl.y), Math.max(2, isl.r * 0.0062), 0, 7); ctx.fill();
  }
  for (const st of STRIPS) {
    ctx.fillStyle = st.id === dest.id ? '#ffd94d' : '#e8f2f8';
    ctx.beginPath(); ctx.arc(mapX(st.x), mapY(st.y), st.id === dest.id ? 4.5 : 3, 0, 7); ctx.fill();
  }
  for (const r of mission.rings) {
    ctx.strokeStyle = r.done ? '#7dffb0' : '#ffd94d'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(mapX(r.x), mapY(r.y), 4, 0, 7); ctx.stroke();
  }
  if (mission.stormX !== null && mission.stormX !== undefined) {
    ctx.fillStyle = 'rgba(70,80,96,0.75)';
    ctx.beginPath(); ctx.arc(mapX(mission.stormX), mapY(mission.stormY), 2400 * 0.0062, 0, 7); ctx.fill();
    text('SQUALL', mapX(mission.stormX), mapY(mission.stormY) + 4, 10, '#dfe9f2', 'center', true);
  }
  ctx.save(); ctx.translate(mapX(p.x), mapY(p.y)); ctx.rotate(p.hdg);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill();
  ctx.restore();
  text('THOUSAND REEFS', mx + mw / 2, my + mh - 8, 10, '#9fc3d8', 'center', true);

  if (msgT > 0 && message) {
    ctx.font = 'bold 17px system-ui';
    const w = Math.min(W - 60, ctx.measureText(message).width + 36);
    panel(W / 2 - w / 2, H - 118, w, 40, 0.82);
    text(message, W / 2, H - 92, 17, '#ffe9b0', 'center', true);
  }
  text('Shift/Ctrl throttle · ←→ bank · ↑↓ pitch · Space drop · V divert', W / 2, H - 16, 13, 'rgba(230,240,248,0.85)', 'center');
}

// ---------- screens ----------
function backdropSortie() {
  // A living backdrop for menus: sortie 1 geometry, plane mid-flight toward ring 1.
  if (!plane) {
    const s = SORTIES[0];
    plane = newPlane(stripById(s.from));
    plane.x = 900; plane.y = -1500; plane.alt = 430; plane.hdg = 0.62; plane.speed = 62;
    plane.throttle = 0.8; plane.airborne = true; plane.roll = -0.18;
    mission = { def: s, index: 0, rings: ringRoute(s.from, s.to, s.rings, 3), leg: 0, time: 0, events: [], stormX: null };
  }
  drawWorld();
}

function drawTitle() {
  backdropSortie(); drawHUD();
  panel(W / 2 - 430, H * 0.1, 860, 300, 0.72);
  text('TIDELINE POST', W / 2, H * 0.1 + 84, 76, '#ffd94d', 'center', true);
  text('Dawn Mail over the Thousand Reefs', W / 2, H * 0.1 + 128, 27, '#fff6dd', 'center', true);
  text('10 sorties · 7 island strips · 14 refits · 3 storm fronts · land-or-divert calls', W / 2, H * 0.1 + 168, 18, '#cfe0ea', 'center');
  text('Thread the tide-rings, nurse fuel and damage, grease the landings, keep the log.', W / 2, H * 0.1 + 198, 16, '#cfe0ea', 'center');
  button(W / 2 - 150, H * 0.1 + 222, 300, 52, '▶  BEGIN THE SEASON', () => { screen = 'briefing'; }, true);
}

function drawBriefing() {
  backdropSortie(); drawHUD();
  const s = SORTIES[career.sortie];
  panel(W / 2 - 400, H * 0.14, 800, 360, 0.85);
  text(`SORTIE ${career.sortie + 1} OF 10 — ${s.title.toUpperCase()}`, W / 2, H * 0.14 + 56, 30, '#ffd94d', 'center', true);
  text(`${stripById(s.from).name}  →  ${stripById(s.to).name}   ·   ${s.rings} tide-rings   ·   pay $${s.pay}   ·   wind ${s.wind} kt`, W / 2, H * 0.14 + 96, 18, '#fff6dd', 'center');
  wrap(s.brief, W / 2, H * 0.14 + 140, 700, 24, 18, '#e8f2f8');
  text(`Cash $${career.cash} · refits fitted: ${career.refits.size}/14 · medals: ${career.medals.join(', ') || 'none yet'}`, W / 2, H * 0.14 + 232, 16, '#9fc3d8', 'center');
  text('Shift throttle · arrows fly · Space drops cargo · V diverts to the nearest strip', W / 2, H * 0.14 + 264, 15, '#cfe0ea', 'center');
  button(W / 2 - 150, H * 0.14 + 286, 300, 52, '✈  TAKE OFF', () => startSortie(career.sortie), true);
}

function wrap(t, x, y, maxW, lh, size, color) {
  ctx.font = `${size}px system-ui`;
  const words = t.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW) { text(line, x, yy, size, color, 'center'); line = ''; yy += lh; }
    line += w + ' ';
  }
  text(line, x, yy, size, color, 'center');
  return yy;
}

function drawResult() {
  drawWorld(); drawHUD();
  const r = mission.result;
  panel(W / 2 - 380, H * 0.16, 760, 340, 0.88);
  text(r.ok ? 'DELIVERED ✓' : 'SORTIE LOST', W / 2, H * 0.16 + 62, 40, r.ok ? '#7dffb0' : '#ff9a7a', 'center', true);
  wrap(r.note, W / 2, H * 0.16 + 108, 680, 26, 18, '#fff6dd');
  text(`Rings ${r.ringsDone}/${mission.def.rings} · landing grade ${r.grade} · pay $${r.pay} · repairs $${r.repair}`, W / 2, H * 0.16 + 176, 18, '#cfe0ea', 'center');
  text(`Cash $${career.cash} · medals: ${career.medals.join(', ') || 'none yet'}`, W / 2, H * 0.16 + 208, 16, '#9fc3d8', 'center');
  button(W / 2 - 170, H * 0.16 + 240, 340, 52, career.sortie >= SORTIES.length ? 'SEASON LOG →' : 'REFIT & REPAIR →', advance, true);
}

function drawRefit() {
  backdropSortie();
  panel(W / 2 - 520, 36, 1040, H - 72, 0.9);
  text('REFIT SHED — spend the mail money', W / 2, 92, 32, '#ffd94d', 'center', true);
  text(`Cash $${career.cash} · fitted ${career.refits.size}/14 · repairs already settled`, W / 2, 124, 16, '#cfe0ea', 'center');
  REFITS.forEach((r, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = W / 2 - 490 + col * 500, y = 146 + row * 62;
    const owned = has(r.id), afford = career.cash >= r.cost;
    ctx.fillStyle = owned ? 'rgba(46,90,58,0.9)' : afford ? 'rgba(20,48,68,0.95)' : 'rgba(30,36,44,0.9)';
    ctx.strokeStyle = owned ? '#7dffb0' : '#ffd94d'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.roundRect(x, y, 480, 52, 9); ctx.fill(); ctx.stroke();
    text(`${owned ? '✓ ' : ''}${r.name}`, x + 16, y + 24, 16, '#fff6dd', 'left', true);
    text(r.desc, x + 16, y + 44, 13, '#9fc3d8');
    text(owned ? 'FITTED' : `$${r.cost}`, x + 462, y + 32, 16, owned ? '#7dffb0' : afford ? '#ffd94d' : '#8a97a3', 'right', true);
    if (!owned && afford) buttons.push({ x, y, w: 480, h: 52, fn: () => { career.cash -= r.cost; career.refits.add(r.id); } });
  });
  button(W / 2 - 170, H - 92, 340, 52, 'NEXT SORTIE →', advance, true);
}

function drawEnding() {
  backdropSortie(); drawHUD();
  panel(W / 2 - 430, H * 0.1, 860, 440, 0.88);
  text('SEASON LOG', W / 2, H * 0.1 + 58, 44, '#ffd94d', 'center', true);
  career.log.slice(-10).forEach((line, i) => text(line, W / 2, H * 0.1 + 104 + i * 27, 16, '#e8f2f8', 'center'));
  text(`Final cash $${career.cash} · rings threaded ${career.ringsTotal} · medals: ${career.medals.join(', ') || 'none'}`, W / 2, H * 0.1 + 392, 17, '#ffe9b0', 'center', true);
  button(W / 2 - 150, H * 0.1 + 448, 300, 50, 'FLY IT AGAIN', advance, true);
}

// ---------- screenshot staging ----------
function stageShot(name) {
  if (name === 'cover' || name === 'play') {
    startSortie(0);
    plane.x = 1150; plane.y = -1650; plane.alt = 460; plane.hdg = 0.58;
    plane.speed = 64; plane.throttle = 0.82; plane.airborne = true; plane.roll = -0.22; plane.pitch = 0.06;
    mission.rings[0].done = true; say('Tide-ring threaded (1/3). Coral Cay strip ahead — mind the crosswind.');
  } else if (name === 'storm') {
    startSortie(4);
    plane.x = mission.stormX - 1500; plane.y = mission.stormY + 900; plane.alt = 620;
    plane.hdg = 0.9; plane.speed = 66; plane.throttle = 0.9; plane.airborne = true; plane.roll = 0.3;
    mission.inStorm = true;
    say('Squall front dead ahead. Push through, or press V and divert south.');
  } else if (name === 'refit') {
    career.cash = 214; career.refits = new Set(['tank', 'flaps', 'lamp']);
    career.sortie = 3; screen = 'refit'; backdropSortie();
  } else if (name === 'night') {
    startSortie(5);
    const dest = stripById('far');
    plane.x = dest.x - 1400; plane.y = dest.y + 2100; plane.alt = 380;
    plane.hdg = Math.atan2(dest.x - plane.x, -(dest.y - plane.y));
    plane.speed = 58; plane.throttle = 0.55; plane.airborne = true;
    say('Far Anchorage lanterns in sight. Slow, shallow, silk hands.');
  }
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  buttons = [];
  if (screen === 'flying') { step(dt); drawWorld(); drawHUD(); }
  else if (screen === 'title') drawTitle();
  else if (screen === 'briefing') drawBriefing();
  else if (screen === 'result') drawResult();
  else if (screen === 'refit') drawRefit();
  else if (screen === 'ending') drawEnding();
  requestAnimationFrame(frame);
}

if (shotMode) stageShot(shotMode);
document.getElementById('status').textContent =
  'Tideline Post: ten dawn mail sorties over the Thousand Reefs. Press Enter to begin.';
requestAnimationFrame(frame);
