/**
 * Túnel de Viento Virtual 2D en HTML5 Canvas.
 * Representa visualmente:
 *  - Ecosistema y atmósfera vivos según la altitud:
 *      * 0 m (Costa ecuatoriana): cielo cálido turquesa-dorado, sol costero, palmeras/colinas verdes y brisa marina
 *      * 1500-2800 m (Valles andinos): cielo luminoso, cordillera verde esmeralda y nubes suaves
 *      * 3700-4200 m (Páramo y Base del Chimborazo): arenal ocre/terracota, volcán nevado y luz alpina
 *      * 5000 m (Alta cumbre): cielo profundo violeta-índigo con horizonte dorado y estrellas
 *  - Postura dinámica del ciclista según Cd y Área frontal
 *  - Densidad de partículas proporcional a ρ
 *  - Líneas de corriente deflectadas y estela turbulenta trasera
 *  - Vector de fuerza aerodinámica F_D y giro de ruedas/pedaleo
 */
class WindTunnelRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.state = {
      altitud: 3000,
      velocidad_kmh: 40,
      velocidad_relativa_kmh: 40,
      viento_kmh: 0,
      area: 0.4,
      cd: 0.9,
      densidad: 0.909,
      densidad_rel_mar_pct: 74.2,
      reynolds: 1.0e6,
      fuerza: 25,
      potencia: 280,
      temperatura_c: -4.5,
      presion_hpa: 701.1,
    };

    this.toggles = {
      streamlines: true,
      particles: true,
      wake: true,
      vectors: true,
    };

    this.particles = [];
    this.wakeEddies = [];
    this.wheelAngle = 0;
    this.crankAngle = 0;
    this.roadOffset = 0;
    this.flowPhase = 0;
    this.lastTime = performance.now();

    this._initParticles(110);
    this._initWake(22);
    this.resize();
    window.addEventListener("resize", () => this.resize());
    requestAnimationFrame((t) => this._loop(t));
  }

  setState(newState) {
    Object.assign(this.state, newState);
  }

  setToggles(toggles) {
    Object.assign(this.toggles, toggles);
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(320, rect.width);
    this.height = Math.max(220, rect.height);
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _initParticles(count) {
    this.particles = [];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        size: 1.1 + Math.random() * 1.7,
        speedMul: 0.85 + Math.random() * 0.3,
        alpha: 0.35 + Math.random() * 0.55,
      });
    }
  }

  _initWake(count) {
    this.wakeEddies = [];
    for (let i = 0; i < count; i++) {
      this.wakeEddies.push({
        progress: Math.random(),
        yJitter: (Math.random() - 0.5) * 2,
        radius: 6 + Math.random() * 12,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  _lerp(a, b, t) {
    return a + (b - a) * Math.max(0, Math.min(1, t));
  }

  _lerpColor(c1, c2, t) {
    const k = Math.max(0, Math.min(1, t));
    const r = Math.round(this._lerp(c1[0], c2[0], k));
    const g = Math.round(this._lerp(c1[1], c2[1], k));
    const b = Math.round(this._lerp(c1[2], c2[2], k));
    return `rgb(${r}, ${g}, ${b})`;
  }

  _samplePalette(stops, altNorm) {
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (altNorm >= a.t && altNorm <= b.t) {
        const localT = (altNorm - a.t) / (b.t - a.t || 1);
        return this._lerpColor(a.c, b.c, localT);
      }
    }
    const last = stops[stops.length - 1].c;
    return `rgb(${last[0]}, ${last[1]}, ${last[2]})`;
  }

  _getPostureFactor() {
    // 0 = muy aero (Cd=0.55, A=0.22), 1 = muy erguido (Cd=1.15, A=0.56)
    const cdNorm = (this.state.cd - 0.55) / (1.15 - 0.55);
    const areaNorm = (this.state.area - 0.22) / (0.56 - 0.22);
    return Math.max(0, Math.min(1, 0.55 * cdNorm + 0.45 * areaNorm));
  }

  _drawAtmosphere(ctx, w, h, groundY) {
    const alt = this.state.altitud;
    const altNorm = Math.max(0, Math.min(1, alt / 5000));

    // Paletas ricas por altitud:
    // 0.00 (0m Costa) -> 0.35 (1750m Valle) -> 0.72 (3600m Páramo) -> 0.84 (4200m Chimborazo) -> 1.0 (5000m Cumbre)
    const skyTop = this._samplePalette(
      [
        { t: 0.0, c: [14, 116, 144] },   // Turquesa tropical luminoso
        { t: 0.35, c: [29, 98, 168] },   // Cielo andino vivo
        { t: 0.72, c: [38, 63, 122] },   // Cobalto de altura
        { t: 0.86, c: [43, 45, 98] },    // Índigo volcánico
        { t: 1.0, c: [26, 22, 62] },     // Violeta estratosférico
      ],
      altNorm
    );

    const skyMid = this._samplePalette(
      [
        { t: 0.0, c: [56, 178, 172] },   // Aguamarina cálida
        { t: 0.35, c: [84, 152, 189] },  // Azul suave
        { t: 0.72, c: [110, 126, 165] }, // Bruma de páramo
        { t: 0.86, c: [138, 108, 134] }, // Alpenglow violáceo
        { t: 1.0, c: [92, 66, 108] },    // Púrpura frío
      ],
      altNorm
    );

    const skyHorizon = this._samplePalette(
      [
        { t: 0.0, c: [253, 186, 116] },  // Brillo cálido dorado de costa
        { t: 0.35, c: [248, 212, 164] }, // Mañana tibia andina
        { t: 0.72, c: [236, 175, 116] }, // Ocre dorado de páramo
        { t: 0.86, c: [244, 152, 104] }, // Atardecer cálido en Chimborazo
        { t: 1.0, c: [217, 119, 87] },   // Horizonte coral alpino
      ],
      altNorm
    );

    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGrad.addColorStop(0, skyTop);
    skyGrad.addColorStop(0.58, skyMid);
    skyGrad.addColorStop(1, skyHorizon);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, groundY);

    // Sol cálido con halo suave (más alto en la costa, más bajo y limpio en altura)
    const sunX = w * 0.78;
    const sunY = this._lerp(56, 94, altNorm);
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 82);
    sunGlow.addColorStop(0, "rgba(254, 243, 199, 0.95)");
    sunGlow.addColorStop(0.3, "rgba(251, 191, 36, 0.35)");
    sunGlow.addColorStop(1, "rgba(251, 146, 60, 0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 82, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(254, 249, 195, 0.92)";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 16, 0, Math.PI * 2);
    ctx.fill();

    // Estrellas tenues solo en la franja superior a partir de 3800 m
    if (alt > 3800) {
      const starAlpha = ((alt - 3800) / 1200) * 0.65;
      ctx.fillStyle = `rgba(255, 251, 235, ${starAlpha.toFixed(2)})`;
      for (let i = 0; i < 24; i++) {
        const sx = ((i * 149.3) % 1) * w;
        const sy = ((i * 59.7) % 0.34) * groundY;
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
    }

    // Nubes cálidas / neblina suave
    ctx.fillStyle = `rgba(255, 247, 237, ${this._lerp(0.24, 0.1, altNorm).toFixed(2)})`;
    const drawCloud = (cx, cy, scale) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 18 * scale, 0, Math.PI * 2);
      ctx.arc(cx + 16 * scale, cy - 5 * scale, 22 * scale, 0, Math.PI * 2);
      ctx.arc(cx + 36 * scale, cy, 16 * scale, 0, Math.PI * 2);
      ctx.fill();
    };
    drawCloud(w * 0.19, 46 + altNorm * 12, 0.95);
    drawCloud(w * 0.56, 38 + altNorm * 16, 0.78);

    // Colinas / cordillera lejana con colores vivos por ecosistema
    const farTerrainColor = this._samplePalette(
      [
        { t: 0.0, c: [15, 118, 110] },   // Verde-turquesa costero
        { t: 0.35, c: [22, 101, 52] },   // Bosque húmedo andino
        { t: 0.72, c: [113, 94, 58] },   // Pajonal de páramo
        { t: 0.86, c: [124, 74, 54] },   // Roca volcánica rojiza (Chimborazo)
        { t: 1.0, c: [71, 58, 79] },     // Granito de alta cumbre
      ],
      altNorm
    );

    const nearTerrainColor = this._samplePalette(
      [
        { t: 0.0, c: [21, 128, 61] },    // Vegetación tropical viva
        { t: 0.35, c: [34, 115, 58] },   // Verde cafetalero
        { t: 0.72, c: [146, 112, 54] },  // Ocre dorado de altura
        { t: 0.86, c: [154, 92, 58] },   // El Arenal del Chimborazo (terracota/arena)
        { t: 1.0, c: [92, 74, 82] },     // Morrena glaciar
      ],
      altNorm
    );

    // Franja del océano en costa baja (< 600 m)
    if (alt < 600) {
      const seaAlpha = 1 - alt / 600;
      ctx.fillStyle = `rgba(14, 165, 233, ${(0.55 * seaAlpha).toFixed(2)})`;
      ctx.fillRect(0, groundY - 14, w, 14);
      ctx.fillStyle = `rgba(253, 230, 138, ${(0.45 * seaAlpha).toFixed(2)})`;
      ctx.fillRect(0, groundY - 4, w, 4);
    }

    // Cordillera trasera (incluye domo majestuoso del Chimborazo a partir de 2800 m)
    const peakBoost = altNorm * 38;
    ctx.fillStyle = farTerrainColor;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(w * 0.1, groundY - 36 - peakBoost * 0.5);
    ctx.lineTo(w * 0.24, groundY - 22);
    ctx.lineTo(w * 0.39, groundY - 82 - peakBoost * 1.05);
    ctx.lineTo(w * 0.54, groundY - 32);
    ctx.lineTo(w * 0.7, groundY - 64 - peakBoost * 0.75);
    ctx.lineTo(w * 0.86, groundY - 24);
    ctx.lineTo(w * 0.96, groundY - 48 - peakBoost * 0.45);
    ctx.lineTo(w, groundY - 18);
    ctx.lineTo(w, groundY);
    ctx.closePath();
    ctx.fill();

    // Casquete glaciar del Chimborazo / cumbres nevadas cuando altitud >= 2800 m
    if (alt >= 2800) {
      const snowAlpha = Math.min(0.92, 0.35 + (alt - 2800) / 2000);
      const peakX = w * 0.39;
      const peakY = groundY - 82 - peakBoost * 1.05;
      ctx.fillStyle = `rgba(255, 250, 245, ${snowAlpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(peakX, peakY);
      ctx.lineTo(peakX - 34, peakY + 32);
      ctx.lineTo(peakX - 14, peakY + 24);
      ctx.lineTo(peakX + 2, peakY + 34);
      ctx.lineTo(peakX + 18, peakY + 25);
      ctx.lineTo(peakX + 36, peakY + 33);
      ctx.closePath();
      ctx.fill();

      // Segundo pico nevado secundario
      const p2X = w * 0.7;
      const p2Y = groundY - 64 - peakBoost * 0.75;
      ctx.fillStyle = `rgba(254, 243, 199, ${(snowAlpha * 0.78).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(p2X, p2Y);
      ctx.lineTo(p2X - 20, p2Y + 20);
      ctx.lineTo(p2X + 2, p2Y + 16);
      ctx.lineTo(p2X + 22, p2Y + 21);
      ctx.closePath();
      ctx.fill();
    }

    // Lomas del primer plano
    ctx.fillStyle = nearTerrainColor;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.quadraticCurveTo(w * 0.16, groundY - 26, w * 0.34, groundY - 8);
    ctx.quadraticCurveTo(w * 0.56, groundY - 22, w * 0.78, groundY - 10);
    ctx.quadraticCurveTo(w * 0.91, groundY - 24, w, groundY - 9);
    ctx.lineTo(w, groundY);
    ctx.closePath();
    ctx.fill();

    // Palmeras costeras sutiles cerca del nivel del mar (< 700 m)
    if (alt < 700) {
      const palmAlpha = 1 - alt / 700;
      const drawPalm = (px, py, scale) => {
        ctx.save();
        ctx.globalAlpha = palmAlpha * 0.85;
        ctx.strokeStyle = "#451a03";
        ctx.lineWidth = 3 * scale;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + 4 * scale, py - 18 * scale, px + 8 * scale, py - 34 * scale);
        ctx.stroke();

        ctx.strokeStyle = "#16a34a";
        ctx.lineWidth = 2.2 * scale;
        const topX = px + 8 * scale;
        const topY = py - 34 * scale;
        for (const [dx, dy] of [[-14, -4], [-10, 6], [14, -3], [12, 7], [0, -11]]) {
          ctx.beginPath();
          ctx.moveTo(topX, topY);
          ctx.quadraticCurveTo(topX + dx * 0.6 * scale, topY + (dy - 4) * scale, topX + dx * scale, topY + dy * scale);
          ctx.stroke();
        }
        ctx.restore();
      };
      drawPalm(w * 0.14, groundY - 8, 0.95);
      drawPalm(w * 0.88, groundY - 9, 0.82);
    }

    // Rejilla sutil de instrumento del túnel
    ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 70; x < w; x += 68) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, groundY);
      ctx.stroke();
    }

    // Arcén colorido según el terreno + asfalto
    ctx.fillStyle = nearTerrainColor;
    ctx.fillRect(0, groundY - 3, w, 4);

    ctx.fillStyle = "#1c1e26";
    ctx.fillRect(0, groundY, w, h - groundY);

    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY + 1);
    ctx.lineTo(w, groundY + 1);
    ctx.stroke();

    // Marcas viales animadas según velocidad del ciclista
    const dashGap = 58;
    const dashLen = 26;
    const offset = this.roadOffset % dashGap;
    ctx.fillStyle = "rgba(253, 224, 71, 0.68)";
    for (let x = -offset; x < w; x += dashGap) {
      ctx.fillRect(x, groundY + 15, dashLen, 3);
    }

    // Altímetro lateral izquierdo
    const barX = 18;
    const barTop = 26;
    const barH = groundY - 46;
    ctx.fillStyle = "rgba(20, 22, 29, 0.72)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
    ctx.lineWidth = 1;
    ctx.fillRect(barX, barTop, 8, barH);
    ctx.strokeRect(barX, barTop, 8, barH);

    const markerY = barTop + barH * (1 - altNorm);
    const barGrad = ctx.createLinearGradient(0, barTop, 0, barTop + barH);
    barGrad.addColorStop(0, "#fb7185");
    barGrad.addColorStop(0.5, "#fbbf24");
    barGrad.addColorStop(1, "#34d399");
    ctx.fillStyle = barGrad;
    ctx.fillRect(barX, markerY, 8, barTop + barH - markerY);

    ctx.fillStyle = "#fffbeb";
    ctx.beginPath();
    ctx.arc(barX + 4, markerY, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(255, 251, 235, 0.88)";
    ctx.font = "600 10px Inter, Segoe UI, sans-serif";
    ctx.fillText("5 km", barX - 6, barTop - 7);
    ctx.fillText("0 m", barX - 4, barTop + barH + 13);
  }

  _drawStreamlines(ctx, w, groundY, bikeCenterX, riderTopY, posture) {
    if (!this.toggles.streamlines) return;
    const relSpeed = this.state.velocidad_relativa_kmh;
    if (relSpeed < 0.5) return;

    const lineCount = 7;
    const topStart = 28;
    const bottomEnd = groundY - 18;
    const stepY = (bottomEnd - topStart) / (lineCount - 1);

    const bodyFrontX = bikeCenterX + 46;
    const bodyBackX = bikeCenterX - 58;
    const crestY = riderTopY - 12;

    for (let i = 0; i < lineCount; i++) {
      const baseY = topStart + i * stepY;
      const affectsBody = baseY > crestY - 18 && baseY < groundY - 14;

      ctx.beginPath();
      ctx.moveTo(w, baseY);

      if (affectsBody) {
        const ratio = Math.max(0, (groundY - baseY) / (groundY - crestY + 12));
        const lift = (22 + posture * 18) * (0.35 + ratio * 0.65);
        const peakY = Math.max(16, baseY - lift);
        const wakeDrop = Math.sin(this.flowPhase * 2.2 + i) * (3 + posture * 5);

        ctx.lineTo(bodyFrontX + 55, baseY);
        ctx.bezierCurveTo(
          bodyFrontX + 18,
          baseY,
          bikeCenterX + 12,
          peakY,
          bikeCenterX - 10,
          peakY
        );
        ctx.bezierCurveTo(
          bodyBackX - 18,
          peakY + 4,
          bodyBackX - 65,
          baseY + wakeDrop,
          44,
          baseY + wakeDrop * 0.6
        );
      } else {
        ctx.lineTo(44, baseY);
      }

      ctx.strokeStyle = affectsBody
        ? "rgba(255, 251, 235, 0.52)"
        : "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = affectsBody ? 1.7 : 1.1;
      ctx.setLineDash([14, 10]);
      ctx.lineDashOffset = this.flowPhase * 42;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  _drawParticles(ctx, w, groundY) {
    if (!this.toggles.particles) return;
    const rhoRatio = Math.max(0.45, Math.min(1.05, this.state.densidad / 1.225));
    const activeCount = Math.floor(this.particles.length * rhoRatio);

    for (let i = 0; i < activeCount; i++) {
      const p = this.particles[i];
      const px = 44 + p.x * (w - 56);
      const py = 18 + p.y * (groundY - 30);
      const streak = Math.min(22, 2 + this.state.velocidad_relativa_kmh * 0.32);

      ctx.strokeStyle = `rgba(254, 240, 138, ${p.alpha * 0.72})`;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + streak, py);
      ctx.stroke();
    }
  }

  _drawWake(ctx, bikeCenterX, riderTopY, groundY, posture) {
    if (!this.toggles.wake) return;
    const relSpeed = this.state.velocidad_relativa_kmh;
    if (relSpeed < 2) return;

    const intensity = Math.min(1, (relSpeed / 55) * (0.55 + posture * 0.65));
    const originX = bikeCenterX - 38;
    const originY = (riderTopY + groundY) * 0.52;

    for (const eddy of this.wakeEddies) {
      const dist = eddy.progress * (145 + intensity * 120);
      const x = originX - dist;
      if (x < 42) continue;

      const spread = 16 + eddy.progress * (26 + posture * 28);
      const y = originY + eddy.yJitter * spread + Math.sin(this.flowPhase * 3 + eddy.phase) * 5;
      const alpha = (1 - eddy.progress) * 0.38 * intensity;

      ctx.strokeStyle = `rgba(251, 146, 60, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(
        x,
        y,
        eddy.radius * (0.6 + eddy.progress * 0.8),
        eddy.phase + this.flowPhase * 2.5,
        eddy.phase + this.flowPhase * 2.5 + Math.PI * 1.35
      );
      ctx.stroke();
    }
  }

  _drawCyclist(ctx, centerX, groundY, posture) {
    const wheelR = 29;
    const rearX = centerX - 44;
    const frontX = centerX + 44;
    const wheelY = groundY - wheelR;

    // Sombra bajo la bicicleta
    ctx.fillStyle = "rgba(9, 10, 15, 0.58)";
    ctx.beginPath();
    ctx.ellipse(centerX, groundY + 2, 68, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ruedas y radios
    const drawWheel = (wx, wy) => {
      ctx.strokeStyle = "#18181b";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(wx, wy, wheelR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(wx, wy, wheelR - 3.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(229, 231, 235, 0.58)";
      ctx.lineWidth = 1;
      for (let s = 0; s < 6; s++) {
        const ang = this.wheelAngle + (s * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + Math.cos(ang) * (wheelR - 4), wy + Math.sin(ang) * (wheelR - 4));
        ctx.stroke();
      }
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(wx, wy, 3.4, 0, Math.PI * 2);
      ctx.fill();
    };

    drawWheel(rearX, wheelY);
    drawWheel(frontX, wheelY);

    // Geometría del cuadro de ruta (dorado-lima deportivo)
    const bbX = centerX - 8;
    const bbY = wheelY + 3;
    const seatTubeTopX = centerX - 24;
    const seatTubeTopY = wheelY - 38;
    const headTubeTopX = centerX + 27;
    const headTubeTopY = wheelY - 39;

    ctx.strokeStyle = "#f59e0b";
    ctx.lineWidth = 3.4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(rearX, wheelY);
    ctx.lineTo(bbX, bbY);
    ctx.lineTo(seatTubeTopX, seatTubeTopY);
    ctx.lineTo(headTubeTopX, headTubeTopY);
    ctx.lineTo(bbX, bbY);
    ctx.moveTo(rearX, wheelY);
    ctx.lineTo(seatTubeTopX, seatTubeTopY);
    ctx.moveTo(headTubeTopX, headTubeTopY);
    ctx.lineTo(frontX, wheelY);
    ctx.stroke();

    // Tija, sillín y manillar
    const saddleX = seatTubeTopX - 4;
    const saddleY = seatTubeTopY - 12;
    ctx.strokeStyle = "#d4d4d8";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(seatTubeTopX, seatTubeTopY);
    ctx.lineTo(saddleX, saddleY);
    ctx.stroke();

    ctx.strokeStyle = "#18181b";
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(saddleX - 9, saddleY);
    ctx.lineTo(saddleX + 9, saddleY);
    ctx.stroke();

    const barX = headTubeTopX + 9;
    const barY = headTubeTopY - 8;
    ctx.strokeStyle = "#d4d4d8";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(headTubeTopX, headTubeTopY);
    ctx.lineTo(barX, barY);
    ctx.stroke();

    ctx.strokeStyle = "#27272a";
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(barX + 2, barY + 5, 6, -Math.PI * 0.5, Math.PI * 0.55);
    ctx.stroke();

    // Pierna y biela animada (culote oscuro + pierna cálida)
    const hipX = saddleX + 2;
    const hipY = saddleY - 3;
    const pedalX = bbX + Math.cos(this.crankAngle) * 12;
    const pedalY = bbY + Math.sin(this.crankAngle) * 12;
    const kneeX = (hipX + pedalX) * 0.5 + 10;
    const kneeY = (hipY + pedalY) * 0.5 - 6;

    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = 7.2;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(kneeX, kneeY);
    ctx.stroke();

    ctx.strokeStyle = "#fdba74";
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(kneeX, kneeY);
    ctx.lineTo(pedalX, pedalY);
    ctx.stroke();

    // Zapatilla naranja-coral
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(pedalX + 2, pedalY, 3.6, 0, Math.PI * 2);
    ctx.fill();

    // Postura del torso según Cd y A
    const torsoDeg = this._lerp(13, 66, posture);
    const torsoRad = (torsoDeg * Math.PI) / 180;
    const torsoLen = 44;

    const shoulderX = hipX + Math.cos(torsoRad) * torsoLen;
    const shoulderY = hipY - Math.sin(torsoRad) * torsoLen;

    // Maillot ciclista vibrante (coral / esmeralda / naranja)
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(hipX, hipY);
    ctx.lineTo(shoulderX, shoulderY);
    ctx.stroke();

    ctx.strokeStyle = "#fef08a";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hipX + Math.cos(torsoRad) * 12, hipY - Math.sin(torsoRad) * 12);
    ctx.lineTo(hipX + Math.cos(torsoRad) * 28, hipY - Math.sin(torsoRad) * 28);
    ctx.stroke();

    // Brazo
    const handX = posture < 0.2 ? barX + 12 : barX + 5;
    const handY = posture < 0.2 ? barY - 2 : posture < 0.5 ? barY + 9 : barY;
    const elbowX = (shoulderX + handX) * 0.5 - 4;
    const elbowY = (shoulderY + handY) * 0.5 + (posture < 0.3 ? 9 : 4);

    ctx.strokeStyle = "#fdba74";
    ctx.lineWidth = 4.8;
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(handX, handY);
    ctx.stroke();

    // Cabeza + casco verde menta / coral
    const headX = shoulderX + this._lerp(13, 6, posture);
    const headY = shoulderY - this._lerp(8, 14, posture);

    ctx.fillStyle = "#fed7aa";
    ctx.beginPath();
    ctx.arc(headX, headY, 8.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#10b981";
    ctx.beginPath();
    if (posture < 0.3) {
      ctx.moveTo(headX + 10, headY + 1);
      ctx.quadraticCurveTo(headX + 3, headY - 12, headX - 18, headY - 4);
      ctx.lineTo(headX - 8, headY + 2);
      ctx.closePath();
    } else {
      ctx.arc(headX, headY - 2, 9.6, Math.PI * 0.92, Math.PI * 2.08);
    }
    ctx.fill();

    return headY - 10;
  }

  _drawVectorsAndHud(ctx, w, groundY, bikeCenterX, riderTopY) {
    if (this.toggles.vectors && this.state.fuerza > 0.05) {
      const forceLen = Math.min(135, 22 + this.state.fuerza * 1.45);
      const fy = riderTopY + 36;
      const startX = bikeCenterX + 26;
      const endX = startX - forceLen;

      ctx.strokeStyle = "#fb7185";
      ctx.fillStyle = "#fb7185";
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(startX, fy);
      ctx.lineTo(endX, fy);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(endX - 9, fy);
      ctx.lineTo(endX + 2, fy - 5.5);
      ctx.lineTo(endX + 2, fy + 5.5);
      ctx.closePath();
      ctx.fill();

      ctx.font = "700 12px Inter, Segoe UI, sans-serif";
      ctx.fillText(`F_D = ${this.state.fuerza.toFixed(1)} N`, endX - 6, fy - 10);
    }

    ctx.fillStyle = "rgba(20, 21, 28, 0.78)";
    ctx.strokeStyle = "rgba(245, 158, 11, 0.48)";
    ctx.lineWidth = 1;
    const boxW = 228;
    const boxH = 68;
    const boxX = w - boxW - 14;
    const boxY = 14;
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, boxH, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#d4d4d8";
    ctx.font = "600 11px Inter, Segoe UI, sans-serif";
    ctx.fillText("FLUJO RELATIVO", boxX + 12, boxY + 18);

    ctx.fillStyle = "#fbbf24";
    ctx.font = "700 15px Inter, Segoe UI, sans-serif";
    ctx.fillText(`${this.state.velocidad_relativa_kmh.toFixed(1)} km/h`, boxX + 12, boxY + 38);

    ctx.fillStyle = "#e4e4e7";
    ctx.font = "500 11px Inter, Segoe UI, sans-serif";
    ctx.fillText(
      `ρ = ${this.state.densidad.toFixed(3)} kg/m³ · T = ${this.state.temperatura_c.toFixed(1)} °C`,
      boxX + 12,
      boxY + 56
    );

    ctx.fillStyle = "#fde047";
    ctx.font = "700 12px Inter, Segoe UI, sans-serif";
    ctx.fillText(
      `P_D = ${this.state.potencia.toFixed(1)} W`,
      bikeCenterX - 38,
      groundY + 24
    );
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const vBikeMs = this.state.velocidad_kmh / 3.6;
    const vAirMs = this.state.velocidad_relativa_kmh / 3.6;

    this.wheelAngle += (vBikeMs / 0.34) * dt;
    this.crankAngle += (vBikeMs / 0.95) * dt;
    this.roadOffset += vBikeMs * 24 * dt;
    this.flowPhase += (0.8 + vAirMs * 0.25) * dt;

    for (const p of this.particles) {
      p.x -= (0.08 + vAirMs * 0.045) * p.speedMul * dt;
      if (p.x < 0) {
        p.x = 1;
        p.y = Math.random();
      }
    }

    for (const eddy of this.wakeEddies) {
      eddy.progress += (0.25 + vAirMs * 0.05) * dt;
      if (eddy.progress >= 1) {
        eddy.progress = 0;
        eddy.yJitter = (Math.random() - 0.5) * 2;
      }
    }

    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const groundY = h - 34;
    const bikeCenterX = w * 0.44;
    const posture = this._getPostureFactor();

    ctx.clearRect(0, 0, w, h);
    this._drawAtmosphere(ctx, w, h, groundY);
    this._drawParticles(ctx, w, groundY);
    const riderTopY = this._drawCyclist(ctx, bikeCenterX, groundY, posture);
    this._drawStreamlines(ctx, w, groundY, bikeCenterX, riderTopY, posture);
    this._drawWake(ctx, bikeCenterX, riderTopY, groundY, posture);
    this._drawVectorsAndHud(ctx, w, groundY, bikeCenterX, riderTopY);

    requestAnimationFrame((t) => this._loop(t));
  }
}
