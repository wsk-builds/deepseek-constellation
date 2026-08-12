function createSky(canvas, camera, viewport) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const stars = [];
  let dpr = 1;
  let twinkle = 0;

  function seedStars() {
    stars.length = 0;
    const count = Math.round(Math.min(520, (viewport.width * viewport.height) / 2800));
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        r: Math.random() * 1.15 + 0.15,
        a: Math.random() * 0.42 + 0.06,
        p: Math.random() * 0.35 + 0.08,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 1.1,
      });
    }
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;
    seedStars();
    draw(0);
  }

  function draw(t) {
    twinkle = t;
    const w = viewport.width;
    const h = viewport.height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#050506";
    ctx.fillRect(0, 0, w, h);

    const gx = w * 0.5 - camera.state.x * 0.018;
    const gy = h * 0.5 - camera.state.y * 0.018;
    const nebula = ctx.createRadialGradient(gx, gy, 20, gx, gy, Math.max(w, h) * 0.62);
    nebula.addColorStop(0, "rgba(36, 42, 68, 0.28)");
    nebula.addColorStop(0.38, "rgba(18, 20, 32, 0.14)");
    nebula.addColorStop(1, "rgba(5, 5, 6, 0)");
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, w, h);

    const blobs = [
      { x: 0.28, y: 0.22, c: "168,197,255", s: 0.42 },
      { x: 0.74, y: 0.3, c: "212,184,255", s: 0.34 },
      { x: 0.68, y: 0.72, c: "154,212,240", s: 0.32 },
      { x: 0.32, y: 0.76, c: "240,168,200", s: 0.3 },
      { x: 0.18, y: 0.48, c: "142,224,200", s: 0.28 },
    ];
    for (const b of blobs) {
      const bx = b.x * w - camera.state.x * 0.012;
      const by = b.y * h - camera.state.y * 0.012;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, Math.max(w, h) * b.s);
      g.addColorStop(0, `rgba(${b.c}, 0.055)`);
      g.addColorStop(1, `rgba(${b.c}, 0)`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }

    const ox = ((camera.state.x * 0.04) % w) + w;
    const oy = ((camera.state.y * 0.04) % h) + h;
    for (const s of stars) {
      const px = ((s.x * w - ox * s.p) % w + w) % w;
      const py = ((s.y * h - oy * s.p) % h + h) % h;
      const flicker = 0.72 + 0.28 * Math.sin(t * 0.0012 * s.speed + s.phase);
      ctx.beginPath();
      ctx.fillStyle = `rgba(245,245,247,${s.a * flicker})`;
      ctx.arc(px, py, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }

  return { resize, draw, get time() { return twinkle; } };
}
