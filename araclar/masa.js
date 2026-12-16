import { seq, points, primary } from "./masa/shared.js";
const $ = (id) => document.getElementById(id),
  table = $("table"),
  mode = $("mode"),
  game = document.body.dataset.game;
const guide = $("guide"),
  reset = $("reset"),
  restart = $("restart");
export const sound = (id) => window.ekSes?.(id);
const popup = document.createElement("div");
popup.id = "toast";
popup.hidden = true;
popup.role = "status";
document.body.append(popup);
let timer;
function toast(message) {
  popup.hidden = false;
  popup.textContent = message;
  clearTimeout(timer);
  timer = setTimeout(() => (popup.hidden = true), 2100);
}
$("help").onclick = () => guide.showModal();
$("expand").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.documentElement.requestFullscreen)
      await document.documentElement.requestFullscreen();
    else {
      document.body.classList.toggle("focus");
      window.scrollTo(0, 0);
    }
  } catch {
    toast("Bu tarayıcıda tam ekran kullanılamıyor.");
  }
};
document.onfullscreenchange = () => {
  $("expand").title = $("expand").ariaLabel = document.fullscreenElement
    ? "Tam ekrandan çık"
    : "Tam ekran";
};
function rules(text) {
  $("rules").innerHTML = text
    .split("|")
    .map((line) => "<p>" + line + "</p>")
    .join("");
}
function confirmNew(fn) {
  restart.returnValue = "";
  restart.onclose = () => {
    if (restart.returnValue === "yes") fn();
  };
  restart.showModal();
}
function drag(drop) {
  let drag,
    ghost,
    over,
    suppress = false;
  function clear() {
    drag = null;
    over?.classList.remove("drop-here");
    over = null;
    ghost?.remove();
    ghost = null;
  }
  const hit = (e) =>
    document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-slot]");
  table.addEventListener("pointerdown", (e) => {
    const el = e.target.closest("[data-grab]");
    if (!el || e.button !== 0 || !e.isPrimary) return;
    drag = { el, x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  table.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!ghost) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
      const el = drag.el;
      ghost = (el.querySelector(".man:last-child") || el).cloneNode(true);
      const rect = (
        el.querySelector(".man:last-child") || el
      ).getBoundingClientRect();
      ghost.classList.add("dragging");
      ghost.style.width = rect.width + "px";
      ghost.style.height = rect.height + "px";
      table.append(ghost);
      table.setPointerCapture(e.pointerId);
    }
    ghost.style.left = e.clientX + "px";
    ghost.style.top = e.clientY + "px";
    over?.classList.remove("drop-here");
    over = hit(e);
    over?.classList.add("drop-here");
  });
  table.addEventListener("pointerup", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dest = hit(e),
      source = drag.el;
    if (ghost) {
      suppress = true;
      setTimeout(() => (suppress = false), 0);
      if (dest) drop(source.dataset.grab, dest.dataset.slot);
    }
    clear();
  });
  table.addEventListener("pointercancel", clear);
  table.addEventListener(
    "click",
    (e) => {
      if (suppress) e.stopImmediatePropagation();
    },
    true,
  );
}
function playableFrame(x) {
  // Numeric game state and plain text only. Network values never supply HTML.
  if (typeof x === "string") return !/[<>&"'\\;{}]/.test(x);
  return (
    x == null ||
    typeof x === "boolean" ||
    Number.isFinite(x) ||
    (typeof x === "object" && Object.values(x).every(playableFrame))
  );
}
function boardGame(g) {
  const storage = "emre-game-2-" + game;
  const matchRule = {
    pisti: { goal: 101 },
    tavla: { goal: 5 },
    batak: { rounds: 4 },
  }[game];
  if (matchRule) {
    const text = matchRule.goal
      ? "İlk " + matchRule.goal + " puana ulaşan maçı kazanır."
      : matchRule.rounds + " dağıtımın sonunda en yüksek toplam kazanır.";
    $("rules").insertAdjacentHTML(
      "beforeend",
      "<p><strong>Maç</strong> " + text + " Eşitlikte bir el daha oynanır.</p>",
    );
  }
  function matchOver(frame) {
    if (!matchRule || !frame.end) return false;
    const top = Math.max(...frame.total);
    const reached = matchRule.goal
      ? top >= matchRule.goal
      : frame.round >= matchRule.rounds;
    return reached && frame.total.filter((n) => n === top).length === 1;
  }
  function progress() {
    if (!matchRule) return "";
    const target = matchRule.goal
      ? "Hedef " + matchRule.goal
      : "Dağıtım " + v.round + " / " + Math.max(matchRule.rounds, v.round);
    return (
      '<div class="progress"><b>' +
      target +
      "</b>" +
      v.total
        .map(
          (s, i) =>
            "<span>" + v.names[i] + " <strong>" + s + "</strong></span>",
        )
        .join("") +
      "</div>"
    );
  }

  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function save() {
    if (live || !state) return;
    try {
      localStorage.setItem(
        storage,
        JSON.stringify({ state, round, total, order: ui.order }),
      );
    } catch {}
  }
  function resume() {
    stop();
    try {
      const saved = JSON.parse(localStorage.getItem(storage));
      if (saved?.state && playableFrame(saved)) {
        state = saved.state;
        round = saved.round;
        total = saved.total;
        if (saved.order) ui.order = saved.order;
        update(true);
        return;
      }
    } catch {}
    start();
  }

  const count = g.players || 2,
    zero = () => seq(count).map(() => 0);
  let state,
    total = zero(),
    round = 1,
    revision = 0,
    seat = 0,
    live = false,
    session = 0,
    online,
    job,
    allowed = [],
    v,
    ui = {};
  const names = () =>
    seq(count).map((i) =>
      live ? "Oyuncu " + (i + 1) : ["Sen", "Ece", "Can", "Ada"][i],
    );
  function render(old) {
    const previous = new Map();
    if (!reduced.matches)
      for (const element of table.querySelectorAll("[data-piece]"))
        previous.set(element.dataset.piece, element.getBoundingClientRect());
    if (!v) return;
    const focused = document.activeElement?.matches(":focus-visible")
      ? document.activeElement.dataset.act
      : null;
    const over = matchOver(v),
      winner = v.total.indexOf(Math.max(...v.total));
    const label = over
      ? "<strong>" +
        (winner === seat
          ? "Maçı kazandın!"
          : v.names[winner] + " maçı kazandı.") +
        "</strong>"
      : "";
    const scores = v.names
      .slice(0, game === "blackjack" && !live ? 1 : count)
      .map(
        (n, i) =>
          "<div><small>" +
          n +
          "</small><b>" +
          points(v.end?.[i] ?? 0) +
          "</b><small>Toplam " +
          v.total[i] +
          "</small></div>",
      )
      .join("");
    const again =
      seat === 0
        ? primary(over ? "Yeni maç" : "Sonraki el", "again")
        : "<small>Yeni eli oda sahibi başlatabilir.</small>";
    const result = v.end
      ? '<div class="results">' + label + scores + again + "</div>"
      : "";
    table.innerHTML = g.view(v, ui) + (v.end ? result : progress());
    if (!reduced.matches) {
      const animate = (el, frames, delay = 0) =>
        el.animate(frames, {
          duration: 220,
          delay,
          fill: "backwards",
          easing: "cubic-bezier(.23,.76,.31,1)",
        });
      table.querySelectorAll("[data-piece]").forEach((el, i) => {
        const before = previous.get(el.dataset.piece);
        const after = el.getBoundingClientRect();
        if (before) {
          const dx = before.left - after.left,
            dy = before.top - after.top;
          if (Math.abs(dx) + Math.abs(dy) > 2)
            animate(el, [
              { translate: dx + "px " + dy + "px" },
              { translate: "0 0" },
            ]);
        } else
          animate(
            el,
            [
              { opacity: 0, translate: "0 -20px", rotate: "-5deg" },
              { opacity: 1, translate: "0 0", rotate: "0deg" },
            ],
            previous.size ? 0 : i * 24,
          );
      });
      if (old && v.fx === "open" && old !== v)
        for (const el of table.querySelectorAll(".die"))
          animate(el, [
            { rotate: "-120deg", scale: ".65" },
            { rotate: "0deg", scale: "1" },
          ]);
      if (
        game === "tavla" &&
        old &&
        old !== v &&
        v.last &&
        v.last !== old.last &&
        v.fx !== "turn"
      ) {
        const move = v.last,
          src = move.p === seat ? move.i : 25 - move.i;
        const a = table.querySelector('[data-slot="' + src + '"]'),
          b = table.querySelector(".latest .man:last-child");
        if (a && b) {
          const x = a.getBoundingClientRect(),
            y = b.getBoundingClientRect();
          animate(b, [
            {
              translate:
                x.left - y.left + "px " + (x.top + x.height / 2 - y.top) + "px",
            },
            { translate: "0 0" },
          ]);
        }
      }
    }
    if (focused && CSS.escape)
      table
        .querySelector('[data-act="' + CSS.escape(focused) + '"]')
        ?.focus({ preventScroll: true });
  }
  function present(newView) {
    const old = v;
    v = newView;
    if (old?.end && !v.end) ui = {};
    v.names[seat] = "Sen";
    if (!old || v.round !== old.round) {
      sound("flip");
    } else if (v.end) sound(v.end[seat] >= Math.max(...v.end) ? "win" : "lose");
    else if (v.fx) sound(v.fx);
    if (g.reconcile) g.reconcile(v, ui, old);
    else ui = {};
    render(old);
    if (
      old &&
      v.fx &&
      v.round === old.round &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      table.querySelector(".recent:not([data-piece])")?.animate(
        [
          { opacity: 0.2, translate: "0 -14px" },
          { opacity: 1, translate: "0 0" },
        ],
        { duration: 250 },
      );
  }
  function stop() {
    clearTimeout(job);
    session++;
    v = null;
    ui = {};
    state = null;
    allowed = [];
    table.replaceChildren();
  }
  function start(next = false) {
    stop();
    if (!next) {
      round = 1;
      total = zero();
    } else round++;
    state = g.deal(round, live);
    update();
  }
  // The host owns the deck and validates the turn, revision and command. A guest receives only its own projection.
  function update(restoring = false) {
    clearTimeout(job);
    revision++;
    const s = state;
    if (s.end && !restoring) total = total.map((n, i) => n + s.end[i]);
    const auto = !s.end && g.delay?.(s);
    const cpu = !s.end && !live && s.turn !== 0;
    allowed = s.end || auto ? [] : g.moves(s);
    for (let p = 0; p < (live ? count : 1); p++) {
      const frame = {
        ...g.project(s, p),
        p,
        round,
        turn: s.turn,
        names: names(),
        total: [...total],
        end: s.end || null,
        fx: s.fx || "",
        busy: !!auto,
        legal: p === s.turn ? allowed : [],
      };
      if (p) online.send({ revision, frame }, p);
      else present(frame);
    }
    save();
    if (cpu || auto) {
      const current = session;
      job = setTimeout(
        function advance() {
          if (current !== session) return;
          if (!live && (guide.open || restart.open || document.hidden)) {
            job = setTimeout(advance, 350);
            return;
          }
          const command = auto ? "auto" : g.bot(state, allowed);
          if (!auto && !allowed.includes(command))
            throw Error("Geçersiz bilgisayar hamlesi " + command);
          move(command);
        },
        auto || g.pace || 620,
      );
    }
  }
  function move(command) {
    state.fx = "move";
    g.apply(state, command);
    update();
  }
  function act(action) {
    if (!v || !action) return;
    if (action === "again" && v.end && seat === 0) return start(!matchOver(v));
    if (action.startsWith("@")) {
      const cmd = g.local?.(v, ui, action.slice(1), toast);
      if (cmd) return act(cmd);
      sound("turn");
      render(v);
      save();
      return;
    }
    if (!v.legal.includes(action)) return;
    if (!seat) move(action);
    else online.send({ revision, action });
  }
  table.onclick = (e) => act(e.target.closest("[data-act]")?.dataset.act);
  drag((from, to) => act("@drop:" + from + ":" + to));
  reset.onclick = () => (v?.end ? start() : confirmNew(() => start()));
  online = window.ekOnline({
    game: "v2-" + game,
    capacity: count,
    box: $("lobby"),
    onStart(role, id) {
      stop();
      seat = id;
      live = true;
      revision = 0;
      table.hidden = false;
      if (!seat) start();
      else table.textContent = "Masa hazırlanıyor…";
    },
    onEnd() {
      stop();
      live = false;
      seat = 0;
      table.hidden = true;
    },
    onMessage(m, from) {
      if (!live || !Number.isSafeInteger(m.revision)) return;
      if (!seat) {
        if (
          m.revision === revision &&
          state.turn === from &&
          allowed.includes(m.action)
        )
          move(m.action);
      } else if (m.revision > revision && m.frame?.p === seat) {
        try {
          if (playableFrame(m.frame)) {
            present(m.frame);
            revision = m.revision;
          }
        } catch {
          toast("Masa verisi okunamadı.");
        }
      }
    },
  });
  mode.addEventListener("change", () => {
    const multi = mode.value === "online";
    reset.hidden = multi;
    if (multi) {
      stop();
      table.hidden = true;
      online.host();
    } else {
      online.leave();
      live = false;
      seat = 0;
      table.hidden = false;
      resume();
    }
  });
  if (online.pending()) {
    mode.value = "online";
    table.hidden = reset.hidden = true;
  } else resume();
}
async function init() {
  const env = {
    $,
    game,
    mode,
    reset,
    table,
    toast,
    confirmNew,
    sound,
    drag,
    rules,
  };
  if (game === "hokey" || game === "masa-tenisi")
    return (await import("./masa/saha.js")).mount(env);
  if (game === "solitaire")
    return (await import("./masa/klondike.js")).mount(env);
  const module =
    game === "okey"
      ? await import("./masa/okey.js")
      : game.includes("tavla")
        ? await import("./masa/tahta.js")
        : await import("./masa/kagit.js");
  const g = module.games[game];
  rules(g.rules);
  boardGame(g);
}
init().catch((e) => {
  table.textContent = "Oyun yüklenemedi. Sayfayı yenile.";
  console.error(e);
});
