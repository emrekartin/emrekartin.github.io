// Capture the original pieces before either board rebuilds its squares.
// An intervening selection, reset or premove can safely replace these nodes.
window.ekBoardMotion = function (board, move, reverse = false) {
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
  const step = move.caps?.length ? 235 : 275;
  const ms = step * (path.length - 1);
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
        { duration: 160, delay: (i + 0.48) * step, fill: "backwards" },
      ).onfinish = () => victim.remove();
    });
    return ms;
  };
};
