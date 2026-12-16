(() => {
  const hashRoom = () =>
    location.hash.match(/(?:^#|&)oda=([a-z0-9]{6,20})$/)?.[1];
  const code = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
  // One browser per game holds the directory. Listings belong to live connections only.
  function directory(peer, prefix, capacity, display) {
    const id = prefix + "lobby-v2";
    let hub,
      link,
      timer,
      closed = false,
      advert = 0;
    const clients = new Map();
    function publish() {
      const rooms = [];
      for (const [c, count] of clients)
        if (count && c.open && c.peer.startsWith(prefix))
          rooms.push([c.peer.slice(prefix.length), count]);
      for (const c of clients.keys()) if (c.open) c.send({ rooms });
    }
    function elect() {
      if (hub || closed) return;
      const candidate = (hub = new Peer(id, { debug: 0 }));
      candidate.on("connection", (c) => {
        c.on("open", () => {
          clients.set(c, 0);
          publish();
        });
        c.on("data", (n) => {
          if (!clients.has(c) || !Number.isInteger(n) || n < 0 || n >= capacity)
            return;
          if (clients.get(c) !== n) {
            clients.set(c, n);
            publish();
          }
        });
        function drop() {
          if (clients.delete(c)) publish();
        }
        c.on("close", drop);
        c.on("error", drop);
      });
      function release() {
        if (hub !== candidate) return;
        hub = null;
        clients.clear();
        candidate.destroy();
      }
      candidate.on("error", (e) => {
        if (e.type !== "peer-unavailable" && e.type !== "webrtc") release();
      });
      candidate.on("disconnected", release);
    }
    function retry() {
      if (closed) return;
      clearTimeout(timer);
      const old = link;
      link = null;
      old?.close();
      display(null);
      timer = setTimeout(connect, 900 + Math.random() * 900);
    }
    function connect() {
      if (closed || peer.destroyed) return;
      if (peer.disconnected) return retry();
      const c = (link = peer.connect(id, { reliable: true }));
      if (!c) return retry();
      timer = setTimeout(retry, 11000);
      c.on("open", () => {
        if (link === c) {
          clearTimeout(timer);
          c.send(advert);
        }
      });
      c.on("data", (m) => {
        if (link === c && Array.isArray(m?.rooms)) display(m.rooms);
      });
      for (const event of ["close", "error"])
        c.on(event, () => {
          if (link === c) retry();
        });
    }
    function missing() {
      if (!closed && !link?.open) {
        elect();
        retry();
      }
    }
    connect();
    return {
      missing,
      update(n) {
        advert = n;
        if (link?.open) link.send(n);
      },
      close() {
        closed = true;
        clearTimeout(timer);
        link?.close();
        hub?.destroy();
      },
    };
  }
  window.ekOnline = (opts) => {
    const { box, game, capacity = 2 } = opts,
      prefix = "emrekartin-" + game + "-";
    let peer,
      dir,
      role = "",
      room = "",
      started = false,
      joining = false,
      rooms = null,
      notice = "",
      timeout;
    const guests = new Set();
    box.innerHTML =
      '<div class="room-buttons"><button>Oda kur</button><button hidden>Odadan ayrıl</button><button hidden>Linki kopyala</button></div><p class="online-status" role="status"></p><div class="room-list"></div><small>Odalar herkese açık. Oyun ' +
      capacity +
      " kişiyle başlar. Oda sahibi ayrılırsa oda kapanır.</small>";
    const [create, exit, copy] = box.querySelectorAll("button"),
      status = box.querySelector("p"),
      list = box.querySelector(".room-list");
    function draw() {
      list.replaceChildren();
      create.hidden = !!role;
      create.disabled = !peer?.open;
      exit.hidden = !role;
      copy.hidden = role !== "host" || started;
      if (started) {
        status.textContent = "Oda " + room + " · Oyun başladı.";
        return;
      }
      if (role) {
        status.textContent = joining
          ? "Bağlanılıyor…"
          : "Oda " +
            room +
            " · " +
            (role === "host" ? guests.size + 1 : waiting) +
            "/" +
            capacity +
            " · Oyuncu bekleniyor…";
        return;
      }
      status.textContent =
        notice ||
        (!rooms
          ? "Odalar aranıyor…"
          : rooms.length
            ? "Açık odalar"
            : "Henüz açık oda yok. İlk odayı sen kurabilirsin.");
      for (const entry of (rooms || []).slice(0, 100)) {
        if (!Array.isArray(entry)) continue;
        const [r, n] = entry;
        if (
          typeof r !== "string" ||
          !/^[a-f0-9]{12}$/.test(r) ||
          !Number.isInteger(n) ||
          n < 1 ||
          n >= capacity ||
          prefix + r === peer?.id
        )
          continue;
        const b = document.createElement("button");
        b.textContent = "Oda " + r + " · " + n + "/" + capacity + " · Katıl";
        b.onclick = () => join(r);
        list.append(b);
      }
    }
    let waiting = 1;
    function clear(message = "") {
      const playing = started;
      clearTimeout(timeout);
      role = "";
      started = joining = false;
      notice = message;
      dir?.update(0);
      const old = [...guests];
      guests.clear();
      old.forEach((c) => c.close());
      if (hashRoom())
        history.replaceState(null, "", location.pathname + location.search);
      draw();
      if (playing) opts.onEnd();
    }
    function sync() {
      const n = guests.size + 1;
      started = n === capacity;
      dir?.update(started ? 0 : n);
      let seat = 0;
      for (const c of guests) {
        c.seat = ++seat;
        c.send({ kind: "seats", seat, count: n });
      }
      draw();
      if (started) opts.onStart("host", 0);
    }
    function watch(c, incoming) {
      const watchdog = setTimeout(() => {
        if (!c.open) c.close();
      }, 15000);
      function drop() {
        clearTimeout(watchdog);
        if (!guests.delete(c)) return;
        if (started || !incoming)
          clear("Bağlantı sona erdi. Başka bir odaya katılabilirsin.");
        else sync();
      }
      c.on("close", drop);
      c.on("error", drop);
      c.on("open", () => {
        clearTimeout(watchdog);
        if (incoming) {
          if (role !== "host" || started || guests.size >= capacity - 1) {
            c.send({ kind: "full" });
            setTimeout(() => c.close(), 300);
            return;
          }
          guests.add(c);
          sync();
        }
      });
      c.on("data", (m) => {
        if (!guests.has(c) || !m) return;
        if (!incoming && !started) {
          if (m.kind === "full") return clear("Oda dolu veya kapandı.");
          if (
            m.kind !== "seats" ||
            !Number.isInteger(m.seat) ||
            !Number.isInteger(m.count) ||
            m.seat < 1 ||
            m.seat >= m.count ||
            m.count > capacity
          )
            return;
          clearTimeout(timeout);
          joining = false;
          waiting = m.count;
          started = waiting === capacity;
          draw();
          if (started) opts.onStart("guest", m.seat);
        } else if (
          started &&
          m.kind === "game" &&
          m.data &&
          typeof m.data === "object"
        )
          opts.onMessage(m.data, incoming ? c.seat : 0);
      });
    }
    // Let chess and checkers players browse without resetting a local match.
    const shortcut = document.getElementById("browse-rooms");
    const mode = document.querySelector('select[id$="mode"]');
    function syncShortcut() {
      if (!shortcut) return;
      shortcut.hidden = mode.value === "online";
      shortcut.setAttribute("aria-expanded", String(!box.hidden));
      shortcut.textContent = box.hidden ? "Açık odalar" : "Listeyi kapat";
    }
    if (shortcut) {
      shortcut.onclick = () => {
        if (box.hidden) browse();
        else leave();
      };
      mode.addEventListener("change", () => {
        if (mode.value !== "online" && !box.hidden) leave();
        syncShortcut();
      });
    }
    function enterOnline() {
      if (shortcut && mode.value !== "online") {
        mode.value = "online";
        mode.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    function join(r) {
      if (role || !peer?.open) return;
      enterOnline();
      room = r;
      role = "guest";
      joining = true;
      draw();
      const c = peer.connect(prefix + r, { reliable: true });
      if (!c) return clear("Odaya bağlanılamadı.");
      guests.add(c);
      watch(c, false);
      timeout = setTimeout(() => clear("Oda yanıt vermedi."), 16000);
    }
    function leave() {
      box.hidden = true;
      syncShortcut();
      dir?.close();
      dir = null;
      const old = peer;
      peer = null;
      rooms = null;
      clear();
      old?.destroy();
    }
    function browse(r) {
      if (peer && !peer.destroyed) return;
      box.hidden = false;
      syncShortcut();
      notice = "";
      draw();
      if (!window.Peer) {
        status.textContent = "Bağlantı kütüphanesi yüklenemedi.";
        return;
      }
      const p = (peer = new Peer(prefix + code(), { debug: 0 }));
      p.on("open", () => {
        if (peer !== p || dir) return;
        dir = directory(p, prefix, capacity, (data) => {
          rooms = data;
          draw();
        });
        draw();
        if (r) join(r);
      });
      p.on("connection", (c) => {
        if (p === peer) watch(c, true);
        else c.close();
      });
      p.on("error", (e) => {
        if (peer !== p) return;
        if (e.type === "peer-unavailable") {
          if (e.message?.includes(prefix + "lobby-v2")) dir?.missing();
          else if (joining) clear("Oda bulunamadı.");
          else dir?.missing();
        } else if (p.destroyed || !dir) {
          notice = "Bağlantı kurulamadı. Online modunu yeniden aç.";
          draw();
        }
      });
      p.on("disconnected", () => {
        if (peer === p && !p.destroyed)
          setTimeout(() => {
            if (peer === p && p.disconnected && !p.destroyed) p.reconnect();
          }, 2000);
      });
    }
    create.onclick = () => {
      if (!role && peer?.open) {
        enterOnline();
        room = peer.id.slice(prefix.length);
        role = "host";
        copy.textContent = "Linki kopyala";
        sync();
      }
    };
    exit.onclick = () => clear();
    copy.onclick = async () => {
      const url = location.origin + location.pathname + "#oda=" + room;
      try {
        await navigator.clipboard.writeText(url);
        copy.textContent = "Kopyalandı";
      } catch {
        window.prompt("Davet bağlantısı", url);
      }
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("pageshow", (e) => {
      if (
        e.persisted &&
        document.querySelector('select[id$="mode"]')?.value === "online"
      )
        browse();
    });
    const r = hashRoom();
    if (r) setTimeout(() => browse(r), 0);
    return {
      host: browse,
      leave,
      role: () => role,
      pending: () => !!hashRoom(),
      connected: () => started,
      send(data, seat) {
        if (started)
          for (const c of guests)
            if (c.open && (seat == null || seat === c.seat))
              c.send({ kind: "game", data });
      },
    };
  };
})();
