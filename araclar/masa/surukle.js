// Bind a piece to the actions that are legal for this particular view.
// The view is rebuilt on every turn. No network messages contain screen coordinates.
export function boardDrops(table, game, v, ui) {
  const find = (s) => table.querySelector(s);
  const all = (s) => [...table.querySelectorAll(s)];
  const bindings = new Map();
  const legal = (action) => v.legal.includes(action);
  function bind(source, target, action) {
    if (!source || !target || !action) return;
    if (!bindings.has(source)) bindings.set(source, new Map());
    bindings.get(source).set(target, action);
    source.dataset.grab ??= action;
  }
  if (!v.end)
    switch (game) {
      case "pisti":
      case "batak":
      case "papaz-kacti": {
        const targets =
          game === "pisti"
            ? ".middle"
            : game === "batak"
              ? ".cross"
              : ".drawn,.mine";
        for (const el of all(".hand .playing[data-act]")) {
          if (legal(el.dataset.act))
            for (const dst of all(targets)) bind(el, dst, el.dataset.act);
        }
        break;
      }
      case "poker": {
        const pot = find(".pot");
        for (const el of all(".mine [data-piece][data-act]"))
          bind(el, pot, el.dataset.act);
        for (const el of all(".exchange [data-act]"))
          bind(el, find(".mine"), el.dataset.act);
        for (const el of all('[data-act="raise"],[data-act="call"]'))
          bind(el, pot, el.dataset.act);
        break;
      }
      case "blackjack": {
        for (const el of all(
          ".shoe [data-act],.bar [data-act=hit],.bar [data-act=double]",
        )) {
          bind(el, find(".mine"), el.dataset.act);
        }
        break;
      }
      case "okey": {
        const slots = all(".rack [data-slot]");
        for (const src of slots) {
          if (src.dataset.grab == null) continue;
          const k = src.dataset.grab;
          for (const dst of slots)
            if (src !== dst)
              bind(src, dst, "@drop:" + k + ":" + dst.dataset.slot);
          const discard = "out" + ui.order[+k];
          if (legal(discard))
            for (const dst of all('[data-slot="discard"]'))
              bind(src, dst, discard);
        }
        for (const el of all(
          ".bank [data-act=draw],.tile-player [data-act=take]",
        )) {
          for (const dst of slots)
            if (dst.classList.contains("space"))
              bind(
                el,
                dst,
                "@receive:" + el.dataset.act + ":" + dst.dataset.slot,
              );
        }
        break;
      }
      case "tavla": {
        bind(find("[data-act=roll]"), find(".wood"), "roll");
        for (const src of all("[data-grab]")) {
          for (const dst of all("[data-slot]")) {
            const cmd = src.dataset.grab + ":" + dst.dataset.slot;
            if (legal(cmd)) bind(src, dst, cmd);
          }
        }
        break;
      }
      case "kiz-tavlasi": {
        const lanes = find(".lanes:last-child"),
          total = lanes.previousElementSibling;
        bind(find("[data-act=roll]"), lanes, "roll");
        for (const die of all(".throw[data-act]")) {
          const action = die.dataset.act;
          let j = Number(action) - 1;
          while (j >= 0 && !v.b[v.p][j]) j--;
          if (j < 0) bind(die, total, action);
          else {
            const pile = lanes.children[j];
            bind(die, pile, action);
            bind(pile, die, action);
            bind(pile, total, pile.dataset.act);
          }
        }
        break;
      }
    }
  return (source) => bindings.get(source);
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const point = (x, y) => "translate3d(" + x + "px," + y + "px,0)";
function pieces(source) {
  if (source.closest(".column")) {
    const cards = [...source.parentElement.querySelectorAll(".playing")];
    return cards.slice(cards.indexOf(source));
  }
  const men = source.querySelectorAll(".man");
  return [men[men.length - 1] || source.querySelector(".die") || source];
}

function lift(source, pointer) {
  const nodes = pieces(source);
  const root = document.createElement("div");
  root.className = "drag-stack";
  root.setAttribute("aria-hidden", "true");
  root.inert = true;
  const start = nodes[0].getBoundingClientRect();
  const centers = new Map();
  for (const node of nodes) {
    const r = node.getBoundingClientRect();
    const copy = node.cloneNode(true);
    for (const key of Object.keys(copy.dataset)) delete copy.dataset[key];
    copy.classList.remove("chosen", "lift", "suggested", "picked", "fresh");
    copy.classList.add("drag-copy");
    if (copy.matches(".man,.closed")) copy.textContent = "";
    Object.assign(copy.style, {
      width: node.offsetWidth + "px",
      height: node.offsetHeight + "px",
      left: r.left - start.left + "px",
      top: r.top - start.top + "px",
      "--tw": node.offsetWidth + "px",
    });
    root.append(copy);
    centers.set(node, {
      x: r.left - start.left + node.offsetWidth / 2,
      y: r.top - start.top + node.offsetHeight / 2,
    });
  }
  document.body.append(root);
  for (const node of nodes) node.classList.add("in-hand");
  const shift =
    pointer.pointerType === "touch" ? Math.min(40, start.height * 0.55) : 0;
  const offsetX = nodes[0].offsetWidth / 2,
    offsetY = nodes[0].offsetHeight / 2 + shift;
  const position = (x, y) => {
    root.style.transform = point(x - offsetX, y - offsetY);
  };
  function remove() {
    root.remove();
    for (const node of nodes) node.classList.remove("in-hand");
  }
  function release() {
    const r = root.getBoundingClientRect();
    for (const pos of centers.values()) {
      pos.x += r.left;
      pos.y += r.top;
    }
    remove();
    return centers;
  }
  function home() {
    if (reduced.matches || !root.animate || !nodes[0].isConnected)
      return remove();
    const current = nodes[0].getBoundingClientRect();
    const a = root.animate(
      [
        { transform: root.style.transform },
        { transform: point(current.left, current.top) },
      ],
      { duration: 180, easing: "ease-out" },
    );
    a.onfinish = a.oncancel = remove;
  }
  return { position, release, home, remove };
}

export function drag(table, motion, targets, drop) {
  let active = null,
    pending = null,
    suppress = false,
    scrollId,
    expiry;
  const hit = () => {
    const { x, y, options } = active;
    let el = document.elementFromPoint(x, y);
    while (el && !options.has(el)) el = el.parentElement;
    return el;
  };
  function track() {
    const next = hit();
    if (next === active.over) return;
    active.over?.classList.remove("drop-here");
    active.over = next;
    next?.classList.add("drop-here");
  }
  function edge() {
    if (!active?.stack) return;
    const y = active.y,
      margin = 45;
    const speed =
      y < margin
        ? y - margin
        : y > innerHeight - margin
          ? y - innerHeight + margin
          : 0;
    if (speed) {
      window.scrollBy(
        0,
        Math.sign(speed) * Math.min(14, Math.ceil(Math.abs(speed) / 3)),
      );
      track();
    }
    scrollId = requestAnimationFrame(edge);
  }
  function detach() {
    const d = active;
    active = null;
    cancelAnimationFrame(scrollId);
    if (!d) return;
    if (d.source.hasPointerCapture(d.id)) d.source.releasePointerCapture(d.id);
    if (d.stack) {
      d.over?.classList.remove("drop-here");
      for (const el of d.options.keys()) el.classList.remove("drop-option");
      table.removeAttribute("data-dragging");
    }
    return d;
  }
  function cancel() {
    const d = detach();
    d?.stack?.home();
  }
  // A guest keeps the lifted piece at the drop point until the host replies.
  motion.releaseDrag = () => {
    detach()?.stack?.remove();
    if (!pending) return;
    clearTimeout(expiry);
    const placed = pending;
    pending = null;
    return placed.release();
  };
  table.addEventListener("pointerdown", (e) => {
    if (!e.isPrimary || e.button !== 0 || motion.busy || active || pending)
      return;
    const source = e.target.closest("[data-grab]");
    if (!source) return;
    const options = targets(source);
    if (!options) return;
    active = { source, options, id: e.pointerId, x: e.clientX, y: e.clientY };
    source.setPointerCapture(e.pointerId);
  });
  table.addEventListener("pointermove", (e) => {
    if (!active || active.id !== e.pointerId) return;
    if (!active.stack) {
      if (Math.hypot(e.clientX - active.x, e.clientY - active.y) < 7) return;
      active.stack = lift(active.source, e);
      table.dataset.dragging = "";
      for (const el of active.options.keys()) el.classList.add("drop-option");
      scrollId = requestAnimationFrame(edge);
    }
    active.x = e.clientX;
    active.y = e.clientY;
    active.stack.position(active.x, active.y);
    track();
  });
  table.addEventListener("pointerup", (e) => {
    if (!active || active.id !== e.pointerId) return;
    if (!active.stack) {
      detach();
      return;
    }
    active.x = e.clientX;
    active.y = e.clientY;
    active.stack.position(active.x, active.y);
    const target = hit(),
      d = detach();
    suppress = true;
    setTimeout(() => (suppress = false), 0);
    if (!target) return d.stack.home();
    pending = d.stack;
    expiry = setTimeout(() => {
      pending?.home();
      pending = null;
    }, 2400);
    drop(d.options.get(target), d.source, target);
  });
  for (const type of ["pointercancel", "lostpointercapture"])
    table.addEventListener(type, (e) => {
      if (active?.id === e.pointerId) cancel();
    });
  window.addEventListener("blur", cancel);
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") cancel();
  });
  table.addEventListener(
    "click",
    (e) => {
      if (suppress || pending || active?.stack) e.stopImmediatePropagation();
    },
    true,
  );
}
