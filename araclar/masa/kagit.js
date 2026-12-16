import {
  seq,
  sum,
  rand,
  pick,
  deck,
  rank,
  suit,
  face,
  cover,
  hide,
  shuffle,
  btn,
  primary,
  local,
  seat,
  note,
  bar,
  panel,
  hand,
  card,
  tag,
  result,
} from "./shared.js?v=3";
const lane = (...a) => '<div class="seatline">' + a.join("") + "</div>";
const compare = (a, b, n = 1) => [Math.sign(a - b) * n, Math.sign(b - a) * n];
const stack = (n) =>
  '<div class="stock">' + (n ? card(-1) : "<span></span>") + tag(n) + "</div>";
const empty = '<div class="vacant"></div>';
const has = (v, a) => (v.legal.includes(a) ? a : null);
const count = (n) => seq(n).map(String);
const pistiValue = (c) =>
  c === 0 ? 2 : c === 21 ? 3 : [9, 12].includes(rank(c)) ? 1 : 0;
function dealFour(s) {
  s.hands = [s.deck.splice(0, 4), s.deck.splice(0, 4)];
}
function collect(s, p) {
  const score = sum(s.pile.map(pistiValue));
  s.points[p] += score;
  s.taken[p] += s.pile.length;
  s.pile = [];
  s.last = p;
  return score;
}
const pisti = {
  rules:
    "<strong>Hedef</strong> Masanın en üstündeki kartla aynı değeri veya valeyi oyna. Yerdekileri alırsın. Tek kartı eşlemek 10, tek valeyi valeyle almak 20 puan.|As ve vale 1, sinek ikilisi 2, karo onlusu 3 puan. En çok kartı alan 3 puan daha alır. Son kalan kartlar en son toplayana gider. Her 52 kartlık elde ilk oyuncu değişir.",
  deal(round) {
    const d = deck();
    const pile = d.splice(0, 3);
    pile.push(
      d.splice(
        d.findIndex((c) => rank(c) !== 9),
        1,
      )[0],
    );
    const s = {
      deck: d,
      pile,
      turn: (round - 1) % 2,
      last: null,
      taken: [0, 0],
      points: [0, 0],
      bonuses: [0, 0],
      seen: [pile[3]],
      log: "İlk kartını oyna.",
    };
    dealFour(s);
    return s;
  },
  moves: (s) => count(s.hands[s.turn].length),
  delay: (s) => (s.capture != null ? 950 : s.refill ? 550 : 0),
  apply(s, m) {
    if (m === "auto") {
      if (s.capture != null) {
        const p = s.capture,
          score = collect(s, p);
        s.log = "Toplanan kartlar · " + (score + s.bonus) + " puan";
        s.capture = null;
        s.fx = "match";
      }
      if (s.refill) {
        s.refill = false;
        if (s.deck.length) {
          dealFour(s);
          s.fx = "flip";
        } else {
          if (s.last !== null) collect(s, s.last);
          if (s.taken[0] !== s.taken[1])
            s.points[+(s.taken[1] > s.taken[0])] += 3;
          s.end = s.points.slice();
        }
      }
      return;
    }
    const p = s.turn,
      c = s.hands[p].splice(+m, 1)[0],
      same = rank(c) === rank(s.pile.at(-1));
    s.bonus = 0;
    if (s.pile.length && (same || rank(c) === 9)) {
      s.capture = p;
      if (s.pile.length === 1 && same) {
        s.bonus = rank(c) === 9 ? 20 : 10;
        s.points[p] += s.bonus;
        s.bonuses[p] += s.bonus;
      }
    }
    s.seen.push(c);
    s.pile.push(c);
    s.turn = 1 - p;
    s.log =
      face(c) +
      (s.bonus
        ? " · Pişti! +" + s.bonus
        : s.capture != null
          ? " · Masa alındı"
          : " oynandı");
    s.refill = s.hands.every((a) => !a.length);
  },
  bot(s) {
    const h = s.hands[s.turn],
      top = s.pile.at(-1);
    const score = (c) =>
      rank(c) === rank(top)
        ? 80 + (rank(c) === 9 ? 1 : 2)
        : rank(c) === 9
          ? s.pile.length >= 2
            ? 40
            : -20
          : s.seen.filter((d) => rank(d) === rank(c)).length * 2 -
            pistiValue(c) * 3;
    return String(h.indexOf(h.slice().sort((a, b) => score(b) - score(a))[0]));
  },
  project(s, p) {
    return {
      hands: hide(s.hands, p),
      points: s.points.map((x, i) => (s.capture === i ? x - s.bonus : x)),
      taken: s.taken,
      bonuses: s.bonuses.map((x, i) => (s.capture === i ? x - s.bonus : x)),
      log: s.log,
      n: s.deck.length,
      size: s.pile.length,
      top: s.pile.at(-1) ?? null,
      prev: s.capture != null ? s.pile.at(-2) : null,
      capture: s.capture ?? null,
    };
  },
  view(v) {
    const { p, hands: h } = v,
      q = 1 - p;
    const player = (i) =>
      lane(
        seat(v, i, v.points[i] + " puan · " + v.taken[i] + " kart"),
        tag("Pişti +" + v.bonuses[i]),
      );
    const pile =
      v.top == null
        ? empty
        : '<div class="pile">' +
          (v.size > 1 ? card(v.prev ?? -1) : "") +
          card(v.top, null, "recent") +
          "</div>";
    const center =
      '<div class="middle">' +
      stack(v.n) +
      "<div>" +
      pile +
      tag(v.size + " kart") +
      "</div><span></span></div>";
    return panel(
      v,
      v.end
        ? result(v)
        : v.capture != null
          ? v.names[v.capture] + " · " + v.log
          : v.legal.length
            ? "Karta dokun veya ortaya sürükle."
            : v.busy
              ? "Yeni kartlar dağıtılıyor."
              : "Kart seçiyor…",
      player(q) +
        hand(h[q], undefined, "opponent") +
        center +
        player(p) +
        hand(h[p], (_, i) => has(v, String(i)), "mine"),
      "",
      note(v.end ? "Kart çoğunluğu ve kalan kartlar hesaba katıldı." : v.log),
    );
  },
};
function pairs(h) {
  const seen = [];
  for (const c of h) {
    const i = seen.findIndex((d) => rank(d) === rank(c));
    if (i < 0) seen.push(c);
    else seen.splice(i, 1);
  }
  return seen;
}
const papaz = {
  rules:
    "<strong>Papazı elinde tutma.</strong> Üç papaz çıkarılır, kalan kartlar dağıtılır ve aynı değerdeki çiftler ayrılır.|Rakibin kapalı kartlarından birini çek. Eş oluşturursan iki kart da gider. Her çekişten önce kartlar karışır. Önce elini bitiren kazanır.",
  deal(round) {
    const d = deck().filter((c) => rank(c) !== 11 || c === 50),
      hands = [pairs(d.splice(0, 25)), pairs(d)];
    if (hands.some((h) => !h.length)) return this.deal(round);
    return { hands, turn: (round - 1) % 2, log: "Çiftler ayrıldı." };
  },
  moves: (s) => count(s.hands[1 - s.turn].length),
  bot: (s, a) => pick(a),
  apply(s, m) {
    const p = s.turn,
      h = s.hands[p],
      other = s.hands[1 - p],
      c = other.splice(+m, 1)[0],
      pair = h.find((d) => rank(d) === rank(c));
    s.last = [c];
    if (pair != null) s.last.push(pair);
    s.actor = p;
    s.hands[p] = pairs(h.concat(c));
    s.turn = 1 - p;
    s.fx = pair != null ? "match" : "flip";
    if (!other.length || !s.hands[p].length)
      s.end = compare(s.hands[1].length, s.hands[0].length);
    // A draw index never corresponds to the visible order in the owner's hand.
    shuffle(s.hands[p]);
  },
  project: (s, p) => ({
    hands: s.end ? s.hands : hide(s.hands, p),
    last: s.last || [],
    actor: s.actor,
  }),
  view(v) {
    const p = v.p,
      q = 1 - p,
      h = v.hands;
    return panel(
      v,
      v.end
        ? result(v)
        : v.legal.length
          ? "Üstten bir kart seç veya eline sürükle."
          : "Rakip elinden kart çekiyor.",
      lane(
        seat(v, q, h[q].length + " kart"),
        tag("Kalan çift · " + (sum(h.map((a) => a.length)) - 1) / 2),
      ) +
        hand(h[q], (_, i) => has(v, String(i)), "choose") +
        '<div class="drawn">' +
        (v.last.length
          ? hand(v.last, undefined, "recent") +
            note(
              v.last.length === 2
                ? v.names[v.actor] + " · Çift ayrıldı"
                : v.actor === v.p
                  ? "Kart çektin."
                  : v.names[v.actor] + " kart çekti.",
            )
          : note("Tek papaz ♠ K")) +
        "</div>" +
        seat(v, p, h[p].length + " kart") +
        hand(h[p], undefined, "mine"),
    );
  },
};
export function strength(c, lead) {
  return rank(c) + (suit(c) === 3 ? 30 : suit(c) === suit(lead) ? 15 : 0);
}
export function legalTrick(hand, trick, trump) {
  if (!trick.length)
    return !trump && hand.some((c) => suit(c) !== 3)
      ? hand.filter((c) => suit(c) !== 3)
      : hand;
  let follow = hand.filter((c) => suit(c) === suit(trick[0]));
  if (!follow.length) follow = hand.filter((c) => suit(c) === 3);
  if (!follow.length) return hand;
  const higher = follow.filter(
    (c) =>
      strength(c, trick[0]) >
      Math.max(...trick.map((d) => strength(d, trick[0]))),
  );
  return higher.length ? higher : follow;
}
const batak = {
  players: 4,
  pace: 540,
  rules:
    "<strong>Koz maça · 4 kişi</strong> Kaç el alacağını söyle. Hedefi tutturursan aldığın her el 1 puan, batarsan hedefin kadar eksi puan alırsın. 13 el sonunda en yüksek puan kazanır.|Açılan türü takip et, mümkünse geç. O tür yoksa maça at, varsa daha büyük kozla kes. Koz kırılmadan yalnızca maçan kaldıysa maça açabilirsin. Bir sonraki eli kazanan açar.",
  deal(round) {
    const d = deck(),
      turn = (round - 1) % 4;
    return {
      turn,
      lead: turn,
      hands: seq(4).map(() => d.splice(0, 13).sort((a, b) => a - b)),
      wins: [0, 0, 0, 0],
      bids: [0, 0, 0, 0],
      trick: [],
      trump: false,
    };
  },
  delay: (s) => (s.trick.length === 4 ? 1550 : 0),
  moves(s) {
    return !s.bids[s.turn]
      ? seq(13).map((i) => String(i + 1))
      : legalTrick(s.hands[s.turn], s.trick, s.trump).map(String);
  },
  apply(s, m) {
    if (m === "auto") {
      if (!s.hands[0].length) {
        s.trick = [];
        s.end = s.wins.map((n, i) => (n >= s.bids[i] ? n : -s.bids[i]));
        return;
      }
      s.trick = [];
      s.lead = s.turn;
      s.fx = "flip";
      return;
    }
    const p = s.turn;
    if (!s.bids[p]) s.bids[p] = +m;
    else {
      const c = +m;
      s.hands[p].splice(s.hands[p].indexOf(c), 1);
      s.trick.push(c);
      if (suit(c) === 3) s.trump = true;
      if (s.trick.length === 4) {
        const values = s.trick.map((x) => strength(x, s.trick[0]));
        s.turn = (s.lead + values.indexOf(Math.max(...values))) % 4;
        s.wins[s.turn]++;
        s.fx = "match";
        return;
      }
    }
    s.turn = (p + 1) % 4;
  },
  bot(s, a) {
    const h = s.hands[s.turn];
    if (!s.bids[s.turn])
      return String(
        Math.max(
          1,
          Math.round(
            sum(
              h.map((c) =>
                suit(c) === 3
                  ? 0.42 + rank(c) * 0.045
                  : rank(c) === 12
                    ? 0.95
                    : rank(c) === 11
                      ? 0.5
                      : 0,
              ),
            ),
          ),
        ),
      );
    const options = a
      .map(Number)
      .sort((x, y) => strength(x, s.trick[0]) - strength(y, s.trick[0]));
    if (!s.trick.length)
      return String(options.find((x) => rank(x) === 12) ?? options[0]);
    const best = Math.max(...s.trick.map((x) => strength(x, s.trick[0])));
    const can = options.filter((x) => strength(x, s.trick[0]) > best);
    return String(
      can.length && s.trick.length < 2 && suit(can[0]) !== 3
        ? can.at(-1)
        : options[0],
    );
  },
  project: (s, p) => ({
    h: s.hands[p],
    trick: s.trick,
    lead: s.lead,
    wins: s.wins,
    bids: s.bids,
    trump: s.trump,
  }),
  local(v, ui, k) {
    if (k === "plus" || k === "minus")
      ui.bid = Math.max(
        1,
        Math.min(13, (ui.bid || 3) + (k === "plus" ? 1 : -1)),
      );
  },
  view(v, u) {
    const p = v.p,
      h = v.h,
      bid = !v.bids[p],
      choosing = v.bids.includes(0),
      n = sum(v.wins);
    function player(j) {
      const i = (p + j) % 4;
      const won = v.wins[i] - (v.trick.length === 4 && i === v.turn ? 1 : 0);
      return seat(v, i, won + " / " + (v.bids[i] || "–") + " el");
    }
    const trick =
      '<div class="cross">' +
      v.trick
        .map((c, i) =>
          card(
            c,
            null,
            "spot pos" +
              ((v.lead + i - p + 4) % 4) +
              (i === v.trick.length - 1 ? " recent" : ""),
          ),
        )
        .join("") +
      (v.trick.length ? "" : "<b>♠</b>") +
      "</div>";
    const legal = v.legal.length && !bid;
    const mid =
      '<div class="four">' +
      player(2) +
      player(1) +
      trick +
      player(3) +
      "</div>";
    return panel(
      v,
      v.end
        ? result(v)
        : v.busy
          ? "Eli alan · " + v.names[v.turn]
          : choosing
            ? bid && v.legal.length
              ? "Kaç el alırsın?"
              : "Hedefler belirleniyor."
            : v.legal.length
              ? "Aydınlık kartı seç veya ortaya sürükle."
              : "Kart oynuyor…",
      lane(
        tag("Koz ♠ " + (v.trump ? "açık" : "kapalı")),
        tag("El " + Math.min(13, n + (v.busy ? 0 : 1)) + " / 13"),
      ) +
        mid +
        lane(player(0), tag("Hedef " + (v.bids[p] || u.bid || 3))) +
        hand(
          h,
          (c) => (legal ? has(v, String(c)) : null),
          "mine fan",
          (c) => (legal && !has(v, String(c)) ? "dim" : ""),
        ),
      bid && v.legal.length
        ? bar(
            local("−", "minus"),
            "<strong>" + (u.bid || 3) + "</strong>",
            local("+", "plus"),
            primary("Hedefi seç", String(u.bid || 3)),
          )
        : "",
      v.end
        ? note(
            v.names
              .map((x, i) => x + " " + v.wins[i] + "/" + v.bids[i])
              .join(" · "),
          )
        : !choosing && v.trick.length
          ? note(
              "Açan · " +
                v.names[v.lead] +
                "  /  " +
                v.trick.map(face).join("   "),
            )
          : "",
    );
  },
};

export function pokerScore(h) {
  const r = h.map(rank),
    count = (x) => r.filter((y) => y == x).length;
  const a = [...new Set(r)].sort((x, y) => count(y) - count(x) || y - x);
  const flush = h.every((c) => suit(c) == suit(h[0]));
  if (a.join() === "12,3,2,1,0") a.push(a.shift() - 13);
  const straight = a.length == 5 && a[0] - a[4] == 4;
  const type =
    straight && flush
      ? 8
      : count(a[0]) == 4
        ? 7
        : count(a[0]) == 3 && count(a[1]) == 2
          ? 6
          : flush
            ? 5
            : straight
              ? 4
              : count(a[0]) == 3
                ? 3
                : count(a[1]) == 2
                  ? 2
                  : count(a[0]) == 2
                    ? 1
                    : 0;
  return {
    name: [
      "Yüksek kart",
      "Per",
      "Döper",
      "Üçlü",
      "Kent",
      "Renk",
      "Full",
      "Kare",
      "Sıralı renk",
    ][type],
    score:
      [type, ...a].reduce((n, x) => n * 15 + x + 1, 0) * 15 ** (5 - a.length),
  };
}
const poker = {
  rules:
    "<strong>Beş kart pokeri</strong> Herkes 1 oyun puanı koyar. Önce bir konuşma turu, sonra tek kart değişimi ve son bir konuşma turu oynanır. Her turda en fazla iki artış yapılır. Artışlar 2 puandır. Gerçek para kullanılmaz.|<strong>Pas</strong> Çekilirsin. <strong>Gör</strong> Rakibin koyduğu kadar koyarsın. <strong>Bekle</strong> Puan eklemeden devam edersin. Değiştirmek istediğin kartlara dokunup onayla.|Güçlüden zayıfa sıralı renk, kare, full, renk, kent, üçlü, döper, per ve yüksek kart. Eşit ellerde kalan kartlar karşılaştırılır.",
  deal(round) {
    const d = deck(),
      first = (round - 1) % 2;
    return {
      deck: d,
      hands: [d.splice(0, 5), d.splice(0, 5)],
      turn: first,
      first,
      bets: [1, 1],
      phase: 0,
      raises: 0,
      acted: 0,
      log: "İki oyuncu birer puan koydu.",
    };
  },
  moves(s) {
    if (s.phase === 1) return count(32).map((n) => "swap" + n);
    const owed = s.bets[1 - s.turn] - s.bets[s.turn];
    return [
      owed ? "call" : "check",
      ...(s.raises < 2 ? ["raise"] : []),
      ...(owed ? ["fold"] : []),
    ];
  },
  apply(s, m) {
    const p = s.turn,
      q = 1 - p;
    if (m === "fold") {
      s.fold = p;
      s.end = p ? [s.bets[p], -s.bets[p]] : [-s.bets[p], s.bets[p]];
      return;
    }
    s.acted++;
    if (m.startsWith("swap")) {
      let n = 0;
      s.hands[p].forEach((c, i) => {
        if (+m.slice(4) & (1 << i)) {
          n++;
          s.hands[p][i] = s.deck.pop();
        }
      });
      s.exchanged = n;
      s.log = n ? n + " kart değişti." : "El korundu.";
      s.fx = "flip";
    } else if (m === "raise") {
      s.bets[p] = s.bets[q] + 2;
      s.raises++;
      s.acted = 1;
      s.log = "2 puan artırıldı.";
    } else if (m === "call") {
      s.bets[p] = s.bets[q];
      s.log = "Artış görüldü.";
    } else s.log = "Bekledi.";
    s.turn = q;
    if (s.acted === 2) {
      s.phase++;
      s.turn = s.first;
      s.acted = s.raises = 0;
      if (s.phase === 3) {
        s.end = compare(...s.hands.map((h) => pokerScore(h).score), s.bets[0]);
      }
    }
  },
  bot(s, a) {
    const h = s.hands[s.turn],
      value = pokerScore(h).score / 15 ** 5,
      type = Math.floor(value);
    if (s.phase === 1) {
      if (type >= 4) return "swap0";
      const suit4 = seq(4).find(
        (k) => h.filter((c) => suit(c) === k).length === 4,
      );
      const swap = h.map((c) =>
        suit4 != null
          ? suit(c) !== suit4
          : h.filter((d) => rank(c) === rank(d)).length === 1 &&
            (type || rank(c) < 10),
      );
      return "swap" + sum(swap.map((x, i) => (x ? 1 << i : 0)));
    }
    if (
      a.includes("raise") &&
      (type >= 2 || (type === 1 && value > 1.55) || rand(9) === 0)
    )
      return "raise";
    if (a.includes("fold") && s.phase === 2 && type === 0 && rand(3))
      return "fold";
    return a[0];
  },
  project(s, p) {
    return {
      h: s.hands[p],
      other: s.phase === 3 ? s.hands[1 - p] : cover(s.hands[1 - p]),
      phase: s.phase,
      exchanged: s.exchanged ?? 0,
      bets: s.bets,
      log: s.log,
      fold: s.fold ?? null,
    };
  },
  local(v, u, m) {
    u.mask = (u.mask || 0) ^ (1 << Number(m));
  },
  view(v, u) {
    const p = v.p,
      q = 1 - p,
      active = v.legal.length,
      change = v.phase === 1 && active,
      mask = u.mask || 0;
    const selected = (i) => Boolean(mask & (1 << i));
    const exchange =
      change && mask
        ? '<div class="exchange">' +
          v.h.map((c, i) => (selected(i) ? card(c, "@" + i) : "")).join("") +
          "</div>"
        : "";
    const mine = change
      ? '<div class="hand mine" style="--n:5">' +
        v.h
          .map((c, i) =>
            selected(i)
              ? btn(
                  "↶",
                  "@" + i,
                  "playing swap-slot",
                  'aria-label="' + face(c) + ' kartını geri al"',
                )
              : card(c, "@" + i, "", 'data-index="' + i + '"'),
          )
          .join("") +
        "</div>"
      : hand(v.h, undefined, "mine");
    const label =
      v.fold != null
        ? v.names[v.fold] + " · Pas"
        : v.phase === 3
          ? pokerScore(v.other).name
          : v.log;
    return panel(
      v,
      v.end
        ? result(v)
        : change
          ? mask
            ? "Onayla veya kartı eline geri sürükle."
            : "Kartı seç veya ortaya sürükle."
          : v.phase === 1
            ? "Kart değişimi"
            : v.phase
              ? "Son konuşma"
              : "İlk konuşma",
      lane(seat(v, q), tag(v.bets[q] + " puan")) +
        hand(v.other, undefined, "opponent") +
        '<div class="pot"><b><i></i>Orta · ' +
        sum(v.bets) +
        "</b>" +
        (exchange ||
          note(change ? "Değişecek kartları buraya bırak." : label)) +
        "</div>" +
        lane(seat(v, p, pokerScore(v.h).name), tag(v.bets[p] + " puan")) +
        mine,
      !active
        ? ""
        : change
          ? bar(
              primary(
                mask
                  ? "Değiştir (" +
                      (mask.toString(2).split("1").length - 1) +
                      ")"
                  : "Eli koru",
                "swap" + mask,
              ),
            )
          : bar(
              ...v.legal.map((m) =>
                (m === "check" || m === "call" ? primary : btn)(
                  {
                    check: "Bekle",
                    raise: "Artır +2",
                    fold: "Pas",
                    call: "Gör +2",
                  }[m],
                  m,
                ),
              ),
            ),
    );
  },
};
export function value(h) {
  const raw = sum(
    h.map((c) => (rank(c) === 12 ? 1 : Math.min(rank(c) + 2, 10))),
  );
  return raw <= 11 && h.some((c) => rank(c) === 12) ? raw + 10 : raw;
}
const natural = (h) => value(h) === 21 && h.length === 2;
function advance(s) {
  while (
    s.turn < 2 &&
    (!s.hands[s.turn].length ||
      value(s.hands[s.turn]) >= 21 ||
      natural(s.dealer))
  )
    s.turn++;
  if (s.turn === 2) s.reveal = true;
}
const blackjack = {
  rules:
    "<strong>21’e yaklaş.</strong> Krupiyeyi geç ama 21’i aşma. As 1 veya 11, resimli kartlar 10 değerinde. Krupiye 17’de durur. Online modda ikiniz de aynı krupiyeye karşı oynarsınız.|Her el 2 oyun puanı değerinde. İlk iki kartla 21, blackjack olur ve 3 puan kazandırır. <strong>İkiye katla</strong> ilk iki kartla tek bir kart daha alır ve eli 4 puana oynarsın. Beraberlikte puan değişmez.",
  deal(round, live) {
    const d = deck();
    const s = {
      deck: d,
      hands: [d.splice(0, 2), live ? d.splice(0, 2) : []],
      dealer: d.splice(0, 2),
      turn: 0,
      mult: [2, 2],
    };
    advance(s);
    return s;
  },
  delay: (s) => (s.reveal ? 850 : 0),
  moves(s) {
    return [
      "hit",
      "stand",
      ...(s.hands[s.turn].length === 2 ? ["double"] : []),
    ];
  },
  apply(s, m) {
    if (m === "auto") {
      if (
        s.hands.some((h) => h.length && value(h) <= 21 && !natural(h)) &&
        value(s.dealer) < 17
      ) {
        s.dealer.push(s.deck.pop());
        s.fx = "flip";
        return;
      }
      const d = value(s.dealer);
      s.end = s.hands.map((h, i) => {
        const x = value(h),
          b = s.mult[i];
        if (!h.length) return 0;
        if (natural(h)) return natural(s.dealer) ? 0 : 3;
        if (x > 21 || natural(s.dealer)) return -b;
        return d > 21 || x > d ? b : d === x ? 0 : -b;
      });
      return;
    }
    const p = s.turn;
    if (m !== "stand") s.hands[p].push(s.deck.pop());
    if (m === "double") s.mult[p] = 4;
    if (m !== "hit") s.turn++;
    advance(s);
  },
  project(s, p) {
    return {
      hands: s.hands,
      dealer: s.reveal ? s.dealer : [s.dealer[0], -1],
      mult: s.mult,
    };
  },
  view(v) {
    const p = v.p,
      h = v.hands[p],
      o = v.hands[1 - p],
      d = v.dealer,
      score = value(h);
    const message = v.end
      ? v.end[p] > 0
        ? "Kazandın!"
        : v.end[p] === 0
          ? "Berabere"
          : "Krupiye kazandı."
      : v.busy
        ? "Krupiye kartlarını açıyor."
        : v.legal.length
          ? "Desteden eline kart sürükle veya dur."
          : "Rakip karar veriyor.";
    return panel(
      v,
      message,
      (v.legal.length
        ? '<div class="shoe">' + card(-1, has(v, "hit")) + "Deste</div>"
        : "") +
        '<div class="dealer">' +
        tag(
          "Krupiye · " +
            (d.includes(-1) ? value(d.slice(0, 1)) + " + ?" : value(d)),
        ) +
        hand(d, undefined, "opponent") +
        "</div>" +
        (o.length
          ? '<div class="rival">' +
            tag("Rakip · " + value(o)) +
            hand(o) +
            "</div>"
          : '<div class="casino">BLACKJACK <small>3 : 2</small></div>') +
        lane(
          seat(v, p, "El değeri · " + v.mult[p]),
          tag(
            natural(h)
              ? "Blackjack"
              : score > 21
                ? score + " · Aştın"
                : "Toplam " + score,
          ),
        ) +
        hand(h, undefined, "mine"),
      v.legal.length
        ? bar(
            btn("Dur", "stand"),
            primary("Kart al", "hit"),
            btn("İkiye katla", has(v, "double")),
          )
        : "",
    );
  },
};
export const games = { pisti, batak, "papaz-kacti": papaz, poker, blackjack };
