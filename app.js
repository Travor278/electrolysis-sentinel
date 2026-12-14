"use strict";
/* index.html: the hero's thermal frame, 01 cell views, 03 fast / slow run, 04 loop, 05 graph, 06 demo, 07 glasses. */
(() => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const theme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
  const SANS = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  const NUM = '"SF Pro Display", -apple-system, "Segoe UI", "Helvetica Neue", Arial, sans-serif';

  /* visible-on-screen helper */
  const watchers = new Map();
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver(entries => {
      for (const e of entries) { const fn = watchers.get(e.target); if (fn) fn(e.isIntersecting); }
    }, { threshold: 0.2 })
    : null;
  const watch = (node, fn) => {
    if (!node) return;
    if (!io) { fn(true); return; }
    watchers.set(node, fn);
    io.observe(node);
  };
  let resizeT = 0;
  const onResize = fn => window.addEventListener("resize", () => { clearTimeout(resizeT); resizeT = setTimeout(fn, 120); });

  /* ---------- hero: the tankhouse loop; at 4.24-5.76 s it cuts to the fixed wall camera's thermal frame ---------- */
  const hero = $(".hero"), hv = $("#hv");
  if (hero && hv) {
    const IR_AT = [0.673, 0.632], AFTER_AT = [0.669, 0.797];   // the same plate end, in the thermal frame and back in the hall
    const marks = hv.querySelectorAll(".hv-hot, .hv-tag");
    // a point given as a fraction of the 1920 x 1080 frame, placed in the box under object-fit: cover
    const place = at => {
      const img = $(".hv-poster", hv), pos = getComputedStyle(img).objectPosition.split(" ").map(v => parseFloat(v) / 100);
      const W = hv.clientWidth, H = hv.clientHeight, s = Math.max(W / 1920, H / 1080);
      const x = (W - 1920 * s) * pos[0] + at[0] * 1920 * s, y = (H - 1080 * s) * pos[1] + at[1] * 1080 * s;
      for (const el of marks) { el.style.left = x.toFixed(1) + "px"; el.style.top = y.toFixed(1) + "px"; }
    };
    let state = "";
    const setState = st => {
      if (st === state) return;
      state = st;
      hero.classList.toggle("ir-on", st === "ir");
      hero.classList.toggle("after", st === "after");
      if (st === "ir") place(IR_AT); else if (st === "after") place(AFTER_AT);
    };
    onResize(() => { const st = state; state = ""; setState(st); });
    const video = $("video", hv);
    const SRC = { light: "img/hero-light.mp4", dark: "img/hero-dark.mp4" };
    const POSTER = { light: "img/hero-light.webp", dark: "img/hero-dark.webp" };
    const poster = $(".hv-poster", hv);
    document.addEventListener("es-theme", () => { if (poster) poster.src = POSTER[theme()]; });
    const canPlay = video && video.canPlayType && video.canPlayType('video/mp4; codecs="avc1.640020"');
    if (!reduce && canPlay && SRC.light) {
      hero.classList.add("has-video");
      let raf = 0, visible = false;
      const load = keep => {
        const t = keep ? video.currentTime : 0;
        video.classList.remove("ready");
        video.preload = "auto";
        video.src = SRC[theme()];
        video.addEventListener("loadedmetadata", () => {
          try { video.currentTime = t; } catch (e) { /* not seekable yet */ }
        }, { once: true });
        video.addEventListener("canplaythrough", () => { if (visible) video.play().catch(() => {}); }, { once: true });
        video.load();
      };
      video.addEventListener("playing", () => video.classList.add("ready"));
      const tick = () => {
        const t = video.currentTime;
        setState(t >= 4.24 && t < 5.76 ? "ir" : t >= 5.76 && t < 8.4 ? "after" : "");
        raf = requestAnimationFrame(tick);
      };
      document.addEventListener("es-theme", () => load(true));
      let loaded = false;
      watch(hero, v => {
        visible = v;
        cancelAnimationFrame(raf);
        if (v) {
          if (!loaded) { loaded = true; load(false); } else if (video.readyState >= 4) video.play().catch(() => {});
          raf = requestAnimationFrame(tick);
        } else video.pause();
      });
    } else if (!reduce) {
      // no VP9: the poster, and the same cut with the still thermal frame
      let timer = 0, on = false;
      const cycle = () => {
        setState("ir");
        timer = setTimeout(() => { setState(""); timer = setTimeout(cycle, 6000); }, 2400);
      };
      watch(hero, v => {
        if (v && !on) { on = true; timer = setTimeout(cycle, 4000); }
        else if (!v && on) { on = false; clearTimeout(timer); setState(""); }
      });
    }
  }

  /* ---------- 01: voltage, one frame, evidence across frames ---------- */
  const cellfig = $("#cellfig");
  if (cellfig) {
    const pic = $("#cellpic"), read = $("#cell-read"), note = $("#cell-note");
    const buttons = $$("[data-k]", $(".seg3", cellfig));
    const VIEW = {
      v: ["整槽", "只知道这一槽有问题", "槽电压是整槽一个数：知道这一槽不对，不知道是哪块板。"],
      f: ["不确定", "遮挡、别的热源都在干扰", "单帧热像里，天车挡住了几块板，别处还有一团热：只看这一帧，判不准。"],
      e: ["第 20 块", "靠导电排一端，连续几帧都在发热", "跨帧取证：邻帧都在这块板的板端发热，槽面可见 → 定位到第 20 块，推给工人。"],
    };
    let k = "v", auto = 0, userPicked = false;
    const show = key => {
      k = key;
      pic.dataset.k = key;
      buttons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.k === key)));
      read.replaceChildren(make("b", "", VIEW[key][0]), make("span", "", VIEW[key][1]));
      read.classList.toggle("hit", key === "e");
      note.textContent = VIEW[key][2];
    };
    buttons.forEach(b => b.addEventListener("click", () => { userPicked = true; clearInterval(auto); show(b.dataset.k); }));
    show("v");
    if (!reduce) {
      watch(cellfig, v => {
        clearInterval(auto);
        if (v && !userPicked) auto = setInterval(() => show({ v: "f", f: "e", e: "v" }[k]), 3200);
      });
    } else show("e");
  }

  /* ---------- 03: the recorded fast / slow run, step by step ---------- */
  const lanes = $("#lanes");
  if (lanes) {
    const nodes = $$(".node", lanes);
    const wires = $("#wires");
    const NS = "http://www.w3.org/2000/svg";
    const kindOf = n => ["fast", "slow", "no", "yes", "out"].find(c => n.classList.contains(c));
    const draw = () => {
      wires.replaceChildren();
      if (getComputedStyle(wires).display === "none") return;
      const box = lanes.getBoundingClientRect();
      wires.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
      for (let i = 1; i < nodes.length; i++) {
        const a = nodes[i - 1].getBoundingClientRect(), b = nodes[i].getBoundingClientRect();
        const x1 = a.right - box.left, y1 = a.top + a.height / 2 - box.top;
        const x2 = b.left - box.left, y2 = b.top + b.height / 2 - box.top;
        const dx = Math.max(16, (x2 - x1) / 2);
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", `M${x1} ${y1} C${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`);
        const kind = kindOf(nodes[i]);
        p.setAttribute("class", "w-" + (kind === "out" ? "yes" : kind) + (nodes[i].classList.contains("on") ? " on" : ""));
        p.dataset.i = i;
        wires.append(p);
      }
    };
    let timers = [];
    const play = () => {
      timers.forEach(clearTimeout);
      timers = [];
      nodes.forEach(n => n.classList.remove("on"));
      $$("path", wires).forEach(p => p.classList.remove("on"));
      nodes.forEach((n, i) => timers.push(setTimeout(() => {
        n.classList.add("on");
        const w = $(`path[data-i="${i}"]`, wires);
        if (w) w.classList.add("on");
      }, 350 + i * 900)));
    };
    draw();
    onResize(draw);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
    if (reduce || !io) {
      nodes.forEach(n => n.classList.add("on"));
      draw();
    } else {
      let played = false;
      watch(lanes, v => { if (v && !played) { played = true; draw(); play(); } });
    }
    $("#swim-replay").addEventListener("click", () => { draw(); if (reduce) return; play(); });
  }

  /* ---------- 04: the loop, one station after another ---------- */
  const ring = $("#ring");
  if (ring) {
    const stations = $$(".stn", ring), run = $("#ring-run"), dot = $(".ring-dot", ring);
    const C = { x: 280, y: 220, r: 150 };
    const at = deg => [C.x + C.r * Math.cos(deg * Math.PI / 180), C.y + C.r * Math.sin(deg * Math.PI / 180)];
    let t0 = 0, raf = 0, last = -1;
    const PERIOD = 9000;
    const frame = now => {
      if (!t0) t0 = now;
      const f = ((now - t0) % PERIOD) / PERIOD;
      const deg = -90 + f * 360;
      const [x, y] = at(deg);
      dot.setAttribute("cx", x.toFixed(1));
      dot.setAttribute("cy", y.toFixed(1));
      const [sx, sy] = at(-90);
      const large = f > .5 ? 1 : 0;
      run.setAttribute("d", f < .002 ? "" : `M${sx} ${sy} A${C.r} ${C.r} 0 ${large} 1 ${x.toFixed(1)} ${y.toFixed(1)}`);
      const idx = Math.floor(f * 6 + 1e-6) % 6;
      if (idx !== last) {
        last = idx;
        stations.forEach((s, i) => s.classList.toggle("on", i <= idx));
      }
      raf = requestAnimationFrame(frame);
    };
    if (reduce || !io) {
      stations.forEach(s => s.classList.add("on"));
      const [x, y] = at(-90);
      dot.setAttribute("cx", x); dot.setAttribute("cy", y);
      run.setAttribute("d", `M280 70 A150 150 0 1 1 279.9 70`);
    } else {
      watch(ring, v => {
        cancelAnimationFrame(raf);
        if (v) { t0 = 0; last = -1; raf = requestAnimationFrame(frame); }
      });
    }
  }

  /* ---------- 05: knowledge graph (drawing in kg3d.js), following the page theme ---------- */
  const kg = $("#kg");
  const KG = window.KG_DATA;
  if (kg && KG && KG.nodes && KG.nodes.length && window.KG3D) {
    const N = KG.nodes, CM = KG.communities || [], stats = KG.stats;
    const panel = $("#kg-panel"), legend = $("#kg-legend"), count = $("#kg-count");
    const query = $("#kg-query"), matches = $("#kg-matches"), motion = $("#kg-motion");
    const chips = $$(".chip-btn", kg);
    const byName = new Map(N.map((d, i) => [d.n, i]));
    const METAL = { c: "铜", z: "锌", b: "铜和锌", a: "通用" };
    const fmt = v => String(v).replace(/\^\{?2\}?/g, "²").replace(/\^\{?3\}?/g, "³").replace(/m2\b/g, "m²");
    let mode = "comm";
    const overview = () => {
      const box = make("div", "kp-overview");
      const total = make("p", "kp-total");
      total.append(make("b", "", stats.relations.toLocaleString("en-US")), "条关系");
      const brief = make("p", "kp-brief");
      for (const [v, name] of [[stats.entities, "个概念"], [stats.communities, "个社区"]]) {
        const item = make("span");
        item.append(make("b", "", v.toLocaleString("en-US")), name);
        brief.append(item);
      }
      box.append(make("h3", "kp-k", "图谱总览"), total, brief);
      const tests = make("div", "kp-tests");
      const metric = (name, before, after, caption) => {
        const row = make("div");
        const value = make("p", "kp-value", before);
        value.append(make("span", "", "→"), make("b", "", after));
        row.append(make("h3", "", name), value, make("p", "", caption));
        tests.append(row);
      };
      metric("检索召回", "0.677", "0.754", "94 题：13 题变好，0 题变差");
      metric("混进另一种金属的段落", "10", "0", "每题检索结果的前 3 段");
      metric("智果问答盲评答对", "1", "6", "只重跑检索变好的 13 题");
      box.append(tests);
      return box;
    };
    const details = i => {
      const d = N[i], near = view.neighbours(i);
      const box = make("div");
      const back = make("button", "kp-clear", "← 返回总览");
      back.type = "button";
      back.addEventListener("click", () => view.select(-1, false));
      box.append(back, make("h3", "kp-name", d.n));
      const tags = make("div", "kp-tags");
      tags.append(make("span", "m-" + d.m, METAL[d.m] || METAL.a));
      if (d.t) tags.append(make("span", "", d.t));
      tags.append(make("span", "", d.k + " 条关系"));
      box.append(tags);
      if (CM[d.c]) {
        const group = make("p", "kp-comm", CM[d.c].label);
        group.style.setProperty("--cc", view.commColor(d.c));
        box.append(group);
      }
      if (d.v && d.v.length) {
        const sec = make("div", "kp-sec");
        sec.append(make("h3", "", "取值与出处"));
        const ul = make("ul", "kp-vals");
        for (const [q, v, f] of d.v) {
          const li = make("li");
          if (q) li.append(q + " ");
          li.append(make("b", "", fmt(v)), make("small", "", f));
          ul.append(li);
        }
        sec.append(ul);
        box.append(sec);
      }
      if (near.length) {
        const sec = make("div", "kp-sec");
        sec.append(make("h3", "", "相连的概念 · " + near.length));
        const wrap = make("div", "kp-nb");
        for (const o of new Set([...(d.nb || []), ...near])) {
          const b = make("button", "", N[o].n);
          b.type = "button";
          b.addEventListener("click", () => view.select(o, true));
          wrap.append(b);
        }
        sec.append(wrap);
        box.append(sec);
      }
      return box;
    };
    const renderPanel = i => {
      panel.replaceChildren(i >= 0 ? details(i) : overview());
      panel.scrollTop = 0;
      count.textContent = i >= 0 ? view.neighbours(i).length + " 个相连概念" : N.length + " 个概念 · " + KG.edges.length + " 条连线";
      chips.forEach(c => c.setAttribute("aria-pressed", String(byName.get(c.dataset.node) === i)));
    };
    const view = window.KG3D($("#kg-canvas", kg), KG, {
      reduce, sans: SANS, mode, theme: theme(),
      onSelect: renderPanel,
      card: i => {
        const d = N[i];
        const lines = [d.n, `${d.k} 条关系 · ${METAL[d.m] || METAL.a}${d.t ? " · " + d.t : ""}`];
        if (CM[d.c]) lines.push("社区 · " + CM[d.c].label);
        return lines;
      },
    });
    const renderLegend = () => {
      legend.replaceChildren();
      const item = (text, colors) => {
        const label = make("span");
        const dots = make("span", "kg-dots");
        for (const color of colors) { const dot = make("i"); dot.style.background = color; dots.append(dot); }
        label.append(dots, text);
        legend.append(label);
      };
      if (mode === "metal") for (const m of ["c", "z", "b"]) item(METAL[m], [view.metalColor(m)]);
      else { item(CM.length + " 个社区", CM.map((_, c) => view.commColor(c))); item("其他", [view.commColor(-1)]); }
    };
    chips.forEach(c => c.addEventListener("click", () => {
      const i = byName.get(c.dataset.node);
      if (i !== undefined) view.select(view.selected === i ? -1 : i, true);
    }));
    const colorButtons = $$("[data-color]", kg);
    colorButtons.forEach(b => b.addEventListener("click", () => {
      colorButtons.forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      mode = b.dataset.color;
      view.setMode(mode);
      renderLegend();
    }));
    document.addEventListener("es-theme", e => { view.setTheme(e.detail); renderLegend(); });
    $$("[data-zoom]", kg).forEach(b => b.addEventListener("click", () => {
      const z = b.dataset.zoom;
      if (z === "reset") view.reset(); else view.zoomBy(z === "in" ? 1.25 : .8);
    }));
    const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let paused = false;
    const syncMotion = () => {
      motion.hidden = motionPreference.matches;
      view.setPaused(motion.hidden || paused);
      motion.title = paused ? "继续动画" : "暂停动画";
      motion.setAttribute("aria-label", motion.title);
      $("path", motion).setAttribute("d", paused ? "M7 5l11 7-11 7Z" : "M8 5v14M16 5v14");
    };
    motion.addEventListener("click", () => { paused = !paused; syncMotion(); });
    motionPreference.addEventListener("change", syncMotion);
    syncMotion();

    // local combobox; focus stays in the input for Chinese input methods
    let active = 0, results = [];
    const closeSearch = () => {
      matches.hidden = true;
      query.setAttribute("aria-expanded", "false");
      query.removeAttribute("aria-activedescendant");
    };
    const choose = i => { query.value = ""; query.blur(); view.select(i, true); };
    const highlight = k => {
      active = (k + results.length) % results.length;
      Array.from(matches.children).forEach((el, j) => el.setAttribute("aria-selected", String(j === active)));
      query.setAttribute("aria-activedescendant", matches.children[active].id);
    };
    const suggest = () => {
      const q = query.value.trim().toLowerCase();
      if (!q) { closeSearch(); return; }
      const rank = n => n === q ? 0 : n.startsWith(q) ? 1 : 2;
      results = N.map((d, i) => ({ i, n: d.n.toLowerCase() })).filter(d => d.n.includes(q))
        .sort((a, b) => rank(a.n) - rank(b.n)).slice(0, 6);
      matches.replaceChildren();
      for (const { i } of results) {
        const li = make("li", "", N[i].n);
        li.id = "kg-match-" + i;
        li.setAttribute("role", "option");
        li.append(make("small", "", N[i].k + " 条关系"));
        li.addEventListener("pointerdown", e => e.preventDefault());
        li.addEventListener("click", () => choose(i));
        matches.append(li);
      }
      matches.hidden = false;
      query.setAttribute("aria-expanded", "true");
      if (results.length) highlight(0);
      else { query.removeAttribute("aria-activedescendant"); matches.append(make("li", "", "图中没有匹配的概念")); }
    };
    query.addEventListener("focus", suggest);
    query.addEventListener("input", suggest);
    query.addEventListener("blur", closeSearch);
    query.addEventListener("keydown", e => {
      if (e.isComposing || matches.hidden) return;
      if (e.key === "Escape") closeSearch();
      else if (!results.length) return;
      else if (e.key === "Enter") choose(results[active].i);
      else if (e.key === "ArrowDown" || e.key === "ArrowUp") highlight(active + (e.key === "ArrowDown" ? 1 : -1));
      else return;
      e.preventDefault();
    });
    renderLegend();
    renderPanel(-1);
    view.setVisible(false);
    watch($(".kg-stage", kg), v => view.setVisible(v));
    document.addEventListener("visibilitychange", () => { if (!document.hidden) view.kick(); });
    onResize(view.resize);
  }

  /* ---------- 06: the same hot spot in three situations (a thermal view, dark in both themes) ---------- */
  const scenes = {
    persistent: { status: "严重 · 建议复核", state: "serious", thermal: "比邻板明显更热", history: "同一板位持续发热", context: "槽面可见", marks: ["yes", "yes", "yes"], instruction: "核对槽牌和板位，回传复核结果。" },
    transient: { status: "待跟踪 · 暂缓告警", state: "watch", thermal: "局部热点", history: "前几帧没有发热", context: "证据不足", marks: ["yes", "no", "warn"], instruction: "看下一帧是否仍在发热，再复核。" },
    occluded: { status: "暂不可判", state: "unknown", thermal: "候选位置被遮挡", history: "无法连续跟踪", context: "槽面部分不可见", marks: ["warn", "warn", "warn"], instruction: "等遮挡移开，下一帧再判。" },
  };
  const INFERNO = ["#000004", "#1f0c48", "#550f6d", "#88226a", "#ba3655", "#e35933", "#f98c0a", "#f9c932", "#fcffa4"];
  const heat = t => {
    t = Math.min(1, Math.max(0, t));
    const x = t * (INFERNO.length - 1), i = Math.floor(x), f = x - i;
    const a = INFERNO[i], b = INFERNO[Math.min(INFERNO.length - 1, i + 1)];
    const h = s => [1, 3, 5].map(k => parseInt(s.slice(k, k + 2), 16));
    const A = h(a), B = h(b);
    return `rgb(${A.map((v, k) => Math.round(v + (B[k] - v) * f)).join(",")})`;
  };
  const canvas = $("#thermal-map");
  const ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  const HIST = { persistent: [.72, .76, .84, .9, .93, .95], transient: [.3, .3, .31, .3, .32, .78], occluded: [.74, -1, -1, -1, -1, -1] };
  const draw = key => {
    if (!ctx) return;
    const c = ctx, W = canvas.width, H = canvas.height;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = heat(.1);
    c.fillRect(0, 0, W, H);
    const vg = c.createRadialGradient(W * .5, H * .42, 80, W * .5, H * .42, W * .75);
    vg.addColorStop(0, "rgba(90,20,110,.35)"); vg.addColorStop(1, "rgba(0,0,4,.6)");
    c.fillStyle = vg; c.fillRect(0, 0, W, H);
    // four cells, plates as lines, copper busbars warm along both long sides
    const cw = 600, ch = 220, NP = 26, TP = 20;
    const cells = [{ n: 1, x: 100, y: 96 }, { n: 2, x: 740, y: 96 }, { n: 3, x: 100, y: 400 }, { n: 4, x: 740, y: 400 }];
    for (const cell of cells) {
      const { x, y } = cell;
      c.fillStyle = heat(.2); c.fillRect(x, y, cw, ch);
      c.fillStyle = heat(.42); c.fillRect(x, y - 8, cw, 8); c.fillRect(x, y + ch, cw, 8);
      for (let k = 1; k <= NP; k++) {
        const px = x + 12 + (k - 1) * (cw - 24) / (NP - 1);
        c.fillStyle = heat(k % 2 ? .34 : .28);
        c.fillRect(px - 3, y + 6, 6, ch - 12);
      }
      c.fillStyle = "rgba(255,255,255,.7)";
      c.font = `600 26px ${SANS}`;
      c.fillText(cell.n + " 号槽", x, y - 22);
    }
    const cell = cells[2], px = cell.x + 12 + (TP - 1) * (cw - 24) / (NP - 1);
    if (key === "occluded") {
      c.save();
      c.fillStyle = "rgba(30,34,44,.92)";
      c.fillRect(px - 120, cell.y - 30, 240, 150);
      c.strokeStyle = "rgba(255,255,255,.25)"; c.lineWidth = 2;
      c.beginPath(); c.rect(px - 120, cell.y - 30, 240, 150); c.clip();
      for (let i = -160; i < 260; i += 18) { c.moveTo(px - 120 + i, cell.y + 120); c.lineTo(px - 120 + i + 150, cell.y - 30); }
      c.stroke(); c.restore();
      c.fillStyle = "#fff"; c.font = `600 24px ${SANS}`;
      c.fillText("天车遮挡", px - 52, cell.y + 52);
    } else {
      const end = key === "persistent";
      const hx = px, hy = end ? cell.y + 18 : cell.y + ch * .55, rg = end ? 70 : 46;
      const g = c.createRadialGradient(hx, hy, 0, hx, hy, rg);
      g.addColorStop(0, heat(end ? 1 : .86)); g.addColorStop(.3, heat(end ? .88 : .7)); g.addColorStop(.7, "rgba(186,54,85,.35)"); g.addColorStop(1, "rgba(186,54,85,0)");
      c.fillStyle = g; c.fillRect(hx - rg, hy - rg, rg * 2, rg * 2);
      if (end) {
        const lg = c.createLinearGradient(0, cell.y, 0, cell.y + ch);
        lg.addColorStop(0, heat(.9)); lg.addColorStop(.6, heat(.5)); lg.addColorStop(1, heat(.3));
        c.fillStyle = lg; c.fillRect(hx - 4, cell.y + 6, 8, ch - 12);
      }
    }
    // the candidate plate
    c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 2.5; c.setLineDash([10, 7]);
    c.strokeRect(px - 18, cell.y - 16, 36, ch + 32);
    c.setLineDash([]);
    c.fillStyle = "#fff"; c.font = `700 24px ${SANS}`;
    c.fillText("第 20 块", px + 30, cell.y + ch + 6);
    // the same plate, last six frames
    const hy0 = 700;
    c.fillStyle = "rgba(255,255,255,.62)"; c.font = `500 24px ${SANS}`;
    c.fillText("同一板位 · 最近 6 帧（每 30 分钟一帧）", 100, hy0);
    HIST[key].forEach((t, i) => {
      const x = 100 + i * 150, y = hy0 + 26, w = 128, h = 74;
      if (t < 0) {
        c.fillStyle = "rgba(255,255,255,.08)"; c.fillRect(x, y, w, h);
        c.fillStyle = "rgba(255,255,255,.6)"; c.font = `700 30px ${NUM}`; c.fillText("?", x + w / 2 - 8, y + 48);
      } else { c.fillStyle = heat(t); c.fillRect(x, y, w, h); }
      c.fillStyle = i === 5 ? "#fff" : "rgba(255,255,255,.55)";
      c.font = `${i === 5 ? 700 : 400} 22px ${SANS}`;
      c.fillText(i === 5 ? "本帧" : "t−" + (5 - i), x + 4, y + h + 32);
    });
    // colour key
    const kx = 1080, ky = hy0 + 34;
    for (let i = 0; i < 200; i++) { c.fillStyle = heat(.1 + .9 * i / 199); c.fillRect(kx + i, ky, 1, 18); }
    c.fillStyle = "rgba(255,255,255,.6)"; c.font = `22px ${SANS}`;
    c.fillText("冷", kx - 34, ky + 17); c.fillText("热", kx + 212, ky + 17);
    canvas.setAttribute("aria-label", "示意热像：四个槽，3 号槽第 20 块板为候选；下方是这块板最近 6 帧的温度");
  };
  const controls = $$("[data-scene]");
  const status = $("#status");
  const factRows = $$(".facts > div");
  const selectScene = key => {
    const s = scenes[key];
    controls.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.scene === key)));
    status.textContent = s.status;
    status.className = "status " + s.state;
    $("#fact-thermal").textContent = s.thermal;
    $("#fact-history").textContent = s.history;
    $("#fact-context").textContent = s.context;
    factRows.forEach((row, i) => { row.dataset.m = s.marks[i]; });
    $("#instruction").textContent = s.instruction;
    draw(key);
  };
  controls.forEach(b => b.addEventListener("click", () => selectScene(b.dataset.scene)));
  if (status) selectScene("persistent");

  /* ---------- 07: the glasses, before and after the feedback ---------- */
  const glasses = $("#glasses");
  if (glasses && !reduce) {
    let t = 0;
    watch(glasses, v => {
      clearInterval(t);
      if (v) t = setInterval(() => glasses.classList.toggle("flip"), 3200);
    });
  }
})();
