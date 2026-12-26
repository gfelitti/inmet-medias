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
    if (n === null || n === undefined || Number.isNaN(n)) return "-";
    return Number(n).toFixed(dec).replace(".", ",");
  };

  const fmtSigned = (n, dec = 2) => {
    if (n === null || n === undefined || Number.isNaN(n)) return "-";
    const sign = n > 0 ? "+" : "";
    return `${sign}${Number(n).toFixed(dec).replace(".", ",")}`;
  };

  const fmtDateBR = (iso) => {
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  };

  const tzLabel = (off) => `UTC${off}`;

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
    const curve = src.curve_local;

    const container = document.getElementById("sim-chart");
    container.innerHTML = "";

    const W = 940;
    const H = 330;
    const m = { top: 28, right: 176, bottom: 44, left: 54 };
    const iw = W - m.left - m.right;
    const ih = H - m.top - m.bottom;

    const minVal = Math.min(...curve, src.t_min, src.mc, src.avg_24h) - 1.2;
    const maxVal = Math.max(...curve, src.t_max, src.mm) + 1.2;

    const xScale = (hr) => m.left + (hr / 23) * iw;
    const yScale = (v) => m.top + ((maxVal - v) / (maxVal - minVal)) * ih;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Curva horária de temperatura em ${cap.city}` });

    svg.appendChild(svgEl("rect", { x: xScale(0), y: m.top, width: xScale(6) - xScale(0), height: ih, fill: "#f3f2ed", opacity: 0.75 }));
    svg.appendChild(svgEl("rect", { x: xScale(19), y: m.top, width: xScale(23) - xScale(19), height: ih, fill: "#f3f2ed", opacity: 0.75 }));

    svg.appendChild(svgEl("text", { x: xScale(3), y: m.top + 14, "text-anchor": "middle", fill: "#949aa6", "font-size": 10.5, "font-family": "JetBrains Mono, monospace" }, "MADRUGADA"));
    svg.appendChild(svgEl("text", { x: xScale(13), y: m.top + 14, "text-anchor": "middle", fill: "#949aa6", "font-size": 10.5, "font-family": "JetBrains Mono, monospace" }, "TARDE (PICO)"));
    svg.appendChild(svgEl("text", { x: xScale(21), y: m.top + 14, "text-anchor": "middle", fill: "#949aa6", "font-size": 10.5, "font-family": "JetBrains Mono, monospace" }, "NOITE"));

    const step = (maxVal - minVal) > 12 ? 3 : 2;
    const yStart = Math.ceil(minVal / step) * step;
    for (let yv = yStart; yv <= maxVal; yv += step) {
      const yy = yScale(yv);
      svg.appendChild(svgEl("line", { x1: m.left, y1: yy, x2: m.left + iw, y2: yy, stroke: COLORS.grid, "stroke-width": 1 }));
      svg.appendChild(svgEl("text", { x: m.left - 10, y: yy + 4, "text-anchor": "end", fill: COLORS.muted, "font-size": 11.5, "font-family": "JetBrains Mono, monospace" }, `${yv}°`));
    }

    for (let h = 0; h <= 23; h += 3) {
      const xx = xScale(h);
      svg.appendChild(svgEl("line", { x1: xx, y1: m.top + ih, x2: xx, y2: m.top + ih + 5, stroke: COLORS.border }));
      svg.appendChild(svgEl("text", { x: xx, y: m.top + ih + 19, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11.5, "font-family": "JetBrains Mono, monospace" }, `${String(h).padStart(2, "0")}h`));
    }
    svg.appendChild(svgEl("text", { x: m.left + iw / 2, y: H - 4, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11.5 }, `Hora local em ${cap.city} (${tzLabel(cap.utc_offset)})`));

    const linePts = curve.map((v, h) => `${xScale(h).toFixed(1)},${yScale(v).toFixed(1)}`).join(" ");
    const areaD = `M ${xScale(0)},${m.top + ih} L ${curve.map((v, h) => `${xScale(h).toFixed(1)},${yScale(v).toFixed(1)}`).join(" L ")} L ${xScale(23)},${m.top + ih} Z`;
    svg.appendChild(svgEl("path", { d: areaD, fill: "#14161a", opacity: 0.045 }));

    const refLines = [
      { key: "mm", label: "(máx+mín)÷2", val: src.mm, color: COLORS.mm, dash: "6 4" },
      { key: "h24", label: "Média 24h", val: src.avg_24h, color: COLORS.h24, dash: "" },
      { key: "mc", label: "Compensada", val: src.mc, color: COLORS.mc, dash: "3 3" },
    ].sort((a, b) => b.val - a.val);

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

    svg.appendChild(svgEl("polyline", { points: linePts, fill: "none", stroke: COLORS.ink, "stroke-width": 2.75, "stroke-linejoin": "round", "stroke-linecap": "round" }));

    const h12 = cap.hour_12z_local;
    const h24 = cap.hour_24z_local;
    const specialHours = [
      { h: h12, tag: `${h12}h (12 UTC)`, val: curve[h12] },
      { h: h24, tag: `${h24}h (24 UTC · peso 2)`, val: curve[h24] },
    ];
    specialHours.forEach((sp) => {
      const cx = xScale(sp.h);
      const cy = yScale(sp.val);
      const roomBelow = (m.top + ih - 14) - cy;
      const badgeY = roomBelow > 36 ? Math.min(m.top + ih - 14, cy + 28) : Math.max(m.top + 20, cy - 28);
      const badgeW = sp.tag.length * 6.8 + 14;
      const badgeH = 20;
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
          ? `<div style="color:#93c5fd;margin-top:4px;">Horário da manhã usado na Média Compensada (12 UTC)</div>`
          : h === h24
            ? `<div style="color:#93c5fd;margin-top:4px;">Horário da noite usado com peso 2 na Compensada (24 UTC)</div>`
            : "";
        showTooltip(evt, `
          <div class="tooltip-title">${cap.city} (${cap.uf}) · ${String(h).padStart(2, "0")}h locais (${String(hUtc).padStart(2, "0")}h UTC)</div>
          <div class="tooltip-mono">Temperatura: <strong>${fmt(v, 1)}°C</strong></div>
          <div class="tooltip-mono" style="opacity:0.85;">Diferença para a média 24h: ${fmtSigned(v - src.avg_24h, 1)}°C</div>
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

    const mathGrid = document.getElementById("sim-math-grid");
    const periodNote = isAnnual
      ? `Média de ${cap.complete_days} dias completos (com todas as 24 horas gravadas) em 2024 na estação ${cap.station}.`
      : `Dia real ${fmtDateBR(cap.sample_day.date)} na estação ${cap.station} (a temperatura variou ${fmt(src.t_max - src.t_min, 1)}°C da mínima até a máxima).`;

    mathGrid.innerHTML = `
      <div class="math-box" data-formula="mc">
        <div class="math-head">
          <span class="math-name">Média Compensada</span>
          <span class="math-val">${fmt(src.mc, 2)}°C</span>
        </div>
        <div class="math-calc">(${fmt(src.t_max, 1)} + ${fmt(src.t_min, 1)} + ${fmt(src.t_12z, 1)} + 2×${fmt(src.t_24z, 1)}) ÷ 5 = ${fmt(src.mc, 2)}°C</div>
        <p class="math-note">Soma a máxima, a mínima, a leitura das ${cap.hour_12z_local}h locais e duas vezes a leitura das ${cap.hour_24z_local}h locais, e divide por 5.</p>
      </div>
      <div class="math-box" data-formula="h24">
        <div class="math-head">
          <span class="math-name">Média das 24 horas</span>
          <span class="math-val">${fmt(src.avg_24h, 2)}°C</span>
        </div>
        <div class="math-calc">(00h + 01h + 02h + ... + 23h) ÷ 24 = ${fmt(src.avg_24h, 2)}°C</div>
        <p class="math-note">Cada hora do relógio tem o mesmo peso. Diferença para a Compensada: <strong>${fmtSigned(src.diff_24h_mc, 2)}°C</strong>.</p>
      </div>
      <div class="math-box" data-formula="mm">
        <div class="math-head">
          <span class="math-name">Média Simples (máx+mín)÷2</span>
          <span class="math-val">${fmt(src.mm, 2)}°C</span>
        </div>
        <div class="math-calc">(${fmt(src.t_max, 1)} + ${fmt(src.t_min, 1)}) ÷ 2 = ${fmt(src.mm, 2)}°C</div>
        <p class="math-note">Olha só os dois extremos do dia. Fica <strong>${fmtSigned(src.diff_mm_mc, 2)}°C acima</strong> da Média Compensada.</p>
      </div>
    `;

    const takeaway = document.getElementById("sim-takeaway");
    const tzExtra = cap.utc_offset === -4
      ? ` Como ${cap.city} fica 1 hora atrás de Brasília (fuso UTC-4), a leitura fixa das 12 UTC acontece às 8h da manhã, quando ainda está mais frio. Por isso a Média Compensada fica <strong>${fmt(Math.abs(src.diff_24h_mc), 2)}°C abaixo</strong> da média real das 24 horas.`
      : ` Como ${cap.city} está no horário de Brasília (UTC-3), a Média Compensada e a Média das 24 horas ficam praticamente empatadas (diferença de <strong>${fmtSigned(src.diff_24h_mc, 2)}°C</strong>).`;

    takeaway.innerHTML = `<strong>O que acontece em ${cap.city} (${cap.uf}):</strong> ${periodNote}${tzExtra} Já o atalho <code>(máxima + mínima) ÷ 2</code> dá <strong>${fmtSigned(src.diff_mm_mc, 2)}°C a mais</strong> que a Média Compensada.`;
  }

  // =========================================================================
  // 2. TESTES NOS DADOS BRUTOS (DOT-PLOT + PLACAR + TABELA)
  // =========================================================================
  function renderAuditSection() {
    const cases = state.auditFilter === "ALL"
      ? state.data.audited_cases
      : state.data.audited_cases.filter((c) => c.unit === state.auditFilter);

    const summary = state.data.group_summary[state.auditFilter];

    const sb = document.getElementById("audit-scoreboard");
    const cards = [
      { key: "avg_24h_utc", label: "Média das 24 horas", color: COLORS.h24 },
      { key: "mc_inmet", label: "Média Compensada", color: COLORS.mc },
      { key: "mm_syn", label: "(máxima + mínima) ÷ 2", color: COLORS.mm },
    ];
    const bestMae = Math.min(...cards.map((c) => summary[c.key].mae));

    sb.innerHTML = cards.map((c) => {
      const s = summary[c.key];
      const isWinner = s.mae === bestMae && s.mae < 0.1;
      return `
        <div class="score-tile${isWinner ? " winner" : ""}">
          <div class="score-label" style="color:${c.color};">
            <span>${c.label}</span>
            ${isWinner ? `<span class="score-badge">BATE</span>` : ""}
          </div>
          <div class="score-metrics">
            <span class="score-big">${s.exact_count}/${s.total} batem</span>
            <span class="score-sub">Diferença média: ${fmt(s.mae, 2)}°C · Máx: ${fmt(s.max_err, 2)}°C</span>
          </div>
        </div>
      `;
    }).join("");

    const wrap = document.getElementById("audit-chart");
    wrap.innerHTML = "";

    const W = 940;
    const rowH = 44;
    const m = { top: 28, right: 44, bottom: 38, left: 255 };
    const H = m.top + m.bottom + cases.length * rowH;
    const iw = W - m.left - m.right;

    const minErr = -1.6;
    const maxErr = 1.6;
    const xScale = (e) => m.left + ((e - minErr) / (maxErr - minErr)) * iw;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Diferença de cada fórmula em relação ao boletim oficial" });

    svg.appendChild(svgEl("rect", {
      x: xScale(-0.05),
      y: m.top - 6,
      width: xScale(0.05) - xScale(-0.05),
      height: cases.length * rowH + 10,
      fill: "#10b981",
      opacity: 0.16,
    }));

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

    svg.appendChild(svgEl("text", { x: xScale(-0.85), y: 14, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11 }, "← Conta deu menos que o oficial"));
    svg.appendChild(svgEl("text", { x: xScale(0.85), y: 14, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11 }, "Conta deu mais que o oficial →"));

    const dotsSpec = [
      { key: "syn4_ur", label: "3 horários (peso 2 à noite)", color: COLORS.syn, r: 5 },
      { key: "mc_inmet", label: "Média Compensada", color: COLORS.mc, r: 6.5 },
      { key: "avg_24h_utc", label: "Média das 24 horas", color: COLORS.h24, r: 6.5 },
      { key: "mm_syn", label: "(máxima + mínima) ÷ 2", color: COLORS.mm, r: 6.5 },
    ];

    cases.forEach((c, idx) => {
      const cy = m.top + idx * rowH + rowH / 2;

      if (idx % 2 === 1) {
        svg.appendChild(svgEl("rect", { x: 0, y: cy - rowH / 2, width: W, height: rowH, fill: "#fafaf8" }));
      }
      svg.appendChild(svgEl("line", { x1: m.left, y1: cy, x2: m.left + iw, y2: cy, stroke: COLORS.border, "stroke-width": 1 }));

      const unitColor = c.unit === "CAPRE" ? COLORS.h24 : COLORS.mm;
      svg.appendChild(svgEl("text", { x: 8, y: cy - 3, fill: unitColor, "font-size": 10.5, "font-weight": 600, "font-family": "JetBrains Mono, monospace" }, c.unit === "CAPRE" ? "SEDE / BRASÍLIA (CAPRE)" : "REGIONAL SUL (6º DISME)"));
      svg.appendChild(svgEl("text", { x: 8, y: cy + 12, fill: COLORS.ink, "font-size": 12.5, "font-weight": 500 }, `${c.city.split(" (")[0]} (${c.station}) · ${c.period_label}`));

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
            <div class="tooltip-mono">Nossa conta: <strong>${fmt(val, 2)}°C</strong></div>
            <div class="tooltip-mono">Oficial no PDF: <strong>${fmt(c.official_mean, 1)}°C</strong></div>
            <div class="tooltip-mono">Diferença: <strong>${fmtSigned(err, 2)}°C</strong> ${isHit ? "(bate ao arredondar)" : ""}</div>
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

    const tbody = document.getElementById("audit-tbody");
    tbody.innerHTML = "";
    cases.forEach((c) => {
      const tr = document.createElement("tr");
      tr.className = "case-row";
      const cell = (fk) => {
        const v = c.formulas[fk];
        const err = c.errors[fk];
        const hit = Math.round(v * 10) === Math.round(c.official_mean * 10);
        return `<td class="num"><span class="${hit ? "cell-hit" : "cell-miss"}" title="Diferença: ${fmtSigned(err, 2)}°C">${fmt(v, 2)}°</span></td>`;
      };
      tr.innerHTML = `
        <td><span class="unit-tag ${c.unit === "CAPRE" ? "capre" : "disme6"}">${c.unit === "CAPRE" ? "Sede / BSB" : "Regional Sul"}</span></td>
        <td><strong>${c.city}</strong> · ${c.period_label} <span style="color:var(--ink-muted);font-family:var(--font-mono);font-size:11.5px;">(${c.station})</span></td>
        <td class="num cell-official">${fmt(c.official_mean, 1)}°</td>
        ${cell("avg_24h_utc")}
        ${cell("mc_inmet")}
        ${cell("mm_syn")}
        ${cell("syn4_ur")}
        <td><a class="pdf-link" href="${c.pdf_url}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">PDF ↗</a></td>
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
              <strong>Horas gravadas:</strong> ${fmt(c.completeness_pct, 1)}% ·
              <strong>Chuva oficial:</strong> ${fmt(c.official_precip, 1)} mm
              (dia UTC: ${fmt(c.precip_utc, 1)} mm | janela 13-12 UTC: ${fmt(c.precip_syn12, 1)} mm) ·
              <strong>Média histórica (Normal):</strong> ${fmt(c.official_normal, 1)}°C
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
              <th class="num">Mínima média</th>
              <th class="num">Máxima média</th>
              <th class="num">(Máx+Mín)÷2</th>
              <th class="num">Oficial no PDF</th>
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
              <th>Capital (Estação manual)</th>
              <th>Mês</th>
              <th class="num">Mínima média</th>
              <th class="num">Máxima média</th>
              <th class="num">(Máx+Mín)÷2</th>
              <th class="num">Oficial (Compensada)</th>
              <th class="num">Oficial - (Máx+Mín)÷2</th>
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
  // 3A. ANOMALIA NO SUL (PUBLICADO VS. MESMA BASE) + 12 CAPITAIS
  // =========================================================================
  function renderAnomalyFlipCards() {
    const sulCases = state.data.audited_cases.filter((c) => c.unit === "6DISME");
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
        ? `Trocou o sinal: ${fmtSigned(pubAnom, 1)}°C no PDF vs. ${fmtSigned(mcAnom, 2)}°C na mesma conta`
        : `+${fmt(pubAnom - mcAnom, 2)}°C a mais no desvio só pela fórmula`;

      const caption = isFlip
        ? `A média histórica de dezembro em Curitiba é ${fmt(c.official_normal, 1)}°C (Compensada). O boletim publicou ${fmt(c.official_mean, 1)}°C (+0,3°C) usando (máx+mín)÷2. Usando a mesma conta da histórica, o mês deu ${fmt(c.formulas.mc_inmet, 2)}°C (-0,49°C).`
        : `Média histórica: ${fmt(c.official_normal, 1)}°C (Compensada). O boletim publicou ${fmt(c.official_mean, 1)}°C (${fmtSigned(pubAnom, 1)}°C). Na mesma conta da histórica, deu ${fmt(c.formulas.mc_inmet, 2)}°C (${fmtSigned(mcAnom, 2)}°C).`;

      return `
        <article class="flip-card${isFlip ? " featured" : ""}">
          <div class="flip-city">${c.city} · ${c.period_label} (${c.station})</div>
          <h4 class="flip-headline">${headline}</h4>
          <div class="flip-bars">
            ${barHtml("Publicado · (máx+mín)÷2", pubAnom, COLORS.mm)}
            ${barHtml("Mesma conta · Compensada", mcAnom, COLORS.mc)}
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
      ? "Quanto (máxima + mínima) ÷ 2 fica acima da Média Compensada na mesma estação (dias completos de 2024)"
      : "Diferença entre a Média das 24 horas e a Média Compensada (barras âmbar = cidades 1h atrás de Brasília, UTC-4)";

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

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Diferença entre fórmulas em 12 capitais em 2024" });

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
          <div class="tooltip-title">${c.city} (${c.uf}) · estação ${c.station} · ${tzLabel(c.utc_offset)}</div>
          <div class="tooltip-mono">Dias completos (24/24h): ${c.complete_days}</div>
          <div class="tooltip-mono">Compensada: ${fmt(c.annual_complete.mc, 2)}°C</div>
          <div class="tooltip-mono">Média 24h: ${fmt(c.annual_complete.avg_24h, 2)}°C (${fmtSigned(c.annual_complete.diff_24h_mc, 2)}°)</div>
          <div class="tooltip-mono">(Máx+Mín)÷2: ${fmt(c.annual_complete.mm, 2)}°C (${fmtSigned(c.annual_complete.diff_mm_mc, 2)}°)</div>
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
      takeaway.innerHTML = `<strong>Média nas 12 capitais: +0,85°C.</strong> Em todas as capitais testadas, <code>(máxima + mínima) ÷ 2</code> dá mais alto que a Média Compensada: de <strong>+0,36°C</strong> em Florianópolis (cidade litorânea, onde a temperatura varia menos entre dia e noite) até <strong>+1,10°C</strong> em São Paulo/Campo Grande e <strong>+1,40°C</strong> em Porto Velho.`;
    } else {
      takeaway.innerHTML = `<strong>Média nas 12 capitais: +0,02°C.</strong> No horário de Brasília (<strong>UTC-3</strong>), a Média das 24 horas e a Média Compensada quase se igualam (-0,17°C a +0,08°C). Já nas cidades 1 hora atrás (<strong>UTC-4</strong>, barras âmbar: Porto Velho +0,27°C, Campo Grande +0,24°C, Cuiabá +0,12°C), a leitura das 12 UTC cai às 8h locais e puxa a Compensada para baixo.`;
    }
  }

  // =========================================================================
  // 3B. FALHAS NOTURNAS (PORTO VELHO A925)
  // =========================================================================
  function renderOutageChart() {
    const key = state.outageKey;
    const o = state.data.outages[key];
    const statsWrap = document.getElementById("outage-stats");

    if (key === "inverno_2024") {
      statsWrap.innerHTML = `
        <div class="stat-box">
          <div class="stat-k">Média 24h só nos dias completos (${o.complete_days} de 95 dias)</div>
          <div class="stat-v" style="color:var(--h24);">${fmt(o.avg_24h_complete_days, 2)}°C</div>
          <div class="stat-note">Compensada nos mesmos dias: ${fmt(o.mc_complete_days, 2)}°C</div>
        </div>
        <div class="stat-box">
          <div class="stat-k">Média 24h misturando tudo (com as falhas)</div>
          <div class="stat-v" style="color:var(--mm);">${fmt(o.avg_24h_all_rows, 2)}°C</div>
          <div class="stat-note">+${fmt(o.avg_24h_all_rows - o.avg_24h_complete_days, 2)}°C só porque faltaram 19 madrugadas</div>
        </div>
        <div class="stat-box">
          <div class="stat-k">Número publicado no PDF (Inverno 2024)</div>
          <div class="stat-v">${fmt(o.official_mean, 1)}°C</div>
          <div class="stat-note">Bate com a conta bruta sem descartar dias incompletos</div>
        </div>
      `;
    } else {
      statsWrap.innerHTML = `
        <div class="stat-box">
          <div class="stat-k">Média horária bruta da automática (A925)</div>
          <div class="stat-v" style="color:var(--danger);">${fmt(o.avg_24h_raw_a925, 2)}°C</div>
          <div class="stat-note">Só ${fmt(o.completeness_pct, 1)}% das horas (zero leitura entre 18h e 07h)</div>
        </div>
        <div class="stat-box">
          <div class="stat-k">Número publicado no PDF (estação manual 82824)</div>
          <div class="stat-v" style="color:var(--mc);">${fmt(o.official_conv_82824, 1)}°C</div>
          <div class="stat-note">Em fev/2025, Brasília trocou para a estação do aeroporto</div>
        </div>
        <div class="stat-box">
          <div class="stat-k">Erro de quem tira média direto no CSV</div>
          <div class="stat-v" style="color:var(--mm);">+${fmt(o.avg_24h_raw_a925 - o.official_conv_82824, 2)}°C</div>
          <div class="stat-note">Porque só sobraram as horas quentes de sol</div>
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
          <div class="tooltip-title">${String(hObj.hour_local).padStart(2, "0")}h locais (${String(hObj.hour_utc).padStart(2, "0")}h UTC)</div>
          <div class="tooltip-mono">Dias com leitura gravada: <strong>${hObj.count} de ${hObj.total_days} (${fmt(hObj.pct, 1)}%)</strong></div>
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

    svg.appendChild(svgEl("text", { x: m.left + iw / 2, y: H - 4, "text-anchor": "middle", fill: COLORS.muted, "font-size": 11.5 }, `Percentual de dias com leitura gravada por hora local em Porto Velho · ${o.period}`));
    wrap.appendChild(svg);

    const takeaway = document.getElementById("outage-takeaway");
    if (key === "inverno_2024") {
      takeaway.innerHTML = `<strong>Inverno 2024:</strong> em 19 dos 95 dias, o sensor de Porto Velho (<code>A925</code>) deixou de gravar justamente entre 4h e 7h da manhã (as horas mais frias do dia), enquanto gravou 100% das tardes. Sem jogar fora os dias incompletos, a média horária sobe de <strong>${fmt(o.avg_24h_complete_days, 2)}°C</strong> para <strong>${fmt(o.avg_24h_all_rows, 2)}°C</strong> - exatamente os <strong>${fmt(o.official_mean, 1)}°C</strong> publicados pela sede de Brasília.`;
    } else {
      takeaway.innerHTML = `<strong>Fevereiro 2025:</strong> o sensor <code>A925</code> só gravou entre 8h e 17h (sinal típico de bateria sem carga, operando só enquanto o painel solar gera energia). Como não há uma única leitura à noite, quem calcula a média direto no arquivo bruto encontra <strong>${fmt(o.avg_24h_raw_a925, 2)}°C</strong>, contra <strong>${fmt(o.official_conv_82824, 1)}°C</strong> na estação manual do aeroporto (<code>82824</code>).`;
    }
  }

  // =========================================================================
  // 4. FONTES
  // =========================================================================
  function renderSources() {
    const ul = document.getElementById("sources-list");
    const items = [
      { title: "Normais Climatológicas do Brasil (pp. 22-23 · fórmula da Média Compensada)", url: state.data.meta.source_normais_pdf },
      ...state.data.audited_cases.map((c) => ({
        title: `${c.unit === "CAPRE" ? "Sede / Brasília" : "Regional Sul"} · ${c.city} (${c.station}) - ${c.period_label}`,
        url: c.pdf_url,
      })),
      {
        title: "Sede / Brasília · Porto Velho Fevereiro/2025 (estação manual 82824)",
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
      document.getElementById("sim-chart").innerHTML = `<p style="color:#b91c1c;">Erro ao carregar data/audit_data.json (${err.message}). Abra via servidor HTTP ou GitHub Pages.</p>`;
    }
  }

  init();
})();
