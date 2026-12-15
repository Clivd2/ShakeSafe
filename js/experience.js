/* ============================================================
   ShakeSafe — video-backed architectural experiences
   ============================================================ */

(function () {
  "use strict";

  function ready() {
    const exterior = document.getElementById("exteriorExperience");
    const interior = document.getElementById("interiorExperience");
    const exteriorVideo = document.getElementById("exteriorVideo");
    const interiorVideo = document.getElementById("interiorVideo");
    const floorList = document.getElementById("exteriorFloors");
    const propertyFloorName = document.getElementById("propertyFloorName");
    const interiorFloorName = document.getElementById("interiorFloorName");
    const propertyDisp = document.getElementById("propertyDisp");
    const propertyDrift = document.getElementById("propertyDrift");
    const interiorMotion = document.getElementById("interiorMotion");
    const interiorMotionDetail = document.getElementById("interiorMotionDetail");
    const interiorStatus = document.getElementById("interiorStatus");
    const seismicMeter = document.getElementById("seismicMeterFill");
    const interiorCamera = document.getElementById("interiorCamera");
    const muteButton = document.getElementById("interiorMute");
    let selectedFloor = 0;

    const getApp = () => window.__shakesafe || null;
    const formatDisp = (m) => getApp() && getApp().cfg.formatDisp(m || 0) || "0.0 mm";
    const formatDrift = (v) => getApp() && getApp().cfg.formatRatio(v || 0, 2) || "0.00%";

    function activeView() {
      return !exterior.hidden || !interior.hidden;
    }

    function open(view) {
      exterior.hidden = view !== exterior;
      interior.hidden = view !== interior;
      exterior.setAttribute("aria-hidden", String(view !== exterior));
      interior.setAttribute("aria-hidden", String(view !== interior));
      document.body.classList.add("immersive-open");
      const video = view === exterior ? exteriorVideo : interiorVideo;
      video.play().catch(() => {});
      renderFloors();
    }

    function close() {
      exterior.hidden = true;
      interior.hidden = true;
      exterior.setAttribute("aria-hidden", "true");
      interior.setAttribute("aria-hidden", "true");
      exteriorVideo.pause();
      interiorVideo.pause();
      document.body.classList.remove("immersive-open");
    }

    function renderFloors() {
      const app = getApp();
      const floors = app && app.state && app.state.config ? app.state.config.floors : 6;
      if (selectedFloor >= floors) selectedFloor = floors - 1;
      floorList.replaceChildren();
      for (let floor = floors - 1; floor >= 0; floor--) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "property-floor" + (floor === selectedFloor ? " is-selected" : "");
        button.innerHTML = "<span>RESIDENCE</span><strong>Floor " + String(floor + 1).padStart(2, "0") + "</strong>";
        button.addEventListener("click", () => {
          selectedFloor = floor;
          renderFloors();
        });
        floorList.append(button);
      }
      const number = String(selectedFloor + 1).padStart(2, "0");
      propertyFloorName.textContent = "FLOOR " + number + " · RESIDENCE " + number + "01";
      interiorFloorName.textContent = "FLOOR " + number;
    }

    function updateMotion() {
      const app = getApp();
      const sim = app && app.state ? app.state.mainSim : null;
      const isRunning = Boolean(app && app.state && app.state.running);
      const displacement = sim && sim.y ? Number(sim.y[selectedFloor]) || 0 : 0;
      const drift = sim && sim.currentDrifts ? Math.abs(Number(sim.currentDrifts[selectedFloor]) || 0) : 0;
      const roof = sim ? Number(sim.currentRoof) || 0 : 0;
      const shake = Math.min(15, Math.abs(displacement) * 1500 + drift * 2100);
      const signedShake = Math.sign(displacement || roof || 1) * shake;

      propertyDisp.textContent = formatDisp(displacement);
      propertyDrift.textContent = formatDrift(drift);
      interiorMotion.textContent = formatDisp(displacement);
      interiorMotionDetail.textContent = isRunning
        ? "Calculated floor displacement drives this camera movement in real time."
        : "Start the simulation to feel the calculated building response.";
      interiorStatus.textContent = isRunning ? "SHAKING · LIVE RESPONSE CONNECTED" : "READY · LIVE RESPONSE CONNECTED";
      seismicMeter.style.width = Math.min(100, shake * 6.6).toFixed(1) + "%";
      seismicMeter.style.background = drift > .005 ? "#d66e59" : drift > .002 ? "#e3b269" : "#d7e6c9";

      if (!interior.hidden) {
        const vertical = Math.cos(performance.now() * .029) * shake * .19;
        const rotation = signedShake * .025;
        interiorCamera.style.transform = "scale(1.035) translate3d(" + signedShake.toFixed(2) + "px," + vertical.toFixed(2) + "px,0) rotate(" + rotation.toFixed(2) + "deg)";
      } else {
        interiorCamera.style.transform = "";
      }
      requestAnimationFrame(updateMotion);
    }

    document.getElementById("openExterior").addEventListener("click", () => open(exterior));
    document.getElementById("openInterior").addEventListener("click", () => open(interior));
    document.getElementById("exteriorToInterior").addEventListener("click", () => open(interior));
    document.querySelectorAll("[data-close-experience]").forEach((button) => button.addEventListener("click", close));
    document.getElementById("interiorStart").addEventListener("click", () => {
      const app = getApp();
      if (app) app.start();
    });
    muteButton.addEventListener("click", () => {
      interiorVideo.muted = !interiorVideo.muted;
      muteButton.querySelector("span").textContent = interiorVideo.muted ? "Off" : "On";
      if (!interiorVideo.muted) interiorVideo.play().catch(() => {});
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && activeView()) close();
    });

    renderFloors();
    requestAnimationFrame(updateMotion);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
  else ready();
})();
