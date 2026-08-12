function createCamera(viewport) {
  const state = {
    x: 0,
    y: 0,
    scale: 1,
    tx: 0,
    ty: 0,
    tscale: 1,
    minScale: 0.28,
    maxScale: 2.6,
    animating: false,
    reduceMotion: matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  let raf = 0;
  const listeners = new Set();

  function notify() {
    for (const fn of listeners) fn(state);
  }

  function tick() {
    raf = 0;
    const k = state.reduceMotion ? 1 : 0.16;
    state.x += (state.tx - state.x) * k;
    state.y += (state.ty - state.y) * k;
    state.scale += (state.tscale - state.scale) * k;
    const done =
      Math.abs(state.tx - state.x) < 0.08 &&
      Math.abs(state.ty - state.y) < 0.08 &&
      Math.abs(state.tscale - state.scale) < 0.0008;
    if (done) {
      state.x = state.tx;
      state.y = state.ty;
      state.scale = state.tscale;
      state.animating = false;
    } else {
      state.animating = true;
      raf = requestAnimationFrame(tick);
    }
    notify();
  }

  function kick() {
    if (!raf) raf = requestAnimationFrame(tick);
  }

  function setTarget(x, y, scale, immediate = false) {
    state.tx = x;
    state.ty = y;
    state.tscale = clamp(scale, state.minScale, state.maxScale);
    if (immediate || state.reduceMotion) {
      state.x = state.tx;
      state.y = state.ty;
      state.scale = state.tscale;
      state.animating = false;
      notify();
      return;
    }
    kick();
  }

  function worldToScreen(wx, wy) {
    return {
      x: (wx - state.x) * state.scale + viewport.width / 2,
      y: (wy - state.y) * state.scale + viewport.height / 2,
    };
  }

  function screenToWorld(sx, sy) {
    return {
      x: (sx - viewport.width / 2) / state.scale + state.x,
      y: (sy - viewport.height / 2) / state.scale + state.y,
    };
  }

  function zoomAt(sx, sy, factor) {
    zoomToAt(sx, sy, state.tscale * factor);
  }

  function zoomToAt(sx, sy, scale, immediate = false) {
    const before = screenToWorld(sx, sy);
    const next = clamp(scale, state.minScale, state.maxScale);
    state.tscale = next;
    state.tx = before.x - (sx - viewport.width / 2) / next;
    state.ty = before.y - (sy - viewport.height / 2) / next;
    if (immediate || state.reduceMotion) {
      state.x = state.tx;
      state.y = state.ty;
      state.scale = state.tscale;
      notify();
      return;
    }
    kick();
  }

  function panBy(dx, dy) {
    state.tx -= dx / state.scale;
    state.ty -= dy / state.scale;
    state.x = state.tx;
    state.y = state.ty;
    notify();
  }

  function fit(bounds, padding = 72) {
    const top = typeof padding === "object" ? padding.top : padding;
    const side = typeof padding === "object" ? padding.side : padding;
    const bottom = typeof padding === "object" ? padding.bottom : padding;
    const vw = Math.max(280, viewport.width - side * 2);
    const vh = Math.max(240, viewport.height - top - bottom);
    const scale = Math.min(vw / bounds.width, vh / bounds.height) * 0.96;
    setTarget(
      (bounds.minX + bounds.maxX) / 2,
      (bounds.minY + bounds.maxY) / 2 + 18,
      scale
    );
  }

  function focus(wx, wy, scale) {
    setTarget(wx, wy, scale ?? Math.max(state.tscale, 1.18));
  }

  return {
    state,
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setTarget,
    worldToScreen,
    screenToWorld,
    zoomAt,
    zoomToAt,
    panBy,
    fit,
    focus,
    setReduceMotion(v) {
      state.reduceMotion = v;
    },
  };
}

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v));
}
