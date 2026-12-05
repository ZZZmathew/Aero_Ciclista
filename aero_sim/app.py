"""Aplicación web Flask para el Simulador de Resistencia Aerodinámica."""

from __future__ import annotations

import csv
import io
import mimetypes
from pathlib import Path
from typing import Any

from flask import Flask, Response, jsonify, render_template, request

from .physics import generar_curvas
from .presets import ALTITUDE_PRESETS, POSTURE_PRESETS

BASE_DIR = Path(__file__).resolve().parent.parent


def _ensure_safe_mimetypes() -> None:
    """Inicializa mimetypes de forma segura incluso si el registro está restringido."""
    if not mimetypes.inited:
        try:
            mimetypes.init()
        except PermissionError:
            db = mimetypes.MimeTypes()
            mimetypes._db = db  # type: ignore[attr-defined]
            mimetypes.types_map = db.types_map[1]
            mimetypes.types_map_strict = db.types_map[0]
            mimetypes.suffix_map = db.suffix_map
            mimetypes.encodings_map = db.encodings_map
            mimetypes.inited = True
    mimetypes.add_type("text/css", ".css")
    mimetypes.add_type("application/javascript", ".js")
    mimetypes.add_type("text/html", ".html")
    mimetypes.add_type("image/svg+xml", ".svg")


def _clamp_float(raw: Any, default: float, min_val: float, max_val: float) -> float:
    try:
        val = float(raw)
    except (TypeError, ValueError):
        return default
    return max(min_val, min(max_val, val))


def _parse_params(source: Any) -> dict[str, float]:
    return {
        "altitud": _clamp_float(source.get("altitud"), 3000.0, 0.0, 5000.0),
        "velocidad_kmh": _clamp_float(source.get("velocidad_kmh"), 40.0, 0.0, 60.0),
        "area": _clamp_float(source.get("area"), 0.40, 0.20, 0.60),
        "cd": _clamp_float(source.get("cd"), 0.90, 0.50, 1.20),
        "longitud": _clamp_float(source.get("longitud"), 1.70, 1.00, 2.00),
        "viento_kmh": _clamp_float(source.get("viento_kmh"), 0.0, -25.0, 25.0),
    }


def create_app() -> Flask:
    """Crea y configura la instancia de Flask."""
    _ensure_safe_mimetypes()
    app = Flask(
        __name__,
        template_folder=str(BASE_DIR / "templates"),
        static_folder=str(BASE_DIR / "static"),
    )

    @app.get("/")
    def index() -> str:
        return render_template("index.html")

    @app.get("/api/presets")
    def api_presets() -> Response:
        return jsonify({
            "posturas": POSTURE_PRESETS,
            "altitudes": ALTITUDE_PRESETS,
        })

    @app.get("/api/simulate")
    def api_simulate() -> Response:
        params = _parse_params(request.args)
        data = generar_curvas(**params, n_puntos=101)
        return jsonify(data)

    @app.get("/api/export.csv")
    def api_export_csv() -> Response:
        params = _parse_params(request.args)
        data = generar_curvas(**params, n_puntos=101)
        actual = data["actual"]
        cv = data["curva_velocidad"]
        ca = data["curva_altitud"]

        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["# Simulador de Resistencia Aerodinamica de un Ciclista"])
        writer.writerow([
            "Altitud_actual_m",
            "Velocidad_actual_kmh",
            "Area_m2",
            "CD",
            "Longitud_m",
            "Viento_kmh",
            "Densidad_kg_m3",
            "Viscosidad_Pa_s",
            "Reynolds",
            "Fuerza_N",
            "Potencia_W",
        ])
        writer.writerow([
            f"{actual['altitud']:.1f}",
            f"{actual['velocidad_kmh']:.2f}",
            f"{actual['area']:.3f}",
            f"{actual['cd']:.3f}",
            f"{actual['longitud']:.2f}",
            f"{actual['viento_kmh']:.2f}",
            f"{actual['densidad']:.5f}",
            f"{actual['viscosidad_dinamica']:.6e}",
            f"{actual['reynolds']:.2f}",
            f"{actual['fuerza']:.4f}",
            f"{actual['potencia']:.4f}",
        ])
        writer.writerow([])
        writer.writerow([
            "Barrido_Velocidad_kmh",
            "Fuerza_vs_Vel_N",
            "Potencia_vs_Vel_W",
            "Barrido_Altitud_m",
            "Fuerza_vs_Alt_N",
            "Potencia_vs_Alt_W",
            "Densidad_vs_Alt_kg_m3",
            "Presion_vs_Alt_hPa",
            "Temp_vs_Alt_C",
        ])

        for i in range(len(cv["velocidades_kmh"])):
            writer.writerow([
                cv["velocidades_kmh"][i],
                cv["fuerza_n"][i],
                cv["potencia_w"][i],
                ca["altitudes_m"][i],
                ca["fuerza_n"][i],
                ca["potencia_w"][i],
                ca["densidad"][i],
                ca["presion_hpa"][i],
                ca["temperatura_c"][i],
            ])

        csv_bytes = buf.getvalue()
        return Response(
            csv_bytes,
            mimetype="text/csv; charset=utf-8",
            headers={
                "Content-Disposition": "attachment; filename=simulacion_aerodinamica.csv"
            },
        )

    return app
