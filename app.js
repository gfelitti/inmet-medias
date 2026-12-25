(() => {
  "use strict";

  const state = {
    data: null,
    simCityId: "poa",
    simMode: "annual", // "annual" | "day"
    auditFilter: "ALL", // "ALL" | "CAPRE" | "6DISME"
    expandedCaseId: null,
    extraTab: "sul", // "sul" | "conv"
    biasMode: "mm", // "mm" | "h24"
    outageKey: "inverno_2024", // "inverno_2024" | "fev_2025"
  };

  const COLORS = {
    ink: "#14161a",
    ink2: "#434955",
    muted: "#68707d",
    border: "#e4e2da",
    grid: "#eceae3",
    mc: "#1d4ed8",
    h24: "#0f766e",
    mm: "#c2410c",
    syn: "#64748b",
  };

  const fmt = (n, dec = 1) => {
    if (n === null || n === undefined || Number.isNaN(n)) return "—";
    return Number(n).toFixed(dec).replace(".", ",");
  };

  const fmtSigned = (n, dec = 2) => {
    if (n === null || n === undefined || Number.isNaN(n)) return "—";
    const sign = n > 0 ? "+" : "";
    return `${sign}${Number(n).toFixed(dec).replace(".", ",")}`;
  };

  const fmtDateBR = (iso) => {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  };

  const tzLabel = (off) => `UTC${off}`;

  // Tooltip helpers
  const tooltipEl = document.getElementById("tooltip");
  function showTooltip(evt, html) {
    tooltipEl.innerHTML = html;
    tooltipEl.classList.add("visible");
    tooltipEl.setAttribute("aria-hidden", "false");
    moveTooltip(evt);
  }
  function moveTooltip(evt) {
    const pad = 14;
    const rect = tooltipEl.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY - rect.height - 10;
    if (x + rect.width > window.innerWidth - 10) {
      x = evt.clientX - rect.width - pad;
    }
    if (y < 10) {
      y = evt.clientY + pad;
    }
    tooltipEl.style.left = `${Math.max(8, x)}px`;
    tooltipEl.style.top = `${Math.max(8, y)}px`;
  }
  function hideTooltip() {
    tooltipEl.classList.remove("visible");
    tooltipEl.setAttribute("aria-hidden", "true");
  }

  function svgEl(tag, attrs = {}, text = null) {
    const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    if (text !== null) el.textContent = text;
    return el;
  }

  // =========================================================================
  // 1. SIMULADOR DE CURVA HORÁRIA (12 CAPITAIS)
  // =========================================================================
  function renderCityChips() {
    const wrap = document.getElementById("sim-city-chips");
    wrap.innerHTML = "";
    state.data.capitals_2024.forEach((cap) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = `sim-city-${cap.id}`;
      btn.className = `chip${cap.id === state.simCityId ? " active" : ""}`;
      btn.innerHTML = `${cap.city} <span class="chip-tz">${cap.uf}${cap.utc_offset === -4 ? " · -4" : ""}</span>`;
      btn.addEventListener("click", () => {
        state.simCityId = cap.id;
        renderCityChips();
        renderSimulator();
      });
      wrap.appendChild(btn);
    });
  }

  function renderSimulator() {
    const cap = state.data.capitals_2024.find((c) => c.id === state.simCityId);
    if (!cap) return;

    const isAnnual = state.simMode === "annual";
    const src = isAnnual ? cap.annual_complete : cap.sample_day;
    const curve = src.curve_local; // 24 values indexed by local hour 0..23

    const container = document.getElementById("sim-chart");
    container.innerHTML = "";

    const W = 940;
    const H = 330;
    const m = { top: 28, right: 170, bottom: 44, left: 54 };
    const iw = W - m.left - m.right;
    const ih = H - m.top - m.bottom;

    const minVal = Math.min(...curve, src.t_min, src.mc, src.avg_24h) - 1.2;
    const maxVal = Math.max(...curve, src.t_max, src.mm) + 1.2;

    const xScale = (hr) => m.left + (hr / 23) * iw;
    const yScale = (v) => m.top + ((maxVal - v) / (maxVal - minVal)) * ih;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Curva horária de temperatura em ${cap.city}` });

    // Nighttime shading (00h–06h and 19h–23h local)
    svg.appendChild(svgEl("rect", { x: xScale(0), y: m.top, width: xScale(6) - xScale(0), height: ih, fill: "#f3f2ed", opacity: 0.75 }));
    svg.appendChild(svgEl("rect", { x: xScale(19), y: m.top, width: xScale(23) - xScale(19), height: ih, fill: "#f3f2ed", opacity: 0.75 }));

    svg.appendChild(svgEl("text", { x: xScale(3), y: m.top + 14, "text-anchor": "middle", fill: "#949aa6", "font-size": 10.5, "font-family": "JetBrains Mono, monospace" }, "MADRUGADA"));
    svg.appendChild(svgEl("text", { x: xScale(13), y: m.top + 14, "text-anchor": "middle", fill: "#949aa6", "font-size": 10.5, "font-family": "JetBrains Mono, monospace" }, "TARDE"));
    svg.appendChild(svgEl("text", { x: xScale(21), y: m.top + 14, "text-anchor": "middle", fill: "#949aa6", "font-size": 10.5, "font-family": "JetBrains Mono, monospace" }, "NOITE"));

    // Y gridlines
    const step = (maxVal - minVal) > 12 ? 3 : 2;
    const yStart = Math.ceil(minVal / step) * step;
    for (let yv = yStart; yv <= maxVal; yv += step) {
      const yy = yScale(yv);
      svg.appendChild(svgEl("line", { x1: m.left, y1: yy, x2: m.left + iw, y2: yy, stroke: COLORS.grid, "stroke-width": 1 }));
      svg.appendChild(svgEl("text", { x: m.left - 10, y: yy + 4, "text-anchor": "end", fill: COLORS.muted, "font-size": 11.5, "font-family": "JetBrains Mono, monospace" }, `${yv}°`));
    }

    // X axis labels (local hours)
    for (let h = 0; h <= 23; h += 3) {
      const xx = xScale(h);
      svg.appendChild(svgEl("line", { x1: xx, y1: m.top + ih, x2: xx, y2: m.top + ih + 5, stroke: COLORS.border }));
      svg.appendChild(svgEl("text", { x: xx, y: m.top + ih + 19, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11.5, "font-family": "JetBrains Mono, monospace" }, `${String(h).padStart(2, "0")}h`));
    }
    svg.appendChild(svgEl("text", { x: m.left + iw / 2, y: H - 4, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11.5 }, `Horário local de ${cap.city} (${tzLabel(cap.utc_offset)})`));

    // Area under diurnal curve
    const linePts = curve.map((v, h) => `${xScale(h).toFixed(1)},${yScale(v).toFixed(1)}`).join(" ");
    const areaD = `M ${xScale(0)},${m.top + ih} L ${curve.map((v, h) => `${xScale(h).toFixed(1)},${yScale(v).toFixed(1)}`).join(" L ")} L ${xScale(23)},${m.top + ih} Z`;
    svg.appendChild(svgEl("path", { d: areaD, fill: "#14161a", opacity: 0.045 }));

    // Horizontal lines for the 3 formulas (with anti-overlap label placement)
    const refLines = [
      { key: "mm", label: "(Tmáx+Tmín)/2", val: src.mm, color: COLORS.mm, dash: "6 4" },
      { key: "h24", label: "Média 24h", val: src.avg_24h, color: COLORS.h24, dash: "" },
      { key: "mc", label: "Compensada", val: src.mc, color: COLORS.mc, dash: "3 3" },
    ].sort((a, b) => b.val - a.val);

    // Resolve vertical collisions for right-side labels
    const labelYs = refLines.map((l) => yScale(l.val));
    const minGap = 19;
    for (let i = 1; i < labelYs.length; i++) {
      if (labelYs[i] - labelYs[i - 1] < minGap) {
        labelYs[i] = labelYs[i - 1] + minGap;
      }
    }

    refLines.forEach((line, idx) => {
      const yy = yScale(line.val);
      const attrs = { x1: m.left, y1: yy, x2: m.left + iw, y2: yy, stroke: line.color, "stroke-width": 2.2 };
      if (line.dash) attrs["stroke-dasharray"] = line.dash;
      svg.appendChild(svgEl("line", attrs));

      // Connector + right label
      const ly = labelYs[idx];
      svg.appendChild(svgEl("line", { x1: m.left + iw + 2, y1: yy, x2: m.left + iw + 10, y2: ly, stroke: line.color, "stroke-width": 1.2, opacity: 0.7 }));
      svg.appendChild(svgEl("text", {
        x: m.left + iw + 14,
        y: ly + 4,
        fill: line.color,
        "font-size": 12,
        "font-weight": 600,
        "font-family": "JetBrains Mono, monospace",
      }, `${fmt(line.val, 2)}° ${line.label}`));
    });

    // Diurnal curve stroke
    svg.appendChild(svgEl("polyline", { points: linePts, fill: "none", stroke: COLORS.ink, "stroke-width": 2.75, "stroke-linejoin": "round", "stroke-linecap": "round" }));

    // Highlight 12Z and 24Z synoptic reading points used by Média Compensada
    const h12 = cap.hour_12z_local;
    const h24 = cap.hour_24z_local;
    const specialHours = [
      { h: h12, tag: `12Z · ${h12}h loc`, val: curve[h12], placeBelow: true },
      { h: h24, tag: `24Z · ${h24}h loc (×2)`, val: curve[h24], placeBelow: true },
    ];
    specialHours.forEach((sp) => {
      const cx = xScale(sp.h);
      const cy = yScale(sp.val);
      // Place badge clearly below the dot (near bottom area if room, else above)
      const roomBelow = (m.top + ih - 14) - cy;
      const badgeY = roomBelow > 36 ? Math.min(m.top + ih - 14, cy + 28) : Math.max(m.top + 20, cy - 28);
      const badgeW = sp.tag.length * 6.9 + 14;
      const badgeH = 20;
      // Keep badge horizontally inside plot bounds
      const bx = Math.max(m.left + 4, Math.min(m.left + iw - badgeW - 4, cx - badgeW / 2));

      svg.appendChild(svgEl("line", {
        x1: cx,
        y1: cy,
        x2: cx,
        y2: badgeY > cy ? badgeY - badgeH / 2 : badgeY + badgeH / 2,
        stroke: COLORS.mc,
        "stroke-width": 1.3,
        "stroke-dasharray": "2 2",
      }));
      svg.appendChild(svgEl("circle", { cx, cy, r: 6.5, fill: "#ffffff", stroke: COLORS.mc, "stroke-width": 2.6 }));
      svg.appendChild(svgEl("rect", {
        x: bx,
        y: badgeY - badgeH / 2,
        width: badgeW,
        height: badgeH,
        rx: 4,
        fill: "#ffffff",
        stroke: "#bfdbfe",
        "stroke-width": 1.2,
      }));
      svg.appendChild(svgEl("text", {
        x: bx + badgeW / 2,
        y: badgeY + 4,
        "text-anchor": "middle",
        fill: COLORS.mc,
        "font-size": 10.5,
        "font-weight": 600,
        "font-family": "JetBrains Mono, monospace",
      }, sp.tag));
    });

    // Interactive hover points for all 24 hours
    curve.forEach((v, h) => {
      const hUtc = (h - cap.utc_offset + 24) % 24;
      const cx = xScale(h);
      const cy = yScale(v);
      const dot = svgEl("circle", { cx, cy, r: 3.5, fill: COLORS.ink, opacity: (h === h12 || h === h24) ? 0 : 0.7 });
      const hit = svgEl("rect", {
        x: cx - (iw / 46),
        y: m.top,
        width: iw / 23,
        height: ih,
        fill: "transparent",
        style: "cursor: crosshair;",
      });
      hit.addEventListener("mouseenter", (evt) => {
        dot.setAttribute("r", "6");
        dot.setAttribute("opacity", "1");
        const roleNote = h === h12
          ? `<div style="color:#93c5fd;margin-top:4px;">★ Leitura 12 UTC usada na Média Compensada</div>`
          : h === h24
            ? `<div style="color:#93c5fd;margin-top:4px;">★ Leitura 24 UTC (peso ×2 na Média Compensada)</div>`
            : "";
        showTooltip(evt, `
          <div class="tooltip-title">${cap.city} (${cap.uf}) · ${String(h).padStart(2, "0")}h local (${String(hUtc).padStart(2, "0")} UTC)</div>
          <div class="tooltip-mono">Temperatura: <strong>${fmt(v, 1)}°C</strong></div>
          <div class="tooltip-mono" style="opacity:0.85;">vs. Média 24h: ${fmtSigned(v - src.avg_24h, 1)}°C</div>
          ${roleNote}
        `);
      });
      hit.addEventListener("mousemove", moveTooltip);
      hit.addEventListener("mouseleave", () => {
        dot.setAttribute("r", "3.5");
        dot.setAttribute("opacity", (h === h12 || h === h24) ? "0" : "0.7");
        hideTooltip();
      });
      svg.appendChild(dot);
      svg.appendChild(hit);
    });

    container.appendChild(svg);

    // Step-by-step math boxes
    const mathGrid = document.getElementById("sim-math-grid");
    const periodNote = isAnnual
      ? `Média de ${cap.complete_days} dias completos (24/24h) em 2024 na estação ${cap.station}.`
      : `Dia real ${fmtDateBR(cap.sample_day.date)} na estação ${cap.station} (amplitude térmica de ${fmt(src.t_max - src.t_min, 1)}°C).`;

    mathGrid.innerHTML = `
      <div class="math-box" data-formula="mc">
        <div class="math-head">
          <span class="math-name">Média Compensada (INMET)</span>
          <span class="math-val">${fmt(src.mc, 2)}°C</span>
        </div>
        <div class="math-calc">(${fmt(src.t_max, 1)} + ${fmt(src.t_min, 1)} + ${fmt(src.t_12z, 1)} + 2×${fmt(src.t_24z, 1)}) ÷ 5 = ${fmt(src.mc, 2)}°C</div>
        <p class="math-note">Usa máxima, mínima, leitura das ${cap.hour_12z_local}h local (12Z) e peso dobrado às ${cap.hour_24z_local}h local (24Z).</p>
      </div>
      <div class="math-box" data-formula="h24">
        <div class="math-head">
          <span class="math-name">Média das 24 horas (AVG)</span>
          <span class="math-val">${fmt(src.avg_24h, 2)}°C</span>
        </div>
        <div class="math-calc">(T₀₀ + T₀₁ + … + T₂₃) ÷ 24 = ${fmt(src.avg_24h, 2)}°C</div>
        <p class="math-note">Diferença vs. Compensada: <strong>${fmtSigned(src.diff_24h_mc, 2)}°C</strong>. Cada hora do relógio tem exatamente o mesmo peso (1/24).</p>
      </div>
      <div class="math-box" data-formula="mm">
        <div class="math-head">
          <span class="math-name">Média Simples (Tmáx+Tmín)÷2</span>
          <span class="math-val">${fmt(src.mm, 2)}°C</span>
        </div>
        <div class="math-calc">(${fmt(src.t_max, 1)} + ${fmt(src.t_min, 1)}) ÷ 2 = ${fmt(src.mm, 2)}°C</div>
        <p class="math-note">Diferença vs. Compensada: <strong>${fmtSigned(src.diff_mm_mc, 2)}°C</strong>. Ignora quantas horas o dia passou perto da mínima.</p>
      </div>
    `;

    // Contextual takeaway sentence
    const takeaway = document.getElementById("sim-takeaway");
    const tzExtra = cap.utc_offset === -4
      ? ` Como <strong>${cap.city} fica no fuso UTC-4</strong>, a leitura das 12 UTC acontece às <strong>08h locais</strong> (ainda perto do frio da manhã), fazendo a Média Compensada ficar <strong>${fmt(Math.abs(src.diff_24h_mc), 2)}°C abaixo</strong> da média real de 24 horas.`
      : ` Como <strong>${cap.city} está no fuso de Brasília (UTC-3)</strong>, a Média Compensada aproxima muito bem a média real de 24 horas (diferença de apenas <strong>${fmtSigned(src.diff_24h_mc, 2)}°C</strong>).`;

    takeaway.innerHTML = `<strong>Leitura de ${cap.city} (${cap.uf}):</strong> ${periodNote}${tzExtra} Já a fórmula <code>(Tmáx + Tmín) ÷ 2</code> joga a temperatura <strong>${fmtSigned(src.diff_mm_mc, 2)}°C acima</strong> da Média Compensada.`;
  }

  // =========================================================================
  // 2. PROVA DOS NOVE (DOT-PLOT + PLACAR + TABELA EXPANSÍVEL)
  // =========================================================================
  function renderAuditSection() {
    const cases = state.auditFilter === "ALL"
      ? state.data.audited_cases
      : state.data.audited_cases.filter((c) => c.unit === state.auditFilter);

    const summary = state.data.group_summary[state.auditFilter];

    // Scoreboard
    const sb = document.getElementById("audit-scoreboard");
    const cards = [
      { key: "avg_24h_utc", label: "Média 24h (AVG horária)", color: COLORS.h24 },
      { key: "mc_inmet", label: "Média Compensada (12Z, 24Z)", color: COLORS.mc },
      { key: "mm_syn", label: "(Tmáx + Tmín) ÷ 2", color: COLORS.mm },
    ];
    const bestMae = Math.min(...cards.map((c) => summary[c.key].mae));

    sb.innerHTML = cards.map((c) => {
      const s = summary[c.key];
      const isWinner = s.mae === bestMae && s.mae < 0.1;
      return `
        <div class="score-tile${isWinner ? " winner" : ""}">
          <div class="score-label" style="color:${c.color};">
            <span>${c.label}</span>
            ${isWinner ? `<span class="score-badge">BATE EXATO</span>` : ""}
          </div>
          <div class="score-metrics">
            <span class="score-big">${s.exact_count}/${s.total} exatos</span>
            <span class="score-sub">Erro médio: ${fmt(s.mae, 3)}°C · Máx: ${fmt(s.max_err, 2)}°C</span>
          </div>
        </div>
      `;
    }).join("");

    // Diverging Dot-Plot SVG
    const wrap = document.getElementById("audit-chart");
    wrap.innerHTML = "";

    const W = 940;
    const rowH = 44;
    const m = { top: 28, right: 44, bottom: 38, left: 245 };
    const H = m.top + m.bottom + cases.length * rowH;
    const iw = W - m.left - m.right;

    const minErr = -1.6;
    const maxErr = 1.6;
    const xScale = (e) => m.left + ((e - minErr) / (maxErr - minErr)) * iw;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Erros de cada fórmula em relação ao boletim oficial do INMET" });

    // Tolerance band ±0.05°C (rounding to 0.1°C)
    svg.appendChild(svgEl("rect", {
      x: xScale(-0.05),
      y: m.top - 6,
      width: xScale(0.05) - xScale(-0.05),
      height: cases.length * rowH + 10,
      fill: "#10b981",
      opacity: 0.16,
    }));

    // Vertical gridlines
    [-1.5, -1.0, -0.5, 0, 0.5, 1.0, 1.5].forEach((tick) => {
      const xx = xScale(tick);
      svg.appendChild(svgEl("line", {
        x1: xx,
        y1: m.top - 6,
        x2: xx,
        y2: m.top + cases.length * rowH + 4,
        stroke: tick === 0 ? COLORS.ink : COLORS.grid,
        "stroke-width": tick === 0 ? 1.8 : 1,
        "stroke-dasharray": tick === 0 ? "" : "3 3",
      }));
      svg.appendChild(svgEl("text", {
        x: xx,
        y: m.top + cases.length * rowH + 22,
        "text-anchor": "middle",
        fill: tick === 0 ? COLORS.ink : COLORS.muted,
        "font-weight": tick === 0 ? 600 : 400,
        "font-size": 11.5,
        "font-family": "JetBrains Mono, monospace",
      }, tick === 0 ? "0,0°C (Oficial)" : `${tick > 0 ? "+" : ""}${fmt(tick, 1)}°C`));
    });

    svg.appendChild(svgEl("text", { x: xScale(-0.85), y: 14, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11 }, "← Fórmula subestima o oficial"));
    svg.appendChild(svgEl("text", { x: xScale(0.85), y: 14, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11 }, "Fórmula superestima o oficial →"));

    const dotsSpec = [
      { key: "syn4_ur", label: "Sinótica 4p", color: COLORS.syn, r: 5 },
      { key: "mc_inmet", label: "Média Compensada", color: COLORS.mc, r: 6.5 },
      { key: "avg_24h_utc", label: "Média 24h", color: COLORS.h24, r: 6.5 },
      { key: "mm_syn", label: "(Tmáx+Tmín)/2", color: COLORS.mm, r: 6.5 },
    ];

    cases.forEach((c, idx) => {
      const cy = m.top + idx * rowH + rowH / 2;

      if (idx % 2 === 1) {
        svg.appendChild(svgEl("rect", { x: 0, y: cy - rowH / 2, width: W, height: rowH, fill: "#fafaf8" }));
      }
      // Track line
      svg.appendChild(svgEl("line", { x1: m.left, y1: cy, x2: m.left + iw, y2: cy, stroke: COLORS.border, "stroke-width": 1 }));

      // Label
      const unitColor = c.unit === "CAPRE" ? COLORS.h24 : COLORS.mm;
      svg.appendChild(svgEl("text", { x: 8, y: cy - 3, fill: unitColor, "font-size": 10.5, "font-weight": 600, "font-family": "JetBrains Mono, monospace" }, c.unit === "CAPRE" ? "CAPRE" : "6º DISME"));
      svg.appendChild(svgEl("text", { x: 8, y: cy + 12, fill: COLORS.ink, "font-size": 12.5, "font-weight": 500 }, `${c.city.split(" (")[0]} (${c.station}) · ${c.period_label}`));

      // Dots
      dotsSpec.forEach((ds) => {
        const err = c.errors[ds.key];
        const val = c.formulas[ds.key];
        if (err === null || err === undefined) return;
        const cx = xScale(Math.max(minErr, Math.min(maxErr, err)));
        const isHit = Math.abs(err) < 0.05;
        const dot = svgEl("circle", {
          cx,
          cy,
          r: isHit ? ds.r + 1.5 : ds.r,
          fill: ds.color,
          stroke: "#ffffff",
          "stroke-width": isHit ? 2.4 : 1.5,
          style: "cursor: pointer;",
        });
        dot.addEventListener("mouseenter", (evt) => {
          dot.setAttribute("r", String(ds.r + 3));
          showTooltip(evt, `
            <div class="tooltip-title">${c.city} · ${c.period_label}</div>
            <div>${ds.label}</div>
            <div class="tooltip-mono">Calculado: <strong>${fmt(val, 2)}°C</strong></div>
            <div class="tooltip-mono">Oficial INMET: <strong>${fmt(c.official_mean, 1)}°C</strong></div>
            <div class="tooltip-mono">Erro: <strong>${fmtSigned(err, 3)}°C</strong> ${isHit ? "(bate em 0,1°C!)" : ""}</div>
          `);
        });
        dot.addEventListener("mousemove", moveTooltip);
        dot.addEventListener("mouseleave", () => {
          dot.setAttribute("r", String(isHit ? ds.r + 1.5 : ds.r));
          hideTooltip();
        });
        svg.appendChild(dot);
      });
    });

    wrap.appendChild(svg);

    // Table
    const tbody = document.getElementById("audit-tbody");
    tbody.innerHTML = "";
    cases.forEach((c) => {
      const tr = document.createElement("tr");
      tr.className = "case-row";
      const cell = (fk) => {
        const v = c.formulas[fk];
        const err = c.errors[fk];
        const hit = Math.round(v * 10) === Math.round(c.official_mean * 10);
        return `<td class="num"><span class="${hit ? "cell-hit" : "cell-miss"}" title="Erro: ${fmtSigned(err, 3)}°C">${fmt(v, 2)}°</span></td>`;
      };
      tr.innerHTML = `
        <td><span class="unit-tag ${c.unit === "CAPRE" ? "capre" : "disme6"}">${c.unit === "CAPRE" ? "CAPRE" : "6º DISME"}</span></td>
        <td><strong>${c.city}</strong> · ${c.period_label} <span style="color:var(--ink-muted);font-family:var(--font-mono);font-size:11.5px;">(${c.station})</span></td>
        <td class="num cell-official">${fmt(c.official_mean, 1)}°</td>
        ${cell("avg_24h_utc")}
        ${cell("mc_inmet")}
        ${cell("mm_syn")}
        ${cell("syn4_ur")}
        <td><a class="pdf-link" href="${c.pdf_url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">INMET ↗</a></td>
      `;
      tr.addEventListener("click", () => {
        state.expandedCaseId = state.expandedCaseId === c.id ? null : c.id;
        renderAuditSection();
      });
      tbody.appendChild(tr);

      if (state.expandedCaseId === c.id) {
        const dtr = document.createElement("tr");
        dtr.className = "detail-row";
        const fLabels = state.data.meta.formula_labels;
        const rowsHtml = Object.keys(fLabels).map((fk) => {
          const v = c.formulas[fk];
          const err = c.errors[fk];
          return `<div class="detail-kv"><span>${fLabels[fk]}</span><span>${fmt(v, 2)}° (${fmtSigned(err, 2)}°)</span></div>`;
        }).join("");
        dtr.innerHTML = `
          <td colspan="8">
            <div style="font-size:12.5px;color:var(--ink-2);margin-bottom:10px;">
              <strong>Período:</strong> ${fmtDateBR(c.start)} a ${fmtDateBR(c.end)} (${c.n_days} dias) ·
              <strong>Completude horária:</strong> ${fmt(c.completeness_pct, 1)}% ·
              <strong>Chuva oficial:</strong> ${fmt(c.official_precip, 1)} mm
              (UTC: ${fmt(c.precip_utc, 1)} mm | Sinótica 13–12Z: ${fmt(c.precip_syn12, 1)} mm) ·
              <strong>Normal:</strong> ${fmt(c.official_normal, 1)}°C
            </div>
            <div class="detail-grid">${rowsHtml}</div>
          </td>
        `;
        tbody.appendChild(dtr);
      }
    });
  }

  function renderExtraTable() {
    const wrap = document.getElementById("extra-table-wrap");
    if (state.extraTab === "sul") {
      const rows = state.data.extra_6disme_2025;
      wrap.innerHTML = `
        <table>
          <thead>
            <tr>
              <th>Capital (Estação)</th>
              <th>Mês</th>
              <th class="num">Tmín média</th>
              <th class="num">Tmáx média</th>
              <th class="num">(Tmáx+Tmín)÷2</th>
              <th class="num">Oficial 6º DISME</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr>
                <td><strong>${r.city}</strong> <span style="color:var(--ink-muted);font-family:var(--font-mono);font-size:11.5px;">(${r.station})</span></td>
                <td>${r.period}</td>
                <td class="num">${fmt(r.t_min, 1)}°</td>
                <td class="num">${fmt(r.t_max, 1)}°</td>
                <td class="num"><span class="cell-hit">${fmt(r.mm_calc, 2)}°</span></td>
                <td class="num cell-official">${fmt(r.official_mean, 1)}°</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      `;
    } else {
      const rows = state.data.conventional_checks;
      wrap.innerHTML = `
        <table>
          <thead>
            <tr>
              <th>Capital (Convencional)</th>
              <th>Mês</th>
              <th class="num">Tmín média</th>
              <th class="num">Tmáx média</th>
              <th class="num">(Tmáx+Tmín)÷2</th>
              <th class="num">Oficial (Compensada)</th>
              <th class="num">Oficial − (Mx+Mn)/2</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr>
                <td><strong>${r.city}</strong> <span style="color:var(--ink-muted);font-family:var(--font-mono);font-size:11.5px;">(${r.station})</span></td>
                <td>${r.period}</td>
                <td class="num">${fmt(r.t_min, 1)}°</td>
                <td class="num">${fmt(r.t_max, 1)}°</td>
                <td class="num">${fmt(r.mm_calc, 2)}°</td>
                <td class="num cell-official">${fmt(r.official_mean, 1)}°</td>
                <td class="num" style="color:var(--mc);font-weight:600;">${fmtSigned(r.diff_official_minus_mm, 2)}°C</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      `;
    }
  }

  // =========================================================================
  // 3A. VIÉS DO SUL (ANOMALIA PUBLICADA VS. MAÇÃS COM MAÇÃS) + 12 CAPITAIS
  // =========================================================================
  function renderAnomalyFlipCards() {
    const sulCases = state.data.audited_cases.filter((c) => c.unit === "6DISME");
    // Order with Curitiba Dez/24 first (most striking sign flip!)
    const ordered = [
      sulCases.find((c) => c.id === "cwb-dez-2024"),
      sulCases.find((c) => c.id === "poa-fev-2025"),
      sulCases.find((c) => c.id === "cwb-fev-2025"),
    ].filter(Boolean);

    const wrap = document.getElementById("anomaly-flip-cards");
    const scaleMin = -1.0;
    const scaleMax = 3.2;
    const pct = (v) => ((v - scaleMin) / (scaleMax - scaleMin)) * 100;
    const zeroPct = pct(0);

    wrap.innerHTML = ordered.map((c) => {
      const pubAnom = c.official_mean - c.official_normal;
      const mcAnom = c.formulas.mc_inmet - c.official_normal;
      const h24Anom = c.formulas.avg_24h_utc - c.official_normal;
      const isFlip = pubAnom > 0 && mcAnom < 0;

      const barHtml = (label, val, color) => {
        const left = val >= 0 ? zeroPct : pct(val);
        const width = Math.abs(pct(val) - zeroPct);
        return `
          <div class="flip-bar-row">
            <div class="flip-bar-meta">
              <span>${label}</span>
              <strong style="color:${color};">${fmtSigned(val, 2)}°C</strong>
            </div>
            <div class="flip-track">
              <div class="flip-zero" style="left:${zeroPct}%;"></div>
              <div class="flip-fill" style="left:${left}%;width:${width}%;background:${color};"></div>
            </div>
          </div>
        `;
      };

      const headline = isFlip
        ? "Sinal invertido: mês 0,5°C mais frio virou \"acima da média\""
        : `Desvio inflado em +${fmt(pubAnom - mcAnom, 2)}°C só pela troca de fórmula`;

      const caption = isFlip
        ? `A Normal de dez/2024 é ${fmt(c.official_normal, 1)}°C (Compensada). Usando (Tmáx+Tmín)/2 (${fmt(c.official_mean, 1)}°C), o boletim anunciou +0,3°C. Na mesma fórmula da Normal (${fmt(c.formulas.mc_inmet, 2)}°C), o mês ficou 0,49°C abaixo.`
        : `Contra a Normal de ${fmt(c.official_normal, 1)}°C (Compensada), o boletim publicou ${fmtSigned(pubAnom, 1)}°C. Comparando na mesma base (Compensada = ${fmt(c.formulas.mc_inmet, 2)}°C), o desvio real foi ${fmtSigned(mcAnom, 2)}°C.`;

      return `
        <article class="flip-card${isFlip ? " featured" : ""}">
          <div class="flip-city">${c.city} · ${c.period_label} (${c.station})</div>
          <h4 class="flip-headline">${headline}</h4>
          <div class="flip-bars">
            ${barHtml("Publicado · (Tmáx+Tmín)/2", pubAnom, COLORS.mm)}
            ${barHtml("Mesma base · Compensada", mcAnom, COLORS.mc)}
            ${barHtml("Referência · Média 24h", h24Anom, COLORS.h24)}
          </div>
          <p class="flip-caption">${caption}</p>
        </article>
      `;
    }).join("");
  }

  function renderCapitalsBiasChart() {
    const isMM = state.biasMode === "mm";
    const caps = [...state.data.capitals_2024].sort((a, b) => {
      const va = isMM ? a.annual_complete.diff_mm_mc : a.annual_complete.diff_24h_mc;
      const vb = isMM ? b.annual_complete.diff_mm_mc : b.annual_complete.diff_24h_mc;
      return vb - va;
    });

    const subtitle = document.getElementById("bias-chart-subtitle");
    subtitle.textContent = isMM
      ? "Quanto (Tmáx + Tmín) ÷ 2 superestima a Média Compensada na mesma estação (dias 24/24h de 2024)"
      : "Diferença entre a média real das 24 horas e a Média Compensada (observe o salto nas capitais UTC-4)";

    const wrap = document.getElementById("capitals-bias-chart");
    wrap.innerHTML = "";

    const W = 940;
    const rowH = 34;
    const m = { top: 24, right: 90, bottom: 34, left: 215 };
    const H = m.top + m.bottom + caps.length * rowH;
    const iw = W - m.left - m.right;

    const minV = isMM ? 0 : -0.35;
    const maxV = isMM ? 1.55 : 0.40;
    const xScale = (v) => m.left + ((v - minV) / (maxV - minV)) * iw;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Diferença entre fórmulas em 12 capitais brasileiras em 2024" });

    const ticks = isMM ? [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5] : [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3];
    ticks.forEach((t) => {
      const xx = xScale(t);
      svg.appendChild(svgEl("line", {
        x1: xx,
        y1: m.top - 4,
        x2: xx,
        y2: m.top + caps.length * rowH + 4,
        stroke: t === 0 ? COLORS.ink : COLORS.grid,
        "stroke-width": t === 0 ? 1.5 : 1,
      }));
      svg.appendChild(svgEl("text", {
        x: xx,
        y: m.top + caps.length * rowH + 20,
        "text-anchor": "middle",
        fill: COLORS.muted,
        "font-size": 11,
        "font-family": "JetBrains Mono, monospace",
      }, `${t > 0 ? "+" : ""}${fmt(t, 2)}°C`));
    });

    caps.forEach((c, idx) => {
      const cy = m.top + idx * rowH + rowH / 2;
      const val = isMM ? c.annual_complete.diff_mm_mc : c.annual_complete.diff_24h_mc;

      svg.appendChild(svgEl("text", {
        x: m.left - 12,
        y: cy + 4,
        "text-anchor": "end",
        fill: COLORS.ink,
        "font-size": 13,
        "font-weight": 500,
      }, `${c.city} (${c.uf}) ${c.utc_offset === -4 ? "· UTC-4" : ""}`));

      const x0 = xScale(0);
      const xv = xScale(val);
      const bx = Math.min(x0, xv);
      const bw = Math.max(2, Math.abs(xv - x0));
      const fill = isMM
        ? COLORS.mm
        : (c.utc_offset === -4 ? "#d97706" : COLORS.h24);

      const bar = svgEl("rect", {
        x: bx,
        y: cy - 9,
        width: bw,
        height: 18,
        rx: 3,
        fill,
        opacity: 0.9,
        style: "cursor: pointer;",
      });
      bar.addEventListener("mouseenter", (evt) => {
        bar.setAttribute("opacity", "1");
        showTooltip(evt, `
          <div class="tooltip-title">${c.city} (${c.uf}) · ${c.station} · ${tzLabel(c.utc_offset)}</div>
          <div class="tooltip-mono">Dias completos 24/24h: ${c.complete_days}</div>
          <div class="tooltip-mono">Compensada: ${fmt(c.annual_complete.mc, 2)}°C</div>
          <div class="tooltip-mono">Média 24h: ${fmt(c.annual_complete.avg_24h, 2)}°C (${fmtSigned(c.annual_complete.diff_24h_mc, 2)}°)</div>
          <div class="tooltip-mono">(Tmáx+Tmín)/2: ${fmt(c.annual_complete.mm, 2)}°C (${fmtSigned(c.annual_complete.diff_mm_mc, 2)}°)</div>
        `);
      });
      bar.addEventListener("mousemove", moveTooltip);
      bar.addEventListener("mouseleave", () => {
        bar.setAttribute("opacity", "0.9");
        hideTooltip();
      });
      svg.appendChild(bar);

      svg.appendChild(svgEl("text", {
        x: val >= 0 ? xv + 7 : xv - 7,
        y: cy + 4,
        "text-anchor": val >= 0 ? "start" : "end",
        fill: COLORS.ink,
        "font-size": 11.5,
        "font-weight": 600,
        "font-family": "JetBrains Mono, monospace",
      }, `${fmtSigned(val, 2)}°C`));
    });

    wrap.appendChild(svg);

    const takeaway = document.getElementById("bias-takeaway");
    if (isMM) {
      takeaway.innerHTML = `<strong>Média nas 12 capitais: +0,85°C.</strong> Usar <code>(Tmáx + Tmín) ÷ 2</code> sempre produz temperaturas mais altas que a Média Compensada — variando de <strong>+0,36°C</strong> em Florianópolis (litoral, menor amplitude) até <strong>+1,10°C</strong> em São Paulo/Campo Grande e <strong>+1,40°C</strong> em Porto Velho.`;
    } else {
      takeaway.innerHTML = `<strong>Média nas 12 capitais: +0,02°C — mas atenção ao fuso horário!</strong> Nas capitais em <strong>UTC-3</strong>, Média 24h e Média Compensada quase empatam (entre -0,17°C e +0,08°C). Já nas capitais em <strong>UTC-4</strong> (barras âmbar: Porto Velho +0,27°C, Campo Grande +0,24°C, Cuiabá +0,12°C), a leitura das 12 UTC cai às 8h da manhã, puxando a Média Compensada para baixo.`;
    }
  }

  // =========================================================================
  // 3B. VIÉS DAS PANES NOTURNAS (PORTO VELHO A925)
  // =========================================================================
  function renderOutageChart() {
    const key = state.outageKey;
    const o = state.data.outages[key];
    const statsWrap = document.getElementById("outage-stats");

    if (key === "inverno_2024") {
      statsWrap.innerHTML = `
        <div class="stat-box">
          <div class="stat-k">Média 24h · só dias completos (${o.complete_days}/95)</div>
          <div class="stat-v" style="color:var(--h24);">${fmt(o.avg_24h_complete_days, 2)}°C</div>
          <div class="stat-note">Compensada nos mesmos dias: ${fmt(o.mc_complete_days, 2)}°C</div>
        </div>
        <div class="stat-box">
          <div class="stat-k">Média 24h · todas as horas (com panes)</div>
          <div class="stat-v" style="color:var(--mm);">${fmt(o.avg_24h_all_rows, 2)}°C</div>
          <div class="stat-note">+${fmt(o.avg_24h_all_rows - o.avg_24h_complete_days, 2)}°C só por faltar 19 madrugadas</div>
        </div>
        <div class="stat-box">
          <div class="stat-k">Publicado pela CAPRE (Inverno 2024)</div>
          <div class="stat-v">${fmt(o.official_mean, 1)}°C</div>
          <div class="stat-note">Bate com a média bruta sem filtrar panes</div>
        </div>
      `;
    } else {
      statsWrap.innerHTML = `
        <div class="stat-box">
          <div class="stat-k">Média bruta da automática A925</div>
          <div class="stat-v" style="color:var(--danger);">${fmt(o.avg_24h_raw_a925, 2)}°C</div>
          <div class="stat-note">Só ${fmt(o.completeness_pct, 1)}% das horas (0% à noite!)</div>
        </div>
        <div class="stat-box">
          <div class="stat-k">Oficial publicado (Convencional 82824)</div>
          <div class="stat-v" style="color:var(--mc);">${fmt(o.official_conv_82824, 1)}°C</div>
          <div class="stat-note">CAPRE trocou de estação no boletim de fev/25</div>
        </div>
        <div class="stat-box">
          <div class="stat-k">Distorção em análises automáticas</div>
          <div class="stat-v" style="color:var(--mm);">+${fmt(o.avg_24h_raw_a925 - o.official_conv_82824, 2)}°C</div>
          <div class="stat-note">Qualquer SQL/CSV com AVG(t_air) cai nessa armadilha</div>
        </div>
      `;
    }

    const wrap = document.getElementById("outage-chart");
    wrap.innerHTML = "";

    const W = 940;
    const H = 240;
    const m = { top: 24, right: 24, bottom: 42, left: 52 };
    const iw = W - m.left - m.right;
    const ih = H - m.top - m.bottom;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Disponibilidade horária da estação A925 em ${o.period}` });

    // Nighttime shading (00h–07h and 19h–23h local)
    const barSlot = iw / 24;
    svg.appendChild(svgEl("rect", { x: m.left, y: m.top, width: barSlot * 7, height: ih, fill: "#f3f2ed" }));
    svg.appendChild(svgEl("rect", { x: m.left + barSlot * 19, y: m.top, width: barSlot * 5, height: ih, fill: "#f3f2ed" }));

    [0, 25, 50, 75, 100].forEach((p) => {
      const yy = m.top + ((100 - p) / 100) * ih;
      svg.appendChild(svgEl("line", { x1: m.left, y1: yy, x2: m.left + iw, y2: yy, stroke: COLORS.grid }));
      svg.appendChild(svgEl("text", { x: m.left - 8, y: yy + 4, "text-anchor": "end", fill: COLORS.muted, "font-size": 11, "font-family": "JetBrains Mono, monospace" }, `${p}%`));
    });

    o.hourly_local.forEach((hObj, i) => {
      const bx = m.left + i * barSlot + 4;
      const bw = Math.max(8, barSlot - 8);
      const bh = (hObj.pct / 100) * ih;
      const by = m.top + ih - bh;
      const isDeficit = hObj.pct < 90;
      const fill = hObj.pct === 0 ? "#fecaca" : (isDeficit ? COLORS.mm : COLORS.h24);

      if (hObj.pct === 0) {
        svg.appendChild(svgEl("rect", { x: bx, y: m.top + ih - 4, width: bw, height: 4, rx: 1, fill: "#dc2626" }));
      } else {
        svg.appendChild(svgEl("rect", { x: bx, y: by, width: bw, height: bh, rx: 3, fill, opacity: 0.9 }));
      }

      const hit = svgEl("rect", { x: m.left + i * barSlot, y: m.top, width: barSlot, height: ih, fill: "transparent", style: "cursor: pointer;" });
      hit.addEventListener("mouseenter", (evt) => {
        showTooltip(evt, `
          <div class="tooltip-title">${String(hObj.hour_local).padStart(2, "0")}h local (${String(hObj.hour_utc).padStart(2, "0")} UTC)</div>
          <div class="tooltip-mono">Leituras válidas: <strong>${hObj.count}/${hObj.total_days} dias (${fmt(hObj.pct, 1)}%)</strong></div>
        `);
      });
      hit.addEventListener("mousemove", moveTooltip);
      hit.addEventListener("mouseleave", hideTooltip);
      svg.appendChild(hit);

      if (i % 2 === 0) {
        svg.appendChild(svgEl("text", {
          x: m.left + i * barSlot + barSlot / 2,
          y: m.top + ih + 17,
          "text-anchor": "middle",
          fill: COLORS.muted,
          "font-size": 11,
          "font-family": "JetBrains Mono, monospace",
        }, `${String(hObj.hour_local).padStart(2, "0")}h`));
      }
    });

    svg.appendChild(svgEl("text", { x: m.left + iw / 2, y: H - 4, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11.5 }, `Percentual de dias com leitura válida por hora local em Porto Velho (UTC-4) · ${o.period}`));
    wrap.appendChild(svg);

    const takeaway = document.getElementById("outage-takeaway");
    if (key === "inverno_2024") {
      takeaway.innerHTML = `<strong>O "buraco" das 04h às 07h da manhã:</strong> Em 19 dos 95 dias do Inverno 2024, a estação <code>A925</code> deixou de gravar justamente no horário mais frio da madrugada (80% de disponibilidade vs. 100% à tarde). Como a CAPRE calculou <code>AVG(t_air)</code> sobre todas as linhas sem exigir dias completos, a média subiu de <strong>${fmt(o.avg_24h_complete_days, 2)}°C</strong> para <strong>${fmt(o.avg_24h_all_rows, 2)}°C</strong> — cravando nos <strong>${fmt(o.official_mean, 1)}°C</strong> do boletim oficial.`;
    } else {
      takeaway.innerHTML = `<strong>Pane total de bateria/energia à noite:</strong> Em fevereiro de 2025, a <code>A925</code> só transmitiu enquanto o painel solar gerava energia (08h às 17h locais — <strong>0 leituras entre 18h e 07h</strong>). Quem roda um <code>AVG(temperatura)</code> direto no banco do INMET obtém <strong>${fmt(o.avg_24h_raw_a925, 2)}°C</strong> — um erro de mais de +2,5°C em relação à convencional <code>82824</code> (${fmt(o.official_conv_82824, 1)}°C).`;
    }
  }

  // =========================================================================
  // 4. LISTA DE FONTES OFICIAIS
  // =========================================================================
  function renderSources() {
    const ul = document.getElementById("sources-list");
    const items = [
      { title: "Normais Climatológicas do Brasil (pp. 22–23 · fórmula oficial)", url: state.data.meta.source_normais_pdf },
      ...state.data.audited_cases.map((c) => ({
        title: `${c.unit_label} · ${c.city} (${c.station}) — ${c.period_label}`,
        url: c.pdf_url,
      })),
      {
        title: "CAPRE · Porto Velho Fevereiro/2025 (Estação Convencional 82824)",
        url: "https://portal.inmet.gov.br/uploads/BALAN%C3%87O-PORTO-VELHO-FEVEREIRO.pdf",
      },
    ];
    ul.innerHTML = items.map((it) => `
      <li>
        <span>${it.title}</span>
        <a class="pdf-link" href="${it.url}" target="_blank" rel="noopener noreferrer">Abrir ↗</a>
      </li>
    `).join("");
  }

  // =========================================================================
  // WIRING & INIT
  // =========================================================================
  function bindControls() {
    document.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.simMode = btn.dataset.mode;
        document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("active", b === btn));
        renderSimulator();
      });
    });

    document.querySelectorAll("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.auditFilter = btn.dataset.filter;
        state.expandedCaseId = null;
        document.querySelectorAll("[data-filter]").forEach((b) => b.classList.toggle("active", b === btn));
        renderAuditSection();
      });
    });

    document.querySelectorAll("[data-extra]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.extraTab = btn.dataset.extra;
        document.querySelectorAll("[data-extra]").forEach((b) => b.classList.toggle("active", b === btn));
        renderExtraTable();
      });
    });

    document.querySelectorAll("[data-bias]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.biasMode = btn.dataset.bias;
        document.querySelectorAll("[data-bias]").forEach((b) => b.classList.toggle("active", b === btn));
        renderCapitalsBiasChart();
      });
    });

    document.querySelectorAll("[data-outage]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.outageKey = btn.dataset.outage;
        document.querySelectorAll("[data-outage]").forEach((b) => b.classList.toggle("active", b === btn));
        renderOutageChart();
      });
    });
  }

  async function init() {
    try {
      const res = await fetch("./data/audit_data.json");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.data = await res.json();
      bindControls();
      renderCityChips();
      renderSimulator();
      renderAuditSection();
      renderExtraTable();
      renderAnomalyFlipCards();
      renderCapitalsBiasChart();
      renderOutageChart();
      renderSources();
    } catch (err) {
      console.error("Erro ao carregar data/audit_data.json:", err);
      document.getElementById("sim-chart").innerHTML = `<p style="color:#b91c1c;">Erro ao carregar os dados da auditoria (${err.message}). Abra via servidor HTTP ou GitHub Pages.</p>`;
    }
  }

  init();
})();
