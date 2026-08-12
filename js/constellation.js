function createConstellation({ svg, camera, layout, viewport, onHover, onSelect, onIdle }) {
  const NS = "http://www.w3.org/2000/svg";
  const { nodes, edges } = layout;
  const neighborMap = Object.fromEntries(nodes.map((n) => [n.id, neighborsOf(n.id, edges)]));

  let hoverId = null;
  let selectedId = null;
  let isolated = null;
  let cutoff = Infinity;
  let intro = 1;
  let revealed = new Set(nodes.map((n) => n.id));

  const root = el("g", { class: "world" });
  const ringsG = el("g", { class: "rings" });
  const edgesG = el("g", { class: "edges" });
  const nodesG = el("g", { class: "nodes" });
  const labelsG = el("g", { class: "labels" });
  root.append(ringsG, edgesG, nodesG, labelsG);
  svg.append(root);

  for (const ring of layout.rings) {
    ringsG.append(
      el("circle", {
        class: "year-ring",
        cx: 0,
        cy: 0,
        r: ring.r,
        fill: "none",
      })
    );
    const label = el("text", {
      class: "year-label",
      x: (-ring.r).toFixed(2),
      y: 14,
      "text-anchor": "middle",
    });
    label.textContent = ring.year;
    ringsG.append(label);
  }

  const edgeEls = edges.map((edge) => {
    const path = el("path", {
      class: `edge${edge.sameBranch ? " branch" : " cross"}`,
      d: curvePath(edge.source.x, edge.source.y, edge.target.x, edge.target.y, edge.sameBranch ? 0.07 : 0.16),
      fill: "none",
      "data-a": edge.a,
      "data-b": edge.b,
    });
    path.style.setProperty("--edge", edge.color);
    edgesG.append(path);
    return { edge, path };
  });

  const nodeEls = nodes.map((star) => {
    const g = el("g", {
      class: `star-node weight-${star.weight}${star.branch === "origin" ? " origin" : ""}`,
      transform: `translate(${star.x} ${star.y})`,
      "data-id": star.id,
      tabindex: "0",
      role: "button",
      "aria-label": `${star.name}，${star.dateLabel}`,
    });

    const hit = el("circle", { class: "hit", r: Math.max(18, nodeRadius(star) + 14), fill: "transparent" });
    const glow = el("circle", { class: "glow", r: nodeRadius(star) * 2.6 });
    const core = el("circle", { class: "core", r: nodeRadius(star) });
    const spark = el("circle", { class: "spark", r: Math.max(1.2, nodeRadius(star) * 0.3) });

    if (star.branch === "origin") {
      g.append(
        el("circle", { class: "origin-ring r1", r: 28 }),
        el("circle", { class: "origin-ring r2", r: 46 }),
        el("circle", { class: "origin-ring r3", r: 68 })
      );
    }

    g.append(hit, glow, core, spark);
    g.style.setProperty("--star", star.color || BRANCHES[star.branch].color);
    nodesG.append(g);

    const side = star.labelSide || 1;
    const isOrigin = star.branch === "origin";
    const lx = isOrigin ? 0 : star.x + Math.cos(star.angle + Math.PI / 2) * 22 * side;
    const ly = isOrigin ? 32 : star.y + Math.sin(star.angle + Math.PI / 2) * 16 * side;
    const label = el("text", {
      class: `star-label${star.weight >= 4 ? " major" : ""}`,
      x: lx.toFixed(2),
      y: ly.toFixed(2),
      "text-anchor": isOrigin ? "middle" : Math.cos(star.angle + Math.PI / 2) * side >= 0 ? "start" : "end",
    });
    label.textContent = star.short || star.name;
    labelsG.append(label);

    g.addEventListener("pointerenter", () => setHover(star.id));
    g.addEventListener("pointerleave", (ev) => {
      if (ev.pointerType === "touch") return;
      if (hoverId === star.id) setHover(null);
    });
    g.addEventListener("focus", () => setHover(star.id));
    g.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        onSelect(star);
      }
    });

    return { star, g, label, hit, glow, core, spark };
  });

  function setHover(id) {
    hoverId = id;
    paint();
    onHover(id ? layout.byId[id] : null);
  }

  function setSelected(id) {
    selectedId = id;
    paint();
  }

  function setIsolated(branchId) {
    isolated = branchId;
    paint();
  }

  function setCutoff(ts) {
    cutoff = ts;
    paint();
  }

  function setIntro(progress, ids) {
    intro = progress;
    if (ids) revealed = ids;
    paint();
  }

  function revealAll() {
    intro = 1;
    revealed = new Set(nodes.map((n) => n.id));
    paint();
  }

  function connected(id) {
    if (!id) return new Set();
    return neighborMap[id] || new Set();
  }

  function visible(star) {
    if (!revealed.has(star.id)) return false;
    if (Date.parse(`${star.date}T00:00:00Z`) > cutoff) return false;
    return true;
  }

  function offBranch(star) {
    return Boolean(isolated && star.branch !== "origin" && star.branch !== isolated);
  }

  function paint() {
    const hot = hoverId || selectedId;
    const near = connected(hot);
    const dimmed = Boolean(hot || isolated || cutoff < Infinity);

    for (const { star, g, label } of nodeEls) {
      const on = visible(star);
      const isHot = star.id === hot;
      const isNear = near.has(star.id) || star.id === hot || star.branch === "origin";
      const faded = offBranch(star) || (dimmed && !isNear && !isHot);
      g.classList.toggle("is-hot", isHot);
      g.classList.toggle("is-near", Boolean(hot) && isNear);
      g.classList.toggle("is-dim", faded && on);
      g.classList.toggle("is-off-branch", offBranch(star));
      g.classList.toggle("is-hidden", !on);
      g.setAttribute("aria-hidden", on ? "false" : "true");
      const showLabel =
        on &&
        (star.weight >= 3 || star.branch === "origin" || isHot || camera.state.scale > 0.95);
      label.classList.toggle("is-on", showLabel && !offBranch(star));
      label.classList.toggle("is-hot", isHot);
      label.classList.toggle("is-hidden", !on || offBranch(star));
    }

    for (const { edge, path } of edgeEls) {
      const aOn = visible(edge.source);
      const bOn = visible(edge.target);
      const lit = hot && (edge.a === hot || edge.b === hot);
      const faded = offBranch(edge.source) || offBranch(edge.target);
      path.classList.toggle("is-hidden", !(aOn && bOn));
      path.classList.toggle("is-lit", Boolean(lit));
      path.classList.toggle("is-dim", (Boolean(hot) && !lit) || faded);
    }

    svg.style.setProperty("--intro", String(intro));
  }

  function applyCamera() {
    const { x, y, scale } = camera.state;
    const tx = viewport.width / 2 - x * scale;
    const ty = viewport.height / 2 - y * scale;
    root.setAttribute("transform", `translate(${tx} ${ty}) scale(${scale})`);
    svg.style.setProperty("--inv", String(1 / scale));
    for (const item of nodeEls) {
      const r = scaledRadius(item.star, scale);
      item.core.setAttribute("r", r.toFixed(2));
      item.glow.setAttribute("r", (r * 2.55).toFixed(2));
      item.spark.setAttribute("r", Math.max(1.15, r * 0.3).toFixed(2));
      item.hit.setAttribute("r", Math.max(18, r + 14).toFixed(2));
      const side = item.star.labelSide || 1;
      const ly =
        item.star.y +
        Math.sin(item.star.angle + Math.PI / 2) * 10 * side +
        (item.star.branch === "origin" ? r + 16 : 0);
      item.label.setAttribute("y", ly.toFixed(2));
    }
    paint();
  }

  function pick(sx, sy) {
    const w = camera.screenToWorld(sx, sy);
    let best = null;
    let bestD = Infinity;
    for (const star of nodes) {
      if (!visible(star)) continue;
      const d = Math.hypot(star.x - w.x, star.y - w.y);
      const hit = (scaledRadius(star, camera.state.scale) + 16) / Math.max(0.55, camera.state.scale);
      if (d < hit && d < bestD) {
        best = star;
        bestD = d;
      }
    }
    return best;
  }

  function nearest(fromId, dir) {
    const from = layout.byId[fromId] || layout.byId.origin;
    let best = null;
    let bestScore = Infinity;
    for (const star of nodes) {
      if (star.id === from.id || !visible(star)) continue;
      const dx = star.x - from.x;
      const dy = star.y - from.y;
      const aligned =
        dir === "right" ? dx > 8 :
        dir === "left" ? dx < -8 :
        dir === "down" ? dy > 8 :
        dy < -8;
      if (!aligned) continue;
      const dist = Math.hypot(dx, dy);
      const axis = dir === "left" || dir === "right" ? Math.abs(dy) : Math.abs(dx);
      const score = dist + axis * 1.35;
      if (score < bestScore) {
        best = star;
        bestScore = score;
      }
    }
    return best;
  }

  paint();
  applyCamera();

  return {
    applyCamera,
    setHover,
    setSelected,
    setIsolated,
    setCutoff,
    setIntro,
    revealAll,
    pick,
    nearest,
    get hoverId() { return hoverId; },
    get isolated() { return isolated; },
    clearHoverIf(id) {
      if (hoverId === id) setHover(null);
    },
    blur() {
      onIdle?.();
    },
  };
}

function el(name, attrs) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
  return node;
}
