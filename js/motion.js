/* ShakeSafe — interface motion: button jiggle, eased slider feedback and section reveals. */
(function () {
  "use strict";
  const REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /* ---------------- classic button jiggle ---------------- */
  const JIGGLE_TARGETS = "button, .switch, .material-btn, .mode-tab, .nav-link, .segmented button";

  function jiggle(el) {
    if (!el || REDUCED) return;
    el.classList.remove("is-jiggling");
    // Force a reflow so a rapid second click restarts the animation.
    void el.offsetWidth;
    el.classList.add("is-jiggling");
    const done = () => {
      el.classList.remove("is-jiggling");
      el.removeEventListener("animationend", done);
    };
    el.addEventListener("animationend", done);
    window.setTimeout(done, 520);
  }

  document.addEventListener("click", (event) => {
    const el = event.target.closest(JIGGLE_TARGETS);
    if (el) jiggle(el);
  }, true);

  /* ---------------- ease-in-out slider response ---------------- */
  function popOutput(input) {
    if (!input.id) return;
    const output = document.querySelector('output[for="' + input.id + '"]');
    if (!output) return;
    output.classList.remove("is-popping");
    void output.offsetWidth;
    output.classList.add("is-popping");
  }

  document.addEventListener("input", (event) => {
    const input = event.target;
    if (!input.classList || !input.classList.contains("range")) return;
    if (!REDUCED) {
      input.classList.remove("is-settling");
      void input.offsetWidth;
      input.classList.add("is-settling");
      window.clearTimeout(input._settleTimer);
      input._settleTimer = window.setTimeout(() => input.classList.remove("is-settling"), 420);
    }
    popOutput(input);
  }, true);

  /* ---------------- reveal sections as they enter the viewport ---------------- */
  if (!REDUCED && typeof IntersectionObserver !== "undefined") {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.06 });

    const targets = document.querySelectorAll(".learn-topic, .about-card, .analysis-grid > .panel");
    targets.forEach((el, index) => {
      el.classList.add("reveal");
      el.style.transitionDelay = Math.min(150, (index % 4) * 55) + "ms";
      observer.observe(el);
    });
  }

  /* ---------------- keep nav links honest as the page scrolls ---------------- */
  // (handled by ui.js scroll spy; nothing further needed here)
})();
