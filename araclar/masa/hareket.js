import { card, face } from "./shared.js?v=3";

const all = (root, selector) => [...root.querySelectorAll(selector)];
const seat = (p) => '[data-seat="' + p + '"]';
const piece = (id) => '[data-piece="' + id + '"]';
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const easing = "cubic-bezier(.24,.62,.28,1)";
const measured =
  ".playing,.portrait,.tile,.man,.tag,.die,.pot i,.surface,.source,.bank,.column,.pile,.stock,.hand";

// All coordinates are local to the table so the path also follows a scrolling page.
function bounds(el, root) {
  const r = el.getBoundingClientRect();
  return {
    x: r.left + r.width / 2 - root.left,
    y: r.top + r.height / 2 - root.top,
    w: el.offsetWidth || r.width,
    h: el.offsetHeight || r.height,
  };
}
export class Stage {
  constructor(table, sound) {
    this.table = table;
    this.sound = sound;
    this.animations = [];
    this.timers = new Set();
    this.ghosts = [];
    this.restore = [];
    this.pending = [];
    this.visibility = () => {
      if (document.hidden) this.finish();
    };
    document.addEventListener("visibilitychange", this.visibility);
    reduced.addEventListener?.("change", () => this.finish());
  }
  get busy() {
    return this.table.hasAttribute("data-moving");
  }
  after(fn) {
    if (this.busy) this.pending.push(fn);
    else fn();
  }
  clean() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
    for (const a of this.animations) a.cancel();
    for (const el of this.ghosts) el.remove();
    for (const fn of this.restore) fn();
    this.animations = [];
    this.ghosts = [];
    this.restore = [];
    this.table.removeAttribute("data-moving");
  }
  finish(cancel = false) {
    this.clean();
    if (cancel) {
      this.releaseDrag?.();
      this.pending = [];
    } else while (!this.busy && this.pending.length) this.pending.shift()();
  }
  // Keep the previous, already projected view. No private deck or opponent hand is needed.
  capture() {
    const dropped = this.releaseDrag?.();
    this.clean();
    this.enabled = !reduced.matches && !document.hidden && !!this.table.animate;
    this.before = document.createElement("div");
    this.coords = new Map();
    this.claimed = new Set();
    if (!this.enabled) return;
    const root = this.table.getBoundingClientRect();
    for (const el of this.table.querySelectorAll(measured))
      this.coords.set(el, bounds(el, root));
    // On the dragging player's screen continue at the release point. Spectators
    // and the opponent still see the entire path from the original hand.
    if (dropped)
      for (const [node, pos] of dropped) {
        const r = this.coords.get(node) || bounds(node, root);
        this.coords.set(node, {
          ...r,
          x: pos.x - root.left,
          y: pos.y - root.top,
          dropped: true,
        });
      }
    this.before.append(...this.table.childNodes);
  }
  old(s) {
    return this.before.querySelector(s);
  }
  now(s) {
    return this.table.querySelector(s);
  }
  rect(el) {
    if (!el) return null;
    if (!el.nodeType) return el;
    if (!this.coords.has(el))
      this.coords.set(el, bounds(el, this.table.getBoundingClientRect()));
    return this.coords.get(el);
  }
  at(delay, fn) {
    if (!delay) {
      fn();
      return;
    }
    const id = setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, delay);
    this.timers.add(id);
  }
  animate(el, frames, ms, delay = 0, options = {}) {
    if (!el) return;
    this.animations.push(
      el.animate(frames, {
        duration: ms,
        delay,
        fill: "backwards",
        easing,
        ...options,
      }),
    );
  }
  wait(el, ms) {
    if (!el || ms <= 0) return;
    this.claimed.add(el);
    this.animate(el, [{ opacity: 0 }, { opacity: 0 }], ms);
  }
  pulse(el, delay = 0) {
    this.animate(
      el,
      [
        { scale: 1 },
        { scale: 1.09, filter: "brightness(1.38)", offset: 0.45 },
        { scale: 1 },
      ],
      320,
      delay,
    );
  }
  ghost(model, r) {
    const el = model.cloneNode(true);
    for (const key of Object.keys(el.dataset)) delete el.dataset[key];
    el.removeAttribute("id");
    el.setAttribute("aria-hidden", "true");
    el.inert = true;
    el.classList.remove(
      "recent",
      "spot",
      "lift",
      "dim",
      "chosen",
      "picked",
      "fresh",
      "suggested",
      "dragging",
    );
    el.classList.add("flight");
    Object.assign(el.style, {
      width: r.w + "px",
      height: r.h + "px",
      left: "0",
      top: "0",
      "--tw": r.w + "px",
    });
    if (el.tagName === "I" && model.closest(".pot")) el.classList.add("chip");
    if (el.classList.contains("man")) el.textContent = "";
    this.ghosts.push(el);
    this.table.append(el);
    return el;
  }
  // Use two faces for a flip. The first vanishes edge-on before the second becomes visible.
  fly(
    model,
    src,
    dest,
    {
      delay = 0,
      ms = 390,
      flip,
      land = true,
      shrink = false,
      arc = 20,
      tilt = 7,
      startScale,
      endScale = 1,
    } = {},
  ) {
    if (!model || !src || !dest) return;
    const a = this.rect(src),
      b = this.rect(dest),
      r = this.rect(model);
    if (!a || !b || !r.w || !r.h) return;
    if (a.dropped) {
      arc = Math.min(arc, 5);
      tilt = 0;
    }
    if (land && dest.nodeType) this.wait(dest, delay + ms);
    const size = startScale ?? (a.w ? Math.min(1.25, a.w / r.w) : 1);
    const path = (front) => {
      const el = this.ghost(front ? model : flip, r);
      const frames = [0, 0.28, 0.5, 0.75, 1].map((t) => {
        const x = a.x + (b.x - a.x) * t - r.w / 2,
          y = a.y + (b.y - a.y) * t - r.h / 2 - 4 * arc * t * (1 - t);
        const turn = flip ? (front ? 180 * (t - 1) : 180 * t) : 0;
        const scale =
          size + (endScale - size) * t + Math.sin(Math.PI * t) * 0.09;
        return {
          offset: t,
          transform:
            "translate3d(" +
            x +
            "px," +
            y +
            "px,0) rotate(" +
            tilt * Math.sin(Math.PI * t) +
            "deg) rotateY(" +
            turn +
            "deg) scale(" +
            scale +
            ")",
          opacity: shrink && t === 1 ? 0 : 1,
        };
      });
      // A delayed deal must not put a face-up card on the stock beforehand.
      this.animate(el, frames, ms, delay, {
        fill: "none",
        easing: "cubic-bezier(.32,.06,.21,1)",
      });
      if (
        delay &&
        ((!front && (src === dest || flip === src)) ||
          (front && src === model && !flip))
      )
        this.animate(el, [frames[0], frames[0]], delay, 0, { fill: "none" });
    };
    if (flip) path(false);
    path(true);
  }
  back() {
    const tmp = document.createElement("div");
    tmp.innerHTML = card(-1);
    return tmp.firstChild;
  }
  highlight(el, delay = 0) {
    this.animate(
      el,
      [
        { scale: 1 },
        {
          scale: 1.08,
          boxShadow: "0 0 0 3px #ffe59a, 0 0 24px #ffc35eaa",
          offset: 0.28,
        },
        {
          scale: 1.05,
          boxShadow: "0 0 0 3px #ffe59a, 0 0 20px #ffc35e99",
          offset: 0.8,
        },
        { scale: 1 },
      ],
      470,
      delay,
    );
  }
  badge(anchor, text, delay) {
    if (!anchor || !text) return;
    const r = this.rect(anchor),
      el = document.createElement("span");
    el.className = "motion-badge";
    el.textContent = text;
    el.ariaHidden = "true";
    el.style.left =
      Math.min(this.table.clientWidth - 63, Math.max(63, r.x)) + "px";
    el.style.top = (r.y > 120 ? r.y - 34 : r.y + 22) + "px";
    this.table.append(el);
    this.ghosts.push(el);
    this.animate(
      el,
      [
        { opacity: 0, translate: "-50% 10px" },
        { opacity: 1, translate: "-50% 0", offset: 0.24 },
        { opacity: 1, translate: "-50% -4px", offset: 0.8 },
        { opacity: 0, translate: "-50% -10px" },
      ],
      620,
      delay,
      { fill: "none" },
    );
  }
  hold(el, old, delay) {
    if (!el || !delay || el.textContent === old?.textContent) return;
    const final = [...el.childNodes];
    const restore = () => el.replaceChildren(...final);
    this.restore.push(restore);
    el.replaceChildren(
      ...(old ? [...old.childNodes].map((e) => e.cloneNode(true)) : []),
    );
    this.at(delay, restore);
    this.pulse(el, delay);
  }
  // Slide surviving cards and tiles into their new slots; handled flights take priority.
  reflow(ms = 240) {
    for (const el of all(this.table, "[data-piece]")) {
      if (this.claimed.has(el)) continue;
      const from = this.old(piece(el.dataset.piece));
      if (!from) continue;
      const a = this.rect(from),
        b = this.rect(el),
        dx = a.x - b.x,
        dy = a.y - b.y;
      if (Math.abs(dx) + Math.abs(dy) > 2)
        this.animate(
          el,
          [{ translate: dx + "px " + dy + "px" }, { translate: "0 0" }],
          ms,
        );
    }
  }
  run(ms, cue, when = ms) {
    if (cue) this.at(Math.max(0, when), () => this.sound(cue));
    if (ms > 0) {
      this.table.dataset.moving = "";
      this.at(ms + 12, () => this.finish());
    }
    return ms;
  }
  deal(delay = 0) {
    let items = all(
      this.table,
      ".hand .playing,.pile .playing,.rack [data-piece],.lanes .man,.track .man,.sol-grid .column .playing:not(.holder)",
    );
    const stock =
      this.now(".stock .reverse,.bank .closed,.source .reverse") ||
      this.old(".stock .reverse");
    // Deal around the table, including the concealed hands.
    if (this.now(".hand"))
      items.sort(
        (a, b) => Number(a.dataset.index ?? 99) - Number(b.dataset.index ?? 99),
      );
    const surface = this.rect(this.now(".surface"));
    const from = stock || {
      ...surface,
      w: 34,
      x: surface.w * 0.76,
      y: surface.y,
    };
    if (!items.length) return delay;
    const gap = Math.min(72, 450 / items.length);
    items.forEach((el, i) => {
      const tile = el.matches(".tile"),
        man = el.matches(".man");
      const src = man
        ? all(this.table, ".seatline .portrait")[el.matches(".ivory") ? 1 : 0]
        : from;
      this.fly(el, src || from, el, {
        delay: delay + i * gap,
        ms: 300,
        arc: 12,
        flip: el.matches(".playing:not(.reverse)") ? this.back() : null,
        startScale: tile ? 0.8 : 0.7,
      });
    });
    return delay + 300 + (items.length - 1) * gap;
  }
}

export class GameStage extends Stage {
  caption(name, text, delay = 0) {
    const title = this.now(".strip b"),
      message = this.now(".strip span");
    if (!title || !message) return;
    if (!delay) {
      const a = title.textContent,
        b = message.textContent;
      this.restore.push(() => {
        title.textContent = a;
        message.textContent = b;
      });
    }
    this.at(delay, () => {
      title.textContent = name;
      message.textContent = text;
    });
  }
  player(p) {
    return this.now(seat(p) + " .portrait");
  }
  label(p) {
    return this.now(seat(p))?.parentElement.querySelector(".tag");
  }
  play(game, old, v) {
    const start = !old || v.round !== old.round || (old.end && !v.end);
    const won = v.end && v.end[v.p] >= Math.max(...v.end);
    const cue = start ? "flip" : v.end ? (won ? "win" : "lose") : v.fx;
    if (!this.enabled) return this.run(0, old === v ? null : cue);
    if (old === v) {
      this.reflow();
      this.pulse(this.now(".picked,.lift,.selected .man:last-child"));
      return 0;
    }
    this.impact = 0;
    let ms;
    if (start) {
      this.caption(
        "Masa",
        game.includes("tavla")
          ? "Pullar diziliyor."
          : game === "okey"
            ? "Taşlar dağıtılıyor."
            : "Kartlar dağıtılıyor.",
      );
      ms = this.deal();
    } else {
      const event = {
        pisti: this.pisti,
        batak: this.batak,
        "papaz-kacti": this.papaz,
        blackjack: this.blackjack,
        poker: this.poker,
        okey: this.okey,
        tavla: this.checkers,
        "kiz-tavlasi": this.checkers,
      }[game];
      ms = event.call(this, old, v);
      this.reflow();
    }
    const landing = this.impact || ms;
    if (start) {
      for (const el of all(
        this.table,
        ".seat small,.surface .tag,.surface .note",
      ))
        this.wait(el, ms - 40);
    }
    if (!start && landing > 0) {
      for (const s of [
        ".seat small",
        ".seatline > .tag",
        ".dealer > .tag",
        ".rival > .tag",
        ".middle .tag",
        ".bank .closed",
      ]) {
        const previous = all(this.before, s);
        all(this.table, s).forEach((el, i) =>
          this.hold(el, previous[i], landing),
        );
      }
      for (const el of all(this.table, ".note")) this.wait(el, landing);
      if (game === "okey" || game === "blackjack")
        this.wait(this.now(":scope > .bar"), ms);
    }
    if (v.end) {
      this.wait(this.now(".results"), ms);
      this.animate(
        this.now(".results"),
        [
          { translate: "0 12px", opacity: 0 },
          { translate: "0 0", opacity: 1 },
        ],
        260,
        ms,
      );
      ms += 260;
    }
    return this.run(
      ms,
      cue,
      start ? 50 : v.end ? ms - 255 : Math.max(0, landing - 30),
    );
  }

  pisti(old, v) {
    if (v.size > old.size) {
      const target = this.now(".pile .playing:last-child");
      const src =
        old.turn === v.p
          ? this.old(piece("card" + v.top))
          : this.old(".opponent .playing:last-child");
      this.caption(
        v.names[old.turn],
        old.turn === v.p ? "Kart oynuyorsun…" : "Kart oynuyor…",
      );
      const prior = this.old(".pile .playing:last-child");
      if (prior && v.capture == null) {
        const under = this.now(".pile .playing:first-child");
        this.wait(under, 360);
        this.fly(prior, prior, this.rect(under), {
          land: false,
          ms: 360,
          arc: 0,
          tilt: -9,
        });
      }
      this.fly(target, src, target, {
        ms: 410,
        flip: src?.matches(".reverse") ? src : null,
      });
      this.impact = 410;
      if (v.capture != null) {
        this.highlight(target, 420);
        this.highlight(this.now(".pile .playing:first-child"), 420);
        this.caption(v.names[old.turn], v.log, 425);
        this.at(460, () => this.sound("match"));
        return 925;
      }
      return 430;
    }
    let delay = 0;
    const winner = v.taken.findIndex((n, i) => n > old.taken[i]);
    if (winner >= 0) {
      const dest = this.player(winner);
      const pile = all(this.before, ".pile .playing");
      this.caption(
        v.names[winner],
        old.size + (winner === v.p ? " kart topluyorsun." : " kart topluyor."),
      );
      pile.forEach((el, i) =>
        this.fly(el, el, dest, {
          delay: i * 70,
          land: false,
          shrink: true,
          endScale: 0.26,
          ms: 390,
          tilt: -12,
        }),
      );
      this.impact = 465;
      const gain = v.points[winner] - old.points[winner];
      this.pulse(dest, 460);
      this.badge(
        dest,
        gain ? "+" + gain + " puan" : "+" + old.size + " kart",
        450,
      );
      delay = 540;
    }
    if (v.n < old.n) {
      this.caption("Masa", "Dört yeni kart dağıtılıyor.", delay);
      return this.deal(delay);
    }
    return delay ? 1000 : 300;
  }

  batak(old, v) {
    const p = old.turn;
    if (v.bids[p] !== old.bids[p]) {
      this.caption(v.names[p], "Hedef · " + v.bids[p] + " el");
      this.badge(this.player(p), v.bids[p] + " el", 0);
      this.impact = 230;
      return 565;
    }
    if (old.trick.length === 4) {
      const dest = this.player(p);
      this.caption(
        v.names[p],
        p === v.p ? "Eli topluyorsun." : "Eli topluyor.",
      );
      const cards = all(this.before, ".cross .playing");
      for (const el of all(this.table, ".cross .playing")) this.wait(el, 740);
      cards.forEach((el, i) =>
        this.fly(el, el, dest, {
          delay: i * 50,
          ms: 360,
          land: false,
          shrink: true,
          endScale: 0.25,
        }),
      );
      this.pulse(dest, 480);
      this.badge(dest, "+1 el", 430);
      this.impact = 500;
      return 855;
    }
    const target = this.now(".cross .recent");
    const own = p === v.p;
    this.caption(v.names[p], own ? "Kart oynuyorsun…" : "Kart oynuyor…");
    this.fly(
      target,
      own ? this.old(piece("card" + v.trick.at(-1))) : this.player(p),
      target,
      { ms: 410, flip: own ? null : this.back() },
    );
    this.impact = 410;
    if (v.trick.length === 4) {
      const high = v.trick[(v.turn - v.lead + 4) % 4];
      this.highlight(this.now(piece("card" + high)), 530);
      this.caption(
        v.names[v.turn],
        face(high) + (v.turn === v.p ? " ile eli aldın." : " ile eli aldı."),
        535,
      );
      this.impact = 700;
      return 1120;
    }
    return 450;
  }

  papaz(old, v) {
    const actor = v.actor,
      mine = actor === v.p;
    const pair = v.last.length === 2;
    const group = this.now(".drawn .hand");
    if (group) this.restore.push(() => group.classList.add("resolved"));
    const chosen = mine
      ? this.old('.choose [data-index="' + v.drawIndex + '"]')
      : this.old(".mine " + piece("card" + v.last[0]));
    const [draw, match] = all(this.table, ".drawn .playing");
    this.caption(v.names[actor], mine ? "Kart çekiyorsun…" : "Kart çekiyor…");
    this.fly(draw, chosen || this.old(".choose .reverse"), draw, {
      ms: 430,
      flip: mine ? this.back() : null,
    });
    if (!mine && !v.end) {
      const backs = all(this.table, ".choose .playing");
      const center = this.rect(this.now(".choose")).x;
      for (const el of backs) {
        this.animate(
          el,
          [
            { translate: "0 0" },
            { translate: center - this.rect(el).x + "px 0", rotate: "-5deg" },
            { translate: "0 0" },
          ],
          350,
          pair ? 960 : 1025,
        );
      }
    }
    if (pair) {
      const other = mine
        ? this.old(".mine " + piece("card" + v.last[1]))
        : this.old(".choose .reverse:last-child");
      this.fly(match, other, match, {
        delay: 250,
        ms: 380,
        flip: mine ? null : this.back(),
      });
      this.caption(v.names[actor], "Çift bulundu!", 630);
      for (const el of [draw, match]) {
        this.highlight(el, 625);
        this.animate(
          el,
          [
            { opacity: 1, translate: "0 0" },
            { opacity: 0, translate: "0 -18px", scale: 0.76 },
          ],
          270,
          1050,
          { fill: "forwards" },
        );
      }
      this.impact = 1050;
      return 1340;
    }
    const dest = mine
      ? this.now(".mine " + piece("card" + v.last[0]))
      : this.now(".choose .playing:last-child");
    this.caption(v.names[actor], "Kart ele eklendi.", 650);
    this.fly(dest, draw, dest, {
      delay: 695,
      ms: 330,
      flip: mine ? null : draw,
    });
    this.animate(draw, [{ opacity: 1 }, { opacity: 0 }], 40, 695, {
      fill: "forwards",
    });
    this.impact = 1000;
    return mine || v.end ? 1050 : 1390;
  }
  poker(old, v) {
    const p = old.turn,
      mine = p === v.p,
      src = this.player(p);
    const chip = this.now(".pot i"),
      pot = this.now(".pot b");
    const cards = mine ? ".mine .playing" : ".opponent .playing";
    let ms = 450;
    if (v.fold != null) {
      this.caption(v.names[p], mine ? "Pas geçtin." : "Pas geçti.");
      const folded = this.now(mine ? ".mine" : ".opponent");
      this.restore.push(() => folded.classList.add("resolved"));
      all(this.before, cards).forEach((el, i) => {
        this.fly(el, el, chip, {
          delay: i * 35,
          land: false,
          ms: 360,
          shrink: true,
          endScale: 0.35,
        });
      });
      for (const el of all(this.table, cards)) this.wait(el, 1500);
      ms = 565;
    } else if (old.phase === 1) {
      const prev = mine
        ? old.h.map((c) => this.old(piece("card" + c)))
        : all(this.before, cards);
      const next = all(this.table, cards);
      this.caption(
        v.names[p],
        v.exchanged
          ? v.exchanged +
              (mine ? " kart değiştiriyorsun." : " kart değiştiriyor.")
          : mine
            ? "Elini korudun."
            : "Elini korudu.",
      );
      let n = 0;
      for (let i = 0; i < next.length; i++) {
        if (mine ? old.h[i] === v.h[i] : i >= v.exchanged) continue;
        const delay = 65 * n++;
        const stock = { ...this.rect(chip), x: this.table.clientWidth * 0.83 };
        this.fly(prev[i], prev[i], stock, {
          delay,
          ms: 340,
          land: false,
          shrink: true,
          endScale: 0.5,
        });
        this.fly(next[i], stock, next[i], {
          delay: 370 + delay,
          ms: 355,
          flip: mine ? this.back() : null,
        });
        ms = 740 + delay;
      }
      this.impact = ms - 25;
      return ms;
    } else {
      const amount = v.bets[p] - old.bets[p];
      this.caption(
        v.names[p],
        amount ? v.log : mine ? "Bekledin." : "Bekledi.",
      );
      if (amount) {
        const bet =
          mine &&
          this.old(
            v.bets[p] > v.bets[1 - p]
              ? '[data-act="raise"]'
              : '[data-act="call"]',
          );
        this.fly(chip, bet && this.coords.get(bet)?.dropped ? bet : src, chip, {
          land: false,
          ms: 350,
          startScale: 1.15,
        });
        this.hold(pot, this.old(".pot b"), 345);
        this.pulse(pot, 355);
        this.badge(src, "−" + amount, 0);
      } else this.pulse(src);
      this.impact = 350;
    }
    if (v.phase === 3) {
      this.caption("Masa", "Eller açılıyor.", ms);
      all(this.table, ".opponent .playing").forEach((el, i) => {
        this.fly(el, el, el, {
          delay: ms + i * 92,
          ms: 335,
          flip: this.back(),
          tilt: 0,
          arc: 5,
        });
      });
      ms += 820;
      this.impact = ms - 100;
    }
    if (v.end && v.end[0] !== v.end[1]) {
      const dest = this.player(v.end[0] > v.end[1] ? 0 : 1);
      this.fly(chip, chip, dest, {
        delay: ms,
        land: false,
        ms: 370,
        shrink: true,
        endScale: 0.6,
      });
      this.pulse(dest, ms + 370);
      ms += 540;
    }
    return ms;
  }
  blackjack(old, v) {
    const p = old.turn;
    const dealer = v.dealer.length > old.dealer.length;
    const hit =
      !dealer && v.hands.some((h, i) => h.length > old.hands[i].length);
    let ms = 0;
    if (dealer || hit) {
      const hand = dealer ? ".dealer" : p === v.p ? ".mine" : ".rival";
      const dest = this.now(hand + " .playing:last-child");
      const src = (!dealer && p === v.p && this.old(".shoe .playing")) || {
        ...this.rect(dest),
        x: this.table.clientWidth * 0.88,
        y: this.rect(this.now(".surface")).y - 26,
        w: 44,
      };
      this.caption(
        dealer ? "Krupiye" : v.names[p],
        !dealer && v.mult[p] !== old.mult[p]
          ? p === v.p
            ? "İkiye katladın."
            : "İkiye katladı."
          : !dealer && p === v.p
            ? "Kart çekiyorsun…"
            : "Kart çekiyor…",
      );
      this.fly(dest, src, dest, { ms: 435, flip: this.back() });
      this.highlight(dest, 440);
      ms = 590;
    } else if (!old.busy) {
      this.caption(v.names[p], p === v.p ? "Durdun." : "Durdu.");
      this.pulse(p === v.p ? this.player(p) : this.now(".rival .tag"));
      ms = 390;
    } else {
      this.caption("Masa", "Eller karşılaştırılıyor.");
      this.pulse(this.now(".dealer .tag"));
      this.pulse(this.now(".seatline .tag"), 170);
      ms = 525;
    }
    if (old.dealer[1] < 0 && v.dealer[1] >= 0) {
      const el = this.now(".dealer .playing:nth-child(2)");
      this.caption("Krupiye", "Kapalı kartı açıyor.", ms);
      this.fly(el, el, el, {
        delay: ms,
        ms: 460,
        flip: this.back(),
        arc: 8,
        tilt: 0,
      });
      ms += 530;
    }
    this.impact = ms - 85;
    return ms;
  }

  okey(old, v) {
    const p = v.actor,
      own = p === v.p,
      portrait = this.player(p);
    const discard = (i) => '[data-discard="' + i + '"]';
    const out = v.discards[p] !== old.discards[p];
    if (out) {
      const tile = this.now(discard(p));
      const src = own ? this.old(piece("tile" + v.discards[p])) : portrait;
      this.caption(v.names[p], own ? "Taş atıyorsun…" : "Taş atıyor…");
      this.fly(tile, src, tile, {
        ms: 360,
        flip: own ? null : this.now(".bank .closed"),
      });
      this.highlight(tile, 360);
      this.impact = 365;
      if (v.finish) {
        this.caption(v.names[p], "Perler açılıyor.", 440);
        all(this.table, ".finish .tile").forEach((el, i) =>
          this.fly(el, portrait, el, { ms: 315, delay: 440 + i * 40 }),
        );
        return 1330;
      }
      return 550;
    }
    const stock = v.n < old.n;
    const src = stock
      ? this.old(".bank .closed")
      : this.old(discard((p + 3) % 4));
    const dest = own ? this.now(piece("tile" + v.h.at(-1))) : portrait;
    this.caption(
      v.names[p],
      stock
        ? own
          ? "Desteden çekiyorsun."
          : "Desteden çekiyor."
        : own
          ? "Yerden alıyorsun."
          : "Yerden alıyor.",
    );
    this.fly(own ? dest : src, src, dest, {
      ms: 355,
      land: own,
      shrink: !own,
      flip: own && stock ? src : null,
      endScale: own ? 1 : 0.42,
    });
    this.pulse(dest, 345);
    this.impact = 355;
    return 455;
  }

  checkers(old, v) {
    const p = old.turn,
      title = v.names[p],
      own = p === v.p;
    if (v.fx === "open") {
      this.caption(title, own ? "Zar atıyorsun…" : "Zar atıyor…");
      const dice = all(this.table, ".die");
      dice.forEach((el, i) => {
        const side = i % 2 ? -1 : 1;
        this.animate(
          el,
          [
            {
              transform:
                "translate(" +
                -42 * side +
                "px,-7px) rotate(" +
                -300 * side +
                "deg) scale(.68)",
              filter: "blur(2px)",
            },
            {
              transform:
                "translate(" +
                -15 * side +
                "px,-13px) rotate(" +
                -95 * side +
                "deg)",
              filter: "blur(1px)",
              offset: 0.56,
            },
            {
              transform: "translateY(1px) rotate(" + -18 * side + "deg)",
              offset: 0.76,
            },
            { transform: "translateY(-4px) rotate(6deg)", offset: 0.88 },
            { transform: "none", filter: "none" },
          ],
          460,
          i * 45,
          { easing: "ease-out" },
        );
      });
      return 480 + 45 * dice.length;
    }
    if (v.fx === "turn") {
      this.caption(
        title,
        old.dice.length ? "Hamle yok. Sıra geçiyor." : "Sıra değişiyor.",
      );
      this.pulse(this.player(v.turn), 110);
      return 400;
    }
    const undo = v.undo;
    const m = undo ? old.last : v.last;
    if (!m) return 0;
    const spent = this.now(".spent .d" + m.d);
    const roll = this.old(".dice > .d" + m.d + ",.throw .d" + m.d);
    if (spent && roll) this.fly(roll, roll, spent, { ms: 285, arc: 6 });
    else if (roll)
      this.fly(
        roll,
        roll,
        { ...this.rect(roll), y: this.rect(roll).y - 18 },
        { ms: 245, land: false, shrink: true, endScale: 0.48 },
      );
    if (v.stage) {
      const half = all(this.before, ".lanes")[own ? 1 : 0];
      const next = all(this.table, ".lanes")[own ? 1 : 0];
      const reset = v.stage[p] !== old.stage[p];
      const stack = half.children[m.i];
      const n = reset || old.dice[0] === old.dice[1] ? old.b[p][m.i] : 1;
      this.caption(
        title,
        m.i < 0
          ? "Boş zar · " + m.d
          : n > 1
            ? "Çift zar · Hane açılıyor."
            : m.i + 1 + ". haneden pul alınıyor.",
      );
      if (!stack) return 450;
      all(stack, ".man")
        .reverse()
        .slice(0, n)
        .forEach((el, i) => {
          this.fly(el, el, this.label(p), {
            ms: 390,
            delay: i * 60,
            shrink: true,
            land: false,
            endScale: 0.4,
          });
        });
      this.impact = 390 + 60 * (n - 1);
      if (reset) {
        this.caption(title, "Toplama turu başlıyor.", this.impact);
        all(next, ".man").forEach((el, i) =>
          this.fly(el, this.player(p), el, {
            ms: 300,
            delay: this.impact + 25 * i,
          }),
        );
        return this.impact + 695;
      }
      return this.impact + 100;
    }
    const slot = (i) => (own ? i : 25 - i);
    const loc = (i) =>
      i === 25
        ? ".bridge ." + (own ? "ivory" : "ebony")
        : '[data-slot="' + slot(i) + '"] .man:last-child';
    const off = seat(p) + " + .tag";
    const a = loc(m.i),
      b = m.to ? loc(m.to) : off;
    const src = this.old(undo ? b : a),
      dst = this.now(undo ? a : b);
    const desc = undo
      ? "Hamle geri alınıyor."
      : !m.to
        ? "Pul toplanıyor."
        : m.i === 25
          ? "Kırık pul oyuna dönüyor."
          : slot(m.i) + " → " + slot(m.to) + "  ·  Zar " + m.d;
    this.caption(title, desc);
    const hit = ".bridge ." + (own ? "ebony" : "ivory");
    const knocked = this.old(undo ? hit : b);
    if (m.hit && !undo && knocked) {
      this.fly(knocked, knocked, this.now(hit), {
        delay: 320,
        ms: 355,
        arc: 28,
      });
      this.caption(title, "Pul kırıldı.", 335);
    }
    this.fly(!m.to && !undo ? src : dst, src, dst, {
      ms: 400,
      arc: 25,
      land: !!m.to || undo,
      shrink: !m.to && !undo,
      startScale: 1,
      endScale: !m.to && !undo ? 0.34 : 1,
    });
    if (m.hit && undo)
      this.fly(this.now(b), knocked, this.now(b), { delay: 250, ms: 360 });
    this.impact = m.hit ? 655 : 390;
    return this.impact + 95;
  }
}

// Klondike shows only the upper waste and foundation cards. Their previous
// positions are therefore inferred from the pile, never from a hidden card id.
export class SolitaireStage extends Stage {
  play(action, automatic, done, cue) {
    if (!this.enabled) return this.run(0, cue);
    if (!action) {
      this.pulse(this.now(".suggested,.chosen"));
      return 0;
    }
    const stock = ".source .playing",
      waste = '[data-slot="12"] .playing';
    let ms = automatic ? 175 : 330;
    if (action === "deal") ms = this.deal();
    else if (action === "draw" || action === "recycle") {
      const take = action === "draw";
      const src = this.old(take ? stock : waste),
        dest = this.now(take ? waste : stock);
      if (take && this.old(waste)) this.keep(this.old(waste), ms - 40);
      this.fly(dest, src, dest, { ms, flip: src });
    } else {
      let moved = false;
      for (const el of all(this.table, ".column [data-piece]")) {
        const src = this.old(piece(el.dataset.piece));
        const column = el.closest(".column");
        if (
          src &&
          src.closest(".column").dataset.slot !== column.dataset.slot
        ) {
          moved = true;
          const cover = this.old(
            '[data-slot="' + column.dataset.slot + '"] .playing:last-child',
          );
          if (+column.dataset.slot >= 7 && cover) this.keep(cover, ms - 20);
          this.fly(el, src, el, { ms, arc: automatic ? 10 : 18, tilt: 0 });
        }
        if (!src && +column.dataset.slot < 7) {
          const old = all(
            this.before,
            '[data-slot="' + column.dataset.slot + '"] .reverse',
          ).at(-1);
          if (old)
            this.fly(el, old, el, {
              ms: 260,
              delay: 180,
              flip: old,
              arc: 5,
              tilt: 0,
            });
          if (old) ms = Math.max(ms, 440);
        }
      }
      if (action === "undo" && !moved) {
        const dest = this.now(stock);
        if (this.old(waste))
          this.fly(dest, this.old(waste), dest, { ms, flip: this.old(waste) });
        else
          this.fly(this.now(waste), this.old(stock), this.now(waste), {
            ms,
            flip: this.old(stock),
          });
      }
      if (action === "undo" && moved) {
        for (const el of all(this.table, ".lower .reverse:last-child")) {
          const from = this.old(
            '[data-slot="' +
              el.parentElement.dataset.slot +
              '"] [data-piece]:last-child',
          );
          if (from)
            this.fly(el, from, el, { ms: 250, flip: from, arc: 4, tilt: 0 });
        }
      }
      this.reflow(ms);
    }
    this.hold(this.now(".strip .tag"), this.old(".strip .tag"), ms - 20);
    this.hold(this.now(".source .tag"), this.old(".source .tag"), ms - 20);
    this.hold(this.now(".strip strong"), this.old(".strip strong"), ms - 20);
    if (done) {
      this.wait(this.now(".bar"), ms);
      this.hold(this.now(".strip span"), this.old(".strip span"), ms);
      all(this.table, ".sol-grid:not(.lower) .column .playing").forEach(
        (el, i) => this.highlight(el, ms + i * 85),
      );
      ms += 780;
    }
    return this.run(ms, cue, Math.max(0, ms - (done ? 760 : 40)));
  }
  keep(el, ms) {
    const r = this.rect(el);
    this.fly(el, el, r, { ms, land: false, arc: 0, tilt: 0 });
  }
}
