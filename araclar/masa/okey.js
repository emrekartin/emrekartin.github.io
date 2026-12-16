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
const columns = 10;
function arrange(h, mode, w) {
  const sets = groupTiles(h, w)[mode].sort((a, b) => b.length - a.length);
  const used = new Set(sets.flat());
  const left = h
    .filter((id) => !used.has(id))
    .sort((a, b) => face(a) - face(b));
  // Place whole sets before allocating gaps. Four pairs fit on a row
  // only when at least two of them share a boundary.
  const rows = [[], []],
    counts = [0, 0];
  for (const set of sets) {
    const i = counts[0] <= counts[1] ? 0 : 1;
    rows[i].push(set);
    counts[i] += set.length;
  }
  const split = Math.max(0, Math.ceil(h.length / 2) - counts[0]);
  return rows.flatMap((sets, i) => {
    const loose = i === 0 ? left.slice(0, split) : left.slice(split);
    if (loose.length) sets.push(loose);
    const gaps = columns - counts[i] - loose.length;
    const row = [];
    sets.forEach((set, j) => {
      if (j > 0 && j <= gaps) row.push(null);
      row.push(...set);
    });
    while (row.length < columns) row.push(null);
    return row;
  });
}

// Saved racks used either nine or eleven slots per row.
function resizeRack(order) {
  const width = order.length / 2;
  const overflow = [];
  const rack = [0, 1].flatMap((i) => {
    const start = i * width;
    const row = order.slice(start, start + Math.min(width, columns));
    while (row.length < columns) row.push(null);
    for (const id of order.slice(start + columns, start + width)) {
      if (id == null) continue;
      const free = row.lastIndexOf(null);
      if (free >= 0) row[free] = id;
      else overflow.push(id);
    }
    return row;
  });
  for (const id of overflow) rack[rack.indexOf(null)] = id;
  return rack;
}
const okey = {
  players: 4,
  pace: 435,
  rules:
    "<strong>Bir taş çek, bir taş at.</strong> İlk oyuncu 15 taşla başlar. Sıran geldiğinde ortadan veya solundaki son atılan taştan al. Atacağın taşı ıstakanın üstündeki kesik çizgili alana sürükleyip bırak. Istakada taşların yerini sürükleyerek veya önce taşa, sonra hedefe dokunarak değiştirebilirsin.|<strong>Seri</strong> aynı renkte ardışık en az üç taşı veya aynı sayının farklı renklerini bir araya getirir. 12-13-1 geçerli, 13-1-2 geçersiz. <strong>Çift</strong> aynı renk ve sayıdaki taşları yan yana dizer. 14 taşı serilere ya da yedi çifte tamamlayıp fazlayı attığında otomatik bitersin.|<strong>Okey</strong> Göstergenin bir üstü, 13 ise 1. Altın çerçeveli taş her değere geçer. Yıldızlı sahte okey yalnız okeyin basılı değeridir. Normal bitiş 1, çift veya okey atarak bitiş 2 puan.",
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
    if (!u.order) u.order = arrange(v.h, "groups", v.w);
    else if (u.order.length !== columns * 2) u.order = resizeRack(u.order);
    u.order = seq(columns * 2).map((i) =>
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
  local(v, u, k) {
    if (k === "groups" || k === "pairs") {
      u.order = arrange(v.h, k, v.w);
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
    if (type !== "drop" && type !== "slot") return;
    const a = type === "drop" ? +x : u.order.indexOf(u.chosen),
      b = type === "drop" ? +y : +x;
    if (type === "drop" && y === "discard") {
      const action = "out" + u.order[a];
      return v.legal.includes(action) ? action : undefined;
    }
    if (u.order[b] === undefined) return;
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
      '<div class="rack" style="--columns:' +
      columns +
      '">' +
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
          : "Atacağın taşı kesik çizgili alana sürükle.";
    const discarding = !v.end && h.length === 15 && v.legal.length > 0;
    const action = can("draw")
      ? bar(btn("Soldan al", can("take")), primary("Desteden çek", "draw"))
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
        (discarding
          ? '<div class="my-discard ready" data-slot="discard">'
          : '<div class="my-discard">') +
        tile(
          d[p],
          w,
          null,
          "",
          'data-discard="' + p + '" aria-description="Attığın son taş"',
        ) +
        (discarding
          ? "<strong>Taşı buraya bırak</strong>"
          : note(
              v.actor === v.p
                ? {
                    "Ortadan çekti.": "Ortadan çektin.",
                    "Yerden aldı.": "Yerden aldın.",
                    "Taş attı.": "Taş attın.",
                  }[v.log] || ""
                : (v.actor != null ? v.names[v.actor] + " · " : "") + v.log,
            )) +
        "</div>" +
        won +
        '<div class="seatline">' +
        seat(v, p, h.length + " taş") +
        bar(local("Seri", "groups"), local("Çift", "pairs")) +
        "</div>" +
        rack,
      action,
    );
  },
};
export const games = { okey };
