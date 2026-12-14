"use strict";
/* Shared by every page: the light / dark switch next to GitHub, the top bar over the hero, reveal on scroll. */
(() => {
  const root = document.documentElement;
  root.classList.add("js");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- theme ---------- */
  const store = {
    get() { try { return localStorage.getItem("es-theme"); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem("es-theme", v); } catch (e) { /* private mode */ } },
  };
  const buttons = Array.from(document.querySelectorAll("[data-set-theme]"));
  const apply = (theme, save) => {
    root.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === "dark" ? "#0a0c10" : "#ffffff";
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.setTheme === theme));
    if (save) store.set(theme);
    document.dispatchEvent(new CustomEvent("es-theme", { detail: theme }));
  };
  apply(root.dataset.theme === "dark" ? "dark" : "light", false);
  for (const b of buttons) b.addEventListener("click", () => apply(b.dataset.setTheme, true));

  /* ---------- top bar: clear over the hero, solid elsewhere ---------- */
  const bar = document.querySelector(".top");
  const hero = document.querySelector(".hero");
  if (bar && hero && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => bar.classList.toggle("over", e.isIntersecting), { rootMargin: "-64px 0px 0px 0px", threshold: 0 })
      .observe(hero);
  } else if (bar) bar.classList.remove("over");

  /* current section in the nav */
  const links = Array.from(document.querySelectorAll(".nav a[href^='#'], .toc a[href^='#']"));
  const targets = links.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  if (targets.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        for (const a of links) {
          const on = a.getAttribute("href") === "#" + e.target.id;
          a.classList.toggle("on", on);
          if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
        }
      }
    }, { rootMargin: "-45% 0px -50% 0px" });
    targets.forEach(t => io.observe(t));
  }

  /* ---------- explainer videos: chapter buttons, the current chapter marked, play when in view ---------- */
  for (const fig of document.querySelectorAll(".explainer")) {
    const video = fig.querySelector("video");
    const buttons = Array.from(fig.querySelectorAll("[data-t]"));
    if (!video || !buttons.length) continue;
    const starts = buttons.map(b => parseFloat(b.dataset.t));
    const SRC = { light: video.getAttribute("src"), dark: video.dataset.dark || video.getAttribute("src") };
    const POST = { light: video.getAttribute("poster"), dark: video.dataset.darkPoster || video.getAttribute("poster") };
    const pick = () => (root.dataset.theme === "dark" ? "dark" : "light");
    if (pick() === "dark" && SRC.dark !== SRC.light) { video.src = SRC.dark; video.poster = POST.dark; }
    document.addEventListener("es-theme", () => {
      const want = SRC[pick()];
      if (video.getAttribute("src") === want) return;
      const t = video.currentTime, playing = !video.paused;
      video.src = want; video.poster = POST[pick()];
      video.addEventListener("loadedmetadata", () => { try { video.currentTime = t; } catch (e) {} if (playing) video.play().catch(() => {}); }, { once: true });
    });
    const mark = () => {
      const t = video.currentTime;
      let k = 0;
      starts.forEach((s, i) => { if (t >= s - 0.05) k = i; });
      buttons.forEach((b, i) => b.setAttribute("aria-current", String(i === k)));
    };
    video.addEventListener("timeupdate", mark);
    buttons.forEach((b, i) => b.addEventListener("click", () => {
      try { video.currentTime = starts[i]; } catch (e) { /* not loaded yet */ }
      video.play().catch(() => {});
      mark();
    }));
    mark();
    const playBtn = fig.querySelector(".ex-play"), fullBtn = fig.querySelector(".ex-full");
    const sync = () => {
      if (!playBtn) return;
      playBtn.classList.toggle("on", !video.paused);
      playBtn.setAttribute("aria-label", video.paused ? "播放" : "暂停");
      playBtn.title = playBtn.getAttribute("aria-label");
    };
    const toggle = () => { if (video.paused) video.play().catch(() => {}); else video.pause(); };
    video.addEventListener("play", sync);
    video.addEventListener("pause", sync);
    video.addEventListener("click", toggle);
    if (playBtn) playBtn.addEventListener("click", toggle);
    if (fullBtn) {
      const frame = fig.querySelector(".ex-frame");
      if (!frame.requestFullscreen) fullBtn.hidden = true;
      else fullBtn.addEventListener("click", () => {
        if (document.fullscreenElement) document.exitFullscreen(); else frame.requestFullscreen().catch(() => {});
      });
    }
    sync();
    if (!reduce && "IntersectionObserver" in window) {
      let started = false;
      new IntersectionObserver(([e]) => {
        if (e.isIntersecting && !started) {
          started = true;
          video.preload = "auto";
          if (video.readyState >= 4) video.play().catch(() => {});
          else video.addEventListener("canplaythrough", () => video.play().catch(() => {}), { once: true });
          video.load();
        } else if (!e.isIntersecting && !video.paused) video.pause();
      }, { threshold: 0.45 }).observe(video);
    }
  }

  /* ---------- reveal ---------- */
  const rv = Array.from(document.querySelectorAll(".rv, .chart, .res"));
  if (reduce || !("IntersectionObserver" in window)) {
    rv.forEach(n => n.classList.add("in"));
  } else {
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    rv.forEach(n => io.observe(n));
  }
})();
