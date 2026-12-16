(() => {
  const $ = (id) => document.getElementById(id),
    canvas = document.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const mode = $("mode"),
    level = $("level"),
    start = $("start");
  const clamp = (v, a, b) => Math.max(a, Math.min(v, b)),
    R = 29,
    r = 15,
    H = 620,
    W = 400;
  const keys = new Set(),
    target = { x: 200, y: 530 },
    remote = { x: 200, y: 90 };
  let pads,
    puck,
    points,
    phase,
    delay,
    idle,
    guest = false,
    connected = false,
    frameTime = 0,
    packetTime = 0,
    acc = 0;
  function center() {
    pads = [
      { x: 200, y: 530 },
      { x: 200, y: 90 },
    ];
    puck = { x: 200, y: 310, vx: 0, vy: 0 };
    idle = 0;
  }
  function reset() {
    center();
    points = [0, 0];
    target.x = 200;
    target.y = 530;
    phase = mode.value === "online" && !connected ? "waiting" : "ready";
    ui();
  }
  function ui() {
    $("score").textContent = points.join(" – ");
    $("other").textContent = mode.value === "online" ? "Rakip" : "Bilgisayar";
    $("overlay").hidden = phase === "play";
    start.hidden = guest || !["ready", "over"].includes(phase);
    start.textContent = phase === "over" ? "Tekrar oyna" : "Başla";
    $("message").textContent =
      phase === "waiting"
        ? "Oda kur veya bir odaya katıl."
        : phase === "ready"
          ? guest
            ? "Oda sahibinin başlatması bekleniyor."
            : "İlk 7 gol kazanır."
          : phase === "over"
            ? points[0] > points[1]
              ? "Kazandın!"
              : "Rakip kazandı."
            : phase === "goal"
              ? points[0] + " – " + points[1] + " · Gol!"
              : "";
  }
  const online = window.ekOnline({
    box: $("lobby"),
    game: "hokey",
    onStart(role) {
      connected = true;
      guest = role === "guest";
      reset();
    },
    onEnd() {
      connected = guest = false;
      reset();
    },
    onMessage(m) {
      if (!connected) return;
      if (!guest) {
        if (Number.isFinite(m.x) && Number.isFinite(m.y)) {
          remote.x = clamp(m.x, R, W - R);
          remote.y = clamp(H - m.y, R, H / 2 - R);
        }
        return;
      }
      const a = m.state;
      if (
        !Array.isArray(a) ||
        a.length !== 8 ||
        !a.every((n) => Number.isFinite(n) && Math.abs(n) < 2000) ||
        !["ready", "play", "goal", "over"].includes(m.phase)
      )
        return;
      const [x, y, u, v, dx, dy, home, away] = a;
      received = performance.now();
      pads[1] = { x, y: H - y };
      Object.assign(puck, { x: u, y: H - v, vx: dx, vy: -dy });
      if (phase !== m.phase || points[0] !== away || points[1] !== home) {
        phase = m.phase;
        points = [away, home];
        ui();
      }
    },
  });
  function change() {
    level.hidden = mode.value === "online";
    if (level.hidden) online.host();
    else online.leave();
    reset();
  }
  mode.addEventListener("change", change);
  if (online.pending()) {
    mode.value = "online";
    level.hidden = true;
  }
  function serve(sign) {
    puck.vx = 240 * (Math.random() - 0.5);
    puck.vy = 260 * sign;
    idle = 0;
    phase = "play";
    ui();
  }
  start.onclick = () => {
    if (guest || phase === "waiting") return;
    reset();
    serve(Math.random() < 0.5 ? 1 : -1);
    canvas.focus({ preventScroll: true });
  };
  function aim(e) {
    const b = canvas.getBoundingClientRect();
    target.x = clamp(((e.clientX - b.left) * W) / b.width, R, W - R);
    target.y = clamp(((e.clientY - b.top) * H) / b.height, H / 2 + R, H - R);
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    aim(e);
  };
  canvas.onpointermove = (e) => {
    if (e.pointerType === "mouse" || canvas.hasPointerCapture(e.pointerId))
      aim(e);
  };
  canvas.onkeydown = (e) => {
    if (e.key.startsWith("Arrow")) {
      keys.add(e.key);
      e.preventDefault();
    }
  };
  canvas.onkeyup = (e) => keys.delete(e.key);
  canvas.onblur = () => keys.clear();
  function move(p, t, speed, dt) {
    const x = t.x - p.x,
      y = t.y - p.y,
      k = Math.min(1, (speed * dt) / (Math.hypot(x, y) || 1));
    p.vx = (x * k) / dt;
    p.vy = (y * k) / dt;
    p.x += x * k;
    p.y += y * k;
  }
  function hit(p) {
    const x = puck.x - p.x,
      y = puck.y - p.y,
      d = Math.hypot(x, y);
    if (d >= R + r || !d) return;
    const nx = x / d,
      ny = y / d;
    puck.x = p.x + nx * (R + r);
    puck.y = p.y + ny * (R + r);
    const normal = (puck.vx - p.vx) * nx + (puck.vy - p.vy) * ny;
    if (normal >= 0) return;
    puck.vx -= 1.85 * normal * nx;
    puck.vy -= 1.85 * normal * ny;
    const limit = Math.max(1, Math.hypot(puck.vx, puck.vy) / 1020);
    puck.vx /= limit;
    puck.vy /= limit;
  }
  function step(dt) {
    if (keys.size) {
      target.x = clamp(
        target.x + dt * 540 * (keys.has("ArrowRight") - keys.has("ArrowLeft")),
        R,
        W - R,
      );
      target.y = clamp(
        target.y + dt * 540 * (keys.has("ArrowDown") - keys.has("ArrowUp")),
        H / 2 + R,
        H - R,
      );
    }
    move(pads[0], target, 1200, dt);
    if (guest) {
      if (phase === "play" && performance.now() - received < 60) {
        puck.x = clamp(puck.x + puck.vx * dt, r, W - r);
        puck.y = clamp(puck.y + puck.vy * dt, 0, H);
      }
      return;
    }
    if (connected) move(pads[1], remote, 1200, dt);
    else {
      const difficulty = level.selectedIndex,
        attack = puck.y < 306 && puck.vy < 140;
      const x = attack
        ? puck.x + (puck.x - 200) * 0.08
        : 200 + (puck.x - 200) * 0.45;
      move(
        pads[1],
        { x: clamp(x, R, W - R), y: attack ? clamp(puck.y - 20, R, 281) : 78 },
        [205, 340, 490][difficulty],
        dt,
      );
    }
    if (phase === "goal") {
      delay -= dt;
      if (delay <= 0) serve((points[0] + points[1]) & 1 ? 1 : -1);
      return;
    }
    if (phase !== "play") return;
    puck.x += puck.vx * dt;
    puck.y += puck.vy * dt;
    pads.forEach(hit);
    if (puck.x < r || puck.x > W - r) {
      puck.x = clamp(puck.x, r, W - r);
      puck.vx = (puck.x === r ? 1 : -1) * Math.abs(puck.vx);
    }
    if (puck.x < 130 + r || puck.x > 270 - r) {
      if (puck.y < r || puck.y > H - r) {
        puck.y = clamp(puck.y, r, H - r);
        puck.vy = (puck.y === r ? 1 : -1) * Math.abs(puck.vy);
      }
    } else if (puck.y <= 0 || puck.y >= H) {
      const scorer = puck.y <= 0 ? 0 : 1;
      phase = ++points[scorer] === 7 ? "over" : "goal";
      delay = 1.1;
      center();
      ui();
      return;
    }
    puck.vx *= 0.9996;
    puck.vy *= 0.9996;
    idle = Math.abs(puck.vy) < 30 ? idle + dt : 0;
    if (idle > 2) {
      puck.vy = puck.y < 310 ? 170 : -170;
      idle = 0;
    }
  }
  function circle(x, y, radius, color, line = 0) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (line) {
      ctx.strokeStyle = color;
      ctx.lineWidth = line;
      ctx.stroke();
    } else {
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
  function draw() {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.fillStyle = "#e7f6fa";
    ctx.fillRect(0, 0, W, H);
    for (let x = 10; x < W; x += 16)
      for (let y = 8; y < H; y += 16)
        ((ctx.fillStyle = "#c2dce4"), ctx.fillRect(x, y, 2, 2));
    ctx.fillStyle = "#aacdd9";
    ctx.fillRect(0, 308, W, 4);
    circle(200, 310, 64, "#aacdd9", 4);
    circle(200, 310, 7, "#aacdd9");
    for (const [i, color] of ["#1471d8", "#dc403e"].entries()) {
      const y = i ? 0 : H;
      circle(200, y, 102, color + "55", 4);
      ctx.fillStyle = color;
      ctx.fillRect(130, y - 6, 140, 12);
      const p = pads[i];
      circle(p.x, p.y + 5, R, "#15243a60");
      circle(p.x, p.y, R, color);
      circle(p.x, p.y, R - 5, "#ffffff77", 2);
      circle(p.x, p.y + 3, 16, "#0003");
      circle(p.x, p.y - 2, 16, color);
      circle(p.x, p.y - 2, 15, "#ffffff88", 2);
    }
    circle(puck.x, puck.y + 3, r, "#13213955");
    circle(puck.x, puck.y, r, "#101e32");
    circle(puck.x, puck.y, r - 4, "#42536b", 2);
  }
  let received = 0;
  function tick(now) {
    acc += Math.min(0.05, (now - frameTime) / 1000);
    frameTime = now;
    while (acc >= 1 / 120) {
      step(1 / 120);
      acc -= 1 / 120;
    }
    if (connected && now - packetTime >= 30) {
      packetTime = now;
      online.send(
        guest
          ? { x: target.x, y: target.y }
          : {
              phase,
              state: [
                pads[0].x,
                pads[0].y,
                puck.x,
                puck.y,
                puck.vx,
                puck.vy,
                ...points,
              ],
            },
      );
    }
    draw();
    requestAnimationFrame(tick);
  }
  reset();
  requestAnimationFrame(tick);
})();
