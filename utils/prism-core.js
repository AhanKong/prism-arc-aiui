// 《棱镜弧光 Prism Arc》玩法核心（纯逻辑，零依赖）
// 依据 neon v2 设计要点（2026-12-27）：转头转动棱镜弧，把光矢折回去。
// 本模块只算规则，不碰传感器/渲染/音效；输入是已校准的 yaw 角与点头事件，
// 触控兜底走同一入口。真机标定参数（增益/死区/阈值）由 calibration 注入。

export const TRACK_ANGLES = [-66, -33, 0, 33, 66]; // neon定版轨道角0/±33/±66（策划案四轨道扇面收至±66防转头疲劳）
export const MAX_BOLTS = 6; // neon定版光矢上限
// 前10秒钩子编排：首矢偏置24°(正视=边缘偏折)->第二矢正中完美->反杀同轨第三矢->连挡升x2
export const HOOK_SCRIPT = [
  { at: 0.8, track: 2, angle: 24, dist: 0.75, speed: 0.24 },
  { at: 2.6, track: 2, dist: 0.85, speed: 0.22 },
  { at: 3.4, track: 2, dist: 0.95, speed: 0.20 },
  { at: 5.0, track: 1, dist: 0.70, speed: 0.25 },
  { at: 6.4, track: 3, dist: 0.70, speed: 0.28 },
  { at: 8.2, track: 0, dist: 0.80, speed: 0.24 },
];
export const PERFECT_WINDOW_DEG = 14;            // neon v2：弧心 14° 完美偏斜
export const DEFLECT_WINDOW_DEG = 34;            // 普通偏折容错窗
export const GAME_SECONDS = 60;
export const MAX_HP = 3;

// 确定性 RNG（mulberry32），同种子同波次，便于回放与测试
export function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// yaw 校准：零点偏移 + 死区 + 增益，输出弧盾角（钳制在轨道范围外留余量）
export function calibrateYaw(rawYawDeg, cal = {}) {
  const { zero = 0, deadzone = 2, gain = 1.6, clamp = 72 } = cal;
  const d = rawYawDeg - zero;
  const mag = Math.max(0, Math.abs(d) - deadzone);
  const v = Math.sign(d) * mag * gain;
  return Math.max(-clamp, Math.min(clamp, v));
}

export function createGame({ seed = 1, calibration = {} } = {}) {
  return {
    seed, calibration,
    rng: makeRng(seed),
    t: 0, score: 0, hp: MAX_HP, multiplier: 1, streak: 0,
    shieldAngle: 0, bolts: [], rings: [], nextBoltId: 1,
    spawnTimer: 0, ringTimer: 18, hookIdx: 0, over: false, overReason: null, firedEvents: [], overloadUntil: -1, lastNodT: -9,
    stats: { perfect: 0, deflect: 0, miss: 0, counterKills: 0, shockwaves: 0, limitShockwaves: 0 },
    events: [], // 本 tick 事件，供渲染/音效层消费（顿帧、音阶、后坐等）
  };
}

// 波次节奏：前 10s 钩子（慢、单发、给完美机会），中段加密，终局高压。
// 返回 {interval 秒, speed 单位/秒, doubleChance}
export function waveProfile(t) {
  if (t < 10) return { interval: 1.6, speed: 0.16, doubleChance: 0 };
  if (t < 30) return { interval: 1.15, speed: 0.22, doubleChance: 0.12 };
  if (t < 50) return { interval: 0.9, speed: 0.28, doubleChance: 0.22 };
  return { interval: 0.7, speed: 0.34, doubleChance: 0.3 };
}

function spawnBolt(g, track, kind = 'normal', opt = {}) {
  if (g.bolts.filter(b => !b.dead).length >= MAX_BOLTS) return null;
  const bolt = {
    id: g.nextBoltId++, track, angle: opt.angle ?? TRACK_ANGLES[track],
    dist: opt.dist ?? 1, // 1=远处生成，0=贴核心
    speed: opt.speed ?? waveProfile(g.t).speed * (kind === 'heavy' ? 0.55 : 1),
    kind, // normal | heavy（慢速重矢，需两次偏折或一次完美）
    hp: kind === 'heavy' ? 2 : 1,
  };
  g.bolts.push(bolt); return bolt;
}

// input: { rawYawDeg } 或 { shieldAngle }（触控兜底直给）；{ nod:true } 点头震波
export function tick(g, dt, input = {}) {
  g.events = [];
  if (g.over) return g;
  g.t += dt;
  if (g.t >= GAME_SECONDS) { g.over = true; g.overReason = 'time'; return g; }

  g.shieldAngle = input.shieldAngle !== undefined
    ? input.shieldAngle
    : calibrateYaw(input.rawYawDeg ?? 0, g.calibration);

  // 三事件导演：到点必发（重矢/夹袭/过载）
  for (const ev of EVENT_SCHEDULE) {
    if (g.t >= ev.at && !g.firedEvents.includes(ev.at)) {
      g.firedEvents.push(ev.at);
      if (ev.type === 'heavy') spawnBolt(g, Math.floor(g.rng() * TRACK_ANGLES.length), 'heavy');
      if (ev.type === 'pincer') { const tr = Math.floor(g.rng() * 2); spawnBolt(g, tr); spawnBolt(g, TRACK_ANGLES.length - 1 - tr); }
      if (ev.type === 'overload') g.overloadUntil = g.t + OVERLOAD_SECONDS;
      g.events.push({ type: ev.type === 'overload' ? 'overload' : 'event', label: ev.label });
    }
  }

  // 前10秒钩子编排（确定性，不走随机）
  if (g.t >= 10) g.hookIdx = HOOK_SCRIPT.length;
  while (g.hookIdx < HOOK_SCRIPT.length && g.t >= HOOK_SCRIPT[g.hookIdx].at) {
    const h = HOOK_SCRIPT[g.hookIdx++]; spawnBolt(g, h.track, 'normal', h);
  }
  // 生成光矢（10秒后随机，上限6支）
  g.spawnTimer -= dt;
  if (g.t >= 10 && g.spawnTimer <= 0) {
    const p = waveProfile(g.t);
    g.spawnTimer = p.interval * (0.85 + g.rng() * 0.3);
    const track = Math.floor(g.rng() * TRACK_ANGLES.length);
    spawnBolt(g, track, g.t > 20 && g.rng() < 0.1 ? 'heavy' : 'normal');
    if (g.rng() < p.doubleChance) { // 双侧夹袭：对侧轨道同来一发
      spawnBolt(g, TRACK_ANGLES.length - 1 - track);
      g.events.push({ type: 'pincer' });
    }
  }

  // 脉冲环：约每 18s 一圈，点头震波清；贴近释放=极限震波加倍
  g.ringTimer -= dt;
  if (g.ringTimer <= 0) { g.rings.push({ dist: 1 }); g.ringTimer = 18; }
  for (const r of g.rings) r.dist -= dt * 0.14;
  if (input.nod && g.t - g.lastNodT >= 0.7 && g.rings.length) { g.lastNodT = g.t;
    const nearest = Math.min(...g.rings.map(r => r.dist));
    const limit = nearest < 0.25;
    const gained = (limit ? 300 : 120) * g.multiplier;
    g.score += gained;
    g.stats.shockwaves++; if (limit) g.stats.limitShockwaves++;
    g.rings = [];
    g.events.push({ type: 'shockwave', limit, gained, hitstopMs: 55 });
  }
  for (const r of g.rings) {
    if (r.dist <= 0) { hitCore(g, 'ring'); }
  }
  g.rings = g.rings.filter(r => r.dist > 0);

  // 光矢推进与判定：dist<=0.12 进入弧盾判定带
  const survivors = [];
  for (const b of g.bolts) {
    if (b.dead) continue; // 已被反击光束贯穿，同 tick 不再判定
    b.dist -= b.speed * dt;
    if (b.dist > 0.12) { survivors.push(b); continue; }
    const off = Math.abs(g.shieldAngle - b.angle);
    if (off <= PERFECT_WINDOW_DEG) {
      // 完美偏斜：反击光束贯穿同轨道后续光矢
      g.streak++; g.multiplier = Math.min(4, 1 + Math.floor(g.streak / 4));
      const lateBonus = b.dist < 0.05 ? 2 : 1; // 贴身晚偏斜加倍
      const gained = 100 * g.multiplier * lateBonus;
      g.score += gained; g.stats.perfect++;
      // 反击光束贯穿同轨道后续光矢，上限 2 发（全清会抽掉压力，待真机调参）
      const behind = g.bolts
        .filter(o => o !== b && o.track === b.track && o.dist > b.dist && !o.dead)
        .sort((x, y) => x.dist - y.dist).slice(0, effectiveWindows(g).counterCap);
      let kills = 0; const killDists = [];
      for (const o of behind) { o.dead = true; kills++; killDists.push(o.dist); }
      g.stats.counterKills += kills;
      g.score += kills * 50 * g.multiplier;
      g.events.push({ type: 'perfect', track: b.track, gained, kills, killDists, hitstopMs: 40, pitchStep: Math.min(8, g.streak) });
    } else if (off <= effectiveWindows(g).deflect) {
      b.hp--;
      if (b.hp > 0) { b.dist = 0.45; survivors.push(b); g.events.push({ type: 'crack', track: b.track }); }
      else {
        g.streak++; g.multiplier = Math.min(4, 1 + Math.floor(g.streak / 4));
        const gained = 40 * g.multiplier;
        g.score += gained; g.stats.deflect++;
        g.events.push({ type: 'deflect', track: b.track, gained });
      }
    } else if (b.dist <= 0) {
      hitCore(g, 'bolt');
      g.events.push({ type: 'miss', track: b.track });
    } else {
      survivors.push(b); // 还在判定带内，等玩家转到位
    }
  }
  g.bolts = survivors.filter(b => !b.dead);
  return g;
}

function hitCore(g, _src) {
  g.hp--; g.streak = 0; g.multiplier = 1; g.stats.miss++;
  if (g.hp <= 0) { g.over = true; g.overReason = 'core'; }
}

// 结算段位与距下一段位分差（结算钩子）
const RANKS = [
  [0, '微光'], [1500, '折光'], [3500, '棱镜'], [6500, '弧光'], [10000, '炽核'],
];
export function rankOf(score) {
  let cur = RANKS[0], next = null;
  for (const r of RANKS) { if (score >= r[0]) cur = r; else { next = r; break; } }
  return { rank: cur[1], nextRank: next?.[1] ?? null, toNext: next ? next[0] - score : 0 };
}

// ---- Step3: 三事件导演（确定性时刻，保证每局都体验到）----
export const EVENT_SCHEDULE = [
  { at: 15, type: 'heavy', label: '慢速重矢' },
  { at: 25, type: 'pincer', label: '双侧夹袭' },
  { at: 38, type: 'overload', label: '护盾过载' },
  { at: 48, type: 'pincer', label: '双侧夹袭' },
];
export const OVERLOAD_SECONDS = 6;
// 过载期：偏折窗扩大、反击贯穿上限+1（核心暴走的收益面，压力面是波次已加密）
export function effectiveWindows(g) {
  const over = g.overloadUntil !== undefined && g.t < g.overloadUntil;
  return { deflect: over ? 48 : DEFLECT_WINDOW_DEG, counterCap: over ? 3 : 2, overload: over };
}
export function wavePhase(t) {
  if (t < 10) return '钩子';
  if (t < 25) return '升温';
  if (t < 38) return '事件轮换';
  if (t < 50) return '过载高压';
  return '终局';
}

// ---- Step4: 倍率形态化（不用飘字，弧本身变形态）----
export function multiplierForm(mult) {
  return [
    null,
    { form: '单线细弧', lines: 1, trail: 0, beamWidth: 1 },
    { form: '弧尾残影', lines: 1, trail: 2, beamWidth: 1 },
    { form: '双线呼吸', lines: 2, trail: 2, beamWidth: 2 },
    { form: '核心虚线环', lines: 2, trail: 3, beamWidth: 3 },
  ][Math.max(1, Math.min(4, mult))];
}

// ---- Step4: 弧盾变体解锁（按历史最佳分）----
export const SHIELD_VARIANTS = [
  { id: 'arc', name: '标准弧', unlockAt: 0 },
  { id: 'serrated', name: '锯齿刃弧', unlockAt: 3500 },
  { id: 'twin', name: '双生弧', unlockAt: 6500 },
  { id: 'core-ring', name: '炽核环弧', unlockAt: 10000 },
];
export function unlockedVariants(bestScore) {
  return SHIELD_VARIANTS.filter(v => bestScore >= v.unlockAt);
}
export function settlement(g, prevBest = 0) {
  const best = Math.max(prevBest, g.score);
  const before = unlockedVariants(prevBest).map(v => v.id);
  const newly = unlockedVariants(best).filter(v => !before.includes(v.id));
  return { score: g.score, best, newBest: g.score > prevBest, ...rankOf(g.score),
    variants: unlockedVariants(best), newlyUnlocked: newly, stats: g.stats };
}

// ---- Step4: 反馈映射（单绿闪烁+震动，API缺失时页面层降级为纯闪烁）----
export function feedbackForEvent(ev) {
  switch (ev.type) {
    case 'perfect': return { flashMs: 90, flashLevel: 3, vibrateMs: 30, hitstopMs: 40 };
    case 'deflect': return { flashMs: 50, flashLevel: 1, vibrateMs: 15, hitstopMs: 0 };
    case 'crack': return { flashMs: 60, flashLevel: 2, vibrateMs: 20, hitstopMs: 0 };
    case 'shockwave': return { flashMs: ev.limit ? 160 : 110, flashLevel: 3, vibrateMs: ev.limit ? 80 : 50, hitstopMs: 55 };
    case 'miss': return { flashMs: 140, flashLevel: 0, vibrateMs: 100, hitstopMs: 0 };
    case 'overload': return { flashMs: 200, flashLevel: 3, vibrateMs: 60, hitstopMs: 0 };
    default: return { flashMs: 0, flashLevel: 0, vibrateMs: 0, hitstopMs: 0 };
  }
}
