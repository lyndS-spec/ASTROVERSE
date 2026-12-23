let dragged = 0;
let zoom = 20; // wanted camera distance; polish.js eases towards it

AFRAME.registerComponent("drag-rotate", {
  init() {
    const obj = this.el.object3D;
    let last = null;
    addEventListener("pointerdown", (e) => {
      if (e.target.tagName !== "CANVAS") return;
      last = e; dragged = 0;
    });
    addEventListener("pointermove", (e) => {
      if (!last) return;
      const dx = e.clientX - last.clientX, dy = e.clientY - last.clientY;
      obj.rotation.y += dx * 0.005;
      obj.rotation.x = Math.max(-1.2, Math.min(1.2, obj.rotation.x + dy * 0.005));
      dragged += Math.abs(dx) + Math.abs(dy);
      last = e;
    });
    addEventListener("pointerup", () => (last = null));
    addEventListener("pointercancel", () => (last = null));
  },
});

addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  const focus = $("focus"), system = $("system"), cam = $("cam").object3D.position; // moved in polish.js
  let current = null;
  let layers = [], cutaway = null, focusRing = null, sunGlow = null;
  const R = 1.8;
  const make = (tag, attrs, parent) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent.appendChild(el);
    return el;
  };
  const refreshClicks = () =>
    setTimeout(() => document.querySelector("a-scene").components.raycaster.refreshObjects(), 100);
  const select = (layer) =>
    document.querySelectorAll("[data-layer]").forEach((el) => {
      const on = el.dataset.layer === layer.name;
      el.classList.toggle("on", on);
      if (on && el.parentElement.id === "layers") el.scrollIntoView({ block: "nearest" });
    });
  function showInside(on) {
    cutaway?.remove();
    cutaway = null;
    $("holder").object3D.rotation.set(0, 0, 0);
    focus.object3D.visible = !on;
    if (on) {
      cutaway = make("a-entity", {}, $("holder"));
      // Outer shell with a 120-degree wedge missing, facing the camera
      const shell = make("a-sphere", { radius: R, "phi-start": 150, "phi-length": 240,
        "segments-width": 48, "segments-height": 48, color: current.color }, cutaway);
      if (current.texture) shell.setAttribute("material",
        { src: current.texture, color: "#fff", repeat: "0.6667 1", offset: "0.4167 0" });
      for (const layer of layers) {
        // Two flat half-rings close the two cut faces
        for (const angle of [-30, -150]) {
          const face = make("a-ring", { class: "clickable", "radius-inner": R * layer.from,
            "radius-outer": R * layer.to, "theta-start": -90, "theta-length": 180,
            "segments-theta": 48, rotation: `0 ${angle} 0`,
            material: `shader: flat; side: double; color: ${layer.color}` }, cutaway);
          face.addEventListener("click", () => { if (dragged <= 5) select(layer); });
        }
      }
    }
    if (focusRing) focusRing.object3D.visible = !on;
    document.dispatchEvent(new CustomEvent("anatomy", { detail: on ? { layers, model: cutaway, select } : null }));
    refreshClicks();
  }

  // Use textures/<id>.jpg when the file exists, otherwise a plain colour
  function paint(el, body) {
    const img = new Image();
    img.onload = () => {
      body.texture = img.src;
      el.setAttribute("material", { src: img.src, color: "#fff" });
    };
    img.src = `textures/${body.id}.jpg`;
  }
  const rings = (size, parent) => { const el = make("a-ring", { "radius-inner": size * 1.3, "radius-outer": size * 2,
    rotation: "-80 0 0", material: "side: double; color: #cbb892; opacity: 0.8" }, parent); ringTexture(el, size); return el; };

  // Wrap textures/saturn_ring.jpg around the rings, if the file is there
  function ringTexture(el, size) {
    new THREE.TextureLoader().load("textures/saturn_ring.png", (map) => {
      map.colorSpace = THREE.SRGBColorSpace;
      const apply = () => {
        const mesh = el.getObject3D("mesh"), { position, uv } = mesh.geometry.attributes;
        const { width, height } = map.image;
        // A strip picture runs from the inner edge to the outer edge
        if (width > height * 1.5 || height > width * 1.5) {
          for (let i = 0; i < position.count; i++) {
            const t = (Math.hypot(position.getX(i), position.getY(i)) - size * 1.3) / (size * 0.7);
            width > height ? uv.setXY(i, t, 0.5) : uv.setXY(i, 0.5, t);
          }
          uv.needsUpdate = true;
        }
        Object.assign(mesh.material, { map, opacity: 1, needsUpdate: true });
        mesh.material.color.set("#fff");
      };
      el.hasLoaded ? apply() : el.addEventListener("loaded", apply, { once: true });
    });
  }
  const appear = (el) => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      el.animate([{ opacity: 0, translate: "0 12px" }, { opacity: 1, translate: "0 0" }], { duration: 400, easing: "ease-out" });
  };

  const slideUp = (el) => {
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      el.animate([{ opacity: 0, translate: "0 80px" }, { opacity: 1, translate: "0 0" }], { duration: 600, easing: "cubic-bezier(.2,.8,.2,1)" });
  };

  function open(body) {
    current = body;
    layers = body.layers || [];
    focusRing?.remove();
    focusRing = null;
    showInside(false);
    system.object3D.visible = false;
    $("home").hidden = $("trivia").hidden = true;
    $("menu").hidden = $("side").hidden = false;
    system.querySelectorAll(".body").forEach((el) => el.classList.remove("clickable"));
    focus.object3D.visible = true;
    focus.removeAttribute("animation__pop");
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      focus.setAttribute("animation__pop", { property: "scale", from: "0.5 0.5 0.5", to: "1 1 1", dur: 700, easing: "easeOutCubic" });
    const shader = body.id === "sun" ? "flat" : "standard";
    focus.setAttribute("material", body.texture ? { shader, src: body.texture, color: "#fff" } : { shader, src: "", color: body.color });
    if (sunGlow) focus.object3D.remove(sunGlow);
    sunGlow = body.id === "sun" ? corona(R * 4) : null;
    if (sunGlow) focus.object3D.add(sunGlow);
    focusRing = body.id === "saturn" ? rings(1.6, focus) : null;
    zoom = 6;
    document.body.style.setProperty("--accent", body.color);
    $("name").textContent = body.name;
    const trivia = async () => {
      try { return (await (await fetch(`/api/trivia?body=${body.id}`)).json()).text; }
      catch { return "Couldn’t load trivia. Check that the server is running."; }
    };
    const { Surface, Atmosphere } = body.tabs;
    const pages = { Overview: `${body.summary} ${body.tabs["How it works"]}`, Layers: "", Surface, Atmosphere, About: "", Trivia: "" };
    fetch(`/api/views/${body.id}`, { method: "POST" }).catch(() => {}); // anonymous view counter
    // About: the longer NASA-based sections, plus links to the NASA page and the 3D Eyes view
    const aboutNodes = () => {
      const nodes = (body.about || []).flatMap((s) => {
        const h = document.createElement("h3"), p = document.createElement("p");
        h.textContent = s.heading; p.textContent = s.text;
        return [h, p];
      });
      const links = document.createElement("p");
      for (const [label, url] of [["NASA Science", body.links?.nasa], ["Eyes on the Solar System", body.links?.eyes]]) {
        if (!url) continue;
        const a = document.createElement("a");
        Object.assign(a, { href: url, target: "_blank", rel: "noopener", textContent: label + " ↗" });
        links.append(a, " ");
      }
      return [...nodes, links];
    };
    let shown;
    const show = async (title, button) => {
      shown = button;
      [...$("tabs").children].forEach((b) => b.setAttribute("aria-pressed", b === button));
      title === "About" ? $("summary").replaceChildren(...aboutNodes()) : ($("summary").textContent = pages[title]);
      $("summary").classList.toggle("quote", title === "Trivia");
      $("facts").hidden = title !== "Overview";
      $("layers").hidden = title !== "Layers";
      if ((title === "Layers") !== Boolean(cutaway)) showInside(title === "Layers");
      [$("summary"), $("facts"), $("layers")].forEach(appear);
      if (title === "Trivia") {
        const text = await trivia();
        if (shown === button) { $("summary").textContent = text; appear($("summary")); }
      }
    };
    $("tabs").replaceChildren();
    for (const title of Object.keys(pages)) {
      const tab = make("button", {}, $("tabs"));
      tab.textContent = title;
      tab.onclick = () => show(title, tab);
    }
    $("layers").replaceChildren();
    for (const layer of layers) {
      const item = make("button", { "data-layer": layer.name }, $("layers"));
      const title = make("b", {}, item);
      title.textContent = layer.name;
      item.style.setProperty("--dot", layer.color);
      item.append(layer.info);
      item.onclick = () => select(layer);
    }
    show("Overview", $("tabs").firstChild);
    $("facts").replaceChildren(...Object.entries(body.facts).flatMap(([key, value]) => {
      const dt = document.createElement("dt"), dd = document.createElement("dd");
      dt.textContent = key; dd.textContent = value;
      return [dt, dd];
    }));
    document.dispatchEvent(new CustomEvent("focuschange", { detail: { body } })); // the VR panel listens for this
    refreshClicks();
  }

  $("close").onclick = () => {
    showInside(false);
    focus.object3D.visible = false;
    system.object3D.visible = true;
    system.querySelectorAll(".body").forEach((el) => el.classList.add("clickable"));
    $("menu").hidden = $("side").hidden = true;
    $("home").hidden = $("trivia").hidden = false;
    zoom = 20;
    document.body.style.removeProperty("--accent");
    document.dispatchEvent(new CustomEvent("focuschange", { detail: null }));
    refreshClicks();
  };
  document.querySelectorAll(".arrow").forEach((b) => (b.onclick = () => b.parentElement.classList.toggle("closed")));

  $("triviaButton").onclick = async () => {
    try {
      $("triviaText").textContent = (await (await fetch("/api/trivia")).json()).text;
      slideUp($("triviaText"));
      
    } catch {
      $("triviaText").textContent = "Couldn’t load trivia. Check that the server is running.";
      slideUp($("triviaText"));
    }
  };

  fetch("/api/bodies").then((r) => r.json()).then((bodies) => {
    for (const body of bodies) {
      const pivot = make("a-entity", {}, system);
      if (body.orbit) {
        make("a-torus", { radius: body.orbit, "radius-tubular": 0.008, rotation: "90 0 0",
          "segments-tubular": 96, material: "shader: flat; color: #6f9bd8" }, system);
        pivot.setAttribute("animation", { property: "rotation", from: `0 ${body.orbit * 70} 0`,
          to: `0 ${body.orbit * 70 + 360} 0`, dur: body.period * 1000, loop: true, easing: "linear" });
      }
      const el = make("a-sphere", { class: "body clickable", "data-name": body.name, radius: body.size,
        position: `${body.orbit} 0 0`, color: body.color }, pivot);
      if (body.id === "sun") el.setAttribute("material", "shader", "flat");
      if (body.id === "saturn") rings(body.size, el);
      paint(el, body);
      const grow = (s) => {
        el.setAttribute("animation__hover", { property: "scale", to: `${s} ${s} ${s}`, dur: 100, easing: "easeOutQuad" });
        document.body.style.cursor = s > 1 ? "pointer" : "";
      };
      el.addEventListener("mouseenter", () => el.classList.contains("clickable") && grow(1.3));
      el.addEventListener("mouseleave", () => grow(1));
      if (body.id === "sun") el.object3D.add(glow("255,160,50", body.size * 6, 0.9));
      el.addEventListener("click", () => { if (dragged <= 5) open(body); });
      const button = make("button", {}, $("nav"));
      button.textContent = body.id === "sun" ? "The Sun" : body.name;
      button.onclick = () => open(body);
      button.style.setProperty("--dot", body.color);
    }
    refreshClicks();
  }).catch(() => ($("nav").textContent = "Couldn’t load the planets. Restart the server, then refresh."));

  addEventListener("wheel", (e) => {
    if (e.target.tagName === "CANVAS") zoom = Math.max(3.5, Math.min(35, zoom + e.deltaY * 0.01));
  });
});
