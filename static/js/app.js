/**
 * Controlador principal de AeroSim.
 * Coordina controles, túnel de viento, telemetría, comparación A/B y gráficas.
 */
(() => {
  const DEFAULTS = {
    altitud: 3000,
    velocidad_kmh: 40.0,
    area: 0.40,
    cd: 0.90,
    longitud: 1.70,
    viento_kmh: 0,
  };

  let params = { ...DEFAULTS };
  let latestData = null;
  let referenceData = null;
  let activeTab = "aero";
  let postures = [];
  let altitudes = [];

  // Coalescedor de peticiones para evitar saturar el backend durante arrastre rápido
  let fetchInFlight = false;
  let fetchQueued = false;

  const els = {
    sliderAltitud: document.getElementById("sliderAltitud"),
    sliderVelocidad: document.getElementById("sliderVelocidad"),
    sliderArea: document.getElementById("sliderArea"),
    sliderCD: document.getElementById("sliderCD"),
    sliderLongitud: document.getElementById("sliderLongitud"),
    sliderViento: document.getElementById("sliderViento"),

    valAltitud: document.getElementById("valAltitud"),
    valVelocidad: document.getElementById("valVelocidad"),
    valArea: document.getElementById("valArea"),
    valCD: document.getElementById("valCD"),
    valLongitud: document.getElementById("valLongitud"),
    valViento: document.getElementById("valViento"),
    tagViento: document.getElementById("tagViento"),

    posturePresets: document.getElementById("posturePresets"),
    altitudePresets: document.getElementById("altitudePresets"),

    btnPinRef: document.getElementById("btnPinRef"),
    btnPinRefLabel: document.getElementById("btnPinRefLabel"),
    btnClearRef: document.getElementById("btnClearRef"),
    btnReset: document.getElementById("btnReset"),
    btnExport: document.getElementById("btnExport"),

    comparisonBanner: document.getElementById("comparisonBanner"),
    compRefSummary: document.getElementById("compRefSummary"),
    compMetrics: document.getElementById("compMetrics"),
    legendRefItem: document.getElementById("legendRefItem"),

    badgeAltZone: document.getElementById("badgeAltZone"),
    badgeRhoPct: document.getElementById("badgeRhoPct"),
    badgeRegime: document.getElementById("badgeRegime"),

    chkStreamlines: document.getElementById("chkStreamlines"),
    chkParticles: document.getElementById("chkParticles"),
    chkWake: document.getElementById("chkWake"),
    chkVectors: document.getElementById("chkVectors"),
  };

  const tunnel = new WindTunnelRenderer(document.getElementById("windTunnelCanvas"));

  const charts = {
    fuerzaVel: new InteractiveChart(document.getElementById("chartFuerzaVel"), {
      title: "Fuerza de Arrastre vs Velocidad",
      xLabel: "Velocidad del ciclista (km/h)",
      xShort: "Vel",
      xUnit: "km/h",
      yShort: "F_D",
      yUnit: "N",
      color: "#38bdf8",
      fillTop: "rgba(56, 189, 248, 0.24)",
      zeroBase: true,
    }),
    potenciaVel: new InteractiveChart(document.getElementById("chartPotenciaVel"), {
      title: "Potencia Requerida vs Velocidad",
      xLabel: "Velocidad del ciclista (km/h)",
      xShort: "Vel",
      xUnit: "km/h",
      yShort: "P_D",
      yUnit: "W",
      color: "#fb923c",
      fillTop: "rgba(251, 146, 60, 0.24)",
      zeroBase: true,
    }),
    fuerzaAlt: new InteractiveChart(document.getElementById("chartFuerzaAlt"), {
      title: "Fuerza de Arrastre vs Altitud",
      xLabel: "Altitud (m)",
      xShort: "Alt",
      xUnit: "m",
      yShort: "F_D",
      yUnit: "N",
      color: "#34d399",
      fillTop: "rgba(52, 211, 153, 0.22)",
      zeroBase: false,
    }),
    potenciaAlt: new InteractiveChart(document.getElementById("chartPotenciaAlt"), {
      title: "Potencia Requerida vs Altitud",
      xLabel: "Altitud (m)",
      xShort: "Alt",
      xUnit: "m",
      yShort: "P_D",
      yUnit: "W",
      color: "#a78bfa",
      fillTop: "rgba(167, 139, 250, 0.22)",
      zeroBase: false,
    }),
    rhoAlt: new InteractiveChart(document.getElementById("chartRhoAlt"), {
      title: "Densidad del Aire (ρ) vs Altitud",
      xLabel: "Altitud (m)",
      xShort: "Alt",
      xUnit: "m",
      yShort: "ρ",
      yUnit: "kg/m³",
      color: "#22d3ee",
      fillTop: "rgba(34, 211, 238, 0.22)",
      zeroBase: false,
    }),
    presionAlt: new InteractiveChart(document.getElementById("chartPresionAlt"), {
      title: "Presión Atmosférica (p) vs Altitud",
      xLabel: "Altitud (m)",
      xShort: "Alt",
      xUnit: "m",
      yShort: "p",
      yUnit: "hPa",
      color: "#60a5fa",
      fillTop: "rgba(96, 165, 250, 0.22)",
      zeroBase: false,
    }),
    tempAlt: new InteractiveChart(document.getElementById("chartTempAlt"), {
      title: "Temperatura (T) vs Altitud",
      xLabel: "Altitud (m)",
      xShort: "Alt",
      xUnit: "m",
      yShort: "T",
      yUnit: "°C",
      color: "#fbbf24",
      fillTop: "rgba(251, 191, 36, 0.20)",
      zeroBase: false,
    }),
    muAlt: new InteractiveChart(document.getElementById("chartMuAlt"), {
      title: "Viscosidad Dinámica (μ) vs Altitud",
      xLabel: "Altitud (m)",
      xShort: "Alt",
      xUnit: "m",
      yShort: "μ",
      yUnit: "Pa·s",
      color: "#f472b6",
      fillTop: "rgba(244, 114, 182, 0.20)",
      zeroBase: false,
      scientific: true,
    }),
  };

  function syncSlidersFromParams() {
    els.sliderAltitud.value = params.altitud;
    els.sliderVelocidad.value = params.velocidad_kmh;
    els.sliderArea.value = params.area;
    els.sliderCD.value = params.cd;
    els.sliderLongitud.value = params.longitud;
    els.sliderViento.value = params.viento_kmh;
    updateSliderLabels();
  }

  function updateSliderLabels() {
    els.valAltitud.textContent = Math.round(params.altitud).toString();
    els.valVelocidad.textContent = params.velocidad_kmh.toFixed(1);
    els.valArea.textContent = params.area.toFixed(2);
    els.valCD.textContent = params.cd.toFixed(2);
    els.valLongitud.textContent = params.longitud.toFixed(2);
    const w = Math.round(params.viento_kmh);
    els.valViento.textContent = w > 0 ? `+${w}` : `${w}`;
    els.tagViento.textContent = w === 0 ? "(Calma)" : w > 0 ? "(En contra)" : "(A favor)";

    const query = new URLSearchParams(params).toString();
    els.btnExport.href = `/api/export.csv?${query}`;

    highlightActivePresets();
  }

  function highlightActivePresets() {
    document.querySelectorAll(".preset-btn").forEach((btn) => {
      const p = postures.find((x) => x.id === btn.dataset.id);
      if (!p) return;
      const match =
        Math.abs(p.area - params.area) < 0.005 &&
        Math.abs(p.cd - params.cd) < 0.005;
      btn.classList.toggle("active", match);
    });

    document.querySelectorAll(".alt-pill").forEach((btn) => {
      const alt = Number(btn.dataset.altitud);
      btn.classList.toggle("active", Math.abs(alt - params.altitud) < 1);
    });
  }

  function altitudeZoneLabel(alt) {
    if (alt < 400) return `${Math.round(alt)} m · Costa ecuatoriana / Nivel del mar`;
    if (alt < 1800) return `${Math.round(alt)} m · Valle tropical / Baja montaña`;
    if (alt < 3100) return `${Math.round(alt)} m · Altiplano andino`;
    if (alt < 4100) return `${Math.round(alt)} m · Páramo de alta montaña`;
    if (alt < 4500) return `${Math.round(alt)} m · Base volcánica (Chimborazo)`;
    return `${Math.round(alt)} m · Cumbre extrema`;
  }

  function renderTelemetry(data) {
    latestData = data;
    const a = data.actual;

    tunnel.setState(a);

    // Badges superiores del túnel
    els.badgeAltZone.textContent = altitudeZoneLabel(a.altitud);
    els.badgeRhoPct.textContent = `${a.densidad_rel_mar_pct.toFixed(1)}% densidad del mar`;
    els.badgeRegime.textContent = `${a.regimen} (Re ${a.reynolds.toExponential(2)})`;

    // Tarjetas KPI
    document.getElementById("kpiDensidad").textContent = `${a.densidad.toFixed(4)} kg/m³`;
    document.getElementById("kpiDensidadSub").textContent = `${a.densidad_rel_mar_pct.toFixed(1)}% respecto a 0 m`;

    document.getElementById("kpiFuerza").textContent = `${a.fuerza.toFixed(2)} N`;
    document.getElementById("kpiFuerzaSub").textContent = `${(a.fuerza / 9.80665).toFixed(2)} kgf equivalentes`;

    document.getElementById("kpiPotencia").textContent = `${a.potencia.toFixed(1)} W`;
    document.getElementById("kpiPotenciaSub").textContent = `${a.potencia_hp.toFixed(4)} HP`;

    document.getElementById("kpiReynolds").textContent = a.reynolds.toExponential(2);
    document.getElementById("kpiReynoldsSub").textContent = `Régimen: ${a.regimen}`;

    document.getElementById("kpiTemp").textContent = `${a.temperatura_c.toFixed(2)} °C`;
    document.getElementById("kpiTempSub").textContent = `${a.temperatura_k.toFixed(2)} K (ISA)`;

    document.getElementById("kpiPresion").textContent = `${a.presion_hpa.toFixed(1)} hPa`;
    document.getElementById("kpiPresionSub").textContent = `${Math.round(a.presion_pa).toLocaleString("es-ES")} Pa (${a.presion_rel_mar_pct.toFixed(1)}%)`;

    document.getElementById("kpiMu").textContent = `${a.viscosidad_dinamica.toExponential(3)} Pa·s`;
    document.getElementById("kpiNuSub").textContent = `ν = ${a.viscosidad_cinematica.toExponential(3)} m²/s`;

    document.getElementById("kpiCdA").textContent = `${a.cda.toFixed(3)} m²`;
    document.getElementById("kpiVelRelSub").textContent = `v_rel = ${a.velocidad_relativa_kmh.toFixed(1)} km/h (${a.velocidad_relativa_ms.toFixed(2)} m/s)`;

    // Caja de ecuaciones con valores sustituidos
    document.getElementById("eqT").textContent = `${a.temperatura_k.toFixed(2)} K`;
    document.getElementById("eqP").textContent = `${a.presion_hpa.toFixed(1)} hPa`;
    document.getElementById("eqRho").textContent = `${a.densidad.toFixed(4)} kg/m³`;
    document.getElementById("eqRe").textContent = `${a.reynolds.toExponential(2)}`;
    document.getElementById("eqFD").textContent = `${a.fuerza.toFixed(2)} N`;
    document.getElementById("eqPD").textContent = `${a.potencia.toFixed(1)} W`;

    renderCharts(data);
    renderComparison();
  }

  function renderCharts(data) {
    const a = data.actual;
    const cv = data.curva_velocidad;
    const ca = data.curva_altitud;
    const ref = referenceData;

    charts.fuerzaVel.setData({
      x: cv.velocidades_kmh,
      y: cv.fuerza_n,
      pointX: a.velocidad_kmh,
      pointY: a.fuerza,
      subtitle: `h = ${Math.round(a.altitud)} m`,
      refX: ref ? ref.curva_velocidad.velocidades_kmh : null,
      refY: ref ? ref.curva_velocidad.fuerza_n : null,
    });

    charts.potenciaVel.setData({
      x: cv.velocidades_kmh,
      y: cv.potencia_w,
      pointX: a.velocidad_kmh,
      pointY: a.potencia,
      subtitle: `h = ${Math.round(a.altitud)} m`,
      refX: ref ? ref.curva_velocidad.velocidades_kmh : null,
      refY: ref ? ref.curva_velocidad.potencia_w : null,
    });

    charts.fuerzaAlt.setData({
      x: ca.altitudes_m,
      y: ca.fuerza_n,
      pointX: a.altitud,
      pointY: a.fuerza,
      subtitle: `v = ${a.velocidad_kmh.toFixed(1)} km/h`,
      refX: ref ? ref.curva_altitud.altitudes_m : null,
      refY: ref ? ref.curva_altitud.fuerza_n : null,
    });

    charts.potenciaAlt.setData({
      x: ca.altitudes_m,
      y: ca.potencia_w,
      pointX: a.altitud,
      pointY: a.potencia,
      subtitle: `v = ${a.velocidad_kmh.toFixed(1)} km/h`,
      refX: ref ? ref.curva_altitud.altitudes_m : null,
      refY: ref ? ref.curva_altitud.potencia_w : null,
    });

    charts.rhoAlt.setData({
      x: ca.altitudes_m,
      y: ca.densidad,
      pointX: a.altitud,
      pointY: a.densidad,
      subtitle: `Actual: ${a.densidad.toFixed(4)} kg/m³`,
    });

    charts.presionAlt.setData({
      x: ca.altitudes_m,
      y: ca.presion_hpa,
      pointX: a.altitud,
      pointY: a.presion_hpa,
      subtitle: `Actual: ${a.presion_hpa.toFixed(1)} hPa`,
    });

    charts.tempAlt.setData({
      x: ca.altitudes_m,
      y: ca.temperatura_c,
      pointX: a.altitud,
      pointY: a.temperatura_c,
      subtitle: `Actual: ${a.temperatura_c.toFixed(1)} °C`,
    });

    charts.muAlt.setData({
      x: ca.altitudes_m,
      y: ca.viscosidad_dinamica,
      pointX: a.altitud,
      pointY: a.viscosidad_dinamica,
      subtitle: `Actual: ${a.viscosidad_dinamica.toExponential(2)}`,
    });
  }

  function formatDelta(cur, ref, unit, decimals = 2) {
    const diff = cur - ref;
    const pct = ref !== 0 ? (diff / ref) * 100 : 0;
    const sign = diff >= 0 ? "+" : "";
    const cls = diff <= 0 ? "delta-down" : "delta-up";
    return `<strong class="${cls}">${sign}${diff.toFixed(decimals)} ${unit} (${sign}${pct.toFixed(1)}%)</strong>`;
  }

  function renderComparison() {
    if (!referenceData || !latestData) {
      els.comparisonBanner.classList.add("hidden");
      els.btnPinRef.classList.remove("active");
      els.btnPinRefLabel.textContent = "Fijar referencia";
      els.legendRefItem.style.display = "none";
      return;
    }

    const cur = latestData.actual;
    const ref = referenceData.actual;

    els.comparisonBanner.classList.remove("hidden");
    els.btnPinRef.classList.add("active");
    els.btnPinRefLabel.textContent = "Actualizar referencia";
    els.legendRefItem.style.display = "inline-flex";

    els.compRefSummary.textContent =
      `Ref: ${Math.round(ref.altitud)} m · ${ref.velocidad_kmh.toFixed(1)} km/h · CdA ${ref.cda.toFixed(3)} m²`;

    els.compMetrics.innerHTML = `
      <div class="comp-item">
        <span>Δ Densidad (ρ)</span>
        ${formatDelta(cur.densidad, ref.densidad, "kg/m³", 4)}
      </div>
      <div class="comp-item">
        <span>Δ Fuerza de arrastre (F_D)</span>
        ${formatDelta(cur.fuerza, ref.fuerza, "N", 2)}
      </div>
      <div class="comp-item">
        <span>Δ Potencia (P_D)</span>
        ${formatDelta(cur.potencia, ref.potencia, "W", 1)}
      </div>
      <div class="comp-item">
        <span>Δ Área efectiva (C_D·A)</span>
        ${formatDelta(cur.cda, ref.cda, "m²", 3)}
      </div>
    `;
  }

  async function requestSimulation() {
    if (fetchInFlight) {
      fetchQueued = true;
      return;
    }
    fetchInFlight = true;
    try {
      const query = new URLSearchParams(params).toString();
      const res = await fetch(`/api/simulate?${query}`);
      if (res.ok) {
        const data = await res.json();
        renderTelemetry(data);
      }
    } finally {
      fetchInFlight = false;
      if (fetchQueued) {
        fetchQueued = false;
        requestSimulation();
      }
    }
  }

  async function loadPresets() {
    const res = await fetch("/api/presets");
    if (!res.ok) return;
    const data = await res.json();
    postures = data.posturas || [];
    altitudes = data.altitudes || [];

    els.posturePresets.innerHTML = postures
      .map(
        (p) => `
      <button type="button" class="preset-btn" data-id="${p.id}" title="${p.descripcion}">
        <span class="preset-name">${p.nombre}</span>
        <span class="preset-meta">A ${p.area.toFixed(2)} m² · C_D ${p.cd.toFixed(2)}</span>
      </button>
    `
      )
      .join("");

    els.posturePresets.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = postures.find((x) => x.id === btn.dataset.id);
        if (!p) return;
        params.area = p.area;
        params.cd = p.cd;
        params.longitud = p.longitud;
        syncSlidersFromParams();
        requestSimulation();
      });
    });

    els.altitudePresets.innerHTML = altitudes
      .map(
        (a) => `
      <button type="button" class="alt-pill" data-altitud="${a.altitud}" title="${a.nota}">
        ${a.nombre} (${a.altitud} m)
      </button>
    `
      )
      .join("");

    els.altitudePresets.querySelectorAll(".alt-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        params.altitud = Number(btn.dataset.altitud);
        syncSlidersFromParams();
        requestSimulation();
      });
    });

    highlightActivePresets();
  }

  function bindEvents() {
    const sliderMap = [
      ["sliderAltitud", "altitud"],
      ["sliderVelocidad", "velocidad_kmh"],
      ["sliderArea", "area"],
      ["sliderCD", "cd"],
      ["sliderLongitud", "longitud"],
      ["sliderViento", "viento_kmh"],
    ];

    for (const [id, key] of sliderMap) {
      els[id].addEventListener("input", (e) => {
        params[key] = Number(e.target.value);
        updateSliderLabels();
        requestSimulation();
      });
    }

    const updateToggles = () => {
      tunnel.setToggles({
        streamlines: els.chkStreamlines.checked,
        particles: els.chkParticles.checked,
        wake: els.chkWake.checked,
        vectors: els.chkVectors.checked,
      });
    };
    [els.chkStreamlines, els.chkParticles, els.chkWake, els.chkVectors].forEach((chk) => {
      chk.addEventListener("change", updateToggles);
    });

    els.btnPinRef.addEventListener("click", () => {
      if (latestData) {
        referenceData = structuredClone(latestData);
        renderCharts(latestData);
        renderComparison();
      }
    });

    els.btnClearRef.addEventListener("click", () => {
      referenceData = null;
      if (latestData) {
        renderCharts(latestData);
      }
      renderComparison();
    });

    els.btnReset.addEventListener("click", () => {
      params = { ...DEFAULTS };
      syncSlidersFromParams();
      requestSimulation();
    });

    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab;
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        document.getElementById("tabAero").classList.toggle("hidden", activeTab !== "aero");
        document.getElementById("tabAtmo").classList.toggle("hidden", activeTab !== "atmo");

        // Reajustar tamaños de canvas tras mostrar el tab
        Object.values(charts).forEach((chart) => {
          chart.resize();
          chart.draw();
        });
      });
    });
  }

  async function init() {
    bindEvents();
    syncSlidersFromParams();
    await loadPresets();
    await requestSimulation();
  }

  init();
})();
