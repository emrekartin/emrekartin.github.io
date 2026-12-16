// node --test tests/oyunlar.test.mjs
import { test, beforeEach } from "node:test";
// Reproducible deals. Use SEED to exercise alternate games.
beforeEach((t) => {
  let seed = Number(process.env.SEED || 4973) >>> 0;
  t.mock.method(Math, "random", () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  });
});
import assert from "node:assert/strict";
import {
  games as cards,
  legalTrick,
  pokerScore,
  value,
} from "../araclar/masa/kagit.js";
import { games as boards, moves } from "../araclar/masa/tahta.js";
import { games as tiles, groupTiles } from "../araclar/masa/okey.js";
import { accepts, transfer, deal } from "../araclar/masa/klondike.js";
import {
  match,
  point,
  step,
  serve,
  flight,
  STEP,
} from "../araclar/masa/fizik.js";
import { sum, seq } from "../araclar/masa/shared.js";

test("Tavla · kırık önceliği, kapı, pul kırma ve büyük zar", () => {
  const a = Array(26).fill(0),
    b = a.slice();
  a[1] = 1;
  assert.deepEqual(
    moves(a, b, [3, 6]).map((x) => x.d),
    [6],
  );
  a[25] = 1;
  b[3] = 2;
  b[6] = 1;
  const turn = moves(a, b, [3, 6]);
  assert.equal(turn.length, 1);
  assert.equal(turn[0].i, 25);
  assert.equal(turn[0].y[25], 1);
  assert.equal(turn[0].x[19], 1);
  assert.equal(b[6], 1);
});
test("Tavla · her iki zar oynanabiliyorsa tek hamleye düşme ve geri al", () => {
  const g = boards.tavla,
    s = g.deal(1);
  s.dice = [1, 6];
  s.rolled = [1, 6];
  const old = structuredClone(s.b);
  g.apply(s, g.moves(s)[0]);
  assert.equal(s.dice.length, 1);
  g.apply(s, "undo");
  assert.deepEqual(s.b, old);
  assert.deepEqual(s.dice, [1, 6]);
  const a = Array(26).fill(0),
    b = a.slice();
  a[7] = 1;
  assert.ok(moves(a, b, [1, 6]).every((m) => m.length === 2));
});
test("Kız tavlası · çift haneyi boşaltır ve sıra değişir", () => {
  const g = boards["kiz-tavlasi"],
    s = g.deal(1);
  s.dice = [6, 6];
  g.apply(s, "6");
  assert.equal(s.b[0][5], 0);
  assert.equal(s.turn, 1);
});
test("Pişti · vale bonusu ve son elde çoğunluk", () => {
  const g = cards.pisti,
    s = g.deal(1);
  Object.assign(s, { hands: [[22], []], pile: [9], deck: [] });
  g.apply(s, "0");
  assert.equal(s.bonus, 20);
  g.apply(s, "auto");
  assert.deepEqual(s.end, [25, 0]);
});
test("Batak · yüksek oynamak, koz kırılmadan maça açmamak ve kozlamak", () => {
  assert.deepEqual(legalTrick([1, 7, 39], [3], false), [7]);
  assert.deepEqual(legalTrick([1, 7, 39], [], false), [1, 7]);
  assert.deepEqual(legalTrick([14, 41, 45], [2, 42], true), [45]);
  assert.deepEqual(legalTrick([3, 40], [2, 42], true), [3]);
});
test("Poker · as düşük kent, yüksek kent, renk ve döper karşılaştırması", () => {
  const score = (h) => pokerScore(h).score;
  assert.equal(pokerScore([12, 0, 1, 2, 3]).name, "Sıralı renk");
  assert.ok(score([12, 0, 1, 2, 3]) < score([0, 1, 2, 3, 4]));
  assert.ok(score([12, 25, 8, 21, 2]) > score([11, 24, 9, 22, 12]));
  assert.ok(score([2, 4, 6, 8, 10]) > score([12, 13, 1, 2, 3]));
});
test("Blackjack · aslar, doğal 21 ve ikiye katlama", () => {
  assert.equal(value([12, 25, 8]), 12);
  const s = {
    hands: [
      [8, 12],
      [8, 5],
    ],
    dealer: [0, 6, 7],
    turn: 2,
    reveal: true,
    mult: [2, 4],
  };
  cards.blackjack.apply(s, "auto");
  assert.deepEqual(s.end, [3, -4]);
});
test("Okey · sahte okey, seri sonu 1, joker ve çiftler", () => {
  assert.ok(
    groupTiles([10, 11, 12, 0, 13, 14, 15, 16, 26, 27, 28, 39, 40, 41], 48).win,
  );
  assert.ok(
    groupTiles([10, 11, 12, 52, 13, 14, 15, 16, 26, 27, 28, 39, 40, 41], 0).win,
  );
  assert.ok(
    groupTiles([0, 53, 2, 55, 4, 57, 6, 59, 8, 61, 10, 63, 12, 15], 15).win,
  );
  assert.equal(groupTiles([12, 0, 1], 46).count, 0);
  assert.equal(groupTiles([0, 53, 26], 46).count, 0);
  assert.equal(groupTiles([0, 2, 46], 46).count, 3);
});
test("Solitaire · renk, sıra, as, papaz ve kapalı kartı açma", () => {
  const s = deal();
  s.piles[0] = [13];
  s.piles[1] = [7, 12];
  s.piles[2] = [11];
  s.down[2] = 0;
  s.piles[3] = [];
  assert.equal(accepts(s, 1, 0, 0), false);
  assert.equal(accepts(s, 2, 0, 3), true);
  assert.ok(transfer(s, 1, 1, 0));
  assert.equal(s.down[1], 0);
  assert.ok(transfer(s, 0, 1, 7));
  assert.equal(accepts(s, 0, 0, 7), false);
});
test("Hokey · kale dışında sekme, sayı ve 7 gol", () => {
  const s = match(true);
  serve(s);
  Object.assign(s.ball, { x: 100, y: 45, vx: 0, vy: -410 });
  step(s, STEP);
  assert.ok(s.ball.vy > 0);
  Object.assign(s.ball, { x: 240, y: 31, vx: 0, vy: -410 });
  step(s, STEP);
  assert.equal(s.points[0], 1);
  for (let i = 0; i < 6; i++) point(s, 0);
  assert.equal(s.phase, "over");
});
test("Masa tenisi · serviste iki sekme, 10-10 sonrası tek servis ve iki fark", () => {
  const s = match(false);
  serve(s);
  assert.equal(flight(s.ball, 0.22).z, 0);
  assert.ok(Math.abs(flight(s.ball, 0.8).z) < 0.001);
  s.points = [10, 10];
  point(s, 0);
  assert.equal(s.server, 1);
  assert.notEqual(s.phase, "over");
  point(s, 0);
  assert.equal(s.phase, "over");
});
for (const [key, g] of Object.entries({ ...cards, ...tiles, ...boards })) {
  test(key + " · baştan sona geçerli hamle ve gizli el denetimi", () => {
    for (let i = 0; i < 8; i++) {
      const s = g.deal(i + 1, true);
      for (let k = 0; !s.end; k++) {
        assert.ok(k < 1200);
        const auto = g.delay?.(s),
          a = auto ? [] : g.moves(s);
        for (const p of seq(g.players || 2)) {
          const v = {
            ...g.project(s, p),
            p,
            round: 1,
            turn: s.turn,
            busy: !!auto,
            names: ["A", "B", "C", "D"],
            total: [0, 0, 0, 0],
            legal: p === s.turn ? a : [],
          };
          const u = {};
          g.reconcile?.(v, u);
          assert.doesNotMatch(g.view(v, u), /NaN|undefined/);
          if (["pisti", "papaz-kacti"].includes(key))
            assert.ok(v.hands[1 - p].every((c) => c === -1));
          if (key === "okey" || key === "batak")
            assert.ok(!v.hands && !v.bag && !v.deck);
          if (key === "poker") assert.ok(v.other.every((c) => c === -1));
        }
        const m = auto ? "auto" : g.bot?.(s, a) || a[0];
        if (!auto) assert.ok(a.includes(m));
        g.apply(s, m);
        if (key === "tavla")
          assert.ok(s.b.every((h) => sum(h) <= 15 && h.every((n) => n >= 0)));
        if (key === "okey")
          assert.equal(
            new Set([...s.bag, ...s.discards.flat(), ...s.hands.flat()]).size,
            105,
          );
      }
      assert.ok(s.end.every(Number.isFinite));
    }
  });
}

test("Tavla · kırık pul dokunarak ve sürükleyerek aynı haneye girer", () => {
  const g = boards.tavla,
    s = g.deal(1);
  s.b[0][24]--;
  s.b[0][25]++;
  s.dice = [2, 3];
  s.rolled = [2, 3];
  const v = { ...g.project(s), legal: g.moves(s), p: 0 };
  assert.ok(v.legal.includes("25:23"));
  assert.equal(g.local(v, {}, "23"), "25:23");
  assert.equal(g.local(v, {}, "drop:25:23"), "25:23");
  g.apply(s, "25:23");
  assert.equal(s.b[0][25], 0);
  assert.equal(s.b[0][23], 1);
});
test("Tavla · görünen hedef ile hamle motoru her aşamada aynı seçimi yapar", () => {
  const g = boards.tavla;
  for (let round = 1; round <= 6; round++) {
    const s = g.deal(round);
    let k = 0;
    while (!s.end) {
      assert.ok(++k < 800);
      const legal = g.moves(s),
        m = g.bot(s, legal),
        p = s.turn;
      if (m.includes(":")) {
        const [from, to] = m.split(":"),
          ui = {},
          v = { ...g.project(s), p, legal };
        if (from !== "25") g.local(v, ui, from);
        assert.equal(g.local(v, ui, to), m);
      }
      g.apply(s, m);
    }
  }
});
test("Okey · seri ve çift düzeninde taşlar son yuvaya kadar taşınabilir", () => {
  const g = tiles.okey;
  for (let i = 0; i < 40; i++) {
    const s = g.deal(1),
      v = g.project(s, 0),
      u = {};
    g.reconcile(v, u);
    for (const mode of ["pairs", "groups"]) {
      g.local(v, u, mode);
      const sorted = (a) => a.filter((n) => n != null).sort((x, y) => x - y);
      assert.deepEqual(sorted(u.order), sorted(v.h));
      assert.equal(u.order.length, 20);
      const first = u.order[0];
      g.local(v, u, "drop:0:19");
      assert.equal(u.order[19], first);
      assert.deepEqual(sorted(u.order), sorted(v.h));
    }
  }
});
test("Poker · pas ve son konuşmada puan aktarımı", () => {
  const g = cards.poker,
    s = g.deal(1);
  g.apply(s, "raise");
  g.apply(s, "fold");
  assert.deepEqual(s.end, [1, -1]);
  const t = g.deal(1);
  for (const m of [
    "raise",
    "call",
    "swap0",
    "swap2",
    "check",
    "raise",
    "call",
  ]) {
    assert.ok(g.moves(t).includes(m));
    g.apply(t, m);
  }
  assert.equal(sum(t.end), 0);
  assert.ok(t.end.every((n) => !n || Math.abs(n) === 5));
});
test("Masa tenisi · otomatik servis ve kaçan topun puanı", () => {
  const s = match(false);
  serve(s);
  s.pads[1].x = s.pads[1].tx = s.ball.end < 240 ? 435 : 45;
  for (let i = 0; i < 180; i++) step(s, STEP);
  assert.equal(s.points[0], 1);
  assert.equal(s.phase, "break");
});

test("Pişti · kartlar toplanmadan artı puan skora yansımaz", () => {
  const g = cards.pisti,
    s = g.deal(1);
  Object.assign(s, {
    hands: [
      [19, 16],
      [24, 48],
    ],
    pile: [6],
  });
  g.apply(s, "0");
  for (const p of [0, 1]) {
    const before = g.project(s, p);
    assert.equal(before.capture, 0);
    assert.equal(before.prev, 6);
    assert.equal(before.top, 19);
    assert.deepEqual(before.points, [0, 0]);
    assert.deepEqual(before.bonuses, [0, 0]);
  }
  g.apply(s, "auto");
  const after = g.project(s, 0);
  assert.equal(after.size, 0);
  assert.deepEqual(after.taken, [2, 0]);
  assert.deepEqual(after.points, [10, 0]);
  assert.deepEqual(after.bonuses, [10, 0]);
});

test("Poker · rakibe yalnızca değişen kart sayısı gösterilir", () => {
  const g = cards.poker,
    s = g.deal(1);
  g.apply(s, "check");
  g.apply(s, "check");
  g.apply(s, "swap21");
  const other = g.project(s, 1);
  assert.equal(other.exchanged, 3);
  assert.deepEqual(other.other, [-1, -1, -1, -1, -1]);
  assert.equal(other.mask, undefined);
});

test("Saha · temas noktası top ilerlediğinde yer değiştirmez", () => {
  for (const ice of [false, true]) {
    const s = match(ice);
    serve(s);
    const position = { x: s.ball.x, y: s.ball.y, z: s.ball.z };
    step(s, STEP);
    assert.deepEqual(s.contact, position);
    assert.notEqual(s.ball.y, position.y);
    point(s, 0);
    assert.deepEqual(s.contact, { x: s.ball.x, y: s.ball.y, z: s.ball.z });
    assert.equal(s.sfx, "goal");
  }
});

test("Okey · yeni taş seçilen boşluğa gider, dolu yuvaya çekilmez", () => {
  for (const command of ["draw", "take"]) {
    const g = tiles.okey,
      s = g.deal(1),
      u = {};
    g.apply(s, g.moves(s)[0]);
    const p = s.turn;
    const v = { ...g.project(s, p), legal: g.moves(s) };
    g.reconcile(v, u);
    const occupied = u.order.findIndex((id) => id != null);
    const free = u.order.lastIndexOf(null);
    assert.equal(
      g.local(v, u, "receive:" + command + ":" + occupied),
      undefined,
    );
    assert.equal(u.receive, undefined);
    assert.equal(g.local(v, u, "receive:" + command + ":" + free), command);
    g.apply(s, command);
    const next = g.project(s, p);
    g.reconcile(next, u, v);
    assert.equal(u.order[free], next.h.at(-1));
    assert.equal(u.receive, undefined);
    assert.equal(new Set(u.order.filter((id) => id != null)).size, 15);
  }
});
test("Poker · masaya bırakılan kartlar onaydan önce geri alınabilir", () => {
  const g = cards.poker,
    s = g.deal(1),
    u = {};
  g.apply(s, "check");
  g.apply(s, "check");
  const v = {
    ...g.project(s, 0),
    legal: g.moves(s),
    names: ["Sen", "Ece"],
    p: 0,
    turn: 0,
    round: 1,
    total: [0, 0],
  };
  const before = s.hands[0].slice();
  g.local(v, u, "0");
  g.local(v, u, "3");
  assert.match(g.view(v, u), /class="exchange"/);
  assert.equal(u.mask, 9);
  g.local(v, u, "0");
  assert.equal(u.mask, 8);
  assert.deepEqual(s.hands[0], before);
  g.apply(s, "swap" + u.mask);
  assert.deepEqual(
    s.hands[0].filter((c, i) => c !== before[i]),
    [s.hands[0][3]],
  );
});

test("Okey · 18 yuvalı eski kaydın iki sırası da korunur", () => {
  const g = tiles.okey,
    s = g.deal(1),
    v = g.project(s, 0);
  const first = [...v.h.slice(0, 7), null, null];
  const second = [null, ...v.h.slice(7)];
  const u = { order: [...first, ...second] };
  g.reconcile(v, u);
  assert.deepEqual(u.order, [...first, null, ...second, null]);
  g.reconcile(v, u);
  assert.deepEqual(u.order, [...first, null, ...second, null]);
});
test("Okey · yedi çift aynı sırada yan yana dizilir", () => {
  const g = tiles.okey;
  const v = { h: [0, 1, 2, 3, 4, 5, 6, 53, 54, 55, 56, 57, 58, 59, 12], w: 30 };
  const u = {};
  g.local(v, u, "pairs");
  assert.equal(u.order.length, 20);
  assert.ok(u.order.includes(12));
  for (let i = 0; i < 7; i++) {
    const a = u.order.indexOf(i),
      b = u.order.indexOf(i + 53);
    assert.equal(b, a + 1);
    assert.equal(Math.floor(a / 10), Math.floor(b / 10));
  }
});
test("Okey · yalnızca seri ve çift seçenekleriyle tek bırakma alanı gösterilir", () => {
  const g = tiles.okey,
    s = g.deal(1);
  const v = {
    ...g.project(s, 0),
    p: 0,
    turn: 0,
    round: 1,
    legal: g.moves(s),
    names: ["Sen", "Ece", "Can", "Ada"],
    total: [0, 0, 0, 0],
  };
  const u = {};
  g.reconcile(v, u);
  g.local(v, u, "slot:0");
  const html = g.view(v, u);
  assert.match(html, />Seri<.*>Çift</);
  assert.doesNotMatch(html, />(Renk|Sayı|Per|Taşı at)<|data-act="out/);
  assert.equal(html.match(/data-slot="discard"/g).length, 1);
  assert.doesNotMatch(g.view({ ...v, legal: [] }, u), /data-slot="discard"/);
});

test("Okey · 22 yuvalı kayıtta son sütundaki taşlar aynı sıradaki boşluğa taşınır", () => {
  const h = Array.from({ length: 15 }, (_, i) => i);
  const u = {
    order: [
      0,
      1,
      2,
      3,
      4,
      5,
      6,
      null,
      null,
      null,
      7,
      8,
      9,
      10,
      11,
      12,
      13,
      null,
      null,
      null,
      null,
      14,
    ],
  };
  tiles.okey.reconcile({ h }, u);
  assert.deepEqual(u.order, [
    0,
    1,
    2,
    3,
    4,
    5,
    6,
    null,
    null,
    7,
    8,
    9,
    10,
    11,
    12,
    13,
    null,
    null,
    null,
    14,
  ]);
});
test("Okey · dolu sıranın on birinci taşı diğer sıraya geçer", () => {
  const h = Array.from({ length: 15 }, (_, i) => i);
  const u = { order: [...h, ...Array(7).fill(null)] };
  tiles.okey.reconcile({ h }, u);
  assert.equal(u.order.length, 20);
  assert.deepEqual(u.order.slice(0, 10), h.slice(0, 10));
  assert.deepEqual(u.order.slice(10, 15), [11, 12, 13, 14, 10]);
});
