import { GameStage, SolitaireStage } from "./masa/hareket.js?v=3";
import { seq, points, primary } from "./masa/shared.js?v=3";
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
    if (
      table.hasAttribute("data-moving") ||
      !el ||
      e.button !== 0 ||
      !e.isPrimary
    )
      return;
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

  const motion = new GameStage(table, sound);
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
    motion.capture();
    table.innerHTML = g.view(v, ui) + (v.end ? result : progress());
    const duration = motion.play(game, old, v);
    if (focused && CSS.escape)
      table
        .querySelector('[data-act="' + CSS.escape(focused) + '"]')
        ?.focus({ preventScroll: true });
    return duration;
  }
  function present(newView) {
    const old = v;
    v = newView;
    if (old?.end && !v.end) ui = {};
    v.names[seat] = "Sen";
    if (g.reconcile) g.reconcile(v, ui, old);
    else ui = {};
    return render(old);
  }
  function stop() {
    motion.finish(true);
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
  function update(restoring = false, command = "") {
    clearTimeout(job);
    revision++;
    const s = state;
    if (s.end && !restoring) total = total.map((n, i) => n + s.end[i]);
    const auto = !s.end && g.delay?.(s);
    const cpu = !s.end && !live && s.turn !== 0;
    allowed = s.end || auto ? [] : g.moves(s);
    let duration = 0;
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
        ...(game === "tavla" ? { undo: command === "undo" } : {}),
        ...(game === "papaz-kacti" && p === s.actor && command
          ? { drawIndex: Number(command) }
          : {}),
        legal: p === s.turn ? allowed : [],
      };
      if (p) online.send({ revision, frame }, p);
      else duration = present(structuredClone(frame));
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
        Math.max(auto || g.pace || 620, duration + (auto ? 145 : 180)),
      );
    }
  }
  function move(command) {
    state.fx = "move";
    g.apply(state, command);
    update(false, command);
  }
  function act(action) {
    if (!v || !action || motion.busy) return;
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
          motion.after(() => {
            if (revision === m.revision) move(m.action);
          });
      } else if (m.revision > revision && m.frame?.p === seat) {
        if (playableFrame(m.frame)) {
          revision = m.revision;
          motion.after(() => {
            try {
              present(m.frame);
            } catch {
              toast("Masa verisi okunamadı.");
            }
          });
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
    return (await import("./masa/saha.js?v=3")).mount(env);
  if (game === "solitaire")
    return (await import("./masa/klondike.js?v=3")).mount({
      ...env,
      motion: new SolitaireStage(table, sound),
    });
  const module =
    game === "okey"
      ? await import("./masa/okey.js?v=3")
      : game.includes("tavla")
        ? await import("./masa/tahta.js?v=3")
        : await import("./masa/kagit.js?v=3");
  const g = module.games[game];
  rules(g.rules);
  boardGame(g);
}
init().catch((e) => {
  table.textContent = "Oyun yüklenemedi. Sayfayı yenile.";
  console.error(e);
});
