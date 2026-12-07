(function () {
  "use strict";

  const ITEMS = window.DOLL_CATALOG || [];

  const COLOR_OPTIONS = [
    { name: "Pembe", hex: "#F4A7C1" },
    { name: "Mavi", hex: "#89C4F4" },
    { name: "Sarı", hex: "#F4CE74" },
    { name: "Zümrüt", hex: "#4CA684" },
    { name: "Bordo", hex: "#A64D69" },
    { name: "Beyaz", hex: "#F7F4F0" }
  ];

  const SCENES = {
    garden: "assets/bg-garden.svg",
    mosque: "assets/bg-mosque.svg",
    eidroom: "assets/bg-eidroom.svg",
    night: "assets/bg-night.svg",
    library: "assets/bg-library.svg"
  };

  /* =========================================================
     1. SES MOTORU (Web Audio API)
  ========================================================= */
  const Sound = {
    ctx: null,
    muted: false,
    getCtx() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    playPop() {
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.08);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.12);
    },
    playRemove() {
      const ctx = this.getCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.08);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.1);
    },
    playMagic() {
      const ctx = this.getCtx();
      if (!ctx) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const now = ctx.currentTime;
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.001, now + idx * 0.08);
        gain.gain.linearRampToValueAtTime(0.13, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 0.24);
      });
    }
  };

  /* =========================================================
     2. RENK & SVG YARDIMCILARI
  ========================================================= */
  function shadeColor(hex, percent) {
    const num = parseInt(hex.replace("#", ""), 16);
    const r = Math.min(255, Math.max(0, (num >> 16) + Math.round(2.55 * percent)));
    const g = Math.min(255, Math.max(0, ((num >> 8) & 0x00FF) + Math.round(2.55 * percent)));
    const b = Math.min(255, Math.max(0, (num & 0x0000FF) + Math.round(2.55 * percent)));
    return `#${(0x1000000 + r * 0x10000 + g * 0x100 + b).toString(16).slice(1)}`;
  }

  function getItemSrc(item, hex) {
    const activeHex = hex || item.defaultColor;
    if (activeHex.toLowerCase() === item.defaultColor.toLowerCase()) {
      return `assets/${item.id}.svg`;
    }
    const dark = shadeColor(activeHex, -20);
    const light = shadeColor(activeHex, 18);
    const body = item.tpl
      .replace(/\{\{C\}\}/g, activeHex)
      .replace(/\{\{D\}\}/g, dark)
      .replace(/\{\{L\}\}/g, light);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="700" viewBox="0 0 500 700">${body}</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  /* =========================================================
     3. DURUM YÖNETİMİ
  ========================================================= */
  const state = {
    filter: "all",
    scene: "garden",
    itemColors: {},
    equipped: {
      shoes: null,
      bottom: null,
      top: null,
      dress: null,
      hijab: null,
      accessories: []
    }
  };

  ITEMS.forEach(item => {
    state.itemColors[item.id] = item.defaultColor;
  });

  const dropZone = document.getElementById("drop-zone");
  const dollCanvas = document.getElementById("doll-canvas");
  const layerBg = document.getElementById("layer-bg");
  const layerHair = document.getElementById("layer-hair");
  const wardrobeGrid = document.getElementById("wardrobe-grid");

  const slotEls = {
    shoes: document.getElementById("layer-shoes"),
    bottom: document.getElementById("layer-bottom"),
    top: document.getElementById("layer-top"),
    dress: document.getElementById("layer-dress"),
    hijab: document.getElementById("layer-hijab"),
    accessory: document.getElementById("layer-accessories")
  };

  function showToast(msg) {
    const t = document.getElementById("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 2100);
  }

  function isEquipped(itemId) {
    return (
      state.equipped.shoes === itemId ||
      state.equipped.bottom === itemId ||
      state.equipped.top === itemId ||
      state.equipped.dress === itemId ||
      state.equipped.hijab === itemId ||
      state.equipped.accessories.includes(itemId)
    );
  }

  /* =========================================================
     4. GİYDİRME & ÇIKARMA
  ========================================================= */
  function equipItem(item, playSound = true) {
    if (item.category === "dress") {
      state.equipped.top = null;
      state.equipped.bottom = null;
      state.equipped.dress = item.id;
    } else if (item.category === "top" || item.category === "bottom") {
      state.equipped.dress = null;
      state.equipped[item.category] = item.id;
    } else if (item.category === "accessory") {
      if (!state.equipped.accessories.includes(item.id)) {
        state.equipped.accessories.push(item.id);
      }
    } else {
      state.equipped[item.category] = item.id;
    }

    if (playSound) Sound.playPop();
    renderDoll(item.id);
    renderWardrobe();
  }

  function unequipItem(itemId, playSound = true) {
    const item = ITEMS.find(i => i.id === itemId);
    if (!item) return;

    if (item.category === "accessory") {
      state.equipped.accessories = state.equipped.accessories.filter(id => id !== itemId);
    } else if (state.equipped[item.category] === itemId) {
      state.equipped[item.category] = null;
    }

    if (playSound) Sound.playRemove();
    renderDoll();
    renderWardrobe();
  }

  function createEquippedImg(item, animateId) {
    const img = document.createElement("img");
    img.src = getItemSrc(item, state.itemColors[item.id]);
    img.alt = item.name;
    img.className = "equipped-item" + (item.id === animateId ? " snap-anim" : "");
    img.draggable = false;
    img.dataset.itemId = item.id;

    img.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      unequipItem(item.id, true);
    });

    img.addEventListener("pointerdown", (e) => {
      startDrag(e, item, img, true);
    });

    return img;
  }

  function renderDoll(animateId = null) {
    layerBg.src = SCENES[state.scene];
    layerHair.classList.toggle("hidden", Boolean(state.equipped.hijab));

    ["shoes", "bottom", "top", "dress", "hijab"].forEach(cat => {
      const container = slotEls[cat];
      container.innerHTML = "";
      const id = state.equipped[cat];
      if (id) {
        const item = ITEMS.find(i => i.id === id);
        if (item) container.appendChild(createEquippedImg(item, animateId));
      }
    });

    const accContainer = slotEls.accessory;
    accContainer.innerHTML = "";
    state.equipped.accessories.forEach(id => {
      const item = ITEMS.find(i => i.id === id);
      if (item) accContainer.appendChild(createEquippedImg(item, animateId));
    });
  }

  /* =========================================================
     5. GARDIROP RENDER, RENK NOKTACIKLARI & SEKMELER
  ========================================================= */
  function renderWardrobe() {
    wardrobeGrid.innerHTML = "";
    const filtered = state.filter === "all"
      ? ITEMS
      : ITEMS.filter(i => i.category === state.filter);

    filtered.forEach(item => {
      const activeHex = state.itemColors[item.id];
      const card = document.createElement("div");
      card.className = "wardrobe-card" + (isEquipped(item.id) ? " equipped" : "");
      card.dataset.itemId = item.id;

      const dotsHtml = COLOR_OPTIONS.map(c => {
        const isAct = c.hex.toLowerCase() === activeHex.toLowerCase() ? " active" : "";
        return `<button type="button" class="color-dot${isAct}" data-hex="${c.hex}" title="${c.name}" aria-label="${item.name} ${c.name}" style="background:${c.hex}"></button>`;
      }).join("");

      card.innerHTML = `
        <div class="card-thumb-wrap">
          <img src="${getItemSrc(item, activeHex)}" alt="${item.name}" class="card-thumb" draggable="false" />
        </div>
        <div class="card-name">${item.name}</div>
        <div class="color-dots">${dotsHtml}</div>
      `;

      // Renk noktacıklarına tıklanınca sürükleme başlatma, rengi değiştir
      card.querySelectorAll(".color-dot").forEach(dot => {
        dot.addEventListener("pointerdown", (e) => e.stopPropagation());
        dot.addEventListener("click", (e) => {
          e.stopPropagation();
          Sound.playPop();
          state.itemColors[item.id] = dot.dataset.hex;
          renderWardrobe();
          if (isEquipped(item.id)) renderDoll(item.id);
        });
      });

      card.addEventListener("pointerdown", (e) => {
        startDrag(e, item, card, false);
      });

      wardrobeGrid.appendChild(card);
    });
  }

  document.getElementById("filter-tabs").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (!btn) return;
    Sound.playRemove();
    state.filter = btn.dataset.filter;
    document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderWardrobe();
  });

  document.getElementById("scene-bar").addEventListener("click", (e) => {
    const btn = e.target.closest(".scene-btn");
    if (!btn) return;
    Sound.playPop();
    state.scene = btn.dataset.scene;
    document.querySelectorAll(".scene-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderDoll();
  });

  /* =========================================================
     6. SÜRÜKLE VE BIRAK (Pointer Events)
  ========================================================= */
  let dragState = null;

  function isPointInDropZone(clientX, clientY) {
    const rect = dropZone.getBoundingClientRect();
    return (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    );
  }

  function startDrag(e, item, sourceEl, fromDoll) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const sourceRect = sourceEl.getBoundingClientRect();

    const ghost = document.createElement("img");
    ghost.src = getItemSrc(item, state.itemColors[item.id]);
    ghost.className = "drag-ghost";
    ghost.style.left = `${startX}px`;
    ghost.style.top = `${startY}px`;
    ghost.style.opacity = "0";
    document.body.appendChild(ghost);

    dragState = { item, sourceEl, sourceRect, fromDoll, startX, startY, moved: false, ghost };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(e) {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.moved && Math.hypot(dx, dy) > 6) {
      dragState.moved = true;
      dragState.ghost.style.opacity = "1";
      if (dragState.fromDoll) dragState.sourceEl.style.opacity = "0.25";
    }
    if (!dragState.moved) return;

    dragState.ghost.style.left = `${e.clientX}px`;
    dragState.ghost.style.top = `${e.clientY}px`;

    const overDoll = isPointInDropZone(e.clientX, e.clientY);
    dropZone.classList.toggle("drag-active", overDoll && !dragState.fromDoll);
  }

  function animateGhostReturn(ghost, targetRect) {
    const targetX = targetRect.left + targetRect.width / 2;
    const targetY = targetRect.top + targetRect.height / 2;
    ghost.classList.add("returning");
    requestAnimationFrame(() => {
      ghost.style.left = `${targetX}px`;
      ghost.style.top = `${targetY}px`;
    });
    setTimeout(() => ghost.remove(), 290);
  }

  function onPointerUp(e) {
    if (!dragState) return;
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);

    dropZone.classList.remove("drag-active");
    const { item, sourceEl, sourceRect, fromDoll, moved, ghost } = dragState;
    dragState = null;

    if (fromDoll) sourceEl.style.opacity = "1";

    if (!moved) {
      ghost.remove();
      if (!fromDoll) equipItem(item, true);
      return;
    }

    const droppedInside = isPointInDropZone(e.clientX, e.clientY);

    if (fromDoll) {
      ghost.remove();
      if (!droppedInside) unequipItem(item.id, true);
    } else {
      if (droppedInside) {
        ghost.remove();
        equipItem(item, true);
      } else {
        Sound.playRemove();
        animateGhostReturn(ghost, sourceRect);
      }
    }
  }

  /* =========================================================
     7. KONTROL BUTONLARI (Temizle, Sürpriz Kombin, İndir)
  ========================================================= */
  document.getElementById("btn-clear").addEventListener("click", () => {
    Sound.playRemove();
    state.equipped = { shoes: null, bottom: null, top: null, dress: null, hijab: null, accessories: [] };
    renderDoll();
    renderWardrobe();
    showToast("🧹 Tüm kıyafetler dolaba kaldırıldı");
  });

  function flyItemToDoll(item, delay) {
    return new Promise((resolve) => {
      setTimeout(() => {
        const card = wardrobeGrid.querySelector(`[data-item-id="${item.id}"]`);
        const dollRect = dollCanvas.getBoundingClientRect();
        const targetX = dollRect.left + dollRect.width / 2;
        const targetY = dollRect.top + dollRect.height / 2;

        if (!card) {
          equipItem(item, false);
          resolve();
          return;
        }

        const cardRect = card.getBoundingClientRect();
        const clone = document.createElement("img");
        clone.src = getItemSrc(item, state.itemColors[item.id]);
        clone.className = "fly-clone";
        clone.style.left = `${cardRect.left + cardRect.width / 2}px`;
        clone.style.top = `${cardRect.top + cardRect.height / 2}px`;
        document.body.appendChild(clone);

        requestAnimationFrame(() => {
          clone.style.left = `${targetX}px`;
          clone.style.top = `${targetY}px`;
          clone.style.transform = "translate(-50%, -50%) scale(1.2)";
          clone.style.opacity = "0.85";
        });

        setTimeout(() => {
          clone.remove();
          equipItem(item, false);
          resolve();
        }, 430);
      }, delay);
    });
  }

  document.getElementById("btn-random").addEventListener("click", async () => {
    Sound.playMagic();
    state.equipped = { shoes: null, bottom: null, top: null, dress: null, hijab: null, accessories: [] };

    const sceneKeys = Object.keys(SCENES);
    state.scene = sceneKeys[Math.floor(Math.random() * sceneKeys.length)];
    document.querySelectorAll(".scene-btn").forEach(b => {
      b.classList.toggle("active", b.dataset.scene === state.scene);
    });
    renderDoll();
    renderWardrobe();

    const pick = (cat) => {
      const list = ITEMS.filter(i => i.category === cat);
      const item = list[Math.floor(Math.random() * list.length)];
      state.itemColors[item.id] = COLOR_OPTIONS[Math.floor(Math.random() * COLOR_OPTIONS.length)].hex;
      return item;
    };

    const chosen = [];
    if (Math.random() > 0.45) {
      chosen.push(pick("dress"));
    } else {
      chosen.push(pick("bottom"));
      chosen.push(pick("top"));
    }
    chosen.push(pick("shoes"));
    if (Math.random() > 0.15) chosen.push(pick("hijab"));

    const accList = ITEMS.filter(i => i.category === "accessory").sort(() => 0.5 - Math.random());
    accList.slice(0, Math.floor(Math.random() * 2) + 1).forEach(acc => {
      state.itemColors[acc.id] = COLOR_OPTIONS[Math.floor(Math.random() * COLOR_OPTIONS.length)].hex;
      chosen.push(acc);
    });

    await Promise.all(chosen.map((item, idx) => flyItemToDoll(item, idx * 85)));
    renderWardrobe();
    showToast("🪄 Sürpriz kombin hazır!");
  });

  document.getElementById("btn-sound").addEventListener("click", (e) => {
    Sound.muted = !Sound.muted;
    const btn = e.currentTarget;
    btn.classList.toggle("muted", Sound.muted);
    btn.textContent = Sound.muted ? "🔇" : "🔊";
    if (!Sound.muted) Sound.playPop();
  });

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  document.getElementById("btn-save").addEventListener("click", async () => {
    Sound.playPop();
    const layers = [SCENES[state.scene], "assets/character-base.svg"];
    if (!state.equipped.hijab) layers.push("assets/hair-braids.svg");

    ["shoes", "bottom", "top", "dress", "hijab"].forEach(cat => {
      const id = state.equipped[cat];
      if (id) {
        const item = ITEMS.find(i => i.id === id);
        if (item) layers.push(getItemSrc(item, state.itemColors[item.id]));
      }
    });

    state.equipped.accessories.forEach(id => {
      const item = ITEMS.find(i => i.id === id);
      if (item) layers.push(getItemSrc(item, state.itemColors[item.id]));
    });

    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1000;
      canvas.height = 1400;
      const ctx = canvas.getContext("2d");

      const loadedImgs = await Promise.all(layers.map(loadImage));
      loadedImgs.forEach(img => ctx.drawImage(img, 0, 0, canvas.width, canvas.height));

      const pngUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = pngUrl;
      a.download = "hatira-fotografim.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("📸 Hatıra fotoğrafın PNG olarak indirildi!");
    } catch (err) {
      showToast("Tarayıcı güvenliği nedeniyle yerel sunucu üzerinden çalıştırın.");
    }
  });

  /* =========================================================
     8. BAŞLATMA
  ========================================================= */
  renderDoll();
  renderWardrobe();
})();
