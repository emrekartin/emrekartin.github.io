export const seq = (n) => Array.from({ length: n }, (_, i) => i);
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const rand = (n) => Math.floor(Math.random() * n);
export const pick = (a) => a[rand(a.length)];
export function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    let j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const deck = () => shuffle(seq(52)),
  rank = (c) => c % 13,
  suit = (c) => Math.floor(c / 13);
export const signs = ["♣", "♦", "♥", "♠"],
  ranks = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
export const face = (c) => ranks[rank(c)] + signs[suit(c)];
export const red = (c) => [1, 2].includes(suit(c));
export const cover = (h) => h.map(() => -1);
export const hide = (hands, p) => hands.map((h, i) => (i === p ? h : cover(h)));
export const btn = (text, action, cls = "", attrs = "") =>
  '<button class="' +
  cls +
  '" ' +
  (action == null ? "disabled" : 'data-act="' + action + '"') +
  " " +
  attrs +
  ">" +
  text +
  "</button>";
export const primary = (t, a) => btn(t, a, "primary");
export const local = (t, a, cls = "", attrs = "") =>
  btn(t, "@" + a, cls, attrs);
export function seat(v, i, detail = "") {
  const name = v.names[i];
  return `<div data-seat="${i}" class="seat ${i === v.turn && !v.end ? "current" : ""}"><b class="portrait tone${i}">${name[0]}</b><div><strong>${name}</strong><small>${detail || "Skor · " + v.total[i]}</small></div></div>`;
}
export const note = (t) => '<div class="note">' + t + "</div>";
export const bar = (...buttons) =>
  '<div class="bar">' + buttons.join("") + "</div>";
export function panel(v, headline, desk, actions = "", foot = "") {
  let label = v.end
    ? "El bitti"
    : v.busy
      ? "Masa"
      : v.p === v.turn
        ? "Sıra sende"
        : v.names[v.turn];
  return `<div class="strip" role="status"><b>${label}</b><span>${headline}</span> <small class="round">${v.round}. el</small></div><div class="surface">${desk}</div>${foot}${actions}`;
}
// Draw the pip patterns in a shared 3 by 7 grid.
const pips = [
  [10],
  [1, 19],
  [1, 10, 19],
  [0, 2, 18, 20],
  [0, 2, 10, 18, 20],
  [0, 2, 9, 11, 18, 20],
  [0, 2, 4, 9, 11, 18, 20],
  [0, 2, 4, 9, 11, 16, 18, 20],
  [0, 2, 6, 8, 10, 12, 14, 18, 20],
  [0, 2, 4, 6, 8, 12, 14, 16, 18, 20],
];
function court(r) {
  const crown = [
    "M8 18 5 7l10 4 7-7 7 7 10-4-3 11Z",
    "M8 18 4 4l12 8 6-10 6 10L40 4l-4 14Z",
    "M8 18V4l8 7 6-9 6 9 8-7v14Z",
  ][r - 9];
  return `<svg viewBox="0 0 44 58" class="royal" aria-hidden="true"><path fill="currentColor" d="M2 55q0-14 14-16L7 27v-9h30v12l-9 9q14 3 14 16Z"/><path fill="#efc378" d="${crown}M12 21h20l-2 11-8 7-8-7zM9 42l13 11 13-11-13 5Z"/><path stroke="#362c30" stroke-width="2" d="M15 26h4m6 0h4m-10 6h6"/></svg>`;
}
const fronts = seq(52).map((c) => {
  const s = signs[suit(c)],
    r = rank(c),
    index = '<span class="corner">' + ranks[r] + "<i>" + s + "</i></span>";
  const center =
    r >= 9 && r <= 11
      ? court(r)
      : '<span class="pips">' +
        pips[(r + 1) % 13]
          .map(
            (n) =>
              `<i style="left:${(n % 3) * 50}%;top:${(Math.floor(n / 3) * 100) / 6}%">${s}</i>`,
          )
          .join("") +
        "</span>";
  return index + center + index;
});
export function card(c, a = null, cls = "", attrs = "") {
  const back = c < 0;
  if (!back) attrs += ' data-piece="card' + c + '"';
  return btn(
    back ? "" : fronts[c],
    a,
    "playing " +
      (back ? "reverse" : red(c) ? "red" : "black") +
      (rank(c) === 12 ? " ace" : "") +
      " " +
      cls,
    'aria-label="' + (back ? "Kapalı kart" : face(c)) + '" ' + attrs,
  );
}
export const hand = (h, fn = () => null, cls = "", mark = () => "") =>
  `<div class="hand ${cls}" style="--n:${Math.max(1, h.length)}">${h.map((c, i) => card(c, fn(c, i), mark(c, i), 'data-index="' + i + '"')).join("")}</div>`;
export const tag = (t) => '<span class="tag">' + t + "</span>";
export const points = (n) => (n > 0 ? "+" : "") + n;
export function result(v) {
  const high = Math.max(...v.end),
    ties = v.end.filter((x) => x === high).length;
  return high === v.end[v.p]
    ? ties === v.end.length
      ? "Berabere"
      : ties > 1
        ? "Liderliği paylaştın"
        : "Kazandın!"
    : v.names[v.end.indexOf(high)] + " kazandı.";
}
