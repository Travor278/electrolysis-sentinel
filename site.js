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
