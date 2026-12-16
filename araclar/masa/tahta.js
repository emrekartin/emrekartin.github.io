import {
  seq,
  sum,
  rand,
  pick,
  btn,
  local,
  primary,
  seat,
  bar,
  panel,
  tag,
  note,
  result,
} from "./shared.js?v=3";
const roll = () => [1 + rand(6), 1 + rand(6)];
const die = (d) =>
  '<i class="die d' +
  d +
  '" aria-label="Zar ' +
  d +
  '">' +
  seq(d)
    .map(() => "<b></b>")
    .join("") +
  "</i>";
const dice = (rolled, remaining) => {
  const used =
    rolled.length && rolled[0] === rolled[1]
      ? [...rolled, ...rolled]
      : rolled.slice();
  for (const d of remaining) used.splice(used.indexOf(d), 1);
  return (
    '<div class="dice">' +
    remaining.map(die).join("") +
    used.map((d) => '<span class="spent">' + die(d) + "</span>").join("") +
    "</div>"
  );
};
const piece = (dark, n = "") =>
  '<i class="man ' + (dark ? "ebony" : "ivory") + '">' + n + "</i>";
const row = (v, i, detail, extra) =>
  '<div class="seatline">' + seat(v, i, detail) + tag(extra) + "</div>";
// Distances count down to zero for both players. 25 holds captured checkers.
export function moves(a, b, dice) {
  let best = 0,
    out = [];
  for (const d of new Set(dice)) {
    const left = dice.slice();
    left.splice(left.indexOf(d), 1);
    const far = a.findLastIndex(Boolean);
    for (let i = far; i > 0; i--) {
      if (!a[i] || (a[25] && i != 25)) continue;
      const to = Math.max(0, i - d);
      if ((!to && (far > 6 || (i < d && i != far))) || (to && b[25 - to] > 1))
        continue;
      const x = a.slice(),
        y = b.slice();
      x[i]--;
      if (to) x[to]++;
      const hit = to && y[25 - to];
      if (hit) {
        y[25 - to]--;
        y[25]++;
      }
      const length = 1 + (left.length ? moves(x, y, left)[0]?.length || 0 : 0);
      if (length > best) {
        best = length;
        out = [];
      }
      if (length == best) out.push({ i, to, d, x, y, left, length, hit });
    }
  }
  return best == 1
    ? out.filter((m) => m.d == Math.max(...out.map((o) => o.d)))
    : out;
}
function start() {
  const a = Array(26).fill(0);
  a[6] = 5;
  a[8] = 3;
  a[13] = 5;
  a[24] = 2;
  return a;
}
const code = (m) => m.i + ":" + m.to;
const list = (s) => moves(s.b[s.turn], s.b[1 - s.turn], s.dice);
const pip = (a) => sum(a.map((n, i) => n * i));
// Compare reachable end positions, including the second die. An exposed
// checker costs more when it is within direct range of several enemy points.
function assess(a, b) {
  let value = 0.4 * pip(b) - pip(a) + 3 * b[25] - a[25] * 7;
  for (let i = 1; i <= 24; i++) {
    if (!a[i]) continue;
    value -= a[i] * (i > 18 ? 6 : i > 12 ? 3 : i > 6 ? 2 : 0);
    if (a[i] === 1) {
      let hits = 0;
      for (let d = 1; d <= 6; d++) {
        const attacker = 25 - i + d;
        if (attacker > 25) break;
        if (b[attacker] && (!b[25] || attacker === 25)) hits++;
      }
      value -= Math.min(hits, 3) * (26 - i) * 0.21;
    } else {
      if (i <= 6) value += 5;
      if (a[i - 1] >= 2) value += 2;
      if (a[i] > 4) value -= a[i] - 4;
    }
  }
  return value;
}
function evaluate(m) {
  if (m.length <= 1) return assess(m.x, m.y);
  return Math.max(...moves(m.x, m.y, m.left).map(evaluate));
}
export const tavla = {
  pace: 550,
  rules:
    "<strong>Fildişi pullar senin.</strong> Üst sağdan sola, sonra altta sağa doğru 24’ten 1’e ilerle. Zar at, pulu ve parlayan hedefi seç veya sürükle. Turu bitirmeden geri alabilirsin.|<strong>Kırma</strong> Tek rakip pulu kırılır. İki veya fazlası kapıdır. Kırık pul varsa önce ortadan giriş yap. Çift zarda dört hamle oynanır. Mümkünse iki zarı da, yalnız biri oynanabiliyorsa büyüğünü kullan.|<strong>Toplama</strong> Hepsi son altı hanedeyken pullarını dışarı al. Büyük zarı sadece en gerideki pul için kullanabilirsin. Rakip hiç toplamadan bitirirsen mars, 2 puan.",
  deal(round) {
    return {
      b: [start(), start()],
      turn: (round - 1) % 2,
      dice: [],
      rolled: [],
      history: [],
      last: null,
    };
  },
  moves(s) {
    if (!s.rolled.length) return ["roll"];
    const ms = list(s);
    const a = ms.length ? ms.map(code) : ["finish"];
    if (s.history.length) a.push("undo");
    return a;
  },
  apply(s, m) {
    const p = s.turn;
    if (m === "roll") {
      const d = roll();
      s.rolled = d;
      s.dice = d[0] === d[1] ? [...d, ...d] : d.slice();
      s.last = null;
      s.fx = "open";
      return;
    }
    if (m === "undo") {
      Object.assign(s, s.history.pop());
      return;
    }
    if (m === "finish") {
      s.turn = 1 - p;
      s.dice = [];
      s.rolled = [];
      s.history = [];
      s.fx = "turn";
      return;
    }
    const move = list(s).find((x) => code(x) === m);
    s.history.push({ b: s.b.slice(), dice: s.dice, last: s.last });
    s.b[p] = move.x;
    s.b[1 - p] = move.y;
    s.dice = move.left;
    s.last = { p, i: move.i, to: move.to, hit: !!move.hit, d: move.d };
    if (move.hit) s.fx = "kick";
    if (!sum(move.x)) {
      s.end = [0, 0];
      s.end[p] = sum(move.y) === 15 ? 2 : 1;
    }
  },
  bot(s, a) {
    if (["roll", "finish"].includes(a[0])) return a[0];
    const ms = list(s);
    const scores = ms.map(evaluate);
    return code(ms[scores.indexOf(Math.max(...scores))]);
  },
  project(s) {
    return { b: s.b, dice: s.dice, rolled: s.rolled, last: s.last };
  },
  local(v, u, k, toast) {
    const [op, src, dst] = k.split(":");
    if (op === "drop") {
      const move = src + ":" + dst;
      if (v.legal.includes(move)) return move;
      toast("Bu pul o haneye gidemez.");
      return;
    }
    if (k === "cancel") {
      u.from = null;
      return;
    }
    const i = +k;
    const from = v.b[v.p][25] ? 25 : u.from;
    if (from && v.legal.includes(from + ":" + i)) return from + ":" + i;
    u.from = u.from === i ? null : i;
  },
  view(v, u) {
    const p = v.p,
      q = 1 - p,
      a = v.b[p],
      b = v.b[q],
      mine = p === v.turn,
      from = mine && a[25] ? 25 : u.from;
    const has = (m) => v.legal.includes(m);
    function point(i) {
      const dark = !a[i],
        n = a[i] || b[25 - i],
        src = v.legal.some((k) => k.startsWith(i + ":")),
        dest = has(from + ":" + i);
      const count = Math.min(5, n);
      const men = seq(count)
        .map((j) => piece(dark, n > 5 && j === 4 ? n : ""))
        .join("");
      const recent =
        v.last && i === (v.last.p === p ? v.last.to : 25 - v.last.to);
      return local(
        "<span>" + i + "</span>" + men,
        i,
        "point " +
          (i % 2 ? "oak " : "rust ") +
          (from === i ? "selected " : "") +
          (dest ? "target " : "") +
          (src ? "movable " : "") +
          (recent ? "latest" : ""),
        'data-slot="' +
          i +
          '" ' +
          (src ? 'data-grab="' + i + '" ' : "") +
          'aria-label="Hane ' +
          i +
          " · " +
          n +
          (dark ? " siyah" : " beyaz") +
          '" ' +
          (!src && !dest ? "disabled" : ""),
      );
    }
    const rank = (ns, cls) =>
      '<div class="track ' + cls + '">' + ns.map(point).join("") + "</div>";
    const out = (i) => 15 - sum(v.b[i]);
    const side = (i) =>
      row(
        v,
        i,
        "Kalan mesafe · " + pip(v.b[i]),
        "Kırık " + v.b[i][25] + "  ·  Toplanan " + out(i) + "/15",
      );
    const center =
      '<div class="bridge">' +
      (b[25] ? piece(true, b[25]) : "") +
      (a[25] ? '<span data-grab="25">' + piece(false, a[25]) + "</span>" : "") +
      "</div>";
    const board =
      '<div class="wood"><div class="backgammon">' +
      rank(
        seq(12).map((i) => 13 + i),
        "north",
      ) +
      rank(
        seq(12).map((i) => 12 - i),
        "south",
      ) +
      center +
      "</div></div>";
    const finish = has("finish"),
      off = has(from + ":0");
    const label = v.end
      ? (v.end[p] === 2 ? "Mars! " : "") + result(v)
      : !mine
        ? "Rakip oynuyor."
        : has("roll")
          ? "24’ten 1’e doğru ilerle."
          : finish
            ? v.dice.length
              ? "Geçerli hamle kalmadı."
              : "Tüm zarları kullandın."
            : a[25]
              ? "Kırık pul için giriş seç."
              : from
                ? "Parlayan hedefi seç."
                : "Bir pul seç veya sürükle.";
    const last = v.last;
    const square = (i) => (last.p === p ? i : 25 - i);
    const rollInfo = last
      ? (last.i === 25 ? "Kırık" : square(last.i)) +
        " → " +
        (last.to ? square(last.to) : "Dışarı") +
        (last.hit ? " · Pul kırıldı" : "")
      : "";
    return panel(
      v,
      label,
      side(q) + board + side(p),
      v.end
        ? ""
        : bar(
            dice(v.rolled, v.dice),
            has("roll") ? primary("Zar at", "roll") : "",
            has("undo") ? btn("Geri al", "undo") : "",
            finish ? primary("Turu bitir", "finish") : "",
            !finish && mine && a.slice(7).every((n) => !n)
              ? btn("Topla", off ? "@0" : null, "primary", 'data-slot="0"')
              : "",
            !mine ? "" : from && from !== 25 ? local("İptal", "cancel") : "",
          ),
      note(rollInfo || "Sen · Beyaz   /   Rakip · Siyah"),
    );
  },
};
function lanes() {
  return [2, 2, 2, 3, 3, 3];
}
const race = {
  rules:
    "<strong>Açma ve toplama</strong> Önce 15 pulunu aç, sonra hepsini topla. Rakamın altındaki koyu yerler tamamlanan pulları gösterir.|Zarları attıktan sonra hangi zarı önce kullanacağını seç. Hane boşsa en yakın küçük haneye inilir. Daha küçük dolu hane yoksa zar yanar. Çift geldiğinde ilgili hane tamamen boşalır. Aşama değişince sıra rakibe geçer.",
  deal(round) {
    return {
      b: [lanes(), lanes()],
      stage: [0, 0],
      dice: [],
      turn: (round - 1) % 2,
      last: null,
    };
  },
  moves: (s) => (s.dice.length ? [...new Set(s.dice.map(String))] : ["roll"]),
  apply(s, m) {
    if (m === "roll") {
      s.dice = roll();
      s.fx = "open";
      s.last = null;
      return;
    }
    const p = s.turn,
      a = s.b[p];
    let i = +m - 1;
    while (i >= 0 && !a[i]) i--;
    const double = s.dice[0] === s.dice[1];
    if (i >= 0) a[i] = double ? 0 : a[i] - 1;
    if (double) s.dice = [];
    else s.dice.splice(s.dice.indexOf(+m), 1);
    s.last = { i, p, d: +m };
    if (!sum(a)) {
      if (s.stage[p]) {
        s.end = [0, 0];
        s.end[p] = 1;
        return;
      }
      s.b[p] = lanes();
      s.stage[p] = 1;
      s.dice = [];
      s.fx = "match";
    }
    if (!s.dice.length) s.turn = 1 - p;
  },
  bot: (s, a) => pick(a),
  project: (s) => ({ b: s.b, stage: s.stage, dice: s.dice, last: s.last }),
  view(v) {
    function half(i) {
      const dark = i !== v.p,
        a = v.b[i];
      const playable = i === v.turn && v.legal.length && v.dice.length;
      return (
        row(v, i, v.stage[i] ? "Toplama" : "Açma", 15 - sum(a) + " / 15") +
        '<div class="lanes">' +
        a
          .map((n, j) => {
            const use =
              playable &&
              v.dice.find((d) => n && d > j && !sum(a.slice(j + 1, d)));
            return btn(
              "<strong>" +
                (j + 1) +
                "</strong>" +
                seq(lanes()[j])
                  .map((k) => (k < n ? piece(dark) : "<i></i>"))
                  .join(""),
              use ? String(use) : null,
              (use ? "active " : "") +
                (v.last?.i === j && v.last.p === i ? "latest" : ""),
            );
          })
          .join("") +
        "</div>"
      );
    }
    const last = v.last;
    const status = v.end
      ? result(v)
      : !v.legal.length
        ? "Rakip oynuyor."
        : v.dice.length
          ? "Zarı haneye sürükle veya seç."
          : "Önce aç, sonra topla.";
    return panel(
      v,
      status,
      half(1 - v.p) + half(v.p),
      v.end
        ? ""
        : bar(
            v.dice.length
              ? v.dice
                  .map((d) =>
                    btn(
                      die(d),
                      v.legal.includes(String(d)) ? String(d) : null,
                      "throw",
                    ),
                  )
                  .join("")
              : v.legal.length
                ? primary("Zar at", "roll")
                : "",
            last
              ? tag(
                  last.d +
                    " → " +
                    (last.i >= 0 ? last.i + 1 + ". hane" : "Boş"),
                )
              : "",
          ),
    );
  },
};
export const games = { tavla, "kiz-tavlasi": race };
