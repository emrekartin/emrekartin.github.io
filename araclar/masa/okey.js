import {
  seq,
  pick,
  shuffle,
  sum,
  rank,
  suit,
  btn,
  local,
  primary,
  seat,
  tag,
  panel,
  bar,
  note,
  result,
} from "./shared.js?v=3";
// 106 physical tiles, two copies of each face. The false joker has the literal value of the wild face.
const face = (id) => id % 53;
const value = (id, w) => (face(id) === 52 ? w : face(id) === w ? -1 : face(id));
const templates = [];
for (let n = 0; n < 13; n++) {
  const all = seq(4).map((c) => c * 13 + n);
  templates.push(all, ...all.map((x) => all.filter((y) => y !== x)));
}
// Runs of six or more split into runs of 3–5. A one can follow thirteen only at the end.
for (let c = 0; c < 4; c++)
  for (let n = 3; n <= 5; n++)
    for (let first = 0; first + n <= 14; first++)
      templates.push(seq(n).map((i) => c * 13 + ((first + i) % 13)));
const pop = (x) => {
  let n = 0;
  for (; x; x &= x - 1) n++;
  return n;
};
export function groupTiles(h, w) {
  const values = h.map((id) => value(id, w)),
    by = seq(52).map(() => []),
    jokers = [];
  values.forEach((v, i) => (v === -1 ? jokers : by[v]).push(i));
  const groups = h.map(() => []),
    seen = new Set();
  // Enumerate legal melds including alternate uses of a joker and duplicate copies.
  for (const t of templates) {
    if (t.filter((v) => !by[v].length).length > jokers.length) continue;
    function build(mask, list) {
      if (list.length === t.length) {
        if (seen.has(mask)) return;
        seen.add(mask);
        for (const i of list) groups[i].push({ mask, list });
        return;
      }
      for (const j of by[t[list.length]].concat(jokers))
        if (!(mask & (1 << j))) build(mask | (1 << j), list.concat(j));
    }
    build(0, []);
  }
  const memo = new Map();
  function best(mask) {
    if (!mask) return { count: 0, sets: [] };
    if (memo.has(mask)) return memo.get(mask);
    const i = 31 - Math.clz32(mask & -mask);
    let answer = best(mask ^ (1 << i));
    for (const g of groups[i]) {
      if ((mask & g.mask) !== g.mask) continue;
      const next = best(mask ^ g.mask),
        count = g.list.length + next.count;
      if (count > answer.count)
        answer = { count, sets: [g.list, ...next.sets] };
      if (count === pop(mask)) break;
    }
    memo.set(mask, answer);
    return answer;
  }
  const { sets, count } = best((1 << h.length) - 1);
  const pairs = by.filter((a) => a.length === 2).map((a) => a.slice());
  const single = by.filter((a) => a.length === 1).flat();
  for (const j of jokers) {
    if (single.length) pairs.push([single.pop(), j]);
    else single.push(j);
  }
  const physical = (a) => a.map((set) => set.map((i) => h[i]));
  return {
    groups: physical(sets),
    pairs: physical(pairs),
    count,
    win: h.length === 14 && (count === 14 || pairs.length === 7),
  };
}
function utility(h, w, id) {
  const v = value(id, w);
  if (v === -1) return 200;
  return sum(
    h.map((x) => {
      const d = value(x, w);
      if (v === d) return 1;
      if (d < 0) return 0;
      if (rank(d) === rank(v)) return 4;
      if (suit(d) !== suit(v)) return 0;
      const dist = Math.abs(v - d);
      return dist === 1 || dist === 12 ? 4 : dist === 2 ? 2 : 0;
    }),
  );
}
function tile(id, w, action = null, cls = "", attrs = "") {
  if (id == null)
    return btn(
      "",
      action,
      "tile space " + cls,
      attrs + ' aria-label="Boş yer"',
    );
  const f = face(id),
    c = suit(f),
    wild = f === w;
  const symbol = f === 52 ? "★" : rank(f) + 1;
  return btn(
    "<b>" + symbol + "</b><i>" + "●◆▲■✦"[c] + "</i>",
    action,
    "tile color" + c + " " + (wild ? "wild " : "") + cls,
    attrs +
      ' aria-label="' +
      (f === 52
        ? "Sahte okey"
        : ["Siyah", "Kırmızı", "Mavi", "Sarı"][c] +
          " " +
          symbol +
          (wild ? " okey" : "")) +
      '"',
  );
}
function arrange(h, mode, w) {
  const cmp =
    mode === "numbers"
      ? (a, b) => rank(face(a)) - rank(face(b)) || face(a) - face(b)
      : (a, b) => face(a) - face(b);
  const out = h.slice().sort(cmp);
  if (!["groups", "pairs"].includes(mode)) return out;
  const sets = groupTiles(h, w)[mode],
    left = out.filter((id) => !sets.flat().includes(id)),
    rows = [[], []];
  let gaps = 18 - h.length;
  for (const set of sets.slice().sort((a, b) => b.length - a.length)) {
    const row = rows.find((r) => 9 - r.length >= set.length);
    if (!row) {
      left.push(...set);
      continue;
    }
    row.push(...set);
    if (row.length < 9 && gaps) {
      row.push(null);
      gaps--;
    }
  }
  for (const r of rows) while (r.length < 9) r.push(left.shift() ?? null);
  return rows.flat();
}
const okey = {
  players: 4,
  pace: 435,
  rules:
    "<strong>Bir taş çek, bir taş at.</strong> İlk oyuncu 15 taşla başlar. Sıran geldiğinde ortadan veya solundaki son atılan taştan al. Istakanda bir taşa dokun ve Taşı at düğmesine bas. Taşları sürükleyebilir veya seçip başka bir yere dokunarak değiştirebilirsin.|<strong>Perler</strong> Aynı renkte ardışık en az üç sayı veya aynı sayının farklı renkleri. 12-13-1 geçerli, 13-1-2 geçersiz. 14 taşı perlere ya da yedi çifte tamamlayıp fazlayı attığında otomatik bitersin.|<strong>Okey</strong> Göstergenin bir üstü, 13 ise 1. Altın çerçeveli taş her değere geçer. Yıldızlı sahte okey yalnız okeyin basılı değeridir. Normal bitiş 1, çift veya okey atarak bitiş 2 puan.",
  deal(round) {
    const bag = shuffle(seq(106)),
      indicator = face(
        bag.splice(
          bag.findIndex((x) => face(x) !== 52),
          1,
        )[0],
      ),
      w = indicator - rank(indicator) + ((indicator + 1) % 13);
    const hands = seq(4).map(() => bag.splice(0, 14)),
      turn = (round - 1) % 4;
    hands[turn].push(bag.pop());
    return {
      bag,
      hands,
      turn,
      w,
      indicator,
      discards: [[], [], [], []],
      log: "İlk oyuncu taş atacak.",
    };
  },
  moves(s) {
    const p = s.turn;
    return s.hands[p].length === 15
      ? s.hands[p].map((id) => "out" + id)
      : ["draw", ...(s.discards[(p + 3) % 4].length ? ["take"] : [])];
  },
  apply(s, m) {
    const p = s.turn,
      h = s.hands[p];
    s.actor = p;
    if (m === "take" || m === "draw") {
      h.push(m === "draw" ? s.bag.pop() : s.discards[(p + 3) % 4].pop());
      s.log = m === "draw" ? "Ortadan çekti." : "Yerden aldı.";
      s.fx = "flip";
      return;
    }
    const id = +m.slice(3);
    h.splice(h.indexOf(id), 1);
    s.discards[p].push(id);
    const test = groupTiles(h, s.w);
    s.log = "Taş attı.";
    if (test.win) {
      s.end = [0, 0, 0, 0];
      s.end[p] = test.pairs.length === 7 || face(id) === s.w ? 2 : 1;
      s.finish = test.pairs.length === 7 ? test.pairs : test.groups;
    } else if (!s.bag.length) s.end = [0, 0, 0, 0];
    else s.turn = (p + 1) % 4;
  },
  bot(s, a) {
    const h = s.hands[s.turn],
      w = s.w;
    if (a.includes("draw")) {
      const last = s.discards[(s.turn + 3) % 4].at(-1);
      if (last == null || s.bag.length === 1) return "draw";
      const after = groupTiles(h.concat(last), w);
      return face(last) === w ||
        (after.count > groupTiles(h, w).count &&
          after.groups.flat().includes(last))
        ? "take"
        : "draw";
    }
    const info = groupTiles(h, w),
      usePairs = info.pairs.length >= 5;
    const used = (usePairs ? info.pairs : info.groups).flat();
    if (info.count >= 14 || info.pairs.length >= 7) {
      const win = h.find(
        (id) =>
          groupTiles(
            h.filter((i) => i !== id),
            w,
          ).win,
      );
      if (win != null) return "out" + win;
    }
    const scores = h.map(
      (id) => (used.includes(id) ? 30 : 0) + utility(h, w, id) + Math.random(),
    );
    return "out" + h[scores.indexOf(Math.min(...scores))];
  },
  project(s, p) {
    return {
      h: s.hands[p].slice(),
      n: s.bag.length,
      w: s.w,
      indicator: s.indicator,
      discards: s.discards.map((a) => a.at(-1) ?? null),
      actor: s.actor ?? null,
      log: s.log,
      finish: s.finish ?? null,
    };
  },
  reconcile(v, u, old) {
    if (!u.order) u.order = arrange(v.h, "color", v.w);
    u.order = seq(18).map((i) =>
      v.h.includes(u.order[i]) ? u.order[i] : null,
    );
    for (const id of v.h)
      if (!u.order.includes(id)) {
        const target =
          u.order[u.receive] === null ? u.receive : u.order.indexOf(null);
        u.order[target] = id;
        delete u.receive;
        u.drawn = id;
        u.chosen = null;
      }
    if (!v.h.includes(u.chosen)) u.chosen = null;
  },
  local(v, u, k, toast) {
    if (["color", "numbers", "groups", "pairs"].includes(k)) {
      u.order = arrange(v.h, k, v.w);
      while (u.order.length < 18) u.order.push(null);
      u.chosen = u.drawn = null;
      return;
    }
    u.drawn = null;
    const [type, x, y] = k.split(":");
    if (type === "receive") {
      if (
        (x === "draw" || x === "take") &&
        v.legal.includes(x) &&
        u.order[+y] === null
      ) {
        u.receive = +y;
        return x;
      }
      return;
    }
    let a = type === "drop" ? +x : u.order.indexOf(u.chosen),
      b = type === "drop" ? +y : +x;
    if (type === "drop" && y === "discard") {
      if (v.legal.includes("out" + u.order[a])) return "out" + u.order[a];
      return toast(
        "Taş atmak için sıra sende olmalı ve elinde 15 taş bulunmalı.",
      );
    }
    if (type === "drop" || u.chosen != null) {
      if (a !== b) [u.order[a], u.order[b]] = [u.order[b], u.order[a]];
      u.chosen = null;
    } else u.chosen = u.order[b];
  },
  view(v, u) {
    const { p, w, h, discards: d } = v,
      left = (p + 3) % 4;
    const can = (m) => (v.legal.includes(m) ? m : null);
    const player = (i) =>
      '<div class="tile-player">' +
      seat(v, i) +
      tile(
        d[i],
        w,
        i === left ? can("take") : null,
        v.actor === i ? "recent" : "",
        'data-discard="' + i + '"',
      ) +
      "</div>";
    const table =
      '<div class="ok-table">' +
      player((p + 2) % 4) +
      player(left) +
      '<div class="bank"><div>' +
      tile(v.indicator, w) +
      "Gösterge</div><div>" +
      tile(w, w) +
      "Okey</div><div>" +
      btn(v.n, can("draw"), "tile closed") +
      "Deste</div></div>" +
      player((p + 1) % 4) +
      "</div>";
    const rack =
      '<div class="rack">' +
      u.order
        .map((id, i) =>
          tile(
            id,
            w,
            "@slot:" + i,
            u.chosen === id && id != null
              ? "picked"
              : id === u.drawn
                ? "fresh"
                : "",
            (id != null ? 'data-piece="tile' + id + '" ' : "") +
              'data-slot="' +
              i +
              '" ' +
              (id != null ? 'data-grab="' + i + '"' : ""),
          ),
        )
        .join("") +
      "</div>";
    const msg = v.end
      ? v.finish
        ? result(v)
        : "Deste bitti · Berabere"
      : !v.legal.length
        ? "Hamle bekleniyor."
        : can("draw")
          ? "Istakaya taş sürükle veya çek."
          : u.chosen != null
            ? "Yerini değiştir veya taşı at."
            : "Taşı seç veya atma alanına sürükle.";
    const action = can("draw")
      ? bar(btn("Soldan al", can("take")), primary("Desteden çek", "draw"))
      : v.legal.length
        ? bar(
            btn(
              "Taşı at",
              can("out" + u.chosen),
              "primary",
              'data-slot="discard"',
            ),
          )
        : "";
    const won = v.finish
      ? '<div class="finish">' +
        v.finish
          .map(
            (set) => "<div>" + set.map((id) => tile(id, w)).join("") + "</div>",
          )
          .join("") +
        "</div>"
      : "";
    return panel(
      v,
      msg,
      table +
        '<div class="my-discard" data-slot="discard">' +
        "<small>" +
        (h.length === 15 ? "Buraya at" : "Son attığın") +
        "</small>" +
        tile(
          d[p],
          w,
          null,
          "",
          'data-discard="' + p + '" aria-description="Attığın son taş"',
        ) +
        note(
          v.actor === v.p
            ? {
                "Ortadan çekti.": "Ortadan çektin.",
                "Yerden aldı.": "Yerden aldın.",
                "Taş attı.": "Taş attın.",
              }[v.log] || ""
            : (v.actor != null ? v.names[v.actor] + " · " : "") + v.log,
        ) +
        "</div>" +
        won +
        '<div class="seatline">' +
        seat(v, p, h.length + " taş") +
        bar(
          local("Renk", "color"),
          local("Sayı", "numbers"),
          local("Per", "groups"),
          local("Çift", "pairs"),
        ) +
        "</div>" +
        rack,
      action,
    );
  },
};
export const games = { okey };
