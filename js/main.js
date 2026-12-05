/* ============================================================
   KOBBY — Portfolio
   main.js — navigation, mobile menu, page transitions, year
   ============================================================ */

(function () {
  "use strict";

  // Don't let other sites show this page inside a hidden frame (clickjacking).
  if (window.top !== window.self) {
    document.documentElement.style.display = "none";
    try { window.top.location = window.self.location; } catch (e) {}
    return;
  }

  /* ---------- Footer year ---------- */
  document.querySelectorAll("[data-year]").forEach((el) => {
    el.textContent = new Date().getFullYear();
  });

  /* ---------- Active nav link ---------- */
  const page = document.body.getAttribute("data-page");
  document.querySelectorAll("[data-nav]").forEach((link) => {
    const href = link.getAttribute("href") || "";
    const name = href.replace(".html", "").replace("./", "");
    if (page === name || (page === "portfolio" && name === "portfolio")) {
      link.classList.add("active");
    }
  });
  // Blog posts belong to the Blog section
  if (page === "post") {
    document.querySelectorAll('[data-nav]').forEach((link) => {
      if ((link.getAttribute("href") || "").includes("blog")) {
        link.classList.add("active");
      }
    });
  }
  // project.html belongs to the Work section
  if (page === "project") {
    document.querySelectorAll('[data-nav]').forEach((link) => {
      if ((link.getAttribute("href") || "").includes("portfolio")) {
        link.classList.add("active");
      }
    });
  }

  /* ---------- Mobile menu ---------- */
  const toggle = document.getElementById("menuToggle");
  const menu = document.getElementById("mobileMenu");
  if (toggle && menu) {
    const closeMenu = () => {
      menu.classList.remove("open");
      toggle.classList.remove("open");
      document.body.classList.remove("menu-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open menu");
      menu.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
    };
    toggle.addEventListener("click", () => {
      const open = menu.classList.toggle("open");
      toggle.classList.toggle("open", open);
      document.body.classList.toggle("menu-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      menu.setAttribute("aria-hidden", String(!open));
      document.body.style.overflow = open ? "hidden" : "";
    });
    menu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeMenu);
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menu.classList.contains("open")) closeMenu();
    });
  }

  /* ---------- Page fade transitions ---------- */
  // Fade the page in once everything is ready.
  const revealPage = () => {
    document.body.classList.add("page-ready");
    document.body.classList.remove("page-leaving");
    document.dispatchEvent(new CustomEvent("page:ready"));
  };

  if (document.readyState === "complete" || document.readyState === "interactive") {
    setTimeout(revealPage, 40);
  } else {
    document.addEventListener("DOMContentLoaded", () => {
      setTimeout(revealPage, 40);
    });
  }

  /* ---------- Site settings ----------
     These are the built-in defaults. The real values are kept in the admin
     (Site tab) and js/live.js applies them on top as soon as they load. */
  const SITE = {
    available: true,            // true = "Available for new projects", false = "Fully booked"
    whatsapp: "233545414923",   // number with country code, no + or spaces
    whatsappMessage: "Hi Kobby, I found your portfolio and I'd like to talk about a project."
  };

  let fab = null;
  function waLink() {
    return "https://wa.me/" + String(SITE.whatsapp).replace(/\D/g, "") + "?text=" + encodeURIComponent(SITE.whatsappMessage);
  }

  function renderSite() {
    const link = waLink();
    document.querySelectorAll("[data-whatsapp]").forEach((a) => { a.href = link; });
    if (fab) fab.href = link;
    document.querySelectorAll("[data-availability]").forEach((el) => {
      el.classList.toggle("is-busy", !SITE.available);
      el.innerHTML = '<span class="availability-dot" aria-hidden="true"></span>' +
        (SITE.available ? "Available for new projects" : "Fully booked right now — message me to join the waitlist");
    });
  }

  // Floating WhatsApp button (not on the admin pages)
  if (!document.body.hasAttribute("data-admin") && !document.querySelector(".whatsapp-fab")) {
    fab = document.createElement("a");
    fab.className = "whatsapp-fab";
    fab.target = "_blank";
    fab.rel = "noopener";
    fab.setAttribute("aria-label", "Chat with Kobby on WhatsApp");
    fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.4.3-.8.1-.8-.4V16.2A2.5 2.5 0 0 1 4 14z" stroke-linejoin="round"/></svg><span>Chat on WhatsApp</span>';
    document.body.appendChild(fab);
  }
  renderSite();

  // Called by js/live.js with the values saved in the admin.
  window.KobbySite = {
    apply: (s) => {
      if (!s) return;
      if (typeof s.available === "boolean") SITE.available = s.available;
      if (s.whatsapp && /\d{7,}/.test(String(s.whatsapp))) SITE.whatsapp = String(s.whatsapp);
      if (s.whatsapp_message) SITE.whatsappMessage = String(s.whatsapp_message);
      renderSite();
    }
  };

  // Fade out before navigating to an internal page.
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a");
    if (!link) return;
    const href = link.getAttribute("href");
    if (!href) return;
    // Skip anchors, new tabs, downloads, admin links and modifier clicks.
    if (
      href.charAt(0) === "#" ||
      link.target === "_blank" ||
      link.hasAttribute("download") ||
      e.metaKey || e.ctrlKey || e.shiftKey || e.altKey ||
      href.includes("admin/") ||
      (href.includes("://") && !href.includes(location.host))
    ) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return;

    // Browsers that fade between pages natively (the "vt" flag, set in theme.js) do it themselves.
    if (document.documentElement.classList.contains("vt")) return;

    // Same page → let the browser handle it.
    const targetPath = href.split("#")[0];
    const currentPath = location.pathname.split("/").pop() || "index.html";
    if (targetPath === currentPath || targetPath === "") return;

    e.preventDefault();
    document.body.classList.add("page-leaving");
    // Safety: if navigation is ever blocked (extension, network), undo the
    // fade so the visitor is never left on an invisible page.
    setTimeout(() => { document.body.classList.remove("page-leaving"); }, 1400);
    setTimeout(() => { location.href = href; }, 320);
  });
})();

/* ---------- Big titles always fit the screen, whole words, never broken ----------
   Wide headline fonts can make a word like "PORTFOLIO" a little wider than a phone screen.
   Instead of breaking the word in the middle, measure the widest word in each big title and
   shrink the title just enough for it to fit. It grows back on bigger screens, and re-checks
   when the web font finishes loading, the screen turns, or a title is filled in later. */
(function () {
  const SELECTOR = ".page-title, .hero-line, .footer-title, .case-title, .qv-title";
  const MIN_SCALE = 0.4;

  function widestWord(el) {
    let max = 0;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let node;
    const range = document.createRange();
    while ((node = walker.nextNode())) {
      var re = /\S+/g, m, text = node.nodeValue;
      while ((m = re.exec(text))) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const w = range.getBoundingClientRect().width;
        if (w > max) max = w;
      }
    }
    return max;
  }

  function fit(el) {
    el.style.fontSize = "";
    const cs = getComputedStyle(el);
    if (cs.display === "none") return;
    const avail = el.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0);
    if (avail <= 0) return;
    const need = widestWord(el);
    if (need > avail) {
      const size = parseFloat(cs.fontSize);
      const next = Math.max(size * MIN_SCALE, Math.floor(size * (avail / need) * 0.97 * 10) / 10);
      el.style.fontSize = next + "px";
    }
  }

  function fitAll() {
    const list = document.querySelectorAll(SELECTOR);
    for (let i = 0; i < list.length; i++) fit(list[i]);
  }

  let pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; fitAll(); });
  }

  fitAll();
  window.addEventListener("resize", schedule);
  window.addEventListener("orientationchange", schedule);
  window.addEventListener("load", schedule);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(schedule);
  if (window.MutationObserver) {
    new MutationObserver(function () { schedule(); }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
})();
