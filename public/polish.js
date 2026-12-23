// Star field: random points on a large shell around the scene
// A soft round glow, used for stars, nebulae and the Sun
function glowMap(rgb) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d"), fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fill.addColorStop(0, `rgba(${rgb},1)`);
  fill.addColorStop(0.35, `rgba(${rgb},0.35)`);
  fill.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}
function glow(rgb, size, opacity) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowMap(rgb), opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
  sprite.scale.setScalar(size);
  sprite.raycast = () => {}; // never blocks a click
  return sprite;
}

// Sun corona: white-hot at the rim of the sphere (half way out), fading to orange
function corona(size) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d"), fill = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [at, colour] of [[0, "255,245,200,1"], [0.49, "255,240,180,1"], [0.54, "255,180,60,0.8"],
    [0.7, "255,110,20,0.3"], [1, "255,80,0,0"]]) fill.addColorStop(at, `rgba(${colour})`);
  g.fillStyle = fill;
  g.fillRect(0, 0, 512, 512);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: new THREE.CanvasTexture(c), depthWrite: false, blending: THREE.AdditiveBlending }));
  sprite.scale.setScalar(size);
  sprite.raycast = () => {};
  return sprite;
}

// 3D background: star layers at different depths that move at different speeds
let mouseX = 0, mouseY = 0;
addEventListener("pointermove", (e) => {
  mouseX = e.clientX / innerWidth - 0.5;
  mouseY = e.clientY / innerHeight - 0.5;
});

AFRAME.registerComponent("stars", {
  init() {
    const dot = glowMap("255,255,255");
    this.layers = [[1600, 0.6, 90, 0xaebcff, 0.25], [700, 0.55, 65, 0xffffff, 0.5], [180, 0.8, 45, 0xffe2bd, 0.85]]
      .map(([count, size, distance, color, depth]) => {
        const points = [];
        for (let i = 0; i < count; i++) points.push(new THREE.Vector3().randomDirection().multiplyScalar(distance + Math.random() * 20));
        const layer = new THREE.Points(new THREE.BufferGeometry().setFromPoints(points),
          new THREE.PointsMaterial({ color, size, map: dot, transparent: true, depthWrite: false }));
        layer.userData.depth = depth;
        this.el.object3D.add(layer);
        return layer;
      });
    for (const [rgb, x, y, z, size] of [["110,70,220", -45, 18, -70, 90], ["30,120,200", 50, -20, -80, 100], ["200,60,140", 15, 35, -90, 70]]) {
      const cloud = glow(rgb, size, 0.3);
      cloud.position.set(x, y, z);
      this.layers[0].add(cloud);
    }
    this.still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  },
  tick(time) {
    const turn = document.getElementById("holder").object3D.rotation;
    for (const layer of this.layers) {
      const d = layer.userData.depth;
      layer.rotation.y = turn.y * d * 0.5 + (this.still ? 0 : mouseX * d * 0.12 + time * 0.000008 * d);
      layer.rotation.x = turn.x * d * 0.5 + (this.still ? 0 : mouseY * d * 0.12);
    }
  },
});

addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);
  let view = null, items = [];
  $("start").onclick = () => ($("welcome").hidden = true);

  document.addEventListener("anatomy", ({ detail }) => {
    view = detail;
    $("labels").replaceChildren();
    $("lines").replaceChildren();
    items = (view?.layers || []).map((layer, i, all) => {
      const label = document.createElement("button");
      label.textContent = layer.name;
      label.dataset.layer = layer.name;
      label.style.borderColor = layer.color;
      label.style.setProperty("--dot", layer.color);
      label.onclick = () => view.select(layer);
      $("labels").append(label);
      const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      const dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      dot.setAttribute("r", 3.5);
      line.setAttribute("marker-end", "url(#tip)");
      $("lines").append(line, dot);
      // A point in the middle of this layer, on the left cut face
      const r = 1.8 * (layer.from ? (layer.from + layer.to) / 2 : layer.to / 2);
      const lat = (1 - i / (all.length - 1)) * 1.05;
      const point = new THREE.Vector3(0.866 * Math.cos(lat), Math.sin(lat), 0.5 * Math.cos(lat)).multiplyScalar(r);
      return { label, line, dot, point };
    });
  });

  function frame() {
    requestAnimationFrame(frame);
    const scene = document.querySelector("a-scene"), camera = scene.camera;
    if (!camera || window.vrActive) return; // in VR the headset moves the camera
    // Keep the model in the middle of the space between the side panels
    const pos = $("cam").object3D.position, open = !$("side").hidden, phone = innerWidth <= 900;
    const panels = open ? [$("menu"), $("panel")] : [$("home")];
    const closed = phone ? 0 : panels.filter((p) => p.classList.contains("closed")).length;
    let left = 0, right = innerWidth;
    if (!phone) {
      left = $(open ? "menu" : "trivia").getBoundingClientRect().right;
      right = (open ? $("panel") : $("home")).getBoundingClientRect().left;
    }
    // Each minimized panel brings the camera closer
    let fit = 1;
    if (!open && !phone) {
      const widest = Math.max(1, ...[...document.querySelectorAll("a-torus")].map((t) => +t.getAttribute("radius") || 0));
      const needed = ((widest + 0.8) * innerHeight) / ((right - left) * Math.tan((40 * Math.PI) / 180));
      fit = Math.max(1, needed / 20);
    }
    const wanted = $("welcome").hidden ? zoom * fit * (1 - 0.16 * closed) : 45;
    pos.z += (wanted - pos.z) * 0.08;
    const unit = (2 * pos.z * Math.tan((40 * Math.PI) / 180)) / innerHeight; // world units per pixel
    pos.x += ((innerWidth / 2 - (left + right) / 2) * unit - pos.x) * 0.12;
    pos.y += ((open && phone ? -1.8 : 0) - pos.y) * 0.12;
    if (!view) return;
    camera.updateMatrixWorld();
    const screen = (v) => {
      v.project(camera);
      return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
    };
    const centre = screen(view.model.object3D.localToWorld(new THREE.Vector3()));
    const edge = screen(view.model.object3D.localToWorld(new THREE.Vector3(1.8, 0, 0)));
    const radius = Math.hypot(edge.x - centre.x, edge.y - centre.y);
    const spots = items.map((item) => ({ ...item, at: screen(view.model.object3D.localToWorld(item.point.clone())) }))
      .sort((a, b) => a.at.y - b.at.y);
    const x = Math.min(centre.x + radius + 40, right - 150);
    spots.forEach(({ label, line, dot, at }, i) => {
      const y = centre.y + (i - (spots.length - 1) / 2) * 46;
      label.style.transform = `translate(${x}px, ${y - label.offsetHeight / 2}px)`;
      line.setAttribute("points", `${x - 14},${y} ${at.x},${at.y}`);
      dot.setAttribute("cx", x - 14);
      dot.setAttribute("cy", y);
    });
  }
  frame();
});

// Split the title into letters so each one can glow on its own
addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll("h1, #welcome h2").forEach((title) => {
    const text = title.textContent;
    title.setAttribute("aria-label", text);
    title.replaceChildren(...[...text].map((letter) => {
      const span = document.createElement("span");
      span.textContent = letter;
      span.setAttribute("aria-hidden", "true");
      return span;
    }));
  });
});
