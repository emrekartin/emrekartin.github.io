// Capture the original pieces before either board rebuilds its squares.
// An intervening selection, reset or premove can safely replace these nodes.
window.ekBoardMotion = function (board, move, reverse = false, release = null) {
  if (
    !move ||
    document.hidden ||
    !board.animate ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    return () => 0;
  const cell = (i) => board.querySelector('[data-sq="' + i + '"]');
  const piece = (i) =>
    cell(i)?.querySelector("span:not([aria-hidden])")?.cloneNode(true);
  const path = [move.from, ...(move.path || [move.to])];
  if (reverse) path.reverse();
  const caps =
    move.caps ||
    (move.ep ? [(move.from & ~7) | (move.to & 7)] : move.cap ? [move.to] : []);
  const victims = caps.map(piece);
  const source = piece(path[0]);
  const rook = move.rook && (reverse ? [...move.rook].reverse() : move.rook);
  const castle = rook && piece(rook[0]);
  const step = release ? 135 : move.caps?.length ? 235 : 275;
  const ms = release ? step : step * (path.length - 1);
  function layer(el, at, z) {
    el.ariaHidden = "true";
    Object.assign(el.style, {
      position: "absolute",
      pointerEvents: "none",
      zIndex: z,
    });
    cell(at).append(el);
  }
  function travel(el, route, duration) {
    const dest = route.at(-1);
    const actual = cell(dest).querySelector("span:not([aria-hidden])");
    if (!el || !actual) return;
    const target = cell(dest).getBoundingClientRect();
    const frames = route.map((i) => {
      const r = cell(i).getBoundingClientRect();
      return {
        translate: r.left - target.left + "px " + (r.top - target.top) + "px",
        easing: "ease-in-out",
      };
    });
    if (release && el === source) {
      frames.splice(0, frames.length - 1, {
        translate:
          release.x -
          target.left -
          target.width / 2 +
          "px " +
          (release.y - target.top - target.height / 2) +
          "px",
        scale: 1.08,
      });
    }
    layer(el, dest, 6);
    actual.animate([{ opacity: 0 }, { opacity: 0 }], duration);
    el.animate(frames, duration).onfinish = () => el.remove();
    if (
      el.className !== actual.className ||
      el.textContent !== actual.textContent
    ) {
      actual.animate([{ scale: 0.75 }, { scale: 1.22 }, { scale: 1 }], {
        duration: 215,
        delay: duration,
      });
    }
  }
  return function () {
    if (!source) return 0;
    travel(source, path, ms);
    if (rook) travel(castle, rook, ms);
    caps.forEach((sq, i) => {
      if (reverse) {
        cell(sq)
          .querySelector("span:not([aria-hidden])")
          ?.animate(
            [
              { opacity: 0, scale: 0.54 },
              { opacity: 1, scale: 1 },
            ],
            { duration: 175, delay: ms - (i + 0.6) * step, fill: "backwards" },
          );
        return;
      }
      const victim = victims[i];
      if (!victim) return;
      layer(victim, sq, 3);
      victim.animate(
        [
          { opacity: 1, scale: 1 },
          { opacity: 0, scale: 0.42 },
        ],
        {
          duration: 160,
          delay: release ? i * 65 : (i + 0.48) * step,
          fill: "backwards",
        },
      ).onfinish = () => victim.remove();
    });
    return ms;
  };
};

// Both square boards use the same pointer controls. The game still computes
// the legal moves, including forced captures, promotions and premoves.
window.ekBoardDrag = function (board, { canLift, select, position, drop }) {
  let d = null,
    blockClick = false;
  const cell = (sq) => board.querySelector('[data-sq="' + sq + '"]');
  const hit = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest("[data-sq]");
    return el && board.contains(el) && d.targets.includes(+el.dataset.sq)
      ? el
      : null;
  };
  function end(e) {
    if (!d || (e && d.id !== e.pointerId)) return;
    const current = d;
    const dest =
      e &&
      current.ghost &&
      position() === current.position &&
      hit(e.clientX, e.clientY);
    d = null;
    if (board.hasPointerCapture(current.id))
      board.releasePointerCapture(current.id);
    if (!current.ghost) return;
    const { ghost, from, over } = current;
    blockClick = true;
    setTimeout(() => (blockClick = false), 0);
    const original = cell(from);
    original?.classList.remove("lifted");
    over?.style.removeProperty("outline");
    if (dest) {
      ghost.remove();
      drop(+dest.dataset.sq, { x: e.clientX, y: e.clientY });
    } else if (
      original &&
      position() === current.position &&
      ghost.animate &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const r = original.getBoundingClientRect();
      const a = ghost.animate(
        [
          { transform: ghost.style.transform },
          { transform: "translate(" + r.left + "px," + r.top + "px)" },
        ],
        { duration: 160, easing: "ease-out" },
      );
      a.oncancel = a.onfinish = () => ghost.remove();
    } else ghost.remove();
  }
  board.addEventListener("pointerdown", (e) => {
    const el = e.target.closest("[data-sq]");
    if (d || !el || !e.isPrimary || e.button !== 0 || !canLift(+el.dataset.sq))
      return;
    d = {
      id: e.pointerId,
      from: +el.dataset.sq,
      x: e.clientX,
      y: e.clientY,
      position: position(),
    };
  });
  document.addEventListener("pointermove", (e) => {
    if (!d || e.pointerId !== d.id) return;
    if (d.position !== position()) return end(null);
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
      board.setPointerCapture(d.id);
      d.targets = select(d.from);
      const src = cell(d.from),
        piece = src.querySelector("span:not([aria-hidden])");
      if (!piece || !d.targets.length) {
        end(null);
        return;
      }
      const ghost = document.createElement("span");
      ghost.className = "drag-ghost";
      ghost.ariaHidden = "true";
      ghost.style.fontSize = getComputedStyle(src).fontSize;
      ghost.style.width = ghost.style.height = src.offsetWidth + "px";
      ghost.append(piece.cloneNode(true));
      document.body.append(ghost);
      d.ghost = ghost;
      src.classList.add("lifted");
    }
    const el = hit(e.clientX, e.clientY);
    if (d.over !== el) {
      d.over?.style.removeProperty("outline");
      if (el) {
        el.style.outline = "3px solid #1463bf";
        el.style.outlineOffset = "-3px";
      }
      d.over = el;
    }
    const size = d.ghost.offsetWidth;
    d.ghost.style.transform =
      "translate(" +
      (e.clientX - size / 2) +
      "px," +
      (e.clientY - size / 2) +
      "px)";
  });
  document.addEventListener("pointerup", end);
  document.addEventListener("pointercancel", (e) => {
    if (d?.id === e.pointerId) end(null);
  });
  window.addEventListener("blur", () => end(null));
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") end(null);
  });
  board.addEventListener(
    "click",
    (e) => {
      if (blockClick) e.stopImmediatePropagation();
    },
    true,
  );
};
