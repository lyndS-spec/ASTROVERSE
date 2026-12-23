// VR mode. A headset cannot show the HTML panels, so this file builds the same information as a 3D panel
// beside the planet. The panel only mirrors the normal page (tabs, summary, layers), so there is one source of truth.
// Add ?vrpreview to the address to see the VR layout on a normal screen, without a headset.
window.vrActive = false;

// Names and labels turn to face the viewer
AFRAME.registerComponent("face-camera", {
  init() { this.v = new THREE.Vector3(); },
  tick() {
    const camera = this.el.sceneEl.camera;
    if (!camera || !this.el.object3D.visible) return;
    camera.getWorldPosition(this.v);
    this.el.object3D.lookAt(this.v);
  },
});

addEventListener("DOMContentLoaded", () => {
  const scene = document.querySelector("a-scene");
  const $ = (id) => document.getElementById(id);
  const preview = new URLSearchParams(location.search).has("vrpreview");
  const FONT = "fonts/roboto/Roboto-Regular.json";
  const TABS = ["Overview", "Layers", "Surface", "Atmosphere", "About", "Trivia"];
  const BASE = "#1c2a55", HOVER = "#3b57a0";
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let active = false, body = null, tab = "Overview", accent = "#7fe8ff";
  let pages = [""], page = 0, shownText = null, shownSize = 0, hasController = false, labels = [];

  const make = (tag, attrs, parent) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent.appendChild(el);
    return el;
  };

  // The font has a limited set of letters. Replace what it lacks so nothing shows as an empty box.
  let glyphs = null;
  fetch(FONT).then((r) => r.json()).then((f) => { glyphs = new Set(f.chars.map((c) => c.id)); sync(true); }).catch(() => {});
  const SWAPS = { "’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "...", "×": "x", "·": "-", "²": "2", "³": "3", "≈": "~", "→": "->" };
  const clean = (text) => [...text].map((c) => SWAPS[c] ?? c)
    .map((c) => (glyphs && !/\s/.test(c) && !glyphs.has(c.codePointAt(0)) ? "" : c)).join("");

  const text = (parent, value, x, y, { width = 1, charW = 0.028, align = "left", baseline = "center" } = {}) =>
    make("a-entity", { position: `${x} ${y} 0.01`,
      text: { value, font: FONT, shader: "msdf", negate: false, width, wrapCount: Math.round(width / charW), color: "#ffffff",
        align, anchor: align === "left" ? "left" : "center", baseline } }, parent);

  const paint = (el, color) => el.setAttribute("material", "color", color);
  const setOn = (el, on) => { el.dataset.on = on ? "1" : ""; paint(el, on ? accent : BASE); };
  function button(parent, label, x, y, w, h, onClick) {
    const el = make("a-entity", { "data-btn": "", position: `${x} ${y} 0.02`,
      geometry: `primitive: plane; width: ${w}; height: ${h}`, material: `shader: flat; color: ${BASE}` }, parent);
    text(el, label, 0, 0, { width: w * 0.94, charW: 0.026, align: "center" });
    el.addEventListener("mouseenter", () => !el.dataset.on && paint(el, HOVER));
    el.addEventListener("mouseleave", () => !el.dataset.on && paint(el, BASE));
    el.addEventListener("click", onClick);
    return el;
  }

  // ----- The panel (built once) -----
  const panel = make("a-entity", { id: "vrpanel", visible: "false", position: "0.7 1.45 -1.55", rotation: "0 -22 0" }, scene);
  const outline = make("a-entity", { position: "0 0 -0.004", geometry: "primitive: plane; width: 1.14; height: 1.14",
    material: "shader: flat; color: #7fe8ff; opacity: 0.6; transparent: true" }, panel);
  make("a-entity", { geometry: "primitive: plane; width: 1.1; height: 1.1",
    material: "shader: flat; color: #0b1130; opacity: 0.94; transparent: true" }, panel);
  const title = text(panel, "", -0.27, 0.49, { width: 0.8, charW: 0.042 });
  button(panel, "< Back", -0.43, 0.49, 0.2, 0.07, () => $("close").click());
  const tabButtons = TABS.map((name, i) =>
    [name, button(panel, name, [-0.37, 0, 0.37][i % 3], i < 3 ? 0.36 : 0.27, 0.34, 0.075, () => clickTab(name))]);
  const content = text(panel, "", -0.5, 0.16, { baseline: "top" });
  const layersGroup = make("a-entity", {}, panel);
  const prev = button(panel, "< Prev", -0.38, -0.49, 0.2, 0.07, () => { page = Math.max(0, page - 1); draw(); });
  const next = button(panel, "Next >", 0.38, -0.49, 0.2, 0.07, () => { page = Math.min(pages.length - 1, page + 1); draw(); });
  const counter = text(panel, "", 0, -0.49, { width: 0.3, align: "center" });
  let layerButtons = [];

  const hint = make("a-entity", { id: "vrhint", visible: "false", "face-camera": "", position: "0 2.4 -2.6",
    text: { value: "Point at a planet and pull the trigger.\nThumbstick turns the system.", font: FONT, shader: "msdf", negate: false, width: 1.6, wrapCount: 46, color: "#cfe2ff", align: "center" } }, scene);

  // ----- Reading the normal page -----
  const domTabs = () => [...document.querySelectorAll("#tabs button")];
  const activeTab = () => domTabs().find((b) => b.getAttribute("aria-pressed") === "true")?.textContent;
  function clickTab(name) { domTabs().find((b) => b.textContent === name)?.click(); }
  function readText() {
    if (tab === "Layers") {
      const on = document.querySelector("#layers button.on")?.dataset.layer;
      const layer = body.layers.find((l) => l.name === on);
      return layer ? `${layer.name}\n${layer.info}` : "Pick a layer above, or point at the model, to read about it.";
    }
    const s = $("summary");
    return s.children.length ? [...s.children].filter((c) => !c.querySelector("a")).map((c) => c.textContent).join("\n") : s.textContent;
  }
  function paginate(value, size) {
    const out = [];
    let cur = "";
    for (const piece of value.split(/(\s+)/)) {
      if (cur.length + piece.length > size && cur.trim()) { out.push(cur.trim()); cur = ""; if (!piece.trim()) continue; }
      cur += piece;
    }
    if (cur.trim() || !out.length) out.push(cur.trim());
    return out;
  }
  function draw() {
    content.setAttribute("text", "value", clean(pages[page] ?? ""));
    counter.setAttribute("text", "value", pages.length > 1 ? `${page + 1} / ${pages.length}` : "");
    for (const b of [prev, next]) b.setAttribute("visible", pages.length > 1);
    applyClickable();
  }
  function sync(force = false) {
    if (!active || !body) return;
    tab = activeTab() || "Overview";
    tabButtons.forEach(([name, el]) => setOn(el, name === tab));
    layersGroup.setAttribute("visible", tab === "Layers");
    const picked = document.querySelector("#layers button.on")?.dataset.layer;
    layerButtons.forEach(([name, el]) => setOn(el, name === picked));
    content.setAttribute("position", tab === "Layers" ? "-0.5 -0.1 0.01" : "-0.5 0.16 0.01");
    const value = readText(), size = tab === "Layers" ? 190 : 340;
    if (force || value !== shownText || size !== shownSize) { shownText = value; shownSize = size; pages = paginate(value, size); page = 0; }
    draw();
  }

  // Only what can be seen can be pointed at
  const refresh = () => document.querySelectorAll("[raycaster]").forEach((e) => e.components.raycaster?.refreshObjects());
  function applyClickable() {
    const on = active && Boolean(body);
    panel.querySelectorAll("[data-btn]").forEach((b) => b.classList.toggle("clickable", on
      && (!layersGroup.contains(b) || tab === "Layers") && ((b !== prev && b !== next) || pages.length > 1)));
    refresh();
  }

  // ----- Layout: where the model and panel sit in the room -----
  const world = $("world");
  const move = (el, prop, to, instant) => instant || still
    ? el.setAttribute(prop, to)
    : el.setAttribute(`animation__${prop}`, { property: prop, to, dur: 700, easing: "easeInOutCubic" });
  function layout(instant = false) {
    window.vrActive = active;
    document.body.classList.toggle("vr", active && preview);
    if (!active) {
      for (const [prop, to] of [["position", "0 0 0"], ["scale", "1 1 1"]]) { world.removeAttribute(`animation__${prop}`); world.setAttribute(prop, to); }
      panel.setAttribute("visible", false); hint.setAttribute("visible", false);
      labels.forEach((l) => l.setAttribute("visible", false));
      return;
    }
    // Close-up: planet on the left, panel on the right. Overview: the whole system in front of you.
    move(world, "position", body ? "-0.55 1.45 -1.7" : "0 1.25 -2.7", instant);
    move(world, "scale", body ? "0.22 0.22 0.22" : "0.15 0.15 0.15", instant);
    panel.setAttribute("visible", Boolean(body));
    hint.setAttribute("visible", !body);
    labels.forEach((l) => l.setAttribute("visible", !body));
  }
  function buildLabels() {
    if (labels.length) return;
    labels = [...document.querySelectorAll("#system .body")].map((planet) =>
      make("a-entity", { "face-camera": "", visible: "false", position: `0 ${+planet.getAttribute("radius") + 0.55} 0`,
        text: { value: clean(planet.dataset.name || ""), font: FONT, shader: "msdf", negate: false, width: 3.4, wrapCount: 14, color: "#ffffff", align: "center" } }, planet));
  }

  // ----- A planet or the Sun was opened or closed on the page -----
  document.addEventListener("focuschange", ({ detail }) => {
    body = detail?.body ?? null;
    if (body) {
      accent = body.color;
      paint(outline, accent);
      title.setAttribute("text", "value", clean(body.name));
      layersGroup.replaceChildren();
      layerButtons = body.layers.map((layer, i) => {
        const x = i % 2 ? 0.26 : -0.26, y = 0.17 - Math.floor(i / 2) * 0.09;
        const el = button(layersGroup, layer.name, x, y, 0.5, 0.075, () =>
          [...document.querySelectorAll("#layers button")].find((b) => b.dataset.layer === layer.name)?.click());
        make("a-entity", { position: `${-0.21} 0 0.01`, geometry: "primitive: circle; radius: 0.016", material: `shader: flat; color: ${layer.color}` }, el);
        return [layer.name, el];
      });
    }
    layout();
    sync(true);
    applyClickable();
  });
  // The page changes its own text, tabs and selected layer. Follow along.
  let queued = false;
  const follow = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; sync(); }); } };
  const watch = (el, options) => new MutationObserver(follow).observe(el, options);
  watch($("summary"), { childList: true, characterData: true, subtree: true });
  watch($("tabs"), { attributes: true, subtree: true, attributeFilter: ["aria-pressed"] });
  watch($("layers"), { attributes: true, subtree: true, childList: true, attributeFilter: ["class"] });

  // ----- Controllers: laser pointer to click, thumbstick to turn the model -----
  const gaze = $("gaze");
  const updateGaze = () => {
    const on = active && !hasController && !preview; // headsets without controllers point with the head instead
    gaze.setAttribute("visible", on);
    gaze.setAttribute("raycaster", "enabled", on);
  };
  for (const id of ["leftHand", "rightHand"]) {
    const hand = $(id);
    hand.addEventListener("controllerconnected", () => { hasController = true; updateGaze(); });
    hand.addEventListener("thumbstickmoved", ({ detail }) => {
      const turn = $("holder").object3D.rotation;
      turn.y += detail.x * 0.04;
      turn.x = Math.max(-1.2, Math.min(1.2, turn.x + detail.y * 0.03));
    });
  }

  function setActive(on) {
    active = on;
    if (on) {
      dragged = 0; // app.js uses this to tell a click from a drag
      $("welcome").hidden = true;
      if (preview) $("cam").object3D.position.set(0, 1.4, 0); // stand in the room, like a headset would
      buildLabels();
    } else {
      $("cam").object3D.position.set(0, 0, 20); // the page camera takes over again
    }
    layout(true);
    updateGaze();
    sync(true);
    applyClickable();
  }
  scene.addEventListener("enter-vr", () => setActive(true));
  scene.addEventListener("exit-vr", () => setActive(false));
  if (preview) {
    // Wait for the planets to be built, then behave as if a headset were on
    const ready = setInterval(() => {
      if (document.querySelectorAll("#system .body").length) { clearInterval(ready); setActive(true); }
    }, 200);
  }
});
