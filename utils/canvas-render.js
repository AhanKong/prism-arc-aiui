// 《棱镜弧光》Canvas 守核心立体特效渲染（v1.3.5-traits）
// 骨架按已过审策划案：核心悬浮画面下部，光矢四轨道射向核心，转头转弧盾迎击
// 完美偏斜反杀 / 点头震波。赛道变道版（v1.2.x）作废。
// 单绿明度阶梯、Canvas2D 伪3D 纵深、自适应冲 60FPS（utils/fps.js）。
// 纯逻辑：只吃 ctx 接口，本地可记录回放成演示帧，测试可数绘制操作。
// 特效状态（粒子池/震屏/光束/顿帧）由 createFx 持有，页面层每帧 feedEvents+updateFx。
export const W = 480, H = 352;
export const CX = 240, CY = 256;          // 核心下移至画面70%处：光矢只从上/两侧来，上方留纵深
export const CORE_R = 18, SHIELD_R = 58;  // 甜点位:核心再小(旧34的53%)，护盾环相对醒目一眼看清
export const HP_RING_R = 42, HP_LINE_W = 9, SHIELD_LINE_W = 9, PERFECT_LINE_W = 10; // 护盾可读性下限
export const BOLT_REACH = 410;            // 光矢出生更远更靠边缘，飞来路径更长
export const MAX_PARTICLES = 420;         // 粒子池上限（复用，不无限涨）
export const MAX_DRAW_PARTICLES = 76;   // 单帧绘制粒子上限（控绘制量，峰值≤500）
// 反馈强度定版（v1.3.2：画面反馈不够 -> 全面加码，测试断言下限）
export const PERFECT_HITSTOP_MS = 90, MISS_HITSTOP_MS = 70, LIMIT_HITSTOP_MS = 80;
export const PERFECT_PARTICLES = 72, DEFLECT_PARTICLES = 42, MISS_PARTICLES = 94, LIMIT_PARTICLES = 90;
export const VERSION = 'v1.3.5-traits';
const TAU = Math.PI * 2;

// 轨道角（度，0=正上方）-> 屏幕方向单位向量
export function dirOf(angleDeg) {
  const a = angleDeg * Math.PI / 180;
  return { x: Math.sin(a), y: -Math.cos(a) };
}
// 光矢 dist(1远..0贴核心) -> 屏幕位置与半径：远小近大、贴脸加速放大
export function boltPos(angleDeg, dist, kind = 'normal') {
  const d = Math.max(0, Math.min(1, dist));
  const reach = SHIELD_R + Math.pow(d, 1.2) * BOLT_REACH;   // dist=0 在弧盾圈，1 在画面外深处
  const dir = dirOf(angleDeg);
  const grow = Math.pow(1 - d, 2);
  return {
    x: CX + dir.x * reach, y: CY + dir.y * reach, reach,
    r: (kind === 'heavy' ? 5 : 3) + grow * (kind === 'heavy' ? 21 : 14),
  };
}
export const boltZ = dist => 1.1 + Math.max(0, Math.min(1, dist)) * 22; // 兼容旧接口
export const laneOf = angle => Math.sin(angle * Math.PI / 180) * 1.15;

// neon定版硬边明度分面17档：核心8/光矢6/背景3，不靠柔光晕与半透明拖尾
export const CORE_SHADES = ['#063d16','#0a5c22','#0f7a30','#17a844','#1fe055','#3dff6e','#7dff9a','#eaffef'];
export const BOLT_SHADES = ['#0f7a30','#17a844','#2bff62','#7dff9a','#baffc9','#ffffff'];
export const BG_SHADES = ['#010a03','#03240e','#063d16'];
const GREENS = {
  bg0: BG_SHADES[0], nebula: BG_SHADES[2], glow: CORE_SHADES[1],
  track: '#0f7a30', trackHot: '#1fe055', star: '#2bff62', faint: '#12803a',
  bolt: BOLT_SHADES[4], boltCore: BOLT_SHADES[5], heavy: BOLT_SHADES[2],
  arc: '#3dff6e', arcDim: '#0d5c24', core: CORE_SHADES[7], coreMid: CORE_SHADES[6],
  hud: '#3dff6e', beam: '#eaffef',
};
export const TRACKS_RENDER = [-66, -33, 0, 33, 66];

// ---------- 特效状态：粒子池 / 光束 / 震屏 / 闪光 / 顿帧 ----------
export function createFx(seed = 12345) {
  let a = seed >>> 0;
  const rng = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return {
    rng, particles: [], beams: [], ringsFx: [], diamonds: [], dimTrack: -1, dimT: 0,
    shake: 0, shakeT: 0, flash: 0, flashKind: 'hit', hitstopMs: 0,
    recoil: 0, coreHit: 0, shieldHist: [], multSeen: 1, t: 0,
    arcFlash: 0, vignette: 0, multPop: 0, pulseRings: [], ambientAcc: 0,
  };
}
function spawn(fx, n, x, y, opt = {}) {
  const { speed = 120, life = 0.55, size = 2.6, dir = null, spread = TAU, color = GREENS.bolt, drag = 2.2, grav = 0 } = opt;
  for (let i = 0; i < n; i++) {
    if (fx.particles.length >= MAX_PARTICLES) fx.particles.shift(); // 池满回收最旧
    const ang = dir === null ? fx.rng() * TAU : dir + (fx.rng() - 0.5) * spread;
    const sp = speed * (0.35 + fx.rng() * 0.95);
    fx.particles.push({
      x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - grav,
      life: life * (0.6 + fx.rng() * 0.8), age: 0,
      size: size * (0.6 + fx.rng() * 0.9), color, drag,
    });
  }
}
const TRACKS = TRACKS_RENDER;
// core 事件 -> 打击感演出（震屏/粒子/光束/顿帧/后坐）
export function feedEvents(fx, events, g) {
  for (const ev of events || []) {
    const ang = ev.track !== undefined ? TRACKS[ev.track] : (g ? g.shieldAngle : 0);
    const dir = dirOf(ang || 0);
    const px = CX + dir.x * SHIELD_R, py = CY + dir.y * SHIELD_R;
    if (ev.type === 'perfect') {
      fx.beams.push({ angle: ang, age: 0, ttl: 0.34, kills: ev.kills || 0 }); if (fx.beams.length > 4) fx.beams.shift();
      fx.dimTrack = ev.track; fx.dimT = 0.34; // 反杀可读性：其余轨道变暗一档
      for (const kd of (ev.killDists || [])) { const kp = boltPos(ang, kd); fx.diamonds.push({ x: kp.x, y: kp.y, age: 0, ttl: 0.45 }); if (fx.diamonds.length > 8) fx.diamonds.shift(); }
      spawn(fx, 52 + (ev.kills || 0) * 20, px, py, { speed: 230, life: 0.7, size: 3.4 });
      spawn(fx, 20, px, py, { speed: 320, life: 0.45, size: 2.2, dir: Math.atan2(dir.y, dir.x), spread: 0.7 });
      for (const kd of (ev.killDists || [])) { const kp = boltPos(ang, kd);
        spawn(fx, 30, kp.x, kp.y, { speed: 260, life: 0.75, size: 3.6 }); } // 被贯穿光矢大爆散
      fx.pulseRings.push({ x: px, y: py, age: 0, ttl: 0.5 }); if (fx.pulseRings.length > 6) fx.pulseRings.shift();
      fx.shake = Math.min(14, fx.shake + 5); fx.recoil = 1.6; fx.arcFlash = 1; fx.multPop = 1;
      fx.hitstopMs = Math.max(fx.hitstopMs, PERFECT_HITSTOP_MS);
      fx.flash = Math.max(fx.flash, 0.28); fx.flashKind = 'perfect';
    } else if (ev.type === 'deflect') {
      spawn(fx, 28, px, py, { speed: 190, life: 0.5, size: 2.6, color: GREENS.coreMid });
      spawn(fx, 14, px, py, { speed: 300, life: 0.55, size: 3.2, dir: Math.atan2(dir.y, dir.x), spread: 1.1, color: GREENS.bolt }); // 碎片飞散
      fx.shake = Math.min(14, fx.shake + 2.4); fx.recoil = Math.max(fx.recoil, 0.9); fx.arcFlash = Math.max(fx.arcFlash, 0.55);
    } else if (ev.type === 'crack') {
      spawn(fx, 34, px, py, { speed: 210, life: 0.55, size: 3.4, color: GREENS.heavy });
      spawn(fx, 12, px, py, { speed: 320, life: 0.5, size: 3, dir: Math.atan2(dir.y, dir.x), spread: 0.9 });
      fx.shake = Math.min(14, fx.shake + 3.6); fx.recoil = Math.max(fx.recoil, 1.1); fx.arcFlash = Math.max(fx.arcFlash, 0.7);
    } else if (ev.type === 'split' || ev.type === 'lag' || ev.type === 'bounce') {
      spawn(fx, ev.type==='split'?46:30, px, py, { speed: 240, life: 0.6, size: 3.2 });
      fx.shake = Math.min(14, fx.shake + 3); fx.recoil = Math.max(fx.recoil, 1.1); fx.arcFlash = Math.max(fx.arcFlash, 0.8);
      fx.pulseRings.push({ x: px, y: py, age: 0, ttl: 0.45 }); if (fx.pulseRings.length > 6) fx.pulseRings.shift();
    } else if (ev.type === 'miss') {
      spawn(fx, 60, CX, CY, { speed: 280, life: 0.9, size: 3.8, color: GREENS.bolt });
      spawn(fx, 34, CX, CY, { speed: 150, life: 1.1, size: 5, color: GREENS.heavy }); // 护盾碎裂喷
      fx.ringsFx.push({ age: 0, ttl: 0.6, kind: 'hit' });
      fx.shake = Math.min(16, fx.shake + 13); fx.coreHit = 1; fx.vignette = 1;
      fx.hitstopMs = Math.max(fx.hitstopMs, MISS_HITSTOP_MS);
      fx.flash = Math.max(fx.flash, 0.65); fx.flashKind = 'hit';
    } else if (ev.type === 'shockwave') {
      fx.ringsFx.push({ age: 0, ttl: ev.limit ? 0.85 : 0.55, kind: ev.limit ? 'limit' : 'wave' });
      spawn(fx, ev.limit ? LIMIT_PARTICLES : 48, CX, CY, { speed: ev.limit ? 400 : 290, life: 0.8, size: 3.2 });
      fx.shake = Math.min(16, fx.shake + (ev.limit ? 10 : 5));
      fx.hitstopMs = Math.max(fx.hitstopMs, ev.limit ? LIMIT_HITSTOP_MS : 55);
      if (ev.limit) { fx.flash = Math.max(fx.flash, 0.45); fx.flashKind = 'perfect'; fx.multPop = 1; }
    } else if (ev.type === 'overload') {
      spawn(fx, 64, CX, CY, { speed: 240, life: 1.0, size: 3.4, grav: 60 }); // 倍率/过载喷泉
      fx.flash = Math.max(fx.flash, 0.22); fx.flashKind = 'perfect';
    }
  }
  // 倍率升级粒子喷泉
  const mult = g ? (g.multiplier || 1) : 1;
  if (mult > fx.multSeen) { spawn(fx, 60, CX, CY + CORE_R, { speed: 210, life: 0.95, size: 3.4, dir: -Math.PI / 2, spread: 1.5, grav: 40 }); fx.multPop = 1; }
  fx.multSeen = mult;
  return fx;
}
export function updateFx(fx, dt) {
  const d = Math.max(0, Math.min(0.05, dt || 0));
  fx.t += d;
  fx.shake *= Math.exp(-7.5 * d); if (fx.shake < 0.05) fx.shake = 0;   // 震屏衰减
  fx.flash *= Math.exp(-9 * d); if (fx.flash < 0.01) fx.flash = 0;
  fx.recoil *= Math.exp(-8 * d);
  fx.coreHit *= Math.exp(-6 * d);
  fx.arcFlash *= Math.exp(-7 * d); if (fx.arcFlash < 0.02) fx.arcFlash = 0;
  fx.vignette *= Math.exp(-3.2 * d); if (fx.vignette < 0.02) fx.vignette = 0;
  fx.multPop *= Math.exp(-5 * d); if (fx.multPop < 0.02) fx.multPop = 0;
  for (const pr of fx.pulseRings) pr.age += d;
  fx.pulseRings = fx.pulseRings.filter(pr => pr.age < pr.ttl);
  // 高倍率环境粒子：连击越高画面越活
  if (fx.multSeen >= 3) { fx.ambientAcc += d * (fx.multSeen - 2) * 26;
    while (fx.ambientAcc >= 1) { fx.ambientAcc -= 1;
      spawn(fx, 1, CX + (fx.rng() - 0.5) * 460, CY - 80 + (fx.rng() - 0.5) * 320,
        { speed: 26, life: 1.1, size: 2.2, dir: -Math.PI / 2, spread: 0.8, color: GREENS.trackHot }); } }
  fx.hitstopMs = Math.max(0, fx.hitstopMs - d * 1000);
  for (const p of fx.particles) {
    p.age += d;
    const dr = Math.exp(-p.drag * d);
    p.vx *= dr; p.vy *= dr; p.x += p.vx * d; p.y += p.vy * d;
  }
  fx.particles = fx.particles.filter(p => p.age < p.life);
  for (const b of fx.beams) b.age += d;
  fx.beams = fx.beams.filter(b => b.age < b.ttl);
  for (const r of fx.ringsFx) r.age += d;
  fx.ringsFx = fx.ringsFx.filter(r => r.age < r.ttl);
  for (const dm of fx.diamonds) dm.age += d;
  fx.diamonds = fx.diamonds.filter(dm => dm.age < dm.ttl);
  fx.dimT = Math.max(0, fx.dimT - d); if (!fx.dimT) fx.dimTrack = -1;
  return fx;
}
// 震屏偏移：高频衰减抖动，amp 有上限不晕
export function shakeOffset(fx) {
  if (!fx || !fx.shake) return { x: 0, y: 0 };
  const t = fx.t * 90;
  return { x: Math.sin(t * 1.7) * fx.shake, y: Math.cos(t * 2.3) * fx.shake * 0.75 };
}

// 星尘景深层（确定性伪随机，三层明度/漂移）
const STARS = (() => {
  let a = 987654321; const rnd = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return Array.from({ length: 104 }, () => ({ x: rnd() * W, y: rnd() * H, z: 0.3 + rnd() * 0.7, ph: rnd() * TAU }));
})();

// 渲染一帧。opts: {msg,sub,flash,eventLabel,diag,fx}
// 返回本帧绘制操作数。
export function renderFrame(ctx, g, opts = {}) {
  let ops = 0;
  const fillRect = (...a) => { ctx.fillRect(...a); ops++; };
  const fill = () => { ctx.fill(); ops++; };
  const stroke = () => { ctx.stroke(); ops++; };
  const text = (...a) => { ctx.fillText(...a); ops++; };
  const t = g.t || 0, mult = g.multiplier || 1;
  const shield = g.shieldAngle || 0;
  const fx = opts.fx || null;
  const sh = shakeOffset(fx);
  const cx = CX + sh.x, cy = CY + sh.y;
  const breathe = 1 + Math.sin(t * 2.4) * 0.045 + (mult - 1) * 0.03;

  // 背景 + 微星云明度层
  ctx.globalAlpha = 1; ctx.fillStyle = BG_SHADES[0]; fillRect(0, 0, W, H);
  // 背景3档硬边分面：斜切多边形带，景深层次不用柔光晕
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = BG_SHADES[1 + (i % 2)];
    const y0 = i * 62 - 20 + sh.y * 0.2, skew = (i % 2 ? 90 : -70);
    ctx.beginPath(); ctx.moveTo(-20, y0); ctx.lineTo(W + 20, y0 + skew * 0.3);
    ctx.lineTo(W + 20, y0 + 30); ctx.lineTo(-20, y0 + 30 - skew * 0.3); ctx.closePath(); fill();
  }
  // 深空导轨扇面底纹（硬边三角分面）
  for (let i = 0; i < TRACKS.length - 1; i++) {
    const d0 = dirOf(TRACKS[i]), d1 = dirOf(TRACKS[i + 1]);
    ctx.fillStyle = BG_SHADES[1 + (i % 2)];
    ctx.beginPath(); ctx.moveTo(cx, cy);
    ctx.lineTo(cx + d0.x * 520, cy + d0.y * 520); ctx.lineTo(cx + d1.x * 520, cy + d1.y * 520);
    ctx.closePath(); fill();
  }
  // 星尘景深（近层亮且漂移快，远层暗）
  for (const s of STARS) {
    const drift = (t * 6 * s.z) % 24;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * (1 + s.z) + s.ph));
    ctx.globalAlpha = tw * s.z; ctx.fillStyle = GREENS.star;
    const sz = s.z > 0.75 ? 2.4 : 1.5;
    fillRect(s.x + sh.x * s.z * 0.5, (s.y + drift) % H + sh.y * s.z * 0.5, sz, sz);
  }
  ctx.globalAlpha = 1;
  // 高倍率背景脉冲：连击越高空间越沸腾
  if (mult >= 3) for (let i = 0; i < 2; i++) {
    const ph = (t * 0.9 + i * 0.5) % 1;
    ctx.globalAlpha = (1 - ph) * 0.22; ctx.strokeStyle = GREENS.trackHot; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, 44 + ph * 360, 0, TAU); stroke();
  }
  ctx.globalAlpha = 1;

  // 四轨道引导光轨（流动虚线，从深处指向核心）
  for (let ti = 0; ti < TRACKS.length; ti++) {
    const ang = TRACKS[ti];
    const dimmed = fx && fx.dimT > 0 && fx.dimTrack !== ti;
    const dir = dirOf(ang);
    for (let i = 0; i < 7; i++) {
      const ph = ((i / 7 + t * 0.8) % 1);
      const r0 = SHIELD_R + 20 + ph * 380, r1 = r0 + 18 + ph * 40;
      ctx.globalAlpha = dimmed ? 0.05 : 0.14 + ph * 0.34; ctx.strokeStyle = dimmed ? BG_SHADES[2] : GREENS.track;
      ctx.lineWidth = 1 + ph * 2;
      ctx.beginPath();
      ctx.moveTo(cx + dir.x * r0, cy + dir.y * r0);
      ctx.lineTo(cx + dir.x * r1, cy + dir.y * r1); stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 脉冲环：从远处扩来收向核心，贴近最亮（点头时机）
  for (const r of (g.rings || [])) {
    const rad = SHIELD_R + 16 + Math.max(0, r.dist) * 390;
    ctx.globalAlpha = r.dist < 0.25 ? 0.95 : 0.55;
    ctx.strokeStyle = r.dist < 0.25 ? GREENS.bolt : GREENS.trackHot;
    ctx.lineWidth = r.dist < 0.25 ? 5 : 3;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); stroke();
    ctx.globalAlpha *= 0.4; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); stroke();
  }
  ctx.globalAlpha = 1;

  // 光矢：远小近大迎面放大 + 拖尾 + 光晕（远的先画）
  const bolts = [...(g.bolts || [])].sort((a, b) => b.dist - a.dist);
  for (const b of bolts) {
    const p = boltPos(b.angle, b.dist, b.kind);
    const x = p.x + sh.x, y = p.y + sh.y;
    const dir = dirOf(b.angle);
    // 硬边拖尾：三段收束菱形分面（光矢6档），不用半透明柔尾
    const nearK = Math.max(0, 1 - b.dist / 0.3); // 贴近压迫系数
    const tailLen = 48 + (1 - b.dist) * 118 + nearK * nearK * 92; // 加速版长拖尾显速度 // 逼近拖尾拉长
    for (let seg = 0; seg < 3; seg++) {
      const k0 = seg / 3, k1 = (seg + 1) / 3;
      const w0 = p.r * (0.72 - k0 * 0.5), w1 = p.r * (0.72 - k1 * 0.5);
      const px0 = x + dir.x * tailLen * k0, py0 = y + dir.y * tailLen * k0;
      const px1 = x + dir.x * tailLen * k1, py1 = y + dir.y * tailLen * k1;
      ctx.globalAlpha = 1; ctx.fillStyle = BOLT_SHADES[Math.max(0, 3 - seg)];
      ctx.beginPath();
      ctx.moveTo(px0 - dir.y * w0, py0 + dir.x * w0); ctx.lineTo(px1 - dir.y * w1, py1 + dir.x * w1);
      ctx.lineTo(px1 + dir.y * w1, py1 - dir.x * w1); ctx.lineTo(px0 + dir.y * w0, py0 - dir.x * w0);
      ctx.closePath(); fill();
    }
    // 本体菱形分面：左亮右暗 + 尖顶高亮
    const tipx = x - dir.x * p.r * 1.25, tipy = y - dir.y * p.r * 1.25;
    const backx = x + dir.x * p.r * 0.85, backy = y + dir.y * p.r * 0.85;
    const lx = x - dir.y * p.r * 0.78, ly = y + dir.x * p.r * 0.78;
    const rx = x + dir.y * p.r * 0.78, ry = y - dir.x * p.r * 0.78;
    ctx.fillStyle = b.kind === 'heavy' ? BOLT_SHADES[2] : BOLT_SHADES[4];
    ctx.beginPath(); ctx.moveTo(tipx, tipy); ctx.lineTo(lx, ly); ctx.lineTo(x, y); ctx.closePath(); fill();
    ctx.fillStyle = b.kind === 'heavy' ? BOLT_SHADES[1] : BOLT_SHADES[3];
    ctx.beginPath(); ctx.moveTo(tipx, tipy); ctx.lineTo(x, y); ctx.lineTo(rx, ry); ctx.closePath(); fill();
    ctx.fillStyle = BOLT_SHADES[2];
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(backx, backy); ctx.lineTo(x, y); ctx.closePath(); fill();
    ctx.fillStyle = BOLT_SHADES[0];
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(backx, backy); ctx.lineTo(rx, ry); ctx.closePath(); fill();
    ctx.fillStyle = BOLT_SHADES[5];
    ctx.beginPath(); ctx.arc(x - p.r * 0.18, y - p.r * 0.2, Math.max(1.2, p.r * 0.3), 0, TAU); fill();
    if (nearK > 0) { // 逼近预警脉冲 + 亮度提升
      const wp = 0.6 + 0.4 * Math.sin(t * 26);
      ctx.globalAlpha = nearK * 0.5 * wp; ctx.strokeStyle = BOLT_SHADES[5]; ctx.lineWidth = 2 + nearK * 3;
      ctx.beginPath(); ctx.arc(x, y, p.r * (1.5 + nearK * 0.7), 0, TAU); stroke();
      ctx.globalAlpha = nearK * 0.35; ctx.fillStyle = BOLT_SHADES[5];
      ctx.beginPath(); ctx.arc(x, y, p.r * 1.15, 0, TAU); fill();
      ctx.globalAlpha = 1;
    }
    if (b.kind === 'heavy') { // 重矢裂纹感：暗色折线
      ctx.strokeStyle = '#021a07'; ctx.lineWidth = Math.max(1.4, p.r * 0.16);
      ctx.beginPath();
      ctx.moveTo(x - p.r * 0.7, y - p.r * 0.4); ctx.lineTo(x - p.r * 0.1, y + p.r * 0.1);
      ctx.lineTo(x + p.r * 0.55, y - p.r * 0.25); stroke();
      ctx.beginPath();
      ctx.moveTo(x - p.r * 0.1, y + p.r * 0.1); ctx.lineTo(x + p.r * 0.2, y + p.r * 0.7); stroke();
    }
    // trait外观标记:疾行长尾已显/迟滞方框/分裂双点/反弹圆环,一眼可辨
    const tr=b.traits||[];
    if(tr.includes('lag')){ctx.strokeStyle=BOLT_SHADES[3];ctx.lineWidth=2.5;
      ctx.beginPath();ctx.moveTo(x-p.r*1.5,y-p.r*1.5);ctx.lineTo(x+p.r*1.5,y-p.r*1.5);ctx.lineTo(x+p.r*1.5,y+p.r*1.5);ctx.lineTo(x-p.r*1.5,y+p.r*1.5);ctx.closePath();stroke();}
    if(tr.includes('split')){ctx.fillStyle='#ffffff';
      fillRect(x-dir.y*p.r*1.3-2,y+dir.x*p.r*1.3-2,4,4);fillRect(x+dir.y*p.r*1.3-2,y-dir.x*p.r*1.3-2,4,4);}
    if(tr.includes('bounce')){ctx.strokeStyle=BOLT_SHADES[4];ctx.lineWidth=2.5;
      ctx.beginPath();ctx.arc(x,y,p.r*1.65,0,TAU);stroke();}
    if(tr.includes('swift')){ctx.strokeStyle='#ffffff';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(x+dir.x*p.r*2.2-dir.y*p.r*0.8,y+dir.y*p.r*2.2+dir.x*p.r*0.8);
      ctx.lineTo(x+dir.x*p.r*3.4,y+dir.y*p.r*3.4);ctx.lineTo(x+dir.x*p.r*2.2+dir.y*p.r*0.8,y+dir.y*p.r*2.2-dir.x*p.r*0.8);stroke();}
    if(b.small){ctx.globalAlpha=0.9;ctx.fillStyle=BOLT_SHADES[5];fillRect(x-1.5,y-1.5,3,3);ctx.globalAlpha=1;}
  }
  ctx.globalAlpha = 1;

  // 反杀光束演出（完美偏斜：沿原轨道贯穿出去）
  if (fx) for (const bm of fx.beams) {
    const k = bm.age / bm.ttl, dir = dirOf(bm.angle);
    const x0 = cx + dir.x * (SHIELD_R - 6), y0 = cy + dir.y * (SHIELD_R - 6);
    const len = 110 + k * 360;
    const x1 = cx + dir.x * (SHIELD_R + len), y1 = cy + dir.y * (SHIELD_R + len);
    ctx.globalAlpha = (1 - k) * 0.4; ctx.strokeStyle = GREENS.glow; ctx.lineWidth = 32;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); stroke();
    ctx.globalAlpha = (1 - k) * 0.65; ctx.strokeStyle = GREENS.trackHot; ctx.lineWidth = 15;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); stroke();
    ctx.globalAlpha = (1 - k) * 0.95; ctx.strokeStyle = GREENS.beam; ctx.lineWidth = 7 + (bm.kills || 0) * 3;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); stroke();
    ctx.globalAlpha = 1 - k; ctx.fillStyle = GREENS.boltCore;
    ctx.beginPath(); ctx.arc(x1, y1, 11 * (1 - k) + 3, 0, TAU); fill();
  }
  ctx.globalAlpha = 1;

  // 反杀爆菱形环（被贯穿光矢原地爆开，可读性）
  if (fx) for (const dm of fx.diamonds) {
    const k = dm.age / dm.ttl, rr = 8 + k * 42;
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = BOLT_SHADES[4]; ctx.lineWidth = 3 * (1 - k) + 1;
    ctx.beginPath(); ctx.moveTo(dm.x + sh.x, dm.y + sh.y - rr); ctx.lineTo(dm.x + sh.x + rr * 0.72, dm.y + sh.y);
    ctx.lineTo(dm.x + sh.x, dm.y + sh.y + rr); ctx.lineTo(dm.x + sh.x - rr * 0.72, dm.y + sh.y);
    ctx.closePath(); stroke();
  }
  ctx.globalAlpha = 1;
  // 音阶视觉脉冲环：完美点一圈圈扩散
  if (fx) for (const pr of fx.pulseRings) {
    const k = pr.age / pr.ttl;
    ctx.globalAlpha = (1 - k) * 0.8; ctx.strokeStyle = BOLT_SHADES[4]; ctx.lineWidth = 4 * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(pr.x + sh.x, pr.y + sh.y, 10 + k * 74, 0, TAU); stroke();
    ctx.globalAlpha = (1 - k) * 0.4; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(pr.x + sh.x, pr.y + sh.y, 4 + k * 46, 0, TAU); stroke();
  }
  ctx.globalAlpha = 1;
  // 震波/受击冲击环
  if (fx) for (const r of fx.ringsFx) {
    const k = r.age / r.ttl;
    const rad = CORE_R + k * (r.kind === 'limit' ? 330 : 240);
    ctx.globalAlpha = (1 - k) * 0.85;
    ctx.strokeStyle = r.kind === 'hit' ? GREENS.bolt : GREENS.trackHot;
    ctx.lineWidth = (r.kind === 'limit' ? 15 : 8) * (1 - k) + 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, TAU); stroke();
    ctx.globalAlpha = (1 - k) * 0.45; ctx.lineWidth = (r.kind === 'limit' ? 6 : 3) * (1 - k) + 1;
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(4, rad - 22), 0, TAU); stroke();
  }
  ctx.globalAlpha = 1;

  // 弧盾：绕核心转动、有厚度、倍率形态化、后坐内缩
  const recoil = fx ? fx.recoil : 0;
  const arcR = (SHIELD_R - recoil * 10) * (1 + Math.sin(t * 3) * 0.006);
  const mid = -Math.PI / 2 + shield * Math.PI / 180;
  const span = 0.64; // ±36.7°，与偏折窗呼应
  if (fx) { fx.shieldHist.push(shield); if (fx.shieldHist.length > 7) fx.shieldHist.shift(); }
  // 弧尾残影（倍率越高越长）
  if (fx && mult >= 2) {
    const ghosts = Math.min(fx.shieldHist.length - 1, mult + 2);
    for (let i = 1; i <= ghosts; i++) {
      const ga = -Math.PI / 2 + fx.shieldHist[fx.shieldHist.length - 1 - i] * Math.PI / 180;
      ctx.globalAlpha = 0.3 - i * 0.05; ctx.strokeStyle = GREENS.arc;
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.arc(cx, cy, arcR, ga - span, ga + span); stroke();
    }
  }
  ctx.globalAlpha = 0.35; ctx.strokeStyle = GREENS.glow; ctx.lineWidth = 24;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span, mid + span); stroke();
  ctx.globalAlpha = 1; ctx.strokeStyle = GREENS.arcDim; ctx.lineWidth = 16;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span, mid + span); stroke();
  ctx.strokeStyle = GREENS.arc; ctx.lineWidth = SHIELD_LINE_W;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span, mid + span); stroke();
  if (fx && fx.arcFlash > 0.03) { // 打击闪白：整弧一瞬间烧白
    ctx.globalAlpha = fx.arcFlash; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - span, mid + span); stroke();
    ctx.globalAlpha = 1;
  }
  // 弧心完美区高亮（14° 窗）
  const perfectHalf=(g.variant?.perfect||14)*Math.PI/180;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = PERFECT_LINE_W;
  ctx.beginPath(); ctx.arc(cx, cy, arcR, mid - perfectHalf, mid + perfectHalf); stroke();
  // 变体形态:锯齿刃齿尖/双生双弧/炽核虚线环/折光宽完美区已由perfectHalf体现
  const vid=g.variant?.id||'standard';
  if(vid==='serrated'){ctx.strokeStyle=GREENS.bolt;ctx.lineWidth=3;
    for(let i=0;i<9;i++){const a=mid-span+ (2*span)*i/8;
      ctx.beginPath();ctx.moveTo(cx+Math.cos(a)*(arcR+6),cy+Math.sin(a)*(arcR+6));
      ctx.lineTo(cx+Math.cos(a)*(arcR+17),cy+Math.sin(a)*(arcR+17));stroke();}}
  if(vid==='twin'){ctx.globalAlpha=0.85;ctx.strokeStyle=GREENS.arc;ctx.lineWidth=4;
    ctx.beginPath();ctx.arc(cx,cy,arcR+14,mid-span*0.92,mid+span*0.92);stroke();ctx.globalAlpha=1;}
  if(vid==='core-ring'){ctx.strokeStyle=GREENS.trackHot;ctx.lineWidth=3;
    for(let i=0;i<16;i++){const a0=t*0.9+i*TAU/16;
      ctx.beginPath();ctx.arc(cx,cy,HP_RING_R+8,a0,a0+0.22);stroke();}}
  if (mult >= 3) { // 双线呼吸
    ctx.globalAlpha = 0.75; ctx.strokeStyle = GREENS.arc; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy, arcR + 13 + Math.sin(t * 5) * 2, mid - span * 0.92, mid + span * 0.92); stroke();
    ctx.globalAlpha = 1;
  }
  if (mult >= 4) { // 核心虚线环
    ctx.strokeStyle = GREENS.trackHot; ctx.lineWidth = 2.5;
    for (let i = 0; i < 16; i++) {
      const a0 = t * 0.9 + i * TAU / 16;
      ctx.beginPath(); ctx.arc(cx, cy, CORE_R + 17, a0, a0 + 0.22); stroke();
    }
  }

  // 核心：多层光晕 + 体积球 + 内芯高亮 + 护盾格环绕 + 受击抖闪
  const hit = fx ? fx.coreHit : 0;
  const jx = hit ? Math.sin(t * 140) * hit * 4 : 0, jy = hit ? Math.cos(t * 120) * hit * 3 : 0;
  const kx = cx + jx, ky = cy + jy, kr = CORE_R * breathe * (1 + hit * 0.12);
  // 八面体核心：硬边分面8档，左亮右暗，旋转框线
  const rot = t * 0.55;
  const top = [kx, ky - kr * 1.28], bot = [kx, ky + kr * 1.28];
  const left = [kx - kr * 1.05, ky], right = [kx + kr * 1.05, ky];
  const midL = [kx - kr * 0.42, ky - kr * 0.1], midR = [kx + kr * 0.42, ky - kr * 0.1];
  const facets = [
    [top, left, midL, CORE_SHADES[6]], [top, midL, [kx, ky - kr * 0.34], CORE_SHADES[7]],
    [top, [kx, ky - kr * 0.34], midR, CORE_SHADES[5]], [top, midR, right, CORE_SHADES[3]],
    [left, bot, midL, CORE_SHADES[2]], [midL, bot, [kx, ky + kr * 0.42], CORE_SHADES[4]],
    [[kx, ky + kr * 0.42], bot, midR, CORE_SHADES[1]], [midR, bot, right, CORE_SHADES[0]],
  ];
  ctx.globalAlpha = 1;
  for (const [a, b, c, col] of facets) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]);
    ctx.closePath(); fill();
  }
  // 外接旋转框线 + 顶点亮点
  ctx.strokeStyle = CORE_SHADES[5]; ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a0 = rot + i * Math.PI / 2, a1 = rot + (i + 1) * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(kx + Math.cos(a0) * kr * 1.42, ky + Math.sin(a0) * kr * 1.42);
    ctx.lineTo(kx + Math.cos(a1) * kr * 1.42, ky + Math.sin(a1) * kr * 1.42); stroke();
    ctx.fillStyle = CORE_SHADES[7];
    fillRect(kx + Math.cos(a0) * kr * 1.42 - 2, ky + Math.sin(a0) * kr * 1.42 - 2, 4, 4);
  }
  ctx.fillStyle = BOLT_SHADES[5];
  ctx.beginPath(); ctx.arc(kx - kr * 0.2, ky - kr * 0.34, kr * 0.16, 0, TAU); fill();
  // 能量脉冲环（呼吸外扩）
  const pulse = (t * 0.7) % 1;
  ctx.globalAlpha = (1 - pulse) * 0.4; ctx.strokeStyle = GREENS.trackHot; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(kx, ky, kr + 6 + pulse * 26, 0, TAU); stroke();
  ctx.globalAlpha = 1;
  // 护盾格：核心下方三段弧，亮=存活
  for (let i = 0; i < 3; i++) { // 护盾格甜点位:大半径粗线宽宽间隔,格数一眼可辨
    const a0 = Math.PI * 0.30 + i * 0.46;
    ctx.strokeStyle = i < (g.hp ?? 3) ? '#baffc9' : '#0a2e14';
    ctx.lineWidth = HP_LINE_W;
    ctx.beginPath(); ctx.arc(kx, ky, HP_RING_R, a0, a0 + 0.34); stroke();
  }
  if (hit > 0.05) { // 受击高亮闪（单绿等效红闪）
    ctx.globalAlpha = hit * 0.55; ctx.fillStyle = GREENS.bolt;
    ctx.beginPath(); ctx.arc(kx, ky, kr * 1.25, 0, TAU); fill();
    ctx.globalAlpha = 1;
  }

  // 粒子（池复用，绘制封顶）
  if (fx) {
    const draw = fx.particles.slice(-MAX_DRAW_PARTICLES);
    for (const p of draw) {
      const k = 1 - p.age / p.life;
      ctx.globalAlpha = Math.min(1, k * 1.4); ctx.fillStyle = p.color;
      const sz = Math.max(1, p.size * k);
      fillRect(p.x + sh.x - sz / 2, p.y + sh.y - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }

  // 全屏闪（完美/极限微闪、受击强闪）+ 页面层 flash 兼容
  const flashA = Math.max(fx ? fx.flash : 0, opts.flash ? Math.min(0.4, opts.flash * 0.14) : 0);
  if (flashA > 0.01) {
    ctx.globalAlpha = flashA; ctx.fillStyle = GREENS.bolt; fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  // 受击暗角收缩：四边压暗向中心收
  if (fx && fx.vignette > 0.03) {
    const vg = fx.vignette, depth = 26 + vg * 64;
    ctx.globalAlpha = vg * 0.82; ctx.fillStyle = '#000000';
    fillRect(0, 0, W, depth); fillRect(0, H - depth, W, depth);
    fillRect(0, 0, depth * 0.8, H); fillRect(W - depth * 0.8, 0, depth * 0.8, H);
    ctx.globalAlpha = 1;
  }
  // HUD（倍率跳动放大）
  const pop = fx ? fx.multPop : 0;
  ctx.fillStyle = GREENS.hud; ctx.textAlign = 'left'; ctx.font = 'bold 21px sans-serif';
  text('SCORE ' + (g.score || 0), 14, 28);
  ctx.textAlign = 'right'; ctx.font = 'bold ' + Math.round(21 + pop * 16) + 'px sans-serif';
  if (pop > 0.05) ctx.fillStyle = '#ffffff';
  text('x' + mult + '  ' + Math.max(0, Math.ceil(60 - t)) + 's', W - 14, 28 + pop * 6);
  ctx.fillStyle = GREENS.hud;
  ctx.textAlign = 'center'; ctx.font = '16px sans-serif'; ctx.fillStyle = GREENS.faint;
  if (opts.eventLabel) text(opts.eventLabel, W / 2, 52);
  if (opts.msg) {
    ctx.fillStyle = GREENS.hud; ctx.font = 'bold '+(opts.msg.length>18?21:30)+'px sans-serif';
    text(opts.msg, W / 2, 104);
    if (opts.sub) { ctx.font = (opts.sub.length>30?14:17)+'px sans-serif'; text(opts.sub, W / 2, 132); }
  }
  ctx.font = '13px sans-serif'; ctx.fillStyle = GREENS.faint;
  text(opts.diag || VERSION, W / 2, H - 4);
  return ops;
}
