/* ShakeSafe — animated diagram motifs for the Learn section.
   Each topic gets a small SVG "instrument" whose parts move in CSS. */
(function () {
  "use strict";

  const MOTIFS = [
    // 1 · Equation of motion: a swaying frame with a spring and roof mass.
    `<svg viewBox="0 0 240 96" role="presentation">
      <g class="m-sway">
        <path class="m-line" d="M96 82V26M144 82V26" />
        <path class="m-line m-thin" d="M96 26h48M96 44h48M96 62h48M96 82h48" />
        <rect class="m-line" x="104" y="72" width="14" height="10" />
        <rect class="m-line" x="122" y="72" width="14" height="10" />
      </g>
      <path class="m-line m-spring" d="M28 82q5-9 10 0t10 0t10 0t10 0" />
      <circle class="m-dot m-bob" cx="120" cy="16" r="3.4" />
      <path class="m-ground" d="M16 82h208" />
    </svg>`,
    // 2 · Modes: three shape profiles with gliding nodes.
    `<svg viewBox="0 0 240 96" role="presentation">
      <path class="m-line m-mode m-mode-1" d="M60 82C60 62 60 46 60 14" />
      <path class="m-line m-mode m-mode-2" d="M120 82C120 58 96 52 120 20C136 4 148 12 148 20" />
      <path class="m-line m-mode m-mode-3" d="M180 82C180 54 156 52 180 34C196 22 208 30 208 46C208 60 192 66 180 34" />
      <circle class="m-dot m-glide m-glide-1" cx="60" cy="20" r="3" />
      <circle class="m-dot m-glide m-glide-2" cx="120" cy="20" r="3" />
      <circle class="m-dot m-glide m-glide-3" cx="180" cy="34" r="3" />
      <path class="m-ground" d="M16 82h208" />
    </svg>`,
    // 3 · Frequency response: a drawn resonance curve with a pulsing peak.
    `<svg viewBox="0 0 240 96" role="presentation">
      <path class="m-line m-curve" d="M20 80C54 80 62 34 78 34S96 78 120 78S138 26 158 26S176 80 220 80" />
      <circle class="m-dot m-peak" cx="78" cy="34" r="3.4" />
      <circle class="m-dot m-peak m-peak-2" cx="158" cy="26" r="3.4" />
      <path class="m-ground" d="M16 80h208" />
    </svg>`,
    // 4 · Drift: stacked slabs slipping sideways.
    `<svg viewBox="0 0 240 96" role="presentation">
      <g class="m-drift">
        <rect class="m-line" x="88" y="70" width="72" height="8" />
        <rect class="m-line" x="82" y="56" width="72" height="8" />
        <rect class="m-line" x="74" y="42" width="72" height="8" />
        <rect class="m-line" x="66" y="28" width="72" height="8" />
        <rect class="m-line" x="58" y="14" width="72" height="8" />
      </g>
      <path class="m-ground" d="M16 82h208" />
    </svg>`,
    // 5 · TMD: a roof mass on a spring, oscillating out of phase.
    `<svg viewBox="0 0 240 96" role="presentation">
      <rect class="m-line" x="92" y="46" width="56" height="36" />
      <path class="m-line m-thin" d="M92 60h56M92 72h56" />
      <path class="m-line m-spring-2" d="M120 46v-6M120 40q8-4 0-8t0-8" />
      <rect class="m-mass m-line" x="106" y="8" width="28" height="14" />
      <path class="m-ground" d="M16 82h208" />
    </svg>`,
    // 6 · Limits: a shield with a scanning beam.
    `<svg viewBox="0 0 240 96" role="presentation">
      <path class="m-line m-shield" d="M120 10 158 23v27c0 18-16 29-38 36-22-7-38-18-38-36V23Z" />
      <path class="m-line m-thin" d="M120 26v42" />
      <line class="m-scan" x1="86" y1="20" x2="154" y2="20" />
      <circle class="m-dot m-pulse" cx="120" cy="48" r="3" />
    </svg>`
  ];

  function ready() {
    const topics = document.querySelectorAll("#learn .learn-topic");
    topics.forEach((topic, index) => {
      if (topic.querySelector(".topic-motif")) return;
      const wrap = document.createElement("div");
      wrap.className = "topic-motif motif-" + (index + 1);
      wrap.setAttribute("aria-hidden", "true");
      wrap.innerHTML = MOTIFS[index % MOTIFS.length];
      const head = topic.querySelector(".topic-head");
      if (head) head.after(wrap);
      else topic.prepend(wrap);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();
