/**
 * Gráficas interactivas en Canvas 2D sin dependencias externas.
 * Incluye punto de operación en vivo, curva de referencia opcional,
 * gradiente bajo la curva y crosshair interactivo al pasar el cursor.
 */
class InteractiveChart {
  constructor(canvas, config) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.config = config;
    this.series = null;
    this.refSeries = null;
    this.point = null;
    this.hoverIndex = null;

    this._bindEvents();
    this.resize();
    window.addEventListener("resize", () => {
      this.resize();
      this.draw();
    });
  }

  _bindEvents() {
    this.canvas.addEventListener("mousemove", (e) => {
      if (!this.series || !this.series.x.length) return;
      const rect = this.canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const pad = this._getPadding();
      const plotW = this.width - pad.left - pad.right;
      const rel = Math.max(0, Math.min(1, (mx - pad.left) / plotW));
      const idx = Math.round(rel * (this.series.x.length - 1));
      if (idx !== this.hoverIndex) {
        this.hoverIndex = idx;
        this.draw();
      }
    });

    this.canvas.addEventListener("mouseleave", () => {
      if (this.hoverIndex !== null) {
        this.hoverIndex = null;
        this.draw();
      }
    });
  }

  _getPadding() {
    return { top: 36, right: 20, bottom: 40, left: 60 };
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(240, rect.width);
    this.height = Math.max(180, rect.height);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  setData({ x, y, pointX, pointY, subtitle, refX = null, refY = null }) {
    this.series = { x, y };
    this.point = { x: pointX, y: pointY };
    this.subtitle = subtitle || "";
    this.refSeries = refX && refY ? { x: refX, y: refY } : null;
    this.draw();
  }

  _formatTick(val, scientific = false) {
    if (scientific) {
      return val.toExponential(2);
    }
    const abs = Math.abs(val);
    if (abs >= 1000) return val.toFixed(0);
    if (abs >= 100) return val.toFixed(0);
    if (abs >= 10) return val.toFixed(1);
    if (abs >= 1) return val.toFixed(2);
    return val.toFixed(3);
  }

  draw() {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    if (!this.series || !this.series.x.length) return;

    const pad = this._getPadding();
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    const xs = this.series.x;
    const ys = this.series.y;

    const xMin = xs[0];
    const xMax = xs[xs.length - 1];

    let allY = ys.slice();
    if (this.refSeries) {
      allY = allY.concat(this.refSeries.y);
    }
    if (this.point) {
      allY.push(this.point.y);
    }

    let yMin = Math.min(...allY);
    let yMax = Math.max(...allY);
    if (this.config.zeroBase && yMin > 0) {
      yMin = 0;
    }
    const span = yMax - yMin;
    if (span < 1e-12) {
      yMin -= 1;
      yMax += 1;
    } else {
      yMax += span * 0.1;
      if (!this.config.zeroBase) yMin -= span * 0.08;
    }

    const toPxX = (xv) => pad.left + ((xv - xMin) / (xMax - xMin || 1)) * plotW;
    const toPxY = (yv) => pad.top + plotH - ((yv - yMin) / (yMax - yMin || 1)) * plotH;

    // Título y subtítulo
    ctx.fillStyle = "#f1f5f9";
    ctx.font = "700 13px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(this.config.title, 14, 21);

    if (this.subtitle) {
      ctx.fillStyle = "#94a3b8";
      ctx.font = "500 11px Inter, Segoe UI, sans-serif";
      ctx.textAlign = "right";
      ctx.fillText(this.subtitle, w - 14, 21);
    }

    // Rejilla horizontal y etiquetas Y
    const yTicks = 4;
    ctx.font = "500 10.5px Inter, Segoe UI, sans-serif";
    for (let i = 0; i <= yTicks; i++) {
      const val = yMin + (i / yTicks) * (yMax - yMin);
      const py = toPxY(val);

      ctx.strokeStyle = i === 0 ? "rgba(71, 85, 105, 0.7)" : "rgba(51, 65, 85, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, py);
      ctx.lineTo(pad.left + plotW, py);
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.textAlign = "right";
      ctx.fillText(this._formatTick(val, this.config.scientific), pad.left - 7, py + 3.5);
    }

    // Rejilla vertical y etiquetas X
    const xTicks = 5;
    for (let i = 0; i <= xTicks; i++) {
      const val = xMin + (i / xTicks) * (xMax - xMin);
      const px = toPxX(val);

      ctx.strokeStyle = i === 0 ? "rgba(71, 85, 105, 0.7)" : "rgba(51, 65, 85, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, pad.top);
      ctx.lineTo(px, pad.top + plotH);
      ctx.stroke();

      ctx.fillStyle = "#94a3b8";
      ctx.textAlign = "center";
      ctx.fillText(Math.round(val).toString(), px, pad.top + plotH + 15);
    }

    // Etiqueta eje X
    ctx.fillStyle = "#64748b";
    ctx.font = "600 10.5px Inter, Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(this.config.xLabel, pad.left + plotW / 2, h - 7);

    // Curva de referencia (si existe)
    if (this.refSeries) {
      ctx.save();
      ctx.strokeStyle = "rgba(251, 191, 36, 0.78)";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      for (let i = 0; i < this.refSeries.x.length; i++) {
        const px = toPxX(this.refSeries.x[i]);
        const py = toPxY(this.refSeries.y[i]);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Relleno sutil bajo la curva principal
    const areaGrad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
    areaGrad.addColorStop(0, this.config.fillTop);
    areaGrad.addColorStop(1, "rgba(12, 19, 34, 0)");

    ctx.beginPath();
    for (let i = 0; i < xs.length; i++) {
      const px = toPxX(xs[i]);
      const py = toPxY(ys[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.lineTo(toPxX(xs[xs.length - 1]), pad.top + plotH);
    ctx.lineTo(toPxX(xs[0]), pad.top + plotH);
    ctx.closePath();
    ctx.fillStyle = areaGrad;
    ctx.fill();

    // Línea principal
    ctx.strokeStyle = this.config.color;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < xs.length; i++) {
      const px = toPxX(xs[i]);
      const py = toPxY(ys[i]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Punto de operación actual
    if (this.point) {
      const cx = toPxX(this.point.x);
      const cy = toPxY(this.point.y);

      ctx.strokeStyle = "rgba(244, 63, 94, 0.35)";
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, pad.top + plotH);
      ctx.lineTo(cx, cy);
      ctx.lineTo(pad.left, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(244, 63, 94, 0.25)";
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#f43f5e";
      ctx.strokeStyle = "#fff1f2";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Crosshair y tooltip al pasar el mouse
    if (this.hoverIndex !== null && this.hoverIndex < xs.length) {
      const hx = xs[this.hoverIndex];
      const hy = ys[this.hoverIndex];
      const px = toPxX(hx);
      const py = toPxY(hy);

      ctx.strokeStyle = "rgba(226, 232, 240, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px, pad.top);
      ctx.lineTo(px, pad.top + plotH);
      ctx.stroke();

      ctx.fillStyle = this.config.color;
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();

      const lines = [
        `${this.config.xShort}: ${this._formatTick(hx)} ${this.config.xUnit}`,
        `${this.config.yShort}: ${this._formatTick(hy, this.config.scientific)} ${this.config.yUnit}`,
      ];
      if (this.refSeries && this.refSeries.y[this.hoverIndex] !== undefined) {
        lines.push(
          `Ref: ${this._formatTick(this.refSeries.y[this.hoverIndex], this.config.scientific)} ${this.config.yUnit}`
        );
      }

      ctx.font = "600 11px Inter, Segoe UI, sans-serif";
      const boxW = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 18;
      const boxH = lines.length * 16 + 12;
      let tipX = px + 10;
      if (tipX + boxW > w - 8) tipX = px - boxW - 10;
      let tipY = Math.max(pad.top + 4, Math.min(py - boxH / 2, pad.top + plotH - boxH - 4));

      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.strokeStyle = "rgba(71, 85, 105, 0.85)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(tipX, tipY, boxW, boxH, 7);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = "left";
      lines.forEach((line, idx) => {
        ctx.fillStyle = idx === 2 ? "#fbbf24" : idx === 1 ? this.config.color : "#e2e8f0";
        ctx.fillText(line, tipX + 9, tipY + 17 + idx * 16);
      });
    }
  }
}
