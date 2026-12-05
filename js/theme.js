/* ============================================================
   KOBBY — light / dark mode
   Runs in the <head> so the right theme is set before the page paints (no flash).
   Order of choice: the visitor's own pick (remembered on their device) →
   otherwise their phone / computer setting.
   ============================================================ */
(function () {
  const root = document.documentElement;
  const KEY = "kobby-theme";

  function saved() {
    try { const v = localStorage.getItem(KEY); return v === "dark" || v === "light" ? v : null; }
    catch (e) { return null; }
  }
  function system() {
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  function current() { return root.getAttribute("data-theme") || saved() || system(); }

  function labelButtons() {
    const dark = current() === "dark";
    const btns = document.querySelectorAll(".theme-toggle");
    for (let i = 0; i < btns.length; i++) {
      btns[i].setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
      btns[i].setAttribute("title", dark ? "Light mode" : "Dark mode");
    }
  }
  function apply(theme) {
    root.setAttribute("data-theme", theme);
    labelButtons();
  }

  apply(saved() || system());

  // Browsers that can fade smoothly between pages by themselves (see glass.css) get this flag.
  if ("onpagereveal" in window) root.classList.add("vt");

  // Follow the device setting live, unless the visitor has chosen for themselves.
  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => { if (!saved()) apply(system()); };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  document.addEventListener("DOMContentLoaded", () => {
    labelButtons();
    document.addEventListener("click", (e) => {
      const btn = e.target.closest && e.target.closest(".theme-toggle");
      if (!btn) return;
      const next = current() === "dark" ? "light" : "dark";
      apply(next);
      try { localStorage.setItem(KEY, next); } catch (err) { /* private mode: still works for this visit */ }
    });
  });
})();
