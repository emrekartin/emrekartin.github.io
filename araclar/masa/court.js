import { flight } from "./fizik.js?v=3";
const blue = "#36c8ff",
  red = "#ff6172";
function disk(c, x, y, r, fill, h = r) {
  c.beginPath();
  c.ellipse(x, y, r, h, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}
function ring(c, x, y, r, color, width = 2) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.stroke();
}
function line(c, a, b, color, width = 2) {
  c.beginPath();
  c.moveTo(...a);
  c.lineTo(...b);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}
function shine(c, x, y, r, colors) {
  const g = c.createRadialGradient(
    x - r * 0.28,
    y - r * 0.36,
    r * 0.03,
    x,
    y,
    r,
  );
  colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
  return g;
}
function box(c, x, y, w, h, rad, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, rad);
  c.fill();
}
function rink(c) {
  box(c, 0, 0, 480, 700, 16, "#0b1829");
  box(c, 10, 10, 460, 680, 32, "#354b61");
  box(c, 13, 14, 454, 673, 30, "#142536");
  const ice = c.createLinearGradient(0, 30, 385, 670);
  ["#d6eaf5", "#f5fffe", "#d4e8f3", "#ebf7fb"].forEach((x, i) =>
    ice.addColorStop(i / 3, x),
  );
  box(c, 30, 30, 420, 640, 17, ice);
  c.save();
  c.clip();
  for (let y = 36; y < 670; y += 12)
    for (let x = 36; x < 450; x += 12) disk(c, x, y, 1.2, "#32678933");
  line(c, [30, 350], [450, 350], "#dd6a7799", 4);
  ring(c, 240, 350, 71, "#4284aa96", 4);
  disk(c, 240, 350, 10, "#4184a9aa");
  for (const y of [30, 670]) {
    const side = y === 30 ? 1 : -1;
    disk(c, 240, y, 104, "#84bccb55");
    ring(c, 240, y, 104, "#ba546587", 4);
    for (const x of [114, 366]) {
      ring(c, x, y + side * 155, 36, "#4f879e6e");
      disk(c, x, y + side * 155, 5, "#4f879e9e");
    }
    line(c, [30, y + side * 224], [450, y + side * 224], "#287fc456", 4);
  }
  c.restore();
  for (const y of [30, 670]) {
    const color = y === 30 ? red : blue;
    box(c, 159, y - 11, 162, 22, 7, "#07192c");
    c.shadowBlur = 16;
    c.shadowColor = color;
    line(
      c,
      [161, y + (y === 30 ? -9 : 9)],
      [319, y + (y === 30 ? -9 : 9)],
      color,
      4,
    );
    for (const x of [159, 321]) disk(c, x, y, 6, color);
    for (const x of [21, 459])
      line(c, [x, y === 30 ? 55 : 380], [x, y === 30 ? 320 : 645], color, 3);
    c.shadowBlur = 0;
  }
}
function mallet(c, p, i) {
  const { x, y } = p,
    color = i ? red : blue;
  disk(c, x + 1, y + 6, 34, "#0b2a415c");
  disk(c, x, y + 4, 32, i ? "#881532" : "#074980");
  disk(
    c,
    x,
    y,
    32,
    shine(
      c,
      x,
      y,
      32,
      i ? ["#ffac94", red, "#d32343"] : ["#afffff", blue, "#067dd1"],
    ),
  );
  ring(c, x, y, 27, "#fff9", 2);
  disk(c, x + 1, y, 18, "#0a1c4566");
  disk(
    c,
    x,
    y - 6,
    17,
    shine(
      c,
      x,
      y - 6,
      17,
      i ? ["#ffb5ac", red, "#d93142"] : ["#d5ffff", blue, "#0d68cc"],
    ),
  );
  ring(c, x, y - 6, 16, "#fff6");
  if (p.flash) ring(c, x, y, 38 + (1 - p.flash) * 4, color, 3);
}
function project(x, y, z = 0) {
  const d = (y - 30) / 640,
    k = 0.52 + 0.48 * d;
  return [240 + (x - 240) * k, 108 + 484 * d - z * k];
}
function surface(c) {
  const g = c.createLinearGradient(0, 0, 0, 700);
  g.addColorStop(0, "#16253c");
  g.addColorStop(1, "#0b1420");
  c.fillStyle = g;
  c.fillRect(0, 0, 480, 700);
  for (let i = 0; i < 14; i++)
    line(c, [220, 0], [i * 90 - 340, 700], "#ffffff09", 2);
  for (let i = 0; i < 20; i++)
    line(c, [0, 90 + 30 * i], [480, 90 + 30 * i], "#ffffff09", 1);
  box(c, 41, 595, 24, 54, 3, "#263a4b");
  box(c, 414, 595, 24, 54, 3, "#263a4b");
  box(c, 26, 590, 428, 17, 3, "#142f4d");
  const paint = c.createLinearGradient(0, 108, 0, 592);
  paint.addColorStop(0, "#155095");
  paint.addColorStop(0.52, "#0076a0");
  paint.addColorStop(1, "#0889a0");
  c.beginPath();
  for (const [x, y] of [
    [30, 30],
    [450, 30],
    [450, 670],
    [30, 670],
  ])
    c.lineTo(...project(x, y));
  c.closePath();
  c.fillStyle = paint;
  c.fill();
  c.strokeStyle = "#c9f4ff";
  c.lineWidth = 5;
  c.stroke();
  line(c, project(240, 30), project(240, 670), "#acdfef", 2);
  box(c, 63, 315, 354, 36, 1, "#091933d9");
  for (let x = 63; x < 418; x += 5) line(c, [x, 315], [x, 350], "#57abc697", 1);
  for (let y = 319; y <= 350; y += 5)
    line(c, [63, y], [417, y], "#57abc697", 1);
  line(c, [61, 315], [419, 315], "#fff", 4);
  for (const x of [61, 419]) box(c, x - 4, 309, 8, 48, 3, "#a8cbe4");
}
function racket(c, p, i) {
  const [x, y] = project(p.x, i ? 30 : 670, 34),
    scale = i ? 0.68 : 1;
  disk(c, x, y + 32 * scale, 51 * scale, "#03192c66", 10 * scale);
  c.save();
  c.translate(x, y + (i ? 1 : -1) * p.flash * 160);
  c.scale(scale, scale);
  c.rotate((i ? Math.PI : 0) + (p.x - 240) * 0.0013);
  box(c, -12, 14, 24, 91, 7, "#d5a267");
  box(c, -7, 24, 14, 78, 4, "#935332");
  disk(c, 0, 5, 57, "#59321d", 50);
  disk(c, 0, 0, 57, "#ffd19a", 50);
  disk(
    c,
    0,
    0,
    53,
    shine(
      c,
      0,
      0,
      58,
      i ? ["#f56963", "#e03143", "#971c31"] : ["#59cdef", "#087ac4", "#043e80"],
    ),
    46,
  );
  for (let y = -39; y <= 39; y += 5)
    for (let x = -45; x <= 45; x += 5)
      if (x * x + y * y * 1.25 < 2180) disk(c, x, y, 0.85, "#fff3");
  if (p.boost) ring(c, 0, 0, 60, "#ffdc78", 4);
  c.restore();
}
// Effects are rendered in court coordinates, separately from the physical simulation.
function impact(c, event, now, ice) {
  const { x, y, kind, start, side } = event;
  const goal = kind === "goal",
    power = kind === "kick",
    bounce = kind === "move";
  const t = (now - start) / (goal ? 535 : power ? 325 : 280);
  if (t >= 1) return false;
  const color = goal
    ? side
      ? "#64e3ff"
      : "#ff8171"
    : power
      ? "#ffb34a"
      : bounce
        ? "#ffe883"
        : "#f4ffff";
  c.save();
  c.translate(x, y);
  c.globalAlpha = (1 - t) ** 1.35;
  if (goal && ice) {
    c.fillStyle = color;
    c.shadowColor = color;
    c.shadowBlur = 28;
    c.fillRect(150 - x, y > 350 ? 670 - y : 12 - y, 180, 18);
  }
  if (bounce) c.scale(1, 0.48);
  const r = 8 + (goal ? 68 : power ? 49 : 30) * (1 - (1 - t) ** 2);
  ring(c, 0, 0, r, color, goal ? 6 : 3);
  if (power || goal) {
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      const d = r * (i % 2 ? 1.14 : 1.37);
      line(c, [d, 0], [d + 10 * (1 - t), 0], color, 3);
    }
  }
  c.restore();
  return true;
}

export function painter(canvas, ice) {
  const c = canvas.getContext("2d");
  const background = document.createElement("canvas");
  canvas.width = background.width = 960;
  canvas.height = background.height = 1400;
  const bg = background.getContext("2d");
  bg.scale(2, 2);
  if (ice) rink(bg);
  else surface(bg);
  c.scale(2, 2);
  let trail = [],
    flashes = [],
    previous = 0,
    finishTime = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  return function paint(s, id) {
    c.drawImage(background, 0, 0, 480, 700);
    const b = s.ball,
      y = id ? 700 - b.y : b.y;
    const far = s.pads[1 - id],
      near = s.pads[id];
    const now = performance.now();
    if (s.phase === "ready" || reduced.matches) {
      flashes = [];
      trail = [];
      finishTime = 0;
    } else if (s.events !== previous && s.contact) {
      const pt = s.contact,
        py = id ? 700 - pt.y : pt.y;
      const [x, top] = ice ? [pt.x, py] : project(pt.x, py, pt.z);
      flashes.push({
        x,
        y: top,
        kind: s.sfx,
        start: now,
        side: s.winner === id,
      });
      if (s.sfx === "goal") finishTime = now;
    }
    previous = s.events;
    flashes = flashes.filter((f) => impact(c, f, now, ice));
    if (s.phase !== "play") trail = [];
    if (s.phase === "break" || s.phase === "over") {
      const t = (now - finishTime) / 350;
      if (finishTime && t < 1 && s.winner != null) {
        c.save();
        c.globalAlpha = 1 - t * t;
        if (ice) {
          disk(c, b.x, y + (y > 350 ? 1 : -1) * t * 36, 15, "#112439");
        } else {
          const end = project(b.x, y, b.z),
            dir = b.p === id ? -1 : 1;
          disk(
            c,
            end[0] + t * (b.end - b.from) * 0.19,
            end[1] + dir * t * 82 + 35 * t * t,
            8 + y * 0.006,
            "#ffcc69",
          );
        }
        c.restore();
      }
    }
    if (ice) {
      for (const [i, p] of [near, far].entries())
        mallet(c, { ...p, y: id ? 700 - p.y : p.y }, i);
      if (s.phase === "over" || s.phase === "break") return;
      for (const [i, [x, y]] of trail.entries())
        disk(c, x, y, i * 1.7, "#13516a19");
      if (!reduced.matches) trail.push([b.x, y]);
      if (trail.length > 8) trail.shift();
      disk(c, b.x, y + 3, 16, "#1f304655");
      disk(
        c,
        b.x,
        y,
        15,
        shine(c, b.x, y, 15, ["#49546a", "#182335", "#080e18"]),
      );
      ring(c, b.x, y, 10, "#748798");
    } else {
      racket(c, far, 1);
      if (s.phase === "play") {
        const [x, base] = project(b.x, y),
          top = project(b.x, y, b.z)[1],
          size = 7 + (6 * y) / 700;
        if (b.p !== id && b.t < (b.service ? 0.8 : 0.748)) {
          const hit = flight(b, b.service ? 0.8 : 0.748),
            pos = project(hit.x, id ? 700 - hit.y : hit.y);
          disk(c, ...pos, 22, "#ffe48345", 10);
        }
        disk(c, x, base, size * 1.1, "#07203977", 5);
        for (const [i, [x, y]] of trail.entries())
          disk(c, x, y, i * 1.55, b.power ? "#ff823d77" : "#ffdc792e");
        if (!reduced.matches) trail.push([x, top]);
        if (trail.length > 6) trail.shift();
        disk(
          c,
          x,
          top,
          size,
          shine(c, x, top, size, ["#fff", "#ffec90", "#ff9c27"]),
        );
      } else if (s.phase === "ready")
        disk(c, ...project(240, 632, 69), 12, "#ffda65");
      racket(c, near, 0);
    }
  };
}
