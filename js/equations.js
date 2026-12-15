/* ShakeSafe — interactive equations: terms behave like buttons and reveal
   their meaning in an expandable explanation grid beneath the equation. */
(function () {
  "use strict";

  function ready() {
    const equations = Array.from(document.querySelectorAll(".equation-interactive"));

    for (const eq of equations) {
      const toggle = eq.querySelector(".eq-toggle");
      if (!toggle) continue;
      const panel = document.getElementById(toggle.getAttribute("aria-controls"));
      if (!panel) continue;
      const terms = Array.from(eq.querySelectorAll(".eq-term"));
      const rows = Array.from(panel.querySelectorAll(".eq-row"));

      const clear = () => {
        terms.forEach((t) => t.classList.remove("is-active"));
        rows.forEach((r) => r.classList.remove("is-active"));
      };
      const setOpen = (open) => {
        toggle.setAttribute("aria-expanded", String(open));
        panel.classList.toggle("is-open", open);
        if (!open) clear();
      };

      toggle.addEventListener("click", () => {
        setOpen(toggle.getAttribute("aria-expanded") !== "true");
      });

      for (const term of terms) {
        term.addEventListener("click", () => {
          const key = term.dataset.term;
          const wasActive = term.classList.contains("is-active");
          terms.forEach((t) => t.classList.toggle("is-active", t === term && !wasActive));
          rows.forEach((r) => r.classList.toggle("is-active", r.dataset.term === key && !wasActive));
          setOpen(!wasActive);
          if (!wasActive) {
            const row = rows.find((r) => r.dataset.term === key);
            if (row) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
          }
        });
      }
    }

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      for (const panel of document.querySelectorAll(".equation-explain.is-open")) {
        const eq = panel.previousElementSibling;
        const toggle = eq ? eq.querySelector(".eq-toggle") : null;
        if (toggle && toggle.getAttribute("aria-expanded") === "true") toggle.click();
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();
