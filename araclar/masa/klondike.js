import {
  deck,
  rank,
  suit,
  red,
  signs,
  seq,
  sum,
  face,
  card,
  btn,
  tag,
  bar,
  primary,
  note,
} from "./shared.js?v=3";
const index = (c) => (rank(c) + 1) % 13;
export function deal() {
  const d = deck(),
    columns = seq(7).map((i) => d.splice(0, i + 1));
  return {
    piles: [...columns, [], [], [], [], d, []],
    down: seq(7),
    moves: 0,
    seconds: 0,
  };
}
export function accepts(s, p, i, to) {
  const hand = s.piles[p],
    dest = s.piles[to];
  if (
    p === to ||
    p === 11 ||
    to >= 11 ||
    !hand ||
    !dest ||
    i < 0 ||
    i >= hand.length ||
    i < (s.down[p] || 0) ||
    (p >= 7 && i !== hand.length - 1)
  )
    return false;
  const c = hand[i],
    last = dest.at(-1);
  if (to >= 7)
    return (
      i === hand.length - 1 && suit(c) === to - 7 && dest.length === index(c)
    );
  return dest.length
    ? red(last) !== red(c) && index(last) === index(c) + 1
    : index(c) === 12;
}
export function transfer(s, p, i, to) {
  if (!accepts(s, p, i, to)) return false;
  const from = s.piles[p];
  s.piles[to].push(...from.splice(i));
  if (p < 7 && s.down[p] && s.down[p] === from.length) s.down[p]--;
  return true;
}
const progress = (s) => sum(s.piles.slice(7, 11).map((h) => h.length));
function choices(s) {
  const a = [];
  for (const p of [12, ...seq(7)]) {
    const pile = s.piles[p];
    for (
      let i = p === 12 ? Math.max(0, pile.length - 1) : s.down[p];
      i < pile.length;
      i++
    ) {
      for (let to = 0; to <= 10; to++) {
        if (
          !accepts(s, p, i, to) ||
          (!i && p < 7 && to < 7 && !s.piles[to].length)
        )
          continue;
        const weight =
          (to >= 7 ? 6 : 0) +
          (p < 7 && i && s.down[p] === i ? 9 : 0) +
          (p === 12 ? 3 : 0);
        a.push({ p, i, to, weight });
      }
    }
  }
  return a.sort((a, b) => b.weight - a.weight);
}
export function mount({
  $,
  table,
  rules,
  reset,
  drag,
  motion,
  toast,
  confirmNew,
}) {
  rules(
    "<strong>Klondike · Tek kart</strong> Sol üstten kart aç. Alt sütunlarda siyah ve kırmızıyı değiştirerek papazdan asa doğru in. Boş sütunlara papaz veya papazla başlayan seri gelir.|Bir kartı veya seriyi sürükle ya da kartı seçip hedefe dokun. Seçili en üst karta tekrar dokunmak kartı uygunsa yukarı gönderir. Üstteki dört yuvayı aynı türde asla başlayıp papaza kadar doldur.|Geri al son hamleyi geri getirir. İpucu önerilen hamleyi işaretler. Tüm kapalı kartlar açıldığında otomatik bitirmeyi deneyebilirsin. Oyun bu tarayıcıda saklanır.",
  );
  const key = "ek-klondike-v2";
  let s = deal(),
    sel = null,
    hint = null,
    history = [],
    busy = false,
    job;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (
      saved?.piles.length === 13 &&
      saved.down.length === 7 &&
      new Set(saved.piles.flat()).size === 52
    )
      s = saved;
  } catch {}
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(s));
    } catch {}
  }
  function clock() {
    $("clock").textContent = [Math.floor(s.seconds / 60), s.seconds % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":");
  }
  setInterval(() => {
    if (!document.hidden && s.moves && progress(s) < 52 && !$("guide").open) {
      s.seconds++;
      clock();
      if (s.seconds % 5 === 0) save();
    }
  }, 1000);
  window.addEventListener("pagehide", save);
  function render(action, cue) {
    motion.capture();
    clock();
    const done = progress(s) === 52;
    $("undo").disabled = busy || !history.length;
    $("hint").disabled = busy || done;
    const h = s.piles;
    function item(p, i) {
      const c = h[p][i],
        hidden = i < s.down[p],
        key = p + ":" + i;
      const selected = sel?.p === p && i >= sel.i;
      const mark = selected
        ? " chosen"
        : hint?.p === p && i >= hint.i
          ? " suggested"
          : "";
      return card(
        hidden ? -1 : c,
        hidden ? null : key,
        mark,
        hidden ? "" : 'data-grab="' + key + '"',
      );
    }
    function pile(p) {
      const a = h[p],
        label = p < 7 ? "K" : signs[p - 7],
        empty = btn(
          label,
          p + ":0",
          "playing holder",
          'aria-label="Boş yuva ' + label + '"',
        );
      const glow =
        (sel && accepts(s, sel.p, sel.i, p)) || hint?.to === p
          ? " eligible"
          : "";
      return (
        '<div class="column' +
        glow +
        '" data-slot="' +
        p +
        '">' +
        (!a.length
          ? empty
          : p < 7
            ? a.map((_, i) => item(p, i)).join("")
            : item(p, a.length - 1)) +
        "</div>"
      );
    }
    const stock = h[11].length
      ? card(-1, "draw", "", "data-grab=draw") + tag(h[11].length)
      : btn(
          "↻",
          h[12].length ? "draw" : null,
          "playing holder",
          'aria-label="Desteyi çevir"',
        );
    const top =
      '<div class="sol-grid"><div class="source">' +
      stock +
      "</div>" +
      (h[12].length ? pile(12) : '<div class="column" data-slot="12"></div>') +
      "<div></div>" +
      seq(4)
        .map((i) => pile(i + 7))
        .join("") +
      "</div>";
    const goal = done
      ? "Tüm kartları topladın!"
      : sel
        ? "Parlayan hedeflerden birini seç."
        : "Kart seç veya desteden aç.";
    const auto = !s.down.some(Boolean) && !h[11].length && h[12].length <= 1;
    table.innerHTML =
      '<div class="strip" role="status">' +
      tag(s.moves + " hamle") +
      "<span>" +
      goal +
      "</span><strong>" +
      progress(s) +
      '/52</strong></div><div class="surface solo">' +
      top +
      '<div class="sol-grid lower">' +
      seq(7).map(pile).join("") +
      "</div></div>" +
      (done
        ? bar(primary("Yeni dağıt", "new"))
        : auto && !busy
          ? bar(primary("Otomatik topla", "auto"))
          : note("Boş sütuna yalnızca papaz gelir."));
    save();
    motion.play(action, busy, done, cue);
  }
  function remember() {
    history.push(structuredClone(s));
    if (history.length > 120) history.shift();
    s.moves++;
    sel = hint = null;
  }
  function move(p, i, to) {
    if (!accepts(s, p, i, to)) {
      toast("Bu karta uygun bir hedef seç.");
      return false;
    }
    remember();
    transfer(s, p, i, to);
    render("move", progress(s) === 52 ? "win" : to >= 7 ? "match" : "move");
    return true;
  }
  function auto() {
    const a = choices(s).find((x) => x.to >= 7);
    if (!a) {
      busy = false;
      render();
      if (progress(s) < 52) toast("Önce sütunları düzenle.");
      return;
    }
    busy = true;
    move(a.p, a.i, a.to);
    if (progress(s) === 52) {
      busy = false;
      $("undo").disabled = false;
    } else job = setTimeout(() => motion.after(auto), 205);
  }
  function fresh() {
    clearTimeout(job);
    motion.finish(true);
    busy = false;
    s = deal();
    sel = hint = null;
    history = [];
    render("deal", "flip");
  }
  reset.onclick = () =>
    s.moves && progress(s) < 52 ? confirmNew(fresh) : fresh();
  $("undo").onclick = () => {
    if (!history.length || busy) return;
    const seconds = s.seconds;
    s = history.pop();
    s.seconds = seconds;
    sel = hint = null;
    render("undo", "turn");
  };
  $("hint").onclick = () => {
    sel = null;
    const a = choices(s)[0];
    if (!a) {
      toast(
        s.piles[11].length
          ? "Desteden bir kart aç."
          : s.piles[12].length
            ? "Desteyi yeniden çevir."
            : "İlerlemek için geri almayı dene.",
      );
      return;
    }
    hint = a;
    render();
    toast(
      face(s.piles[a.p][a.i]) +
        " → " +
        (a.to >= 7 ? signs[a.to - 7] + " yuvası" : a.to + 1 + ". sütun"),
    );
  };
  function draw() {
    const piles = s.piles;
    remember();
    if (piles[11].length) piles[12].push(piles[11].pop());
    else piles[11].push(...piles[12].splice(0).reverse());
    render(piles[12].length ? "draw" : "recycle", "flip");
  }
  drag(
    table,
    motion,
    (source) => {
      if (busy) return;
      const options = new Map();
      const key = source.dataset.grab;
      const [p, i] = key.split(":").map(Number);
      for (const dst of table.querySelectorAll(".column[data-slot]")) {
        const to = +dst.dataset.slot;
        if (key === "draw" ? to === 12 : accepts(s, p, i, to))
          options.set(dst, to);
      }
      return options;
    },
    (to, source) => {
      if (source.dataset.grab === "draw") draw();
      else move(...source.dataset.grab.split(":").map(Number), to);
    },
  );
  table.onclick = (e) => {
    const k = e.target.closest("[data-act]")?.dataset.act;
    if (!k || busy || motion.busy) return;
    if (k === "new") return fresh();
    if (k === "auto") return auto();
    const piles = s.piles;
    if (k === "draw") return draw();
    hint = null;
    const [p, i] = k.split(":").map(Number);
    if (sel && accepts(s, sel.p, sel.i, p)) return move(sel.p, sel.i, p);
    if (!piles[p].length) {
      toast(p < 7 ? "Buraya papaz taşı." : "Aynı türden as ile başla.");
      return;
    }
    if (sel?.p === p && sel.i === i) {
      const to = suit(piles[p][i]) + 7;
      if (accepts(s, p, i, to)) return move(p, i, to);
      sel = null;
    } else sel = { p, i };
    render();
  };
  render(s.moves ? null : "deal");
}
