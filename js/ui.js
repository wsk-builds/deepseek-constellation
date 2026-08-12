const KIND_LABEL = {
  official: "官方",
  paper: "论文",
  weights: "权重",
};

function createUI({ camera, layout, constellation, viewport }) {
  const hoverCard = document.getElementById("hover-card");
  const sheet = document.getElementById("detail-sheet");
  const backdrop = document.getElementById("sheet-backdrop");
  const search = document.getElementById("search-overlay");
  const searchInput = document.getElementById("search-input");
  const searchList = document.getElementById("search-results");
  const legend = document.getElementById("legend");
  const timeline = document.getElementById("timeline");
  const timeFill = document.getElementById("time-fill");
  const timeThumb = document.getElementById("time-thumb");
  const timeLabel = document.getElementById("time-label");
  const hint = document.getElementById("chrome-hint");

  let openStar = null;
  let searchIndex = 0;
  let searchHits = STARS;
  let timeFilter = null;

  function placeHover(star) {
    if (!star) {
      hoverCard.hidden = true;
      hoverCard.classList.remove("is-on");
      return;
    }
    const p = camera.worldToScreen(star.x, star.y);
    hoverCard.hidden = false;
    hoverCard.innerHTML = `
      <p class="card-kicker" style="color:${star.color || BRANCHES[star.branch].color}">
        ${BRANCHES[star.branch].label}
      </p>
      <h2>${escapeHtml(star.name)}</h2>
      <p class="card-date">${escapeHtml(star.dateLabel)}</p>
      <p class="card-teaser">${escapeHtml(star.teaser)}</p>
      <p class="card-cta">轻点查看详情</p>
    `;
    const rect = hoverCard.getBoundingClientRect();
    const pad = 18;
    let x = p.x + 22;
    let y = p.y - rect.height / 2;
    if (x + rect.width > viewport.width - pad) x = p.x - rect.width - 22;
    if (y < pad) y = pad;
    if (y + rect.height > viewport.height - pad) y = viewport.height - rect.height - pad;
    hoverCard.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    requestAnimationFrame(() => hoverCard.classList.add("is-on"));
  }

  function renderDetail(star) {
    const specs = star.specs
      .map((s) => `<div class="spec"><span>${escapeHtml(s.label)}</span><strong>${escapeHtml(s.value)}</strong></div>`)
      .join("");
    const highlights = star.highlights
      .map((h) => `<li>${escapeHtml(h)}</li>`)
      .join("");
    const paras = star.body.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
    const tags = star.tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join("");
    const links = star.links
      .map((l) => {
        const host = safeHost(l.href);
        return `
          <a class="source-link" href="${escapeAttr(l.href)}" target="_blank" rel="noopener noreferrer">
            <span class="source-kind">${KIND_LABEL[l.kind] || "来源"}</span>
            <span class="source-label">${escapeHtml(l.label)}</span>
            <span class="source-host">${escapeHtml(host)}</span>
          </a>`;
      })
      .join("");

    sheet.innerHTML = `
      <div class="sheet-inner">
        <button class="icon-close" type="button" aria-label="关闭详情">×</button>
        <header class="sheet-hero">
          <div class="sheet-star" style="--star:${star.color || BRANCHES[star.branch].color}"></div>
          <p class="sheet-kicker">${BRANCHES[star.branch].label} · ${escapeHtml(star.subtitle)}</p>
          <h1>${escapeHtml(star.name)}</h1>
          <p class="sheet-sub">${escapeHtml(star.nameZh)}</p>
          <p class="sheet-date">${escapeHtml(star.dateLabel)}</p>
          <div class="sheet-tags">${tags}</div>
        </header>
        <div class="spec-grid">${specs}</div>
        <div class="sheet-prose">
          ${paras}
          <h3>要点</h3>
          <ul>${highlights}</ul>
        </div>
        <footer class="sheet-sources">
          <h3>官方与权威来源</h3>
          <p class="source-note">以下链接指向 DeepSeek 官方站点、API 文档、开源仓库或论文预印本。</p>
          <div class="source-list">${links}</div>
        </footer>
      </div>
    `;
    sheet.querySelector(".icon-close").addEventListener("click", closeDetail);
    sheet.scrollTop = 0;
  }

  function openDetail(star) {
    openStar = star;
    constellation.setSelected(star.id);
    constellation.setHover(null);
    placeHover(null);
    renderDetail(star);
    sheet.hidden = false;
    backdrop.hidden = false;
    requestAnimationFrame(() => {
      sheet.classList.add("is-on");
      backdrop.classList.add("is-on");
    });
    document.body.classList.add("sheet-open");
    history.replaceState(null, "", `#star/${star.id}`);
    camera.focus(star.x, star.y, Math.max(1.05, camera.state.tscale));
    sheet.querySelector(".icon-close")?.focus({ preventScroll: true });
  }

  function closeDetail() {
    if (!openStar) return;
    openStar = null;
    constellation.setSelected(null);
    sheet.classList.remove("is-on");
    backdrop.classList.remove("is-on");
    document.body.classList.remove("sheet-open");
    backdrop.hidden = true;
    window.setTimeout(() => {
      if (!openStar) {
        sheet.hidden = true;
        sheet.innerHTML = "";
      }
    }, 360);
    if (location.hash.startsWith("#star/")) history.replaceState(null, "", "#");
  }

  function renderLegend() {
    const items = Object.values(BRANCHES).filter((b) => b.id !== "origin");
    legend.innerHTML = items
      .map(
        (b) => `
        <button class="legend-item" type="button" data-branch="${b.id}">
          <i style="background:${b.color}"></i>
          <span>${b.label}</span>
        </button>`
      )
      .join("");
    legend.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-branch]");
      if (!btn) return;
      const id = btn.dataset.branch;
      const next = constellation.isolated === id ? null : id;
      constellation.setIsolated(next);
      legend.querySelectorAll(".legend-item").forEach((el) => {
        el.classList.toggle("is-on", next && el.dataset.branch === next);
        el.classList.toggle("is-off", Boolean(next) && el.dataset.branch !== next);
      });
      if (next) {
        const members = layout.nodes.filter((n) => n.branch === next);
        const cx = members.reduce((s, n) => s + n.x, 0) / members.length;
        const cy = members.reduce((s, n) => s + n.y, 0) / members.length;
        camera.focus(cx * 0.62, cy * 0.62, 0.92);
      }
    });
  }

  function renderTimeline() {
    const years = [
      { label: "2023", iso: "2023-07-01" },
      { label: "2024", iso: "2024-01-01" },
      { label: "2025", iso: "2025-01-01" },
      { label: "2026", iso: "2026-01-01" },
      { label: "此刻", iso: "2026-08-13" },
    ];
    const ticks = document.getElementById("time-ticks");
    ticks.innerHTML = years
      .map((y) => {
        const u = dateUnit(y.iso);
        return `<button type="button" class="tick" data-iso="${y.iso}" style="left:${(u * 100).toFixed(2)}%">${y.label}</button>`;
      })
      .join("");
    ticks.addEventListener("click", (ev) => {
      const btn = ev.target.closest("[data-iso]");
      if (!btn) return;
      applyTime(btn.dataset.iso === "2026-08-13" ? null : btn.dataset.iso);
    });

    const track = document.getElementById("time-track");
    const setFromEvent = (ev) => {
      const rect = track.getBoundingClientRect();
      const u = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
      const t0 = Date.parse("2023-07-01T00:00:00Z");
      const t1 = Date.parse("2026-08-13T00:00:00Z");
      const iso = new Date(t0 + u * (t1 - t0)).toISOString().slice(0, 10);
      applyTime(iso === "2026-08-13" ? null : iso);
    };
    track.addEventListener("pointerdown", (ev) => {
      if (ev.target.closest(".tick")) return;
      track.setPointerCapture(ev.pointerId);
      setFromEvent(ev);
    });
    track.addEventListener("pointermove", (ev) => {
      if (!track.hasPointerCapture(ev.pointerId)) return;
      setFromEvent(ev);
    });
    applyTime(null);
  }

  function dateUnit(iso) {
    const t0 = Date.parse("2023-07-01T00:00:00Z");
    const t1 = Date.parse("2026-08-13T00:00:00Z");
    return (Date.parse(`${iso}T00:00:00Z`) - t0) / (t1 - t0);
  }

  function applyTime(iso) {
    timeFilter = iso;
    const u = iso ? dateUnit(iso) : 1;
    timeFill.style.width = `${u * 100}%`;
    timeThumb.style.left = `${u * 100}%`;
    if (!iso) {
      constellation.setCutoff(Infinity);
      timeLabel.textContent = "全部时间";
    } else {
      constellation.setCutoff(Date.parse(`${iso}T23:59:59Z`));
      timeLabel.textContent = `截至 ${iso.replace(/-/g, " / ")}`;
    }
  }

  function openSearch() {
    search.hidden = false;
    requestAnimationFrame(() => search.classList.add("is-on"));
    searchInput.value = "";
    filterSearch("");
    searchInput.focus();
  }

  function closeSearch() {
    search.classList.remove("is-on");
    window.setTimeout(() => {
      if (!search.classList.contains("is-on")) search.hidden = true;
    }, 220);
  }

  function filterSearch(q) {
    const query = q.trim().toLowerCase();
    searchHits = STARS.filter((s) => {
      if (!query) return true;
      const blob = [s.name, s.nameZh, s.subtitle, s.teaser, s.dateLabel, ...(s.tags || [])]
        .join(" ")
        .toLowerCase();
      return blob.includes(query);
    }).sort((a, b) => rankStar(b, query) - rankStar(a, query));
    searchIndex = 0;
    paintSearch();
  }

  function paintSearch() {
    if (!searchHits.length) {
      searchList.innerHTML = `<p class="empty">没有匹配的星。</p>`;
      return;
    }
    searchList.innerHTML = searchHits
      .map((s, i) => {
        const color = BRANCHES[s.branch].color;
        return `
          <button class="search-row${i === searchIndex ? " is-on" : ""}" type="button" data-id="${s.id}">
            <i style="background:${color}"></i>
            <span class="sr-name">${escapeHtml(s.name)}</span>
            <span class="sr-meta">${escapeHtml(BRANCHES[s.branch].label)} · ${escapeHtml(s.dateLabel)}</span>
          </button>`;
      })
      .join("");
  }

  searchInput.addEventListener("input", () => filterSearch(searchInput.value));
  searchList.addEventListener("click", (ev) => {
    const row = ev.target.closest("[data-id]");
    if (!row) return;
    const star = layout.byId[row.dataset.id];
    closeSearch();
    openDetail(star);
  });
  searchInput.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      searchIndex = Math.min(searchHits.length - 1, searchIndex + 1);
      paintSearch();
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      searchIndex = Math.max(0, searchIndex - 1);
      paintSearch();
    } else if (ev.key === "Enter" && searchHits[searchIndex]) {
      ev.preventDefault();
      closeSearch();
      openDetail(layout.byId[searchHits[searchIndex].id]);
    } else if (ev.key === "Escape") {
      closeSearch();
    }
  });

  backdrop.addEventListener("click", closeDetail);
  document.getElementById("btn-search").addEventListener("click", openSearch);
  document.getElementById("btn-origin").addEventListener("click", () => {
    closeDetail();
    constellation.setIsolated(null);
    legend.querySelectorAll(".legend-item").forEach((el) => el.classList.remove("is-on", "is-off"));
    applyTime(null);
    camera.fit(layout.bounds, { top: 112, side: 100, bottom: 148 });
  });
  document.getElementById("search-dismiss").addEventListener("click", closeSearch);

  renderLegend();
  renderTimeline();

  function syncHash() {
    const m = location.hash.match(/^#star\/([a-z0-9-]+)/i);
    if (m && layout.byId[m[1]]) openDetail(layout.byId[m[1]]);
    else closeDetail();
  }

  window.addEventListener("hashchange", syncHash);

  function hideHint() {
    hint?.classList.add("is-gone");
  }

  return {
    placeHover,
    openDetail,
    closeDetail,
    openSearch,
    closeSearch,
    syncHash,
    hideHint,
    get openStar() { return openStar; },
    get searchOpen() { return search.classList.contains("is-on"); },
  };
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(s) {
  return escapeHtml(s);
}

function rankStar(star, query) {
  if (!query) return star.weight;
  const name = star.name.toLowerCase();
  if (name === query) return 200 + star.weight;
  if (name.endsWith(`-${query}`) || name.includes(`-${query}`)) return 120 + star.weight * 4;
  if (name.startsWith(query)) return 80 + star.weight;
  if (name.includes(query)) return 50 + star.weight;
  return 10 + star.weight;
}

function safeHost(href) {
  try {
    return new URL(href).host.replace(/^www\./, "");
  } catch {
    return "";
  }
}
