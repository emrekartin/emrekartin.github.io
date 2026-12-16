(() => {
  const $ = (id) => document.getElementById(id),
    canvas = document.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  const mode = $("mode"),
    level = $("level"),
    start = $("start"),
    keys = new Set();
  const clamp = (x) => Math.min(1, Math.max(0, x));
  let guest = false,
    connected = false,
    phase,
    score,
    server,
    ball,
    delay,
    rally,
    previous = 0,
    lastSend = 0;
  const pads = [0, 1].map(() => ({ x: 0.5, target: 0.5, speed: 0, smash: 0 }));
  function ui() {
    $("other").textContent = mode.value === "ai" ? "Bilgisayar" : "Rakip";
    $("score").textContent = score.join(" – ");
    $("overlay").hidden = phase === "play";
    start.hidden = guest || !["ready", "over"].includes(phase);
    start.textContent = phase === "over" ? "Tekrar oyna" : "Başla";
    $("message").textContent =
      phase === "ready"
        ? guest
          ? "Oda sahibi başlatacak."
          : "11 sayı · İki fark"
        : phase === "waiting"
          ? "Oda kur veya bir odaya katıl."
          : phase === "over"
            ? score[0] > score[1]
              ? "Kazandın!"
              : "Rakip kazandı."
            : phase === "serve"
              ? server
                ? "Rakip servis atıyor"
                : "Servis sende"
              : "";
  }
  function reset() {
    phase = mode.value === "online" && !connected ? "waiting" : "ready";
    score = [0, 0];
    server = 0;
    ball = null;
    for (const pad of pads)
      Object.assign(pad, { x: 0.5, target: 0.5, speed: 0, smash: 0 });
    ui();
  }
  const online = window.ekOnline({
    game: "masa-tenisi",
    box: $("lobby"),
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
        if (Number.isFinite(m.x)) pads[1].target = clamp(m.x);
        if (m.smash === true) pads[1].smash = 0.27;
        return;
      }
      if (
        !["ready", "play", "over", "serve"].includes(m.phase) ||
        !Array.isArray(m.data) ||
        m.data.length !== 7 ||
        !m.data.every((v) => Number.isFinite(v) && Math.abs(v) < 1000)
      )
        return;
      const [x, a, b, s, u, v, h] = m.data;
      pads[1].x = x;
      score = [b, a];
      server = 1 - s;
      ball = m.phase === "play" ? { x: u, y: 1 - v, h } : null;
      if (phase !== m.phase) {
        phase = m.phase;
        ui();
      }
    },
  });
  mode.addEventListener("change", () => {
    level.hidden = mode.value === "online";
    if (level.hidden) online.host();
    else online.leave();
    reset();
  });
  if (online.pending()) {
    mode.value = "online";
    level.hidden = true;
  }
  function prepare() {
    const total = score[0] + score[1];
    server = total >= 20 ? total % 2 : Math.floor(total / 2) % 2;
    phase = "serve";
    delay = 1.15;
    rally = 0;
    ball = null;
    ui();
  }
  start.onclick = () => {
    if (guest) return;
    reset();
    prepare();
    canvas.focus({ preventScroll: true });
  };
  function point(p) {
    score[p]++;
    if (score[p] >= 11 && score[p] - score[1 - p] >= 2) {
      phase = "over";
      ball = null;
      ui();
    } else prepare();
  }
  // A flight uses normalized distance along the table and a parabolic arc between bounces.
  function strike(p, serve = false) {
    const bat = pads[p],
      x = serve ? bat.x : ball.x,
      smash = !serve && bat.smash > 0;
    const spin = serve ? 0 : Math.max(-0.28, Math.min(0.28, bat.speed * 0.11));
    const aim = serve
      ? 0.2 + 0.6 * Math.random()
      : clamp(
          0.5 + (x - bat.x) * 2.7 + spin * 0.7 + (Math.random() - 0.5) * 0.33,
        );
    const duration = serve
      ? 1.38
      : smash
        ? 0.64
        : Math.max(0.78, 1.18 - rally * 0.035);
    ball = {
      p,
      x,
      y: 1 - p,
      h: 25,
      origin: x,
      error:
        (Math.random() - 0.5) *
        ([0.48, 0.38, 0.335][level.selectedIndex] + (smash ? 0.1 : 0)),
      aim,
      spin,
      duration,
      t: 0,
      serve,
      smash,
    };
    bat.smash = 0;
    rally++;
    phase = "play";
    ui();
  }
  function step(dt) {
    const me = pads[0];
    if (keys.size)
      me.target = clamp(
        me.target +
          dt * 1.45 * (keys.has("ArrowRight") - keys.has("ArrowLeft")),
      );
    const cpu = pads[1],
      d = level.selectedIndex;
    if (!connected) {
      cpu.target =
        ball && ball.p === 0
          ? clamp(
              ball.x + (ball.aim - ball.x) * [0.05, 0.33, 0.64][d] + ball.error,
            )
          : 0.5;
      if (ball && ball.p === 0 && ball.t < 0.2) cpu.target = 0.5;
    }
    for (const [i, pad] of pads.entries()) {
      if (guest && i === 1) continue;
      const limit = i && !connected ? [0.46, 0.78, 1.15][d] : 2.8;
      pad.speed = Math.min(limit, Math.max(-limit, (pad.target - pad.x) / dt));
      pad.x += dt * pad.speed;
      pad.smash = Math.max(0, pad.smash - dt);
    }
    if (guest) return;
    if (phase === "serve" && (delay -= dt) <= 0) strike(server, true);
    if (phase !== "play") return;
    const b = ball,
      t = (b.t = Math.min(1, b.t + dt / b.duration));
    b.y = b.p ? t : 1 - t;
    b.x = b.origin + (b.aim - b.origin) * t + b.spin * t * (1 - t);
    const bounce = b.serve ? 0.79 : 0.74;
    if (b.serve && t < 0.23) b.h = 26 * (1 - t / 0.23) + 55 * t * (0.23 - t);
    else if (t < bounce) {
      const u = (t - (b.serve ? 0.23 : 0)) / (bounce - (b.serve ? 0.23 : 0));
      b.h = (b.serve ? 0 : 30) * (1 - u) + (b.smash ? 135 : 213) * u * (1 - u);
    } else b.h = 480 * (t - bounce) * (1.24 - t);
    if (b.x < 0 || b.x > 1) return point(t < bounce ? 1 - b.p : b.p);
    if (t >= 1) {
      const receiver = 1 - b.p;
      if (Math.abs(pads[receiver].x - b.x) > 0.157) return point(b.p);
      if (!connected && receiver === 1 && Math.random() < 0.12 * d)
        cpu.smash = 0.2;
      strike(receiver);
    }
  }
  function aim(e) {
    const rect = canvas.getBoundingClientRect();
    pads[0].target = clamp(((e.clientX - rect.left) / rect.width - 0.05) / 0.9);
  }
  function smash() {
    pads[0].smash = 0.27;
    if (guest) online.send({ smash: true });
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    canvas.focus({ preventScroll: true });
    aim(e);
    smash();
  };
  canvas.onpointermove = (e) => {
    if (e.pointerType === "mouse" || canvas.hasPointerCapture(e.pointerId))
      aim(e);
  };
  canvas.onkeydown = (e) => {
    if (["ArrowRight", "ArrowLeft", "Space"].includes(e.code)) {
      e.preventDefault();
      if (e.code === "Space") {
        if (!e.repeat) smash();
      } else keys.add(e.code);
    }
  };
  canvas.onkeyup = (e) => keys.delete(e.code);
  canvas.onblur = () => keys.clear();
  function project(x, y, h = 0) {
    return [
      200 + (x - 0.5) * (218 + 142 * y),
      96 + 449 * y - h * (0.69 + 0.31 * y),
    ];
  }
  function line(a, b, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(...a);
    ctx.lineTo(...b);
    ctx.stroke();
  }
  function oval(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  function draw() {
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.fillStyle = "#102940";
    ctx.fillRect(0, 0, 400, 620);
    const table = ctx.createLinearGradient(0, 96, 0, 545);
    table.addColorStop(0, "#126573");
    table.addColorStop(1, "#108995");
    ctx.fillStyle = table;
    ctx.beginPath();
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ])
      ctx.lineTo(...project(x, y));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#e6fffc";
    ctx.lineWidth = 4;
    ctx.stroke();
    line(project(0.5, 0), project(0.5, 1), "#c1f4ec", 2);
    ctx.fillStyle = "#0a2139ce";
    ctx.fillRect(42, 296, 316, 25);
    for (let x = 45; x < 358; x += 6) line([x, 296], [x, 321], "#82a8b8", 0.7);
    for (let y = 300; y < 321; y += 5) line([42, y], [358, y], "#82a8b8", 0.7);
    line([42, 296], [358, 296], "white", 3);
    for (const i of [1, 0]) {
      const [x, y] = project(pads[i].x, 1 - i, 18),
        w = i ? 31 : 48;
      line([x, y], [x + 15, y + (i ? -45 : 60)], "#efbc80", 13);
      oval(x, y, w + 3, w * 0.74 + 3, pads[i].smash ? "#ffda63" : "#fde4bc");
      oval(x, y, w, w * 0.74, i ? "#e54d43" : "#1061df");
    }
    if (ball) {
      const [x, y] = project(ball.x, ball.y),
        size = 7 + 4 * ball.y;
      oval(x, y, size, 4, "#03273480");
      const top = project(ball.x, ball.y, ball.h)[1];
      oval(x, top, size + 1, size + 1, "#ed9d32");
      oval(x, top - 1, size, size, "#ffdb5e");
      oval(x - 2, top - 4, 3, 3, "white");
    }
  }
  function tick(now) {
    let dt = Math.min(0.06, (now - previous) / 1000);
    previous = now;
    while (dt > 0) {
      const t = Math.min(dt, 1 / 120);
      step(t);
      dt -= t;
    }
    if (connected && now - lastSend > 30) {
      lastSend = now;
      online.send(
        guest
          ? { x: pads[0].target }
          : {
              phase,
              data: [
                pads[0].x,
                ...score,
                server,
                ball?.x ?? 0,
                ball?.y ?? 0,
                ball?.h ?? 0,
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
