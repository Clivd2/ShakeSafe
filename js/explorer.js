/* ============================================================
   ShakeSafe — selected-building exterior scene controller
   ============================================================ */

(function () {
  "use strict";

  function init() {
    const profiles = {
      parkline: {
        name: "Parkline Residence", levels: 6, material: "concrete", mass: 180e3, stiffness: 45e6, damping: .05,
        description: "Concrete-frame apartment courtyard · selected from the exterior scene."
      },
      terrace: {
        name: "Terrace Tower", levels: 8, material: "steel", mass: 155e3, stiffness: 90e6, damping: .025,
        description: "Steel-frame residential tower · selected from the exterior scene."
      },
      garden: {
        name: "Garden Court", levels: 4, material: "wood", mass: 95e3, stiffness: 15e6, damping: .07,
        description: "Timber residential court · selected from the exterior scene."
      }
    };
    const hotspots = Array.from(document.querySelectorAll(".building-hotspot"));
    const execute = document.getElementById("executeSelectedBuilding");
    const interior = document.getElementById("openInteriorFromSidebar");
    const overlay = document.getElementById("sceneResponseOverlay");
    const title = document.getElementById("selectedBuildingTitle");
    const levels = document.getElementById("selectedBuildingLevels");
    const info = document.getElementById("selectedBuildingInfo");
    const sideVideo = document.getElementById("sideExteriorVideo");
    let selectedKey = "parkline";

    sideVideo.play().catch(() => {});

    function app() {
      return window.__shakesafe || null;
    }

    function syncDetails() {
      const profile = profiles[selectedKey];
      title.textContent = profile.name;
      levels.textContent = String(profile.levels).padStart(2, "0") + " levels";
      info.textContent = profile.description;
      hotspots.forEach((item) => item.classList.toggle("is-selected", item.dataset.building === selectedKey));
    }

    function selectBuilding(key) {
      const profile = profiles[key];
      const instance = app();
      if (!profile || !instance) return;
      selectedKey = key;
      // Selecting a building chooses a transparent, editable structural
      // profile. All physics remains the existing MDOF model.
      instance.state.config.floors = profile.levels;
      instance.state.config.material = profile.material;
      instance.state.config.massPerFloor = profile.mass;
      instance.state.config.storeyStiffness = profile.stiffness;
      instance.state.config.dampingRatio = profile.damping;
      instance.state.running = false;
      instance.rebuild();
      syncDetails();
      overlay.classList.remove("is-active");
    }

    hotspots.forEach((hotspot) => hotspot.addEventListener("click", () => selectBuilding(hotspot.dataset.building)));
    execute.addEventListener("click", () => {
      const instance = app();
      if (!instance) return;
      instance.start();
      overlay.classList.add("is-active");
    });
    interior.addEventListener("click", () => document.getElementById("openInterior").click());

    function animateResponse() {
      const instance = app();
      const sim = instance && instance.state ? instance.state.mainSim : null;
      const running = Boolean(instance && instance.state && instance.state.running);
      if (running) overlay.classList.add("is-active");
      if (sim && sim.y) {
        const lines = overlay.querySelectorAll("i");
        const floorCount = Math.max(1, sim.y.length - (instance.state.mainModel.tmd.enabled ? 1 : 0));
        lines.forEach((line, index) => {
          const floor = Math.min(floorCount - 1, Math.round(index / (lines.length - 1) * (floorCount - 1)));
          const offset = (Number(sim.y[floor]) || 0) * 1350;
          line.style.transform = "translateX(" + Math.max(-18, Math.min(18, offset)).toFixed(2) + "px)";
          line.style.opacity = running ? String(.46 + index / lines.length * .48) : "0";
        });
      }
      requestAnimationFrame(animateResponse);
    }

    syncDetails();
    requestAnimationFrame(animateResponse);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
