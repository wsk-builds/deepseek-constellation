const FIT = { top: 112, side: 100, bottom: 148 };
const viewport = { width: window.innerWidth, height: window.innerHeight };
const layout = buildLayout();
const camera = createCamera(viewport);
const sky = createSky(document.getElementById("sky"), camera, viewport);
const svg = document.getElementById("constellation");

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const skipIntro =
  reduceMotion ||
  location.hash.startsWith("#star/") ||
  new URLSearchParams(location.search).has("skip");

const constellation = createConstellation({
  svg,
  camera,
  layout,
  viewport,
  onHover(star) {
    if (ui.openStar) return;
    ui.placeHover(star);
  },
});

const ui = createUI({ camera, layout, constellation, viewport });

let dragging = false;
let moved = false;
let lastX = 0;
let lastY = 0;
let pointers = new Map();
let pinchStart = 0;
let pinchScale = 1;
let pinchWorld = { x: 0, y: 0 };

function resize() {
  viewport.width = window.innerWidth;
  viewport.height = window.innerHeight;
  svg.setAttribute("viewBox", `0 0 ${viewport.width} ${viewport.height}`);
  svg.setAttribute("width", String(viewport.width));
  svg.setAttribute("height", String(viewport.height));
  sky.resize();
  constellation.applyCamera();
}

camera.onChange(() => {
  constellation.applyCamera();
  sky.draw(performance.now());
  if (!ui.openStar && constellation.hoverId) {
    ui.placeHover(layout.byId[constellation.hoverId]);
  }
});

window.addEventListener("resize", resize);

svg.addEventListener("pointerdown", (ev) => {
  if (ev.button !== 0 && ev.pointerType === "mouse") return;
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  svg.setPointerCapture(ev.pointerId);
  if (pointers.size === 1) {
    dragging = true;
    moved = false;
    lastX = ev.clientX;
    lastY = ev.clientY;
  } else if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchStart = Math.hypot(a.x - b.x, a.y - b.y);
    pinchScale = camera.state.scale;
    pinchWorld = camera.screenToWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
  }
});

svg.addEventListener("pointermove", (ev) => {
  if (!pointers.has(ev.pointerId)) return;
  pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const next = pinchScale * (dist / (pinchStart || dist));
    camera.setTarget(
      pinchWorld.x - (midX - viewport.width / 2) / next,
      pinchWorld.y - (midY - viewport.height / 2) / next,
      next,
      true
    );
    return;
  }
  if (!dragging) return;
  const dx = ev.clientX - lastX;
  const dy = ev.clientY - lastY;
  if (Math.hypot(dx, dy) > 3) moved = true;
  lastX = ev.clientX;
  lastY = ev.clientY;
  if (moved) {
    camera.panBy(dx, dy);
    ui.placeHover(null);
    ui.hideHint();
  }
});

function endPointer(ev) {
  pointers.delete(ev.pointerId);
  if (pointers.size === 0) dragging = false;
}

svg.addEventListener("pointerup", (ev) => {
  const wasMoved = moved;
  endPointer(ev);
  if (wasMoved) return;
  const star = constellation.pick(ev.clientX, ev.clientY);
  if (star) {
    ui.hideHint();
    ui.openDetail(star);
  } else if (ui.openStar) {
    ui.closeDetail();
  } else {
    constellation.setHover(null);
    ui.placeHover(null);
  }
});
svg.addEventListener("pointercancel", endPointer);

svg.addEventListener(
  "wheel",
  (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY > 0 ? 0.9 : 1.11;
    camera.zoomAt(ev.clientX, ev.clientY, factor);
    ui.hideHint();
  },
  { passive: false }
);

svg.addEventListener("dblclick", (ev) => {
  ev.preventDefault();
  const star = constellation.pick(ev.clientX, ev.clientY);
  if (star) ui.openDetail(star);
  else camera.zoomAt(ev.clientX, ev.clientY, 1.35);
});

window.addEventListener("keydown", (ev) => {
  const meta = ev.metaKey || ev.ctrlKey;
  if (meta && ev.key.toLowerCase() === "k") {
    ev.preventDefault();
    ui.openSearch();
    return;
  }
  if (ev.key === "Escape") {
    if (ui.searchOpen) ui.closeSearch();
    else if (ui.openStar) ui.closeDetail();
    else {
      constellation.setIsolated(null);
      camera.fit(layout.bounds, FIT);
    }
    return;
  }
  if (ui.searchOpen || ev.target instanceof HTMLInputElement) return;
  if (ev.key === "/" && !meta) {
    ev.preventDefault();
    ui.openSearch();
    return;
  }
  const map = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
  if (map[ev.key]) {
    ev.preventDefault();
    const from = ui.openStar?.id || constellation.hoverId || "origin";
    const next = constellation.nearest(from, map[ev.key]);
    if (next) {
      constellation.setHover(next.id);
      ui.placeHover(next);
      camera.focus(next.x, next.y, Math.max(camera.state.tscale, 1));
      nextEl(next.id)?.focus({ preventScroll: true });
    }
  }
});

function nextEl(id) {
  return svg.querySelector(`[data-id="${id}"]`);
}

let skyRaf = 0;
function loop(t) {
  sky.draw(t);
  skyRaf = requestAnimationFrame(loop);
}

function hideIntro() {
  if (typeof window.dismissIntro === "function") window.dismissIntro();
  const curtain = document.getElementById("intro");
  if (curtain) {
    curtain.classList.add("is-done");
    curtain.hidden = true;
  }
}

function playIntro() {
  const curtain = document.getElementById("intro");
  const sorted = [...layout.nodes].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  constellation.setIntro(0, new Set(["origin"]));
  camera.setTarget(0, 0, 1.7, true);

  window.setTimeout(() => {
    curtain?.classList.add("is-leave");
    camera.fit(layout.bounds, FIT);
  }, 1100);

  window.setTimeout(() => {
    hideIntro();
  }, 2000);

  sorted.forEach((star, i) => {
    window.setTimeout(() => {
      const ids = new Set(sorted.slice(0, i + 1).map((s) => s.id));
      constellation.setIntro(1, ids);
    }, 900 + i * 48);
  });
}

document.getElementById("skip-intro")?.addEventListener("click", () => {
  constellation.revealAll();
  hideIntro();
  camera.fit(layout.bounds, FIT);
});

resize();
requestAnimationFrame(loop);

if (skipIntro) {
  hideIntro();
  constellation.revealAll();
  camera.fit(layout.bounds, FIT);
  ui.syncHash();
} else {
  playIntro();
}

document.getElementById("year-now").textContent = "2023 — 2026";
window.setTimeout(() => ui.hideHint(), 5200);

const kbd = document.querySelector("#btn-search kbd");
if (kbd && !/Mac|iPhone|iPad/.test(navigator.platform)) kbd.textContent = "Ctrl K";
