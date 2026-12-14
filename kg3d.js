"use strict";
/* Perspective view shared by the showcase and the private graph viewer.
   All projections, including the focus view, leave the source graph untouched. */
window.KG3D = function KG3D(canvas, data, opts = {}) {
  const g = canvas.getContext("2d");
  const N = data.nodes, E = data.edges, CM = data.communities || [];
  const SANS = opts.sans || 'system-ui, "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => (3 - 2 * t) * t * t;
  const palette = {
    light: {
      community: ["#236da8", "#b25926", "#148373", "#6454aa", "#aa7931", "#23859c",
        "#4564a9", "#607e42", "#935879", "#3f7090", "#aa6631", "#5e769a"],
      copper: "#b25926", zinc: "#33628a", grey: "#82909e", link: "#617b91",
      paper: "#fbfcfc", ink: "#152f44", soft: "#526a7a", panel: "#ffffff"
    },
    dark: {
      community: ["#67baff", "#ffa868", "#49dfbd", "#b6a0ff", "#ecc080", "#57d6ed",
        "#879ffa", "#b2d78b", "#dd99ce", "#95c6df", "#e89a69", "#a7c0e5"],
      copper: "#ffad75", zinc: "#73bdfa", grey: "#99adbf", link: "#95bad6",
      paper: "#0a1624", ink: "#eff8ff", soft: "#b0c8db", panel: "#192d41"
    }
  };
  let dark = opts.theme === "dark", mode = opts.mode || "comm";
  let th = dark ? palette.dark : palette.light;
  const commColor = c => c < 0 ? th.grey : th.community[c % th.community.length];
  const metalColor = m => m === "c" ? th.copper : m === "z" ? th.zinc : th.grey;
  const colorOf = i => mode === "metal" ? metalColor(N[i].m) : commColor(N[i].c);
  const adj = N.map(() => []);
  for (const [i, j] of E) { adj[i].push(j); adj[j].push(i); }
  const maxDegree = N.reduce((v, d) => Math.max(v, d.g || 1), 1);

  // Magnify each dense core around its median. Outliers should neither move the
  // centre nor set the scale for dozens of nearly coincident points.
  const median = values => {
    values.sort((a, b) => a - b);
    const mid = values.length >> 1;
    return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
  };
  const lens = p => {
    const s = .94 / Math.pow(.115 + Math.hypot(...p), .72);
    return p.map(v => v * s);
  };
  const delta = (a, b) => a.map((v, k) => v - b[k]);
  const groups = CM.map((c, k) => {
    const members = N.filter(d => d.c === k);
    if (!members.length) return null;
    const centre = [0, 1, 2].map(j => median(members.map(d => d.p[j])));
    const spread = median(members.map(d => Math.hypot(...delta(d.p, centre))));
    const title = c.label.split(" · ")[0];
    const hub = members.find(d => d.n === title) || members[0];
    return { centre, p: lens(centre), spread, title, label: c.label, hub: N.indexOf(hub), k, size: members.length };
  });
  const nodes = N.map((d, i) => {
    const c = groups[d.c];
    let p = lens(d.p);
    if (c) {
      const off = delta(d.p, c.centre);
      const s = .32 / (.001 + c.spread + Math.hypot(...off));
      p = c.p.map((v, j) => v + off[j] * s);
    }
    return { i, p, size: 2.9 + 8.6 * Math.sqrt((d.g || 1) / maxDegree), x: 0, y: 0, z: 0, r: 0 };
  });
  const order = nodes.slice();
  const paths = new Map();
  const ambient = [];
  for (const [a, b] of E) {
    const k = N[a].c === N[b].c ? N[a].c : -1;
    if (!paths.has(k)) paths.set(k, []);
    const edge = { a: nodes[a], b: nodes[b], bend: ((a * 23 + b * 11) % 17 - 8) * .018 };
    paths.get(k).push(edge);
    if ((a * 11 + b * 7) % 31 === 0) ambient.push(edge);
  }

  // Cache highlights, rim lighting and diffuse halos at a fixed resolution.
  const sprites = new Map();
  const sprite = (color, kind) => {
    const key = color + kind;
    if (sprites.has(key)) return sprites.get(key);
    const img = document.createElement("canvas");
    img.width = img.height = 96;
    const ctx = img.getContext("2d");
    const halo = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    halo.addColorStop(0, color);
    halo.addColorStop(.46, color + (kind === "light" ? "6c" : "40"));
    halo.addColorStop(1, color + "00");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, 96, 96);
    if (kind === "ball") {
      const ball = ctx.createRadialGradient(41, 39, 0, 48, 48, 20);
      ball.addColorStop(0, "#ffffff");
      ball.addColorStop(.18, dark ? "#e5f8ff" : "#ffffffa6");
      ball.addColorStop(.55, color);
      ball.addColorStop(1, dark ? "#0f25454a" : "#10283d73");
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(48, 48, 20, 0, TAU); ctx.fill();
      ctx.fillStyle = ball;
      ctx.beginPath(); ctx.arc(48, 48, 20, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 2.9;
      ctx.strokeStyle = dark ? color : "#ffffffbf";
      ctx.stroke();
    }
    sprites.set(key, img);
    return img;
  };
  const paint = (img, x, y, r) => g.drawImage(img, x - r, y - r, 2 * r, 2 * r);
  let width, height, dpr, mobile, rx, ry, cx, cy;
  const home = { yaw: .94, pitch: .32 };
  let { yaw, pitch } = home, zoom = 1, inertiaX = 0, inertiaY = 0;
  let selected = -1, hover = -1, focus = [], drag = null, transition = null;
  let visible = true, raf = 0, last = 0, clock = 0, idle = 0, paused = !!opts.reduce;
  const resize = () => {
    width = canvas.clientWidth; height = canvas.clientHeight;
    mobile = width < 620;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    cx = width / 2; cy = height / 2 - 7;
    rx = Math.min(width * .515, height * .92);
    ry = Math.min((height - 90) * .514, width * .54);
  };

  // Spread the direct links around the chosen concept. Keep the rest of the
  // projected graph behind it for context, and retain depth within each ring.
  const focusOn = i => {
    focus = [];
    if (i < 0) return;
    const near = adj[i];
    const priority = (N[i].nb || []).filter(j => near.includes(j));
    const list = Array.from(new Set([...priority, ...near]));
    const inner = list.length > 13 ? Math.min(10, Math.max(6, Math.round(list.length * .31))) : 0;
    const rings = [list.slice(0, inner), list.slice(inner)];
    rings.forEach((ring, k) => ring.forEach((j, rank) => {
      const angle = TAU * (rank + (k ? .37 : .13)) / ring.length - Math.PI / 2;
      const dist = k ? (inner ? .82 : .68) + .072 * Math.cos(rank * 2.4) : .45;
      focus.push({ a: nodes[i], b: nodes[j], angle, dist, bend: (rank % 2 ? 1 : -1) * .085 });
    }));
  };
  const project = (progress, intro) => {
    const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch);
    const projectOne = (o, p, scale) => {
      const x = p[0] * a + p[2] * b, z = p[2] * a - p[0] * b;
      o.z = p[1] * d + z * c;
      o.scale = zoom / (1 - o.z / 4.8);
      o.x = cx + x * rx * scale * o.scale;
      o.y = cy - (p[1] * c - z * d) * ry * scale * o.scale;
    };
    for (const group of groups) if (group) projectOne(group, group.p, intro);
    for (const n of nodes) {
      projectOne(n, n.p, intro);
      n.r = n.size * (mobile ? .65 : 1) * n.scale;
      n.active = false;
    }
    if (selected >= 0) {
      const centre = nodes[selected];
      centre.x = cx; centre.y = cy; centre.active = true; centre.r = (mobile ? 12 : 16) * zoom;
      for (const edge of focus) {
        const n = edge.b, angle = edge.angle + yaw - home.yaw;
        const r = edge.dist * zoom * (1 + n.z * .09);
        n.x = cx + Math.cos(angle) * (cx - (mobile ? 29 : 72)) * r;
        n.y = cy + Math.sin(angle) * (cy - 54) * r * (1 + .12 * Math.sin(pitch - home.pitch));
        n.active = true;
        n.r = (n.size + 2.5) * (mobile ? .8 : 1) * n.scale;
      }
    }
    if (progress >= 1 || transition.zoomOnly) return;
    for (const n of nodes) {
      n.x = mix(n.fromX, n.x, progress); n.y = mix(n.fromY, n.y, progress);
      n.r = mix(n.fromR, n.r, progress);
    }
  };

  const curve = ({ a, b, bend }) => {
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo((a.x + b.x) / 2 - (b.y - a.y) * bend,
      (a.y + b.y) / 2 + (b.x - a.x) * bend, b.x, b.y);
  };
  // Elliptical guides are centred on the projection and double as a focus reticle.
  const guides = focused => {
    const w = focused ? (cx - (mobile ? 29 : 72)) * zoom : rx;
    const h = focused ? (cy - 54) * zoom : ry;
    g.save();
    g.strokeStyle = th.link;
    g.globalAlpha = dark ? .25 : .21;
    g.lineWidth = .8;
    for (const radius of focused ? [.45, .82] : [.92]) {
      g.setLineDash([2, 5]);
      g.beginPath();
      g.ellipse(cx, cy, w * radius, h * radius, 0, 0, TAU); g.stroke();
    }
    g.setLineDash([]);
    g.beginPath();
    for (let i = 0; i < 96; i++) {
      const t = i * TAU / 96, x = Math.cos(t), y = Math.sin(t);
      const r = focused ? .82 : .92, tick = i % 8 ? 3 : 9;
      g.moveTo(cx + x * (w * r + 4), cy + y * (h * r + 4));
      g.lineTo(cx + x * (w * r + tick + 4), cy + y * (h * r + tick + 4));
    }
    g.stroke();
    g.restore();
  };
  const drawGraph = (intro, progress) => {
    const focused = selected >= 0;
    guides(focused);
    const fade = focused ? .11 : 1;
    const radius = Math.min(rx, ry * 1.25);
    for (const c of groups) {
      if (!c) continue;
      const col = mode === "comm" ? commColor(c.k) : th.link;
      const r = (.29 + .002 * c.size) * radius * c.scale;
      g.globalAlpha = (dark ? .31 : .21) * fade * intro;
      paint(sprite(col, "light"), c.x, c.y, r);
    }
    g.lineWidth = mobile ? .65 : .96;
    for (const [k, lines] of paths) {
      const same = k >= 0 && mode === "comm";
      g.globalAlpha = (same ? .44 : dark ? .17 : .18) * fade * intro;
      g.strokeStyle = same ? commColor(k) : th.link;
      g.beginPath();
      for (const line of lines) {
        if (!focused || (line.a.i !== selected && line.b.i !== selected)) curve(line);
      }
      g.stroke();
    }
    if (focused) {
      g.lineWidth = mobile ? 1.05 : 1.45;
      g.globalAlpha = .72 * progress;
      for (const edge of focus) {
        g.strokeStyle = colorOf(edge.b.i);
        g.beginPath(); curve(edge); g.stroke();
      }
    }
    if (!paused) {
      g.globalAlpha = intro * progress;
      const pulses = focused ? focus : ambient;
      pulses.forEach(({ a, b, bend }, k) => {
        const t = (clock * (focused ? .00036 : .00017) + .618 * k) % 1;
        const dx = b.x - a.x, dy = b.y - a.y, offset = 2 * (1 - t) * t * bend;
        const x = a.x + t * dx - dy * offset, y = a.y + t * dy + dx * offset;
        const color = colorOf(b.i);
        paint(sprite(color, "light"), x, y, focused ? 7 : 4);
        g.fillStyle = dark ? "#fff" : color;
        g.beginPath(); g.arc(x, y, focused ? 2.2 : 1.45, 0, TAU); g.fill();
      });
    }
    order.sort((a, b) => a.z - b.z);
    for (const n of order) {
      if (n.active) continue;
      const color = colorOf(n.i);
      g.globalAlpha = fade * clamp(.83 + .32 * n.z, .48, 1);
      paint(sprite(color, "ball"), n.x, n.y, n.r * 2.4);
    }
    g.globalAlpha = 1;
    if (focused) {
      for (const { b } of focus) paint(sprite(colorOf(b.i), "ball"), b.x, b.y, b.r * 2.4);
      const n = nodes[selected], color = colorOf(n.i);
      paint(sprite(color, "light"), n.x, n.y, n.r * 4);
      paint(sprite(color, "ball"), n.x, n.y, n.r * 2.4);
      g.strokeStyle = color; g.lineWidth = 1.4;
      g.beginPath(); g.arc(n.x, n.y, n.r + 5, 0, TAU); g.stroke();
      g.setLineDash([2, 4]);
      g.beginPath(); g.arc(n.x, n.y, n.r + 10, 0, TAU); g.stroke();
      g.setLineDash([]);
    }
    if (hover >= 0) {
      const n = nodes[hover];
      g.strokeStyle = th.ink; g.lineWidth = 1.6;
      g.beginPath(); g.arc(n.x, n.y, n.r + 4, 0, TAU); g.stroke();
    }
  };

  // Numbered callouts follow the groups. Pick a free slot near the anchor;
  // keep slot choices as the camera drifts so type doesn't flicker.
  const labels = [], slots = new Map(), widths = new Map();
  const measure = text => {
    const key = g.font + text;
    if (!widths.has(key)) widths.set(key, g.measureText(text).width);
    return widths.get(key);
  };
  const fits = (x, y, w, h) => x >= 8 && x + w <= width - 8 && y >= 39 && y + h <= height - 51 &&
    !labels.some(b => x < b.x + b.w + 3 && x + w + 3 > b.x && y < b.y + b.h + 4 && y + h + 4 > b.y);
  const drawTitle = c => {
    const text = mobile ? c.title : c.label;
    const color = mode === "comm" ? commColor(c.k) : th.soft;
    const size = mobile ? 11.5 : 13.5;
    g.font = `700 ${size}px ${SANS}`;
    const prefix = mobile ? 0 : 25, w = Math.ceil(measure(text)) + 10 + prefix, h = mobile ? 20 : 24;
    const offset = (mobile ? 34 : 69) * clamp(c.scale, .8, 1.4);
    const previous = slots.get(c.k);
    let best = null, cost = Infinity;
    for (let j = 0; j < 8; j++) {
      const angle = j * TAU / 8;
      const u = Math.cos(angle), v = Math.sin(angle);
      const x = Math.round(clamp(c.x + u * (offset + w * .36) - w / 2, 9, width - w - 9));
      const y = Math.round(c.y + v * offset - h / 2);
      if (!fits(x, y, w, h) || (c.x > x - 12 && c.x < x + w + 12 && c.y > y - 12 && c.y < y + h + 12)) continue;
      // Prefer the outside of the cluster, with a large penalty for hiding hubs.
      let score = 1.5 * Math.abs(u) - u * (c.x - cx) / rx - v * (c.y - cy) / ry;
      if (previous === j) { best = { x, y, j }; break; }
      for (const n of nodes) {
        if (n.x + n.r > x && n.x - n.r < x + w && n.y + n.r > y && n.y - n.r < y + h) score += n.r;
      }
      if (score < cost) { best = { x, y, j }; cost = score; }
    }
    if (!best) return;
    const { x, y, j } = best;
    slots.set(c.k, j);
    labels.push({ x, y, w, h, i: c.hub });
    const edgeX = clamp(c.x, x, x + w), edgeY = clamp(c.y, y, y + h);
    g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(edgeX, edgeY);
    g.lineWidth = 1; g.strokeStyle = color + "a0"; g.stroke();
    g.fillStyle = th.panel + "ef";
    g.fillRect(x, y, w, h);
    g.fillStyle = color;
    if (!mobile) {
      g.fillRect(x, y + 2, 22, h - 4);
      g.font = "bold 11px monospace";
      g.fillStyle = dark ? th.paper : "#ffffff";
      g.fillText(String(c.k + 1).padStart(2, "0"), x + 4, y + h / 2);
    } else {
      g.fillRect(x, y + 2, 2, h - 4);
    }
    g.fillStyle = th.ink;
    g.font = `700 ${size}px ${SANS}`;
    g.fillText(text, x + prefix + 5, y + h / 2);
  };
  const nodeLabel = n => {
    const main = n.i === selected, text = N[n.i].n, color = colorOf(n.i);
    const size = (mobile ? 11.5 : 13) + (main ? 3 : 0);
    g.font = `${main ? 800 : 600} ${size}px ${SANS}`;
    const w = Math.ceil(measure(text)) + (main ? 22 : 12), h = main ? 29 : 21;
    const sign = n.x < cx ? -1 : 1, gap = n.r + (main ? 12 : 5);
    if (!main && (n.x < 0 || n.x > width || n.y < 0 || n.y > height)) return;
    const offsets = main ? [[0, 1]] : [[sign, 0], [0, n.y < cy ? -1 : 1], [-sign, 0], [0, n.y < cy ? 1 : -1]];
    for (const [dx, dy] of offsets) {
      const x = Math.round(clamp(n.x - w / 2 + dx * (w / 2 + gap), 8, width - 8 - w));
      const y = Math.round(n.y - h / 2 + dy * (h / 2 + gap));
      if (!main && (!fits(x, y, w, h) ||
        (x < cx + 27 && x + w > cx - 27 && y < cy + 27 && y + h > cy - 27) ||
        focus.some(({ b }) =>
        b.x + b.r > x && b.x - b.r < x + w && b.y + b.r > y && b.y - b.r < y + h))) continue;
      labels.push({ x, y, w, h, i: n.i });
      g.fillStyle = main ? th.ink : th.panel + "ee";
      g.fillRect(x, y, w, h);
      g.fillStyle = main ? th.paper : th.ink;
      g.fillText(text, x + (main ? 11 : 6), y + h / 2);
      if (!main) { g.fillStyle = color; g.fillRect(x, y + 5, 2, h - 10); }
      break;
    }
  };
  const card = () => {
    const lines = opts.card(hover);
    if (!lines || !lines.length) return;
    const n = nodes[hover];
    g.font = `700 13px ${SANS}`;
    const w = Math.min(width - 16, Math.max(...lines.map(measure)) + 26), h = lines.length * 19 + 16;
    const x = clamp(n.x + w + 25 > width ? n.x - w - 15 : n.x + 15, 8, width - w - 8);
    const y = clamp(n.y + h + 40 > height ? n.y - h - 15 : n.y + 15, 8, height - h - 8);
    g.save(); g.shadowBlur = 15; g.shadowOffsetY = 4; g.shadowColor = "#071c3333";
    g.fillStyle = th.panel; g.fillRect(x, y, w, h); g.restore();
    g.fillStyle = colorOf(hover); g.fillRect(x, y, 3, h);
    lines.forEach((line, j) => {
      g.font = j ? `12px ${SANS}` : `700 13px ${SANS}`;
      g.fillStyle = j ? th.soft : th.ink;
      g.fillText(line, x + 13, y + 17 + 19 * j, w - 24);
    });
  };
  const draw = (progress = 1, intro = 1) => {
    project(progress, intro);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, width, height);
    const reveal = transition && transition.zoomOnly ? 1 : progress;
    drawGraph(intro, reveal);
    labels.length = 0;
    g.textBaseline = "middle";
    g.globalAlpha = clamp((Math.min(intro, reveal) - .65) / .35, 0, 1);
    if (selected < 0) {
      for (const c of groups) {
        if (c && c.size >= 6 && c.x >= 0 && c.x < width && c.y >= 0 && c.y < height) drawTitle(c);
      }
    } else {
      nodeLabel(nodes[selected]);
      for (const { b } of focus) nodeLabel(b);
    }
    g.globalAlpha = 1;
    if (hover >= 0 && !drag && opts.card) card();
  };

  const loop = now => {
    raf = 0;
    if (!visible || document.hidden) { last = 0; return; }
    const dt = last ? clamp(now - last, 0, 50) : 16;
    last = now;
    if (!paused) clock += dt;
    let progress = 1;
    if (transition) {
      progress = smooth(clamp((now - transition.start) / transition.ms, 0, 1));
      zoom = mix(transition.from, transition.to, progress);
      if (progress === 1) transition = null;
    } else if (!paused && !drag && hover < 0) {
      if (Math.abs(inertiaX) + Math.abs(inertiaY) > .0002) {
        const decay = Math.exp(-dt / 145);
        yaw += inertiaX * (1 - decay);
        pitch = clamp(pitch + inertiaY * (1 - decay), -1.48, 1.48);
        inertiaX *= decay; inertiaY *= decay;
      } else if (selected < 0) {
        // Slow parallax keeps the initial framing legible between gestures.
        const phase = idle;
        idle += dt * .00019;
        yaw += .32 * (Math.sin(idle) - Math.sin(phase));
        pitch += .11 * (Math.sin(idle * .8) - Math.sin(phase * .8));
      }
    }
    draw(progress, paused ? 1 : .39 + .61 * smooth(Math.min(clock / 1250, 1)));
    if (!paused || transition) kick();
    else last = 0;
  };
  const kick = () => { if (!raf && visible) raf = requestAnimationFrame(loop); };
  const animate = (target, ms, zoomOnly = false) => {
    inertiaX = inertiaY = 0;
    clock = Math.max(clock, 1250);
    if (paused) {
      transition = null; zoom = target;
    } else {
      for (const n of nodes) { n.fromX = n.x; n.fromY = n.y; n.fromR = n.r; }
      transition = { start: performance.now(), ms, from: zoom, to: target, zoomOnly };
    }
    kick();
  };
  const setHover = i => {
    if (i === hover) return;
    hover = i; canvas.classList.toggle("hover", i >= 0); kick();
  };
  const select = (i, fly) => {
    setHover(-1);
    selected = i;
    focusOn(i);
    animate(fly || i < 0 ? 1 : zoom, 640);
    if (opts.onSelect) opts.onSelect(i);
  };
  const zoomBy = factor => animate(clamp((transition ? transition.to : zoom) * factor, .6, 3.2), 230, true);
  const pick = e => {
    const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
    const label = labels.find(b => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);
    if (label) return label.i;
    let best = -1, distance = Infinity;
    for (const n of order) {
      if (selected >= 0 && !n.active) continue;
      const dx = n.x - x, dy = n.y - y, r = n.r + (e.pointerType === "touch" ? 9 : 4);
      const d = (dx * dx + dy * dy) / (r * r);
      if (d < 1 && d <= distance) { distance = d; best = n.i; }
    }
    return best;
  };
  canvas.addEventListener("pointerdown", e => {
    if (drag || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, time: e.timeStamp };
    canvas.setPointerCapture(e.pointerId);
    setHover(-1); inertiaX = inertiaY = 0; transition = null;
    canvas.classList.add("drag");
  });
  canvas.addEventListener("pointermove", e => {
    if (!drag) { if (e.pointerType !== "touch" && !transition) setHover(pick(e)); return; }
    if (drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    const speed = (mobile ? .009 : .006);
    drag.x = e.clientX; drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    yaw += dx * speed; pitch = clamp(pitch + dy * speed, -1.48, 1.48);
    const factor = speed * 95 / Math.max(12, e.timeStamp - drag.time);
    inertiaX = clamp(dx * factor, -.55, .55); inertiaY = clamp(dy * factor, -.55, .55);
    drag.time = e.timeStamp;
    kick();
  });
  const end = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    drag = null; canvas.classList.remove("drag");
    if (e.timeStamp - d.time > 90 || e.type !== "pointerup") inertiaX = inertiaY = 0;
    if (d.moved < 6 && e.type === "pointerup") {
      const i = pick(e);
      if (i !== selected) select(i, true);
    } else kick();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("lostpointercapture", end);
  canvas.addEventListener("pointerleave", () => setHover(-1));
  canvas.addEventListener("wheel", e => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); zoomBy(Math.exp(-e.deltaY * .002));
  }, { passive: false });
  canvas.addEventListener("keydown", e => {
    switch (e.key) {
      case "ArrowLeft": yaw -= .15; break;
      case "ArrowRight": yaw += .15; break;
      case "ArrowUp": pitch = clamp(pitch - .15, -1.48, 1.48); break;
      case "ArrowDown": pitch = clamp(pitch + .15, -1.48, 1.48); break;
      case "+": case "=": zoomBy(1.2); break;
      case "-": zoomBy(1 / 1.2); break;
      case "Escape": select(-1, false); break;
      default: return;
    }
    e.preventDefault(); kick();
  });

  resize(); draw();
  return {
    select, kick, zoomBy, colorOf, commColor, metalColor,
    neighbours: i => adj[i],
    get selected() { return selected; },
    setVisible: v => { visible = v; if (v) kick(); },
    setMode: m => { mode = m; kick(); },
    setTheme: t => { dark = t === "dark"; th = dark ? palette.dark : palette.light; sprites.clear(); kick(); },
    resize: () => { resize(); slots.clear(); kick(); },
    setPaused: value => {
      paused = value;
      if (paused && transition) { zoom = transition.to; transition = null; }
      kick();
    },
    reset: () => { ({ yaw, pitch } = home); idle = 0; slots.clear(); select(-1, false); },
  };
};
