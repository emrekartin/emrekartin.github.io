(() => {
  const game = document.querySelector("main").dataset.game,
    table = document.querySelector("#table");
  const range = (n) => Array.from({ length: n }, (_, i) => i),
    sum = (a) => a.reduce((x, y) => x + y, 0);
  const random = (n) => Math.floor(Math.random() * n);
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [a[j], a[i]] = [a[i], a[j]];
    }
    return a;
  }
  const rank = (c) => c % 13,
    suit = (c) => Math.floor(c / 13),
    red = (c) => [1, 2].includes(suit(c));
  const face = (c) =>
    ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"][
      rank(c)
    ] + "♣♦♥♠"[suit(c)];
  let actions = [],
    deck,
    done;
  const guestView = document.createElement("div");
  const capacity = ["okey", "batak"].includes(game) ? 4 : 2;
  const mode = document.querySelector("#mode"),
    reset = document.querySelector("#reset");
  let online,
    network = false,
    seat = 0,
    turn = 0,
    revision = 0,
    view = 0,
    painting = false;
  const name = (p) => "Oyuncu " + (p + 1);
  // Only send the receiving player's view. Rebuild its limited elements without parsing remote HTML.
  function encode(node) {
    if (node.nodeType === 3) return node.textContent;
    return [
      node.localName,
      node.className,
      node.dataset.action ?? null,
      Array.from(node.childNodes, encode),
    ];
  }
  function decode(n, depth = 0) {
    if (typeof n === "string") return document.createTextNode(n);
    if (
      depth > 10 ||
      !Array.isArray(n) ||
      !["div", "button", "b", "p", "small", "br"].includes(n[0]) ||
      !Array.isArray(n[3])
    )
      throw Error("invalid view");
    const el = document.createElement(n[0]);
    if (
      typeof n[1] === "string" &&
      /^(?:(?:label|pieces|controls|piece|tile|t[0-4]|wild|back|red|selected|lane|board|point|white|black|\s)+)$/.test(
        n[1],
      )
    )
      el.className = n[1];
    if (n[0] === "button") {
      if (typeof n[2] === "string" && /^\d{1,4}$/.test(n[2]))
        el.dataset.action = n[2];
      else el.disabled = true;
    }
    el.append(...n[3].map((x) => decode(x, depth + 1)));
    return el;
  }
  function views(render) {
    revision++;
    painting = true;
    for (view = capacity - 1; view >= 0; view--) {
      actions = [];
      render(view);
      if (turn === view) activeActions = actions;
      if (view)
        online.send(
          {
            type: "view",
            revision,
            nodes: Array.from(guestView.childNodes, encode),
          },
          view,
        );
    }
    view = 0;
    painting = false;
  }
  function act(index, allowed = actions) {
    if (!Number.isInteger(index) || !allowed[index]) return;
    const f = allowed[index];
    actions = [];
    activeActions = [];
    f();
  }
  function setupOnline() {
    if (!mode) return;
    online = window.ekOnline({
      game,
      capacity,
      box: document.querySelector("#lobby"),
      onStart(role, id) {
        network = true;
        seat = id;
        revision = 0;
        table.hidden = false;
        if (!seat) start();
        else table.textContent = "Oyun hazırlanıyor…";
      },
      onEnd() {
        network = false;
        actions = [];
        activeActions = [];
        guestView.replaceChildren();
        table.hidden = true;
        table.replaceChildren();
      },
      onMessage(m, from) {
        if (!network) return;
        if (!seat) {
          if (
            m.type === "act" &&
            m.revision === revision &&
            turn === from &&
            !done
          ) {
            act(m.index, activeActions);
          }
        } else if (
          m.type === "view" &&
          Number.isInteger(m.revision) &&
          m.revision > revision &&
          Array.isArray(m.nodes)
        ) {
          try {
            const nodes = m.nodes.map((n) => decode(n));
            table.replaceChildren(...nodes);
            table.firstElementChild?.setAttribute("role", "status");
            revision = m.revision;
          } catch {
            table.textContent = "Oyun verisi okunamadı.";
          }
        }
      },
    });
    mode.onchange = () => {
      const multi = mode.value === "online";
      reset.hidden = multi;
      if (multi) {
        table.hidden = true;
        online.host();
      } else {
        online.leave();
        network = false;
        table.hidden = false;
        start();
      }
    };
    if (online.pending()) {
      mode.value = "online";
      table.hidden = reset.hidden = true;
    }
  }
  function liveBlackjack() {
    const hands = range(2).map(() => deck.splice(0, 2)),
      dealer = deck.splice(0, 2);
    function value(a) {
      let n = sum(
        a.map((c) => (rank(c) == 12 ? 1 : Math.min(rank(c) + 2, 10))),
      );
      return n <= 11 && a.some((c) => rank(c) == 12) ? n + 10 : n;
    }
    function render() {
      while (turn < 2 && (value(hands[turn]) >= 21 || value(dealer) == 21))
        turn++;
      if (turn == 2) {
        done = true;
        while (value(dealer) < 17) dealer.push(deck.pop());
      }
      views((p) => {
        const a = hands[p],
          x = value(a),
          y = value(dealer);
        const score = (h) =>
          value(h) > 21 ? -1 : value(h) == 21 && h.length == 2 ? 22 : value(h);
        show(
          done
            ? x > 21 || score(a) < score(dealer)
              ? "Kaybettin."
              : score(a) == score(dealer)
                ? "Berabere"
                : "Kazandın!"
            : "Kart al veya dur.",
          hand(
            "Krupiye" + (done ? " · " + y : ""),
            done ? dealer : [dealer[0], null],
          ) +
            hand("Rakip", done ? hands[1 - p] : hands[1 - p].map(() => null)) +
            hand("Sen · " + x, a),
          button("Kart al", () => {
            a.push(deck.pop());
            render();
          }) +
            button("Dur", () => {
              turn++;
              render();
            }),
        );
      });
    }
    render();
  }
  function livePoker() {
    const hands = range(2).map(() => deck.splice(0, 5));
    let selected = [];
    function render() {
      views((p) => {
        const h = hands[p],
          other = hands[1 - p],
          x = pokerScore(h),
          y = pokerScore(other);
        show(
          done
            ? x.score == y.score
              ? "Berabere"
              : x.score > y.score
                ? "Kazandın!"
                : "Rakip kazandı."
            : "Değiştireceğin kartları seç.",
          hand(
            "Rakip" + (done ? " · " + y.name : ""),
            done ? other : other.map(() => null),
          ) +
            hand(
              "Sen · " + x.name,
              h,
              (i) => {
                selected = selected.includes(i)
                  ? selected.filter((j) => j != i)
                  : selected.concat(i);
                render();
              },
              turn === p ? selected : [],
            ),
          button(
            turn === p && selected.length
              ? "Değiştir (" + selected.length + ")"
              : "Eli koru",
            () => {
              selected.forEach((i) => (h[i] = deck.pop()));
              selected = [];
              done = ++turn === 2;
              render();
            },
          ),
        );
      });
    }
    render();
  }

  let activeActions = [];
  function button(label, fn, cls = "") {
    if (network && (done ? view !== 0 : view !== turn)) fn = null;
    return (
      '<button class="' +
      cls +
      '" ' +
      (fn ? 'data-action="' + (actions.push(fn) - 1) + '"' : "disabled") +
      ">" +
      label +
      "</button>"
    );
  }
  function card(c, fn, sel = false) {
    return button(
      c == null ? "" : face(c),
      fn,
      "piece " +
        (c == null ? "back" : red(c) ? "red" : "") +
        (sel ? " selected" : ""),
    );
  }
  const row = (label, items) =>
    '<div class="label">' +
    label +
    '</div><div class="pieces">' +
    items.join("") +
    "</div>";
  const hand = (label, h, play, selected = []) =>
    row(
      label,
      h.map((c, i) => card(c, play && (() => play(i)), selected.includes(i))),
    );
  function show(msg, body, controls = "") {
    if (network) {
      if (!done && turn !== view)
        msg = "Sıradaki · " + name(turn) + " / " + msg;
      msg = "Sen · " + name(view) + " / " + msg;
    }
    const target = network && view ? guestView : table;
    target.innerHTML =
      '<div role="status">' +
      msg +
      "</div>" +
      body +
      '<div class="controls">' +
      (done
        ? network && view
          ? "Oda sahibi yeni eli başlatabilir."
          : button("Tekrar oyna", start)
        : controls) +
      "</div>";
  }
  table.onclick = (e) => {
    const b = e.target.closest("[data-action]");
    if (b) {
      const index = Number(b.dataset.action);
      if (network && seat) online.send({ type: "act", index, revision });
      else act(index);
    }
  };
  function blackjack() {
    const h = [deck.pop(), deck.pop()],
      bot = [deck.pop(), deck.pop()];
    function value(a) {
      let n = sum(
        a.map((c) => Math.min(rank(c) + 2, 10) - (rank(c) == 12 ? 9 : 0)),
      );
      return n <= 11 && a.some((c) => rank(c) == 12) ? n + 10 : n;
    }
    function render(stand = false) {
      const x = value(h),
        natural = h.length == 2 && x == 21,
        dealerNatural = bot.length == 2 && value(bot) == 21;
      done = stand || x >= 21 || dealerNatural;
      if (done && x <= 21 && !natural)
        while (value(bot) < 17) bot.push(deck.pop());
      const y = value(bot);
      const result =
        x > 21
          ? "21’i geçtin. Kaybettin."
          : dealerNatural && !natural
            ? "Krupiye blackjack yaptı."
            : x == y
              ? "Berabere"
              : x > y || y > 21
                ? "Kazandın!"
                : "Krupiye kazandı.";
      show(
        done ? (natural ? "Blackjack! " : "") + result : "Kart al veya dur.",
        hand("Krupiye" + (done ? " · " + y : ""), done ? bot : [bot[0], null]) +
          hand("Sen · " + x, h),
        button("Kart al", () => {
          h.push(deck.pop());
          render();
        }) + button("Dur", () => render(true)),
      );
    }
    render();
  }
  function pokerScore(h) {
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
  function poker() {
    const h = deck.splice(0, 5),
      bot = deck.splice(0, 5);
    let sel = [];
    function render() {
      const x = pokerScore(h),
        y = pokerScore(bot);
      show(
        done
          ? x.score == y.score
            ? "Berabere"
            : x.score > y.score
              ? "Kazandın!"
              : "Rakip kazandı."
          : "Değiştireceğin kartları seç.",
        hand(
          "Rakip" + (done ? " · " + y.name : ""),
          done ? bot : Array(5).fill(null),
        ) +
          hand(
            "Sen · " + x.name,
            h,
            !done &&
              ((i) => {
                sel = sel.includes(i)
                  ? sel.filter((j) => j != i)
                  : sel.concat(i);
                render();
              }),
            sel,
          ),
        button(
          sel.length ? "Değiştir (" + sel.length + ")" : "Eli koru",
          () => {
            sel.forEach((i) => (h[i] = deck.pop()));
            if (y.score < 4 * 15 ** 5)
              bot
                .map(
                  (c) =>
                    bot.filter((d) => rank(c) == rank(d)).length == 1 &&
                    rank(c) < 10,
                )
                .forEach((swap, i) => {
                  if (swap) bot[i] = deck.pop();
                });
            done = true;
            render();
          },
        ),
      );
    }
    render();
  }
  function pisti() {
    let pile = deck.splice(0, 4),
      hands = [],
      last = 1,
      msg = "İlk kartını oyna.",
      points = [0, 0],
      taken = [0, 0];
    while (rank(pile[3]) == 9)
      (pile.push(deck.shift()), deck.push(pile.splice(3, 1)[0]));
    function deal() {
      hands = [deck.splice(0, 4), deck.splice(0, 4)];
    }
    function collect(p) {
      taken[p] += pile.length;
      points[p] += sum(
        pile.map((c) =>
          c === 0 ? 2 : c === 21 ? 3 : [9, 12].includes(rank(c)) ? 1 : 0,
        ),
      );
      pile = [];
      last = p;
    }
    function put(p, i) {
      const c = hands[p].splice(i, 1)[0],
        same = rank(c) == rank(pile.at(-1)),
        take = pile.length && (same || rank(c) == 9),
        bonus = same && pile.length == 1 ? (rank(c) == 9 ? 20 : 10) : 0;
      pile.push(c);
      if (take) {
        points[p] += bonus;
        collect(p);
      }
      return (
        (p ? "Rakip " : "Sen ") +
        face(c) +
        (bonus ? " · Pişti!" : take ? " · Aldı" : "")
      );
    }

    if (network) {
      deal();
      msg = "Aynı değeri veya valeyi oyna.";
      function live() {
        views((p) =>
          show(
            done
              ? points[p] === points[1 - p]
                ? "Berabere"
                : points[p] > points[1 - p]
                  ? "Kazandın!"
                  : "Rakip kazandı."
              : msg,
            hand(
              "Rakip · " + points[1 - p] + " puan",
              hands[1 - p].map(() => null),
            ) +
              hand(
                "Masa · " + pile.length + " / Deste · " + deck.length,
                pile.slice(-1),
              ) +
              hand("Sen · " + points[p] + " puan", hands[p], (i) => {
                msg = put(p, i).replace(/^(Rakip|Sen)/, name(p));
                turn = 1 - p;
                if (!hands[0].length && !hands[1].length) {
                  if (deck.length) deal();
                  else {
                    collect(last);
                    if (taken[0] != taken[1])
                      points[+(taken[1] > taken[0])] += 3;
                    done = true;
                  }
                }
                live();
              }),
          ),
        );
      }
      return live();
    }

    function play(i) {
      msg = put(0, i);
      let j = hands[1].findIndex((c) => rank(c) == rank(pile.at(-1)));
      if (j < 0 && pile.length > 1) j = hands[1].findIndex((c) => rank(c) == 9);
      msg += " / " + put(1, Math.max(0, j));
      if (!hands[0].length) {
        if (deck.length) deal();
        else {
          collect(last);
          if (taken[0] != taken[1]) points[+(taken[1] > taken[0])] += 3;
          done = true;
          msg +=
            " · " +
            (points[0] == points[1]
              ? "Berabere"
              : points[0] > points[1]
                ? "Kazandın!"
                : "Rakip kazandı.");
        }
      }
      render();
    }
    function render() {
      show(
        msg,
        hand(
          "Rakip · " + points[1] + " puan",
          hands[1].map(() => null),
        ) +
          hand(
            "Masa · " + pile.length + " kart / Deste · " + deck.length,
            pile.length ? [pile.at(-1)] : [],
          ) +
          hand("Sen · " + points[0] + " puan", hands[0], play),
      );
    }
    deal();
    render();
  }
  function papaz() {
    const all = deck.filter((c) => rank(c) != 11 || c == 50);
    function pairs(h) {
      const a = [];
      for (const c of h) {
        const i = a.findIndex((d) => rank(d) == rank(c));
        if (i < 0) a.push(c);
        else a.splice(i, 1);
      }
      return a;
    }
    let h = pairs(all.splice(0, 25)),
      bot = pairs(all),
      msg = "Rakipten kart çek.";

    if (network) {
      const hands = [h, bot];
      function live() {
        done = hands.some((a) => !a.length);
        shuffle(hands[1 - turn]);
        views((p) =>
          show(
            done
              ? hands[p].length
                ? "Papaz sende kaldı."
                : "Kazandın!"
              : "Rakipten kart çek.",
            hand(
              "Rakip",
              hands[1 - p].map(() => null),
              (i) => {
                hands[p] = pairs(hands[p].concat(hands[1 - p].splice(i, 1)));
                turn = 1 - p;
                live();
              },
            ) + hand("Sen", hands[p]),
          ),
        );
      }
      return live();
    }

    function play(i) {
      const c = bot.splice(i, 1)[0];
      h = pairs(h.concat(c));
      msg = face(c) + " çektin.";
      if (h.length && bot.length) {
        const d = h.splice(random(h.length), 1)[0];
        bot = pairs(bot.concat(d));
        msg += " Rakip " + face(d) + " çekti.";
      }
      render();
    }
    function render() {
      done = !h.length || !bot.length;
      show(
        done
          ? h.length
            ? "Papaz sende kaldı. Kaybettin."
            : "Papaz rakipte kaldı. Kazandın!"
          : msg,
        hand(
          "Rakip · " + bot.length,
          shuffle(bot).map(() => null),
          !done && play,
        ) + hand("Sen · " + h.length, h),
      );
    }
    render();
  }
  function batak() {
    const hands = range(4).map(() => deck.splice(0, 13).sort((a, b) => a - b)),
      wins = [0, 0, 0, 0],
      names = ["Sen", "Ece", "Can", "Ada"];
    let bid = 0,
      lead = 0,
      trick = [],
      winner = 0,
      trump = false;
    function strength(c) {
      return (suit(c) == 3 ? 30 : suit(c) == suit(trick[0]) ? 15 : 0) + rank(c);
    }
    function legal(h) {
      if (!trick.length)
        return !trump && h.some((c) => suit(c) != 3)
          ? h.filter((c) => suit(c) != 3)
          : h;
      let a = h.filter((c) => suit(c) == suit(trick[0]));
      if (!a.length) a = h.filter((c) => suit(c) == 3);
      if (!a.length) return h;
      const higher = a.filter(
        (c) => strength(c) > Math.max(...trick.map(strength)),
      );
      return higher.length ? higher : a;
    }
    function put(p, c) {
      hands[p].splice(hands[p].indexOf(c), 1);
      trick.push(c);
      if (suit(c) == 3) trump = true;
    }

    if (network) {
      const bids = [];
      function live() {
        const full = trick.length === 4;
        views((p) => {
          const status = done
            ? wins[p] >= bids[p]
              ? "Hedefi tutturdun!"
              : "Battın."
            : bids.length < 4
              ? "El hedefi seç."
              : full
                ? "Eli alan · " + name(winner)
                : "Koz ♠";
          show(
            status,
            row(
              range(4)
                .map((i) => name(i) + " " + wins[i] + "/" + (bids[i] || "–"))
                .join(" · "),
              trick.map(
                (c, i) =>
                  "<div>" + name((lead + i) % 4) + "<br>" + card(c) + "</div>",
              ),
            ) +
              row(
                "Elin",
                hands[p].map((c) =>
                  card(
                    c,
                    bids.length === 4 &&
                      !full &&
                      legal(hands[p]).includes(c) &&
                      (() => {
                        put(p, c);
                        turn = (p + 1) % 4;
                        if (trick.length === 4) {
                          winner =
                            (lead +
                              trick
                                .map(strength)
                                .indexOf(Math.max(...trick.map(strength)))) %
                            4;
                          wins[winner]++;
                          turn = winner;
                          done = !hands[0].length;
                        }
                        live();
                      }),
                  ),
                ),
              ),
            bids.length < 4
              ? range(13)
                  .map((i) =>
                    button(i + 1, () => {
                      bids.push(i + 1);
                      turn = (turn + 1) % 4;
                      live();
                    }),
                  )
                  .join("")
              : full
                ? button("Sonraki el", () => {
                    lead = winner;
                    trick = [];
                    live();
                  })
                : "",
          );
        });
      }
      return live();
    }

    function advance() {
      while (trick.length < 4 && (lead + trick.length) % 4) {
        const p = (lead + trick.length) % 4,
          a = legal(hands[p]);
        put(p, a[0]);
      }
      if (trick.length == 4) {
        winner =
          (lead +
            trick.map(strength).indexOf(Math.max(...trick.map(strength)))) %
          4;
        wins[winner]++;
        done = !hands[0].length;
      }
      render();
    }
    function render() {
      const full = trick.length == 4;
      const msg = !bid
        ? "Kaç el alırsın?"
        : done
          ? wins[0] >= bid
            ? "Hedefi tutturdun!"
            : "Battın."
          : full
            ? "Eli alan · " + names[winner]
            : "Sıra sende · Koz ♠";
      show(
        msg,
        row(
          names.map((n, i) => n + " " + wins[i]).join("  /  "),
          trick.map(
            (c, i) =>
              "<div>" + names[(lead + i) % 4] + "<br>" + card(c) + "</div>",
          ),
        ) +
          row(
            "Elin" + (bid ? " · Hedef " + bid : ""),
            hands[0].map((c) =>
              card(
                c,
                bid &&
                  !full &&
                  legal(hands[0]).includes(c) &&
                  (() => {
                    put(0, c);
                    advance();
                  }),
              ),
            ),
          ),
        !bid
          ? range(13)
              .map((i) =>
                button(i + 1, () => {
                  bid = i + 1;
                  advance();
                }),
              )
              .join("")
          : full
            ? button("Sonraki el", () => {
                lead = winner;
                trick = [];
                advance();
              })
            : "",
      );
    }
    render();
  }
  function solitaire() {
    const cols = range(7).map((i) => deck.splice(0, i + 1)),
      hidden = range(7),
      bases = range(4).map(() => []);
    let waste = [],
      sel = null,
      msg = "Bir kart veya seri seç.";
    const piles = [...cols, waste, ...bases];
    function pick(p, i) {
      const a = piles[p];
      if (sel) {
        const [q, j] = sel,
          b = piles[q],
          c = b[j],
          top = a.at(-1);
        const valid =
          p < 7
            ? a.length
              ? red(c) != red(top) &&
                ((rank(c) + 1) % 13) + 1 == (rank(top) + 1) % 13
              : rank(c) == 11
            : p >= 8 &&
              q < 8 &&
              j == b.length - 1 &&
              suit(c) == p - 8 &&
              (rank(c) + 1) % 13 == a.length;
        if (valid && q != p) {
          a.push(...b.splice(j));
          if (q < 7 && hidden[q] && hidden[q] == b.length) hidden[q]--;
          sel = null;
          msg = "Bir kart veya seri seç.";
          done = bases.every((x) => x.length == 13);
          return render();
        }
        if (q == p && j == i) {
          sel = null;
          msg = "Seçim kaldırıldı.";
          return render();
        }
        if (!a.length || p >= 8) {
          msg = "Bu hamle geçersiz.";
          return render();
        }
      }
      sel = [p, i];
      msg = "Hedef sütuna veya üst yuvaya dokun.";
      render();
    }
    function render() {
      const slot = (p, label) => {
        const a = piles[p];
        return a.length
          ? card(a.at(-1), () => pick(p, a.length - 1), sel?.[0] == p)
          : button(label, sel && (() => pick(p, 0)), "piece empty");
      };
      const stock = button(
        deck.length || "↻",
        (deck.length || waste.length) &&
          (() => {
            if (deck.length) waste.push(deck.pop());
            else deck.push(...waste.splice(0).reverse());
            sel = null;
            msg = "Bir kart veya seri seç.";
            render();
          }),
        "piece " + (deck.length ? "back" : "empty"),
      );
      const grid = cols
        .map(
          (a, p) =>
            '<div class="stack">' +
            (a.length
              ? a
                  .map((c, i) =>
                    i < hidden[p]
                      ? card(null)
                      : card(c, () => pick(p, i), sel?.[0] == p && i >= sel[1]),
                  )
                  .join("")
              : slot(p, "K")) +
            "</div>",
        )
        .join("");
      show(
        done ? "Kazandın!" : msg,
        '<div class="patience">' +
          stock +
          (waste.length ? slot(7, "") : "<div></div>") +
          "<div></div>" +
          range(4)
            .map((i) => slot(8 + i, "♣♦♥♠"[i]))
            .join("") +
          grid +
          "</div>",
      );
    }
    render();
  }
  // Tile codes 0–51 denote colour and number. The false joker represents the wild tile's printed value.
  function complete(tiles, wild) {
    const a = Array(52).fill(0);
    let jokers = 0;
    for (const c of tiles)
      if (c == wild) jokers++;
      else a[c == 52 ? wild : c]++;
    if (a.filter((x) => x % 2).length <= jokers) return true;
    function search(j) {
      const first = a.findIndex(Boolean);
      if (first < 0) return !j;
      const groups = [];
      const colours = range(4)
        .map((k) => 13 * k + rank(first))
        .filter((c) => c != first);
      groups.push(
        [first, ...colours],
        ...colours.map((x) => [first, ...colours.filter((y) => y != x)]),
      );
      for (let n = 3; n <= 13; n++)
        for (
          let s = Math.max(0, rank(first) - n + 1);
          s <= Math.min(rank(first), 14 - n);
          s++
        ) {
          groups.push(range(n).map((i) => 13 * suit(first) + ((s + i) % 13)));
        }
      if (!rank(first))
        for (let n = 3; n <= 13; n++)
          groups.push(
            range(n).map((i) => 13 * suit(first) + ((14 - n + i) % 13)),
          );
      for (const g of groups) {
        const used = g.filter((c) => a[c]);
        const need = g.length - used.length;
        if (need > j) continue;
        used.forEach((c) => a[c]--);
        if (search(j - need)) return true;
        used.forEach((c) => a[c]++);
      }
      return false;
    }
    return search(jokers);
  }
  function okey() {
    const bag = shuffle([...range(53), ...range(53)]),
      indicator = bag.splice(
        bag.findIndex((c) => c != 52),
        1,
      )[0],
      wild = indicator - rank(indicator) + ((indicator + 1) % 13);
    const hands = range(4).map(() => bag.splice(0, 14)),
      h = hands[0],
      names = ["Sen", "Ece", "Can", "Ada"];
    let last = null,
      msg = "Bir taş at.",
      pairs = false;
    h.push(bag.pop());
    function tile(c, fn) {
      return button(
        c == 52 ? "★" : rank(c) + 1 + "<small>" + "●◆▲■"[suit(c)] + "</small> ",
        fn,
        "piece tile t" + suit(c) + (c == wild ? " wild" : ""),
      );
    }
    function discard(p, i) {
      last = hands[p].splice(i, 1)[0];
      if (complete(hands[p], wild)) {
        done = true;
        msg = p ? names[p] + " kazandı." : "Kazandın!";
        return true;
      }
      if (!bag.length) {
        done = true;
        msg = "Taşlar bitti. Berabere.";
        return true;
      }
    }

    if (network) {
      const byNumber = range(4).map(() => false);
      function live() {
        views((p) => {
          const a = hands[p],
            take = a.length === 14;
          a.sort((x, y) => (byNumber[p] ? rank(x) - rank(y) || x - y : x - y));
          function draw(c) {
            a.push(c);
            last = null;
            live();
          }
          show(
            done
              ? complete(a, wild) && a.length === 14
                ? "Kazandın!"
                : msg
              : turn !== p
                ? "Hamle bekleniyor."
                : take
                  ? "Taş çek."
                  : "Bir taş at.",
            row("Gösterge · Okey · Son atılan", [
              tile(indicator),
              tile(wild),
              last == null ? "–" : tile(last, take && (() => draw(last))),
            ]) +
              row(
                "Istakan · " + a.length,
                a.map((c, i) =>
                  tile(
                    c,
                    !take &&
                      (() => {
                        if (!discard(p, i)) turn = (p + 1) % 4;
                        else if (complete(a, wild)) msg = name(p) + " kazandı.";
                        live();
                      }),
                  ),
                ),
              ) +
              (done
                ? hands
                    .map((a, i) =>
                      i === p
                        ? ""
                        : row(
                            name(i),
                            a.map((c) => tile(c)),
                          ),
                    )
                    .join("")
                : ""),
            button(
              "Desteden çek · " + bag.length,
              take && (() => draw(bag.pop())),
            ) +
              button("Yerden al", take && last != null && (() => draw(last))) +
              button(byNumber[p] ? "Renge göre diz" : "Sayıya göre diz", () => {
                byNumber[p] = !byNumber[p];
                live();
              }),
          );
        });
      }
      return live();
    }

    function score(a, c) {
      return c == wild
        ? 99
        : sum(
            a.map((d) =>
              d == c
                ? 1
                : rank(d) == rank(c)
                  ? 2
                  : suit(d) == suit(c) && Math.abs(c - d) <= 2
                    ? 3 - Math.abs(c - d)
                    : 0,
            ),
          );
    }
    function play(i) {
      if (!discard(0, i)) {
        for (let p = 1; p < 4; p++) {
          const a = hands[p];
          a.push(score(a, last) >= 3 && random(4) != 0 ? last : bag.pop());

          const best = a.findIndex((_, k) =>
            complete(
              a.filter((_, j) => j != k),
              wild,
            ),
          );
          const scores = a.map((c) => score(a, c));
          if (discard(p, best < 0 ? scores.indexOf(Math.min(...scores)) : best))
            break;
        }
        if (!done) msg = "Yerden veya desteden taş çek.";
      }
      render();
    }
    function draw(c) {
      h.push(c);
      last = null;
      msg = "Bir taş at.";
      render();
    }
    function render() {
      h.sort((a, b) => (pairs ? rank(a) - rank(b) || a - b : a - b));
      const take = h.length == 14 && !done;
      show(
        msg,
        row("Gösterge · Okey · Son atılan", [
          tile(indicator),
          tile(wild),
          last == null ? "—" : tile(last, take && (() => draw(last))),
        ]) +
          row(
            "Istakan · " + h.length,
            h.map((c, i) => tile(c, !done && !take && (() => play(i)))),
          ) +
          (done
            ? hands
                .slice(1)
                .map((a, i) =>
                  row(
                    names[i + 1],
                    a.map((c) => tile(c)),
                  ),
                )
                .join("")
            : ""),
        button(
          "Desteden çek · " + bag.length,
          take && (() => draw(bag.pop())),
        ) +
          button("Yerden al", take && (() => draw(last))) +
          button(pairs ? "Renge göre diz" : "Sayıya göre diz", () => {
            pairs = !pairs;
            render();
          }),
      );
    }
    render();
  }
  const roll = () => [random(6) + 1, random(6) + 1],
    diceText = (d) => d.map((x) => "⚀⚁⚂⚃⚄⚅"[x - 1]).join(" ");
  function race() {
    const initial = [2, 2, 2, 3, 3, 3],
      boards = [initial.slice(), initial.slice()],
      opened = [false, false];
    let msg = "Zar atarak başla.";
    function raceRoll(p) {
      const d = roll(),
        a = boards[p];
      for (const n of d) {
        let i = n - 1;
        while (i >= 0 && !a[i]) i--;
        if (i >= 0) a[i] = d[0] == d[1] ? 0 : a[i] - 1;
        if (!sum(a)) {
          if (opened[p]) done = true;
          else {
            opened[p] = true;
            boards[p] = initial.slice();
          }
          break;
        }
        if (d[0] == d[1]) break;
      }
      return (p ? "Rakip " : "Sen ") + diceText(d);
    }
    function play() {
      if (network) {
        msg = raceRoll(turn).replace(/^(Rakip|Sen)/, name(turn));
        if (done) msg += " · " + name(turn) + " kazandı.";
        else turn = 1 - turn;
        return render();
      }

      msg = raceRoll(0);
      if (!done) msg += " / " + raceRoll(1);
      if (done) msg += sum(boards[0]) ? " · Rakip kazandı." : " · Kazandın!";
      render();
    }
    function render() {
      if (network && !painting) return views(render);
      show(
        msg,
        [1, 0]
          .map((p) =>
            row(
              (network ? name(p) : p ? "Rakip" : "Sen") +
                (opened[p] ? " · Toplanacak" : " · Açılacak"),
              boards[p].map(
                (x, i) =>
                  '<div class="lane">' +
                  (i + 1) +
                  "<b>" +
                  ("●".repeat(x) || "–") +
                  "</b></div>",
              ),
            ),
          )
          .join(""),
        button("Zar at", play),
      );
    }
    render();
  }
  // Distances count down to zero for both players. 25 holds captured checkers.
  function moves(a, b, dice) {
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
        const length =
          1 + (left.length ? moves(x, y, left)[0]?.length || 0 : 0);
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
  function tavla() {
    function setup() {
      const a = Array(26).fill(0);
      a[24] = 2;
      a[13] = 5;
      a[8] = 3;
      a[6] = 5;
      return a;
    }
    let a = setup(),
      b = setup(),
      dice = [],
      options = [],
      msg = "Beyaz pullar senin. Zar at.",
      source = 0;
    function throwDice() {
      const d = roll();
      return d[0] == d[1] ? d.concat(d) : d;
    }
    function next() {
      source = 0;
      options = moves(a, b, dice);

      if (network) {
        if (!sum(a)) {
          done = true;
          msg = name(turn) + " kazandı!";
        } else if (!options.length) {
          msg = (dice.length ? "Hamle kalmadı. " : "") + "Zar sırası değişti.";
          dice = [];
          turn = 1 - turn;
          [a, b] = [b, a];
        } else
          msg =
            diceText(dice) +
            " · " +
            (a[25] ? "Kırık pul girişi" : "Pul seçimi");
        return render();
      }

      if (!sum(a)) {
        done = true;
        msg = "Kazandın!";
      } else if (!options.length) {
        let cpu = throwDice();
        msg = (dice.length ? "Geçiş yok. " : "") + "Rakip " + diceText(cpu);
        while (cpu.length) {
          const choices = moves(b, a, cpu);
          const score = (m) =>
            m.hit * 5 +
            (!m.to ? 4 : 0) +
            (m.x[m.to] == 2 ? 2 : 0) +
            (m.x[m.i] == 1 ? -1 : 0);
          const m = choices.sort((x, y) => score(y) - score(x))[0];
          if (!m) break;
          b = m.x;
          a = m.y;
          cpu = m.left;
        }
        dice = [];
        if (!sum(b)) {
          done = true;
          msg = "Rakip kazandı.";
        }
      } else
        msg =
          diceText(dice) + " · " + (a[25] ? "Kırık pulunu gir." : "Pul seç.");
      render();
    }
    function play(m) {
      a = m.x;
      b = m.y;
      dice = m.left;
      next();
    }
    function select(i) {
      const list = options.filter((m) => m.i == i);
      if (list.length == 1) return play(list[0]);
      source = i;
      msg = diceText(dice) + " · Hedef seç.";
      render();
    }
    function render() {
      if (network && !painting)
        return views((p) => {
          if (p !== turn) [a, b] = [b, a];
          render();
          if (p !== turn) [a, b] = [b, a];
        });

      function point(i) {
        const n = a[i] || b[25 - i],
          target =
            (!network || view === turn) &&
            options.find((m) => m.i == source && m.to == i),
          can = (!network || view === turn) && options.some((m) => m.i == i);
        return button(
          i +
            '<b class="' +
            (a[i] ? "white" : "black") +
            '">' +
            (n || "") +
            "</b>",
          target ? () => play(target) : can ? () => select(i) : null,
          "point " + (target || source == i ? "selected" : ""),
        );
      }
      const board =
        '<div class="board">' +
        range(12)
          .map((i) => point(13 + i))
          .join("") +
        range(12)
          .map((i) => point(12 - i))
          .join("") +
        "</div>";
      const status =
        "Toplanan · Sen " +
        (15 - sum(a)) +
        " / Rakip " +
        (15 - sum(b)) +
        " · Kırık " +
        a[25] +
        " / " +
        b[25];
      show(
        msg,
        board + "<p>" + status + "</p>",
        network && view !== turn
          ? ""
          : dice.length
            ? options
                .filter((m) => !source || m.i == source)
                .map((m) =>
                  button(
                    (m.i == 25 ? "Kırık" : m.i) + " → " + (m.to || "Topla"),
                    () => play(m),
                  ),
                )
                .join("") +
              (source
                ? button("Vazgeç", () => {
                    source = 0;
                    render();
                  })
                : "")
            : button("Zar at", () => {
                dice = throwDice();
                next();
              }),
      );
    }
    render();
  }
  const games = {
    tavla: [
      tavla,
      "24’ten 1’e ilerle. Puluna veya aşağıdaki hamleye dokun. Tüm pulların son altı haneye geldiğinde toplayabilirsin. Sayılar pul adedini gösterir.",
    ],
    "kiz-tavlasi": [
      race,
      "Önce bütün pulları aç, sonra topla. Her zar ilgili haneden bir pul alır. Boşsa en yakın alt hane kullanılır. Çift, haneyi boşaltır.",
    ],
    pisti: [
      pisti,
      "Aynı değeri veya valeyi atarak masayı al. Tek kartı eşlersen 10, valeyi valeyle eşlersen 20 puan kazanırsın. As ve vale 1, sinek ikilisi 2, karo onlusu 3, kart çoğunluğu 3 puan.",
    ],
    batak: [
      batak,
      "Koz maça. Hedefini seç ve en az o kadar el al. Rengi takip et, mümkünse yükselt. Renk yoksa koz at. Koz kırılmadan başka rengin varsa maça çıkamazsın.",
    ],
    "papaz-kacti": [
      papaz,
      "Kapalı bir kart seç. Eşler otomatik atılır. Rakibin de senden bir kart çeker. Tek papaz elinde kalırsa kaybedersin.",
    ],
    blackjack: [
      blackjack,
      "21’i aşmadan krupiyeyi geç. Resimli kartlar 10, as 1 veya 11 sayılır. Krupiye 17’de durur.",
    ],
    poker: [
      poker,
      "Beş kart pokeri · Bahissiz. İstediğin kartları bir defa değiştir. En güçlü beşli kazanır.",
    ],
    solitaire: [
      solitaire,
      "Sol üstten kart aç. Sütunlarda dönüşümlü renklerle azalan seriler kur. Boş sütuna papaz, üst yuvalara aynı türden as ile başlayarak artan kartlar koy.",
    ],
    okey: [
      okey,
      "Aynı renkte ardışık veya farklı renklerde aynı sayılı en az üç taştan gruplar kur. 14 taşı gruplara veya yedi çifte tamamlayıp fazlayı at. Altın çerçeveli okey serbesttir. ★ onun yazılı değerini taşır.",
    ],
  };
  function start() {
    actions = [];
    done = false;
    deck = shuffle(range(52));
    document.querySelector("#rules").textContent = games[game][1];
    turn = 0;
    if (network && game === "poker") return livePoker();
    if (network && game === "blackjack") return liveBlackjack();
    games[game][0]();
  }
  document.querySelector("#reset").onclick = start;
  start();
  setupOnline();
})();
