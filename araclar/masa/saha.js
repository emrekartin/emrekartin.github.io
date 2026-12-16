import { match, move, step, STEP, clamp, serve, flight } from "./fizik.js?v=3";
import { painter } from "./court.js?v=3";
export function mount({
  $,
  game,
  table,
  mode,
  reset,
  sound,
  rules,
  confirmNew,
}) {
  const ice = game === "hokey",
    level = $("level"),
    keys = new Set();
  const tip = ice
    ? "Mavi tokmağı sürükle · İlk 7 gol"
    : "Raketi kaydır · Dokun veya boşlukla smaç vur";
  rules(
    ice
      ? "<strong>7 gole ulaş.</strong> Alttaki mavi tokmağı kendi yarı sahanda sürükle. Telefonda parmağının biraz üstünden takip eder. Fare, WASD veya yön tuşlarını da kullanabilirsin.|Diske hareket hâlinde vurursan hızlanır. Rakibi geçmek için yan bantlardan sektir. Disk sıkışırsa yeniden servis atılır."
      : "<strong>11 sayıya ulaş, iki farkla kazan.</strong> Alttaki mavi raketi parmak, fare veya yön tuşlarıyla kaydır. Topu karşıladığında vuruş otomatik yapılır. Sarı iz topun masaya sekeceği yeri gösterir.|<strong>Falso ve smaç</strong> Topu raket kenarıyla yönlendir. Raketi vuruş sırasında yana hareket ettirerek falso ver. Top gelmeden hemen önce sahaya dokun veya boşluğa bas. Sarı halka güç vuruşunun hazır olduğunu gösterir.|Servis iki sayıda bir, 10–10’dan sonra her sayıda değişir.",
  );
  table.innerHTML =
    '<div class="sport-score"><b>Sen</b><strong id="score"></strong><b id="other"></b></div><div class="arena"><canvas tabindex="0" aria-label="' +
    tip +
    '"></canvas><div id="overlay"><strong id="message" role="status"></strong><button class="primary" id="start">Başla</button></div></div><div class="match-info"><span id="rally"></span><button id="pause">Duraklat</button></div>';
  const canvas = table.querySelector("canvas"),
    paint = painter(canvas, ice),
    overlay = $("overlay"),
    start = $("start"),
    pause = $("pause");
  let s = match(ice),
    id = 0,
    live = false,
    paused = false,
    last = 0,
    acc = 0,
    lastSend = 0,
    elapsed = 0,
    display = "",
    soundId = 0,
    seq = 0,
    received = -1;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let scoreEvent = -1,
    landed = 0;
  function ui() {
    const scoring =
      (s.phase === "over" || s.phase === "break") && s.winner != null;
    if (scoring && !reduced.matches) {
      if (scoreEvent !== s.events) {
        scoreEvent = s.events;
        landed = performance.now() + 385;
      }
      if (performance.now() < landed) {
        pause.hidden = true;
        return;
      }
    }

    const sig = [
      s.phase,
      ...s.points,
      id,
      s.rally,
      paused,
      mode.value,
      live,
      s.winner,
    ].join(".");
    if (sig === display) return;
    display = sig;
    $("score").textContent = s.points[id] + " – " + s.points[1 - id];
    $("other").textContent = mode.value === "online" ? "Rakip" : "Bilgisayar";
    const playing = s.phase === "play",
      waiting = mode.value === "online" && !live,
      over = s.phase === "over";
    overlay.hidden = playing && !paused && !waiting;
    start.hidden = waiting || (!paused && (id !== 0 || s.phase === "break"));
    start.textContent = paused ? "Devam et" : over ? "Tekrar oyna" : "Başla";
    pause.hidden = live || !playing || paused || waiting;
    reset.hidden = mode.value === "online";
    $("message").textContent = waiting
      ? "Açık bir odaya katıl veya oda kur."
      : paused
        ? "Oyun duraklatıldı"
        : over
          ? s.winner === id
            ? "Kazandın!"
            : "Rakip kazandı."
          : s.phase === "break"
            ? s.winner == null
              ? "Yeni servis"
              : (s.winner === id ? "Sen" : "Rakip") +
                " · " +
                (ice ? "Gol!" : "Sayı!")
            : id
              ? "Oda sahibi başlatacak."
              : ice
                ? "İlk 7 gol kazanır"
                : "11 sayı · İki fark";
    if (!reduced.matches && overlay.animate) {
      if (scoring) {
        $("score").animate(
          [{ scale: 1 }, { color: "#ffdc8c", scale: 1.23 }, { scale: 1 }],
          { duration: 410 },
        );
        overlay.animate(
          [
            { opacity: 0, scale: 0.92 },
            { opacity: 1, scale: 1 },
          ],
          { duration: 235, easing: "ease-out" },
        );
      }
      if (s.phase === "break") {
        let countdown = $("serve-clock");
        if (!countdown) {
          countdown = document.createElement("i");
          countdown.id = "serve-clock";
          overlay.append(countdown);
        }
        countdown.hidden = false;
        countdown.animate([{ scale: "1 1" }, { scale: "0 1" }], {
          duration: Math.max(0, Number(s.clock) || 0) * 1000,
          fill: "forwards",
        });
      } else if ($("serve-clock")) $("serve-clock").hidden = true;
    }
    $("rally").textContent = playing
      ? "Ralli · " +
        s.rally +
        (ice
          ? ""
          : s.server === id
            ? "   /   Servis sende"
            : "   /   Servis rakipte")
      : over
        ? "En uzun ralli · " + s.streak
        : tip;
  }
  function fresh() {
    s = match(ice);
    scoreEvent = -1;
    paused = false;
    elapsed = seq = soundId = 0;
    received = -1;
    keys.clear();
    display = "";
    ui();
    paint(s, id);
  }
  const online = window.ekOnline({
    game: "v2-" + game,
    box: $("lobby"),
    onStart(role, n) {
      live = true;
      id = n;
      fresh();
    },
    onEnd() {
      live = false;
      id = 0;
      fresh();
    },
    onMessage(m) {
      if (!live) return;
      if (!id) {
        if (Number.isFinite(m.x) && Number.isFinite(m.y)) {
          s.pads[1].tx = clamp(m.x, ice ? 62 : 30, ice ? 418 : 450);
          s.pads[1].ty = ice ? clamp(700 - m.y, 62, 318) : 120;
        }
        if (!ice && m.power) s.pads[1].boost = 0.31;
        return;
      }
      const t = m.s;
      if (
        !Number.isInteger(m.seq) ||
        m.seq <= received ||
        !t ||
        !["play", "ready", "break", "over"].includes(t.phase) ||
        !Array.isArray(t.points) ||
        t.points.length !== 2 ||
        !Array.isArray(t.pads) ||
        t.pads.length !== 2 ||
        !t.ball
      )
        return;
      if (
        ![
          ...t.points,
          t.ball.x,
          t.ball.y,
          t.ball.z,
          t.pads[0]?.x,
          t.pads[0]?.y,
          t.pads[1]?.x,
          t.pads[1]?.y,
          t.rally,
          t.events,
          ...(t.contact ? [t.contact.x, t.contact.y, t.contact.z] : []),
        ].every((n) => Number.isFinite(n) && Math.abs(n) < 10000)
      )
        return;
      t.pads[1] = s.pads[1];
      s = t;
      elapsed = 0;
      received = m.seq;
    },
  });
  mode.addEventListener("change", () => {
    level.hidden = mode.value === "online";
    if (level.hidden) online.host();
    else online.leave();
    fresh();
  });
  if (online.pending()) {
    mode.value = "online";
    level.hidden = true;
  }
  start.onclick = () => {
    if (paused) paused = false;
    else if (!id) {
      if (s.phase === "over") {
        const old = seq;
        fresh();
        seq = old;
      }
      serve(s);
    }
    ui();
    canvas.focus({ preventScroll: true });
  };
  function halt() {
    if (!live && s.phase === "play") {
      paused = true;
      ui();
    }
  }
  pause.onclick = halt;
  reset.onclick = () => {
    if (s.phase === "play" || s.phase === "break") {
      const old = paused;
      paused = true;
      confirmNew(fresh);
      $("restart").addEventListener(
        "close",
        () => {
          if ($("restart").returnValue !== "yes") paused = old;
        },
        { once: true },
      );
    } else fresh();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) halt();
  });
  $("help").addEventListener("click", halt);
  function aim(e) {
    const rect = canvas.getBoundingClientRect(),
      p = s.pads[id];
    p.tx = clamp(
      ((e.clientX - rect.left) * 480) / rect.width,
      ice ? 62 : 30,
      ice ? 418 : 450,
    );
    const y =
      ((e.clientY - rect.top) * 700) / rect.height -
      (e.pointerType === "touch" ? 55 : 0);
    if (ice) p.ty = id ? 700 - clamp(y, 382, 638) : clamp(y, 382, 638);
  }
  function smash() {
    if (ice || s.phase !== "play") return;
    s.pads[id].boost = 0.29;
    if (id) online.send({ power: true });
  }
  canvas.onpointerdown = (e) => {
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    aim(e);
    smash();
  };
  canvas.onpointermove = (e) => {
    if (e.pointerType === "mouse" || canvas.hasPointerCapture(e.pointerId))
      aim(e);
  };
  const keysMap = {
    KeyA: "ArrowLeft",
    KeyD: "ArrowRight",
    KeyW: "ArrowUp",
    KeyS: "ArrowDown",
  };
  window.addEventListener("keydown", (e) => {
    if (e.target.tagName === "SELECT" || document.querySelector("dialog[open]"))
      return;
    const k = keysMap[e.code] || e.code;
    if (k === "Escape" && !live) {
      if (paused) start.click();
      else halt();
    }
    if (s.phase !== "play" || paused) return;
    if (k.startsWith("Arrow") || k === "Space") {
      e.preventDefault();
      if (k === "Space") {
        if (!e.repeat) smash();
      } else keys.add(k);
    }
  });
  window.addEventListener("keyup", (e) =>
    keys.delete(keysMap[e.code] || e.code),
  );
  window.addEventListener("blur", () => {
    keys.clear();
    halt();
  });
  function tick(now) {
    const dt = Math.min(0.06, (now - last) / 1000);
    last = now;
    if (!paused) {
      const p = s.pads[id];
      if (keys.size) {
        const direction = (a, b) =>
          Number(keys.has("Arrow" + a)) - Number(keys.has("Arrow" + b));
        p.tx = clamp(
          p.tx + dt * 640 * direction("Right", "Left"),
          ice ? 62 : 30,
          ice ? 418 : 450,
        );
        if (ice)
          p.ty = clamp(
            p.ty + (id ? -1 : 1) * dt * 640 * direction("Down", "Up"),
            id ? 62 : 382,
            id ? 318 : 638,
          );
      }
      if (id) {
        move(p, dt || STEP, 1460);
        // Extrapolate at most one packet interval to smooth the guest's animation.
        if (s.phase === "play" && elapsed < 0.045) {
          const b = s.ball,
            t = Math.min(0.045 - elapsed, dt);
          if (ice) {
            b.x = clamp(b.x + b.vx * t, 45, 435);
            b.y = clamp(b.y + b.vy * t, 30, 670);
          } else {
            b.t = Math.min(1, b.t + t / b.duration);
            Object.assign(b, flight(b, b.t));
          }
          elapsed += t;
        }
      } else {
        acc += dt;
        while (acc >= STEP) {
          step(s, STEP, live ? null : level.selectedIndex);
          acc -= STEP;
        }
      }
      if (s.events !== soundId) {
        soundId = s.events;
        sound(s.sfx);
      }
      if (live && now - lastSend >= (s.phase === "play" ? 29 : 110)) {
        lastSend = now;
        online.send(id ? { x: p.tx, y: 700 - p.ty } : { s, seq: ++seq });
      }
    }
    ui();
    paint(s, id);
    requestAnimationFrame(tick);
  }
  fresh();
  requestAnimationFrame(tick);
}
