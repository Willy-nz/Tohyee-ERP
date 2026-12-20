/* Tohyee Website Interactive Behavior: theme sync, screenshot switcher, lightbox & nav */
document.documentElement.classList.replace("no-js", "js");

// Theme management (respects system preference, allows explicit toggle)
(function initTheme() {
  const stored = localStorage.getItem("tohyee-theme");
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");

  function applyTheme(mode) {
    document.documentElement.setAttribute("data-theme", mode);
    document.querySelectorAll("img[data-light][data-dark]").forEach((img) => {
      const next = mode === "dark" ? img.dataset.dark : img.dataset.light;
      if (img.getAttribute("src") !== next) img.setAttribute("src", next);
    });
    document.querySelectorAll(".theme-toggle").forEach((btn) => {
      btn.textContent = mode === "dark" ? "☀" : "☾";
      btn.setAttribute("aria-label", mode === "dark" ? "Switch to light theme" : "Switch to dark theme");
      btn.setAttribute("title", mode === "dark" ? "Switch to light theme" : "Switch to dark theme");
    });
  }

  const initial = stored || (systemDark.matches ? "dark" : "light");
  applyTheme(initial);

  systemDark.addEventListener("change", (e) => {
    if (!localStorage.getItem("tohyee-theme")) applyTheme(e.matches ? "dark" : "light");
  });

  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".theme-toggle");
    if (!btn) return;
    const current = document.documentElement.getAttribute("data-theme") || "light";
    const next = current === "dark" ? "light" : "dark";
    localStorage.setItem("tohyee-theme", next);
    applyTheme(next);
  });
})();

// Header scroll elevation
const header = document.querySelector(".site-header");
if (header) {
  const onScroll = () => header.classList.toggle("is-scrolled", window.scrollY > 6);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}

// Mobile menu toggle
const menuBtn = document.querySelector(".menu-toggle");
const navEl = document.querySelector(".site-nav");
if (menuBtn && navEl) {
  const setOpen = (open) => {
    menuBtn.setAttribute("aria-expanded", String(open));
    navEl.classList.toggle("is-open", open);
  };
  menuBtn.addEventListener("click", () => setOpen(menuBtn.getAttribute("aria-expanded") !== "true"));
  navEl.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  document.addEventListener("click", (e) => { if (!e.target.closest(".site-header")) setOpen(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
}

// Close dropdown menus when clicking outside or pressing Escape
const productMenus = [...document.querySelectorAll(".product-menu")];
document.addEventListener("click", (e) => {
  productMenus.forEach((m) => { if (!m.contains(e.target)) m.open = false; });
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") productMenus.forEach((m) => { m.open = false; });
});

// Interactive screenshot showcase tabs
document.querySelectorAll("[data-showcase]").forEach((root) => {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const panels = [...root.querySelectorAll('[role="tabpanel"]')];

  function activate(tab) {
    const targetId = tab.getAttribute("aria-controls");
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
    });
    panels.forEach((p) => {
      const on = p.id === targetId;
      p.classList.toggle("is-active", on);
      p.hidden = !on;
    });
  }

  tabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => activate(tab));
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); const n = tabs[(idx + 1) % tabs.length]; activate(n); n.focus(); }
      if (e.key === "ArrowLeft") { e.preventDefault(); const n = tabs[(idx - 1 + tabs.length) % tabs.length]; activate(n); n.focus(); }
    });
  });
});

// Lightbox zoom for screenshots
(function initLightbox() {
  const frames = document.querySelectorAll(".browser-frame.zoomable");
  if (!frames.length) return;

  const modal = document.createElement("div");
  modal.className = "lightbox";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.innerHTML = `
    <div class="lightbox-inner">
      <img src="" alt="">
      <div class="lightbox-bar">
        <span class="lightbox-caption"></span>
        <button class="lightbox-close" type="button">Close (Esc)</button>
      </div>
    </div>`;
  document.body.appendChild(modal);

  const imgEl = modal.querySelector("img");
  const capEl = modal.querySelector(".lightbox-caption");
  const closeBtn = modal.querySelector(".lightbox-close");

  function close() { modal.classList.remove("is-open"); document.body.style.overflow = ""; }

  frames.forEach((frame) => {
    frame.addEventListener("click", (e) => {
      if (e.target.closest("a, button")) return;
      const img = frame.querySelector(".browser-screen img");
      if (!img) return;
      imgEl.src = img.currentSrc || img.src;
      imgEl.alt = img.alt;
      capEl.textContent = img.alt || frame.querySelector(".browser-url")?.textContent || "";
      modal.classList.add("is-open");
      document.body.style.overflow = "hidden";
      closeBtn.focus();
    });
  });

  closeBtn.addEventListener("click", close);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && modal.classList.contains("is-open")) close(); });
})();
