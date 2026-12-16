// World coordinates are independent of canvas size. Simulate in 1/120 second steps.
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const STEP = 1 / 120;
const center = 240,
  far = 30,
  near = 670,
  right = 450,
  r = 15,
  R = 32;
const pad = (y) => ({
  x: center,
  y,
  tx: center,
  ty: y,
  vx: 0,
  vy: 0,
  boost: 0,
  flash: 0,
});
export function match(ice) {
  return {
    ice,
    pads: [pad(580), pad(120)],
    ball: { x: center, y: 350, z: 0, vx: 0, vy: 0 },
    points: [0, 0],
    phase: "ready",
    server: 0,
    rally: 0,
    streak: 0,
    clock: 0,
    idle: 0,
    cpu: 0,
    events: 0,
    sfx: "turn",
  };
}
function effect(s, id) {
  s.events++;
  s.sfx = id;
  // Keep the contact point fixed even if the next network frame is several steps later.
  const { x, y, z } = s.ball;
  s.contact = { x, y, z };
}
export function serve(s) {
  s.phase = "play";
  s.rally = 0;
  s.clock = s.idle = 0;
  if (s.ice) {
    s.ball = {
      x: center,
      y: 350,
      z: 0,
      vx: (Math.random() - 0.5) * 275,
      vy: s.server ? -310 : 310,
    };
    effect(s, "go");
  } else strike(s, s.server, true);
}
export function point(s, p) {
  s.points[p]++;
  s.streak = Math.max(s.streak, s.rally);
  const total = s.points[0] + s.points[1];
  s.server = s.ice ? 1 - p : (total >= 20 ? total : Math.floor(total / 2)) % 2;
  const win = s.ice
    ? s.points[p] >= 7
    : s.points[p] >= 11 && s.points[p] - s.points[1 - p] >= 2;
  s.phase = win ? "over" : "break";
  s.winner = p;
  s.clock = 1.75;
  effect(s, "goal");
}
export function move(p, dt, v) {
  const dx = p.tx - p.x,
    dy = p.ty - p.y,
    k = Math.min(1 / dt, v / (Math.hypot(dx, dy) || 1));
  p.vx = dx * k;
  p.vy = dy * k;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.boost = Math.max(0, p.boost - dt);
  p.flash = Math.max(0, p.flash - dt);
}
function hit(s, p, radius) {
  const b = s.ball,
    x = b.x - p.x,
    y = b.y - p.y,
    d = Math.hypot(x, y);
  if (d >= radius + r) return;
  const nx = d ? x / d : 0,
    ny = d ? y / d : p.y > 350 ? -1 : 1;
  b.x = p.x + nx * (radius + r);
  b.y = p.y + ny * (radius + r);
  const normal = (b.vx - p.vx) * nx + (b.vy - p.vy) * ny;
  if (normal >= 0) return;
  b.vx -= 1.9 * normal * nx;
  b.vy -= 1.9 * normal * ny;
  const cap = Math.max(1, Math.hypot(b.vx, b.vy) / 1060);
  b.vx /= cap;
  b.vy /= cap;
  if (radius === R) {
    p.flash = 0.1;
    s.rally++;
    effect(s, "kick");
  } else effect(s, "turn");
}
function bank(v) {
  return Math.abs(v) * 0.977;
}
function hockey(s, dt) {
  const b = s.ball;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  for (const p of s.pads) hit(s, p, R);
  // Rounded goal posts keep the full puck outside the rails until it clears the mouth.
  for (const y of [far, near])
    for (const x of [159, 321]) hit(s, { x, y, vx: 0, vy: 0 }, 5);
  if (b.x < far + r) {
    b.x = far + r;
    b.vx = bank(b.vx);
    effect(s, "turn");
  }
  if (b.x > right - r) {
    b.x = right - r;
    b.vx = -bank(b.vx);
    effect(s, "turn");
  }
  if (b.x < 159 || b.x > 321) {
    if (b.y < far + r) {
      b.y = far + r;
      b.vy = bank(b.vy);
      effect(s, "turn");
    }
    if (b.y > near - r) {
      b.y = near - r;
      b.vy = -bank(b.vy);
      effect(s, "turn");
    }
  } else if (b.y < far || b.y > near) return point(s, b.y < far ? 0 : 1);
  b.vx *= Math.exp(-dt * 0.083);
  b.vy *= Math.exp(-dt * 0.083);
  s.idle = Math.abs(b.vy) < 35 ? s.idle + dt : 0;
  if (s.idle > 2.2 || s.clock > 45) {
    s.phase = "break";
    s.clock = 1.3;
    s.winner = null;
    s.server = 1 - s.server;
  }
}
function strike(s, p, service = false) {
  const a = s.pads[p],
    x = service ? a.x : s.ball.x;
  const power = !service && a.boost > 0;
  const spin = clamp(a.vx * 0.13, -95, 95);
  const end = service
    ? clamp(480 - x + spin, 85, 395)
    : clamp(240 + 3.2 * (x - a.x) + spin, 28, 452);
  const duration = service
    ? 1.32
    : power
      ? 0.61
      : Math.max(0.76, 1.12 - 0.027 * s.rally);
  s.ball = {
    x,
    y: p ? far : near,
    z: service ? 58 : 48,
    from: x,
    end,
    p,
    spin,
    duration,
    service,
    power,
    t: 0,
    error: (Math.random() - 0.5) * 2,
  };
  a.flash = 0.15;
  a.boost = 0;
  if (!service) s.rally++;
  effect(s, power ? "kick" : "flip");
}
// Return flights and two-bounce serves use separate parabolic segments.
export function flight(b, t) {
  const bounce = b.service ? 0.8 : 0.748;
  const u = b.service ? (t - 0.22) / 0.58 : t / bounce;
  const z =
    t > bounce
      ? 770 * (t - bounce) * (1.27 - t)
      : u < 0
        ? 58 * (1 - t / 0.22) + 140 * t * (0.22 - t)
        : (!b.service ? 48 * (1 - u) : 0) + (b.power ? 162 : 286) * u * (1 - u);
  return {
    x: b.from + (b.end - b.from) * t + b.spin * t * (1 - t),
    y: b.p ? far + 640 * t : near - 640 * t,
    z,
  };
}
function tennis(s, dt) {
  const b = s.ball,
    prev = b.t;
  b.t = Math.min(1, b.t + dt / b.duration);
  Object.assign(b, flight(b, b.t));
  const bounce = b.service ? 0.8 : 0.748;
  if (
    (prev < bounce && b.t >= bounce) ||
    (b.service && prev < 0.22 && b.t >= 0.22)
  ) {
    if (b.x < far || b.x > right) return point(s, 1 - b.p);
    effect(s, "move");
  }
  if (b.t === 1) {
    const q = 1 - b.p;
    if (Math.abs(s.pads[q].x - b.x) > 64) return point(s, b.p);
    strike(s, q);
  }
}
function ai(s, d) {
  const b = s.ball,
    a = s.pads[1];
  if (s.phase !== "play") {
    a.tx = center;
    a.ty = 120;
    return;
  }
  if (s.ice) {
    const chase = b.y < 335 && (b.vy < 50 || b.y < 120);
    let x = 240 + (b.x - 240) * 0.48;
    if (b.vy < -40) {
      const cross = b.x + b.vx * Math.max(0, (100 - b.y) / b.vy);
      const fold = (((cross - 45) % 780) + 780) % 780;
      x = 45 + Math.min(fold, 780 - fold);
    }
    a.tx = clamp(
      chase ? b.x + b.vx * 0.05 + (b.x - center) * 0.075 : x,
      62,
      418,
    );
    a.ty = chase ? clamp(b.y - 18, 62, 318) : 105;
    if (b.y < a.y - 20 && Math.abs(b.x - a.x) < 64)
      a.tx = clamp(b.x + (a.x > 240 ? -70 : 70), 62, 418);
  } else {
    const attack = !b.p && b.t > [0.31, 0.22, 0.13][d];
    a.tx = attack
      ? clamp(
          b.end + b.error * ([109, 82, 68][d] + (b.power ? 16 : 0)),
          40,
          440,
        )
      : center;
    if (attack && Math.random() < [0.01, 0.055, 0.125][d]) a.boost = 0.28;
  }
}
export function step(s, dt, difficulty = null) {
  if (difficulty != null && (s.cpu -= dt) <= 0) {
    ai(s, difficulty);
    s.cpu = [0.16, 0.1, 0.072][difficulty];
  }
  move(s.pads[0], dt, 1460);
  move(
    s.pads[1],
    dt,
    difficulty == null
      ? 1460
      : (s.ice ? [295, 425, 580] : [350, 490, 650])[difficulty],
  );
  if (s.phase === "break") {
    if ((s.clock -= dt) <= 0) serve(s);
  } else if (s.phase === "play") {
    s.clock += dt;
    if (s.ice) hockey(s, dt);
    else tennis(s, dt);
  }
}
