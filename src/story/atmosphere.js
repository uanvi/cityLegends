// Легкий Canvas 2D шар атмосфери для активних сцен (пил лампадки, уламки глини, волога безодні + мікро-інтерактив S7).
import { rng } from './textures.js';

const TAU = Math.PI * 2;

export function createAtmosphere(stage, { mode = 'dust', seed = 17, getQuality = () => 'high', reduced = false } = {}) {
  const canvas = stage?.querySelector('.atmo');
  if (!canvas || reduced) return { update() {}, burst() {}, destroy() {} };
  const ctx = canvas.getContext('2d');
  if (!ctx) return { update() {}, burst() {}, destroy() {} };

  const rand = rng(seed);
  let W = 1, H = 1, D = 1;

  const resize = () => {
    const q = getQuality();
    D = q === 'high' ? Math.min(devicePixelRatio || 1, 1.5) : 1;
    W = Math.max(1, stage.clientWidth);
    H = Math.max(1, stage.clientHeight);
    canvas.width = Math.round(W * D);
    canvas.height = Math.round(H * D);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  // Статичний пул часток без алокацій у кадрі
  const motes = Array.from({ length: 30 }, () => ({
    x: rand(), y: rand(), r: 0.7 + rand() * 1.6, ph: rand() * TAU, sp: 0.25 + rand() * 0.55, vx: (rand() - 0.5) * 0.025,
  }));

  const crumbs = Array.from({ length: 44 }, () => ({
    active: false, x: 0, y: 0, vx: 0, vy: 0, r: 1, life: 0, max: 1,
  }));

  const ripples = Array.from({ length: 6 }, () => ({ active: false, x: 0, y: 0, age: 0, max: 1.8 }));
  let pointerX = 0.5, pointerY = 0.5, pointerEnergy = 0;

  // Неблокуючий мікро-інтерактив у S7 («Море»): брижі по воді й легке відхилення тепла до курсора/тапу
  let onPtrMove = null, onPtrDown = null;
  if (mode === 'abyss') {
    const spawnRipple = (cx, cy) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width) return;
      const nx = (cx - rect.left) / rect.width;
      const ny = (cy - rect.top) / rect.height;
      pointerX = nx; pointerY = ny; pointerEnergy = 1;
      if (ny > 0.52) {
        const r = ripples.find((item) => !item.active) || ripples[0];
        r.active = true; r.x = nx; r.y = ny; r.age = 0; r.max = 1.6 + rand() * 0.5;
      }
    };
    onPtrMove = (e) => { if (e.pointerType === 'mouse') spawnRipple(e.clientX, e.clientY); };
    onPtrDown = (e) => spawnRipple(e.clientX, e.clientY);
    stage.addEventListener('pointermove', onPtrMove, { passive: true });
    stage.addEventListener('pointerdown', onPtrDown, { passive: true });
  }

  const burst = (strength = 1) => {
    if (getQuality() === 'low') return;
    let count = Math.round(18 * strength);
    for (const c of crumbs) {
      if (count <= 0) break;
      if (c.active) continue;
      c.active = true;
      c.x = 0.5 + (rand() - 0.5) * 0.28;
      c.y = 0.18 + rand() * 0.45;
      c.vx = (rand() - 0.5) * 0.18 * strength;
      c.vy = -0.05 + rand() * 0.14;
      c.r = 1.1 + rand() * 2.4;
      c.life = 0;
      c.max = 0.75 + rand() * 0.85;
      count--;
    }
  };

  let hadDraw = false;
  const update = (time, dt, { level = 1, lx = 0.5, ly = 0.5, vel = 0 } = {}) => {
    const q = getQuality();
    if (q === 'low' || level <= 0.01) {
      if (hadDraw) { ctx.clearRect(0, 0, canvas.width, canvas.height); hadDraw = false; }
      return;
    }

    const dSec = Math.min(dt || 16, 100) / 1000;
    ctx.setTransform(D, 0, 0, D, 0, 0);
    ctx.clearRect(0, 0, W, H);
    hadDraw = true;

    const maxMotes = q === 'high' ? 28 : 14;
    if (mode === 'dust' || mode === 'abyss') {
      const lpx = (lx + (mode === 'abyss' ? (pointerX - 0.5) * 0.04 * pointerEnergy : 0)) * W;
      const lpy = ly * H;
      for (let i = 0; i < maxMotes; i++) {
        const m = motes[i];
        const x = (((m.x + time * m.vx) % 1) + 1) % 1 * W;
        const y = (((m.y + Math.sin(time * m.sp + m.ph) * 0.03 - vel * 0.015 * m.r) % 1) + 1) % 1 * H;
        const dist = Math.hypot(x - lpx, y - lpy) / Math.max(W, H);
        const halo = Math.exp(-dist * dist * 10);
        const a = level * (0.08 + 0.52 * halo) * (0.55 + 0.45 * Math.sin(time * m.sp * 1.8 + m.ph));
        if (a < 0.02) continue;
        ctx.fillStyle = mode === 'abyss' && halo < 0.18
          ? `rgba(170, 206, 200, ${a.toFixed(3)})`
          : `rgba(244, 194, 108, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, m.r, 0, TAU);
        ctx.fill();
      }
    }

    if (mode === 'debris') {
      for (const c of crumbs) {
        if (!c.active) continue;
        c.life += dSec;
        if (c.life >= c.max) { c.active = false; continue; }
        c.vy += 0.65 * dSec;
        c.x += c.vx * dSec;
        c.y += c.vy * dSec;
        const a = level * (1 - c.life / c.max) * 0.78;
        ctx.fillStyle = `rgba(182, 148, 112, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(c.x * W, c.y * H, c.r, 0, TAU);
        ctx.fill();
      }
    }

    if (mode === 'abyss') {
      pointerEnergy = Math.max(0, pointerEnergy - dSec * 0.7);
      for (const r of ripples) {
        if (!r.active) continue;
        r.age += dSec;
        if (r.age >= r.max) { r.active = false; continue; }
        const p = r.age / r.max;
        const rx = (12 + p * 68);
        const ry = rx * 0.28;
        const a = level * (1 - p) * 0.34;
        ctx.strokeStyle = `rgba(142, 194, 190, ${a.toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(r.x * W, r.y * H, rx, ry, 0, 0, TAU);
        ctx.stroke();
      }
    }
  };

  return {
    update,
    burst,
    destroy() {
      ro.disconnect();
      if (onPtrMove) stage.removeEventListener('pointermove', onPtrMove);
      if (onPtrDown) stage.removeEventListener('pointerdown', onPtrDown);
    },
  };
}
