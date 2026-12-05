"""Preajustes de postura ciclista y escenarios de altitud reales."""

from __future__ import annotations

POSTURE_PRESETS: list[dict[str, object]] = [
    {
        "id": "erguido",
        "nombre": "Erguido (Paseo)",
        "descripcion": "Torso vertical y brazos relajados; máxima resistencia frontal.",
        "area": 0.54,
        "cd": 1.10,
        "longitud": 1.75,
        "torso_angle": 72,
    },
    {
        "id": "hoods",
        "nombre": "Manillar superior",
        "descripcion": "Postura estándar de ruta sobre las manetas (configuración base).",
        "area": 0.40,
        "cd": 0.90,
        "longitud": 1.70,
        "torso_angle": 46,
    },
    {
        "id": "drops",
        "nombre": "Agarre bajo (Drops)",
        "descripcion": "Codos flexionados y torso bajo para reducir CdA en llano o descenso.",
        "area": 0.32,
        "cd": 0.78,
        "longitud": 1.65,
        "torso_angle": 28,
    },
    {
        "id": "tt",
        "nombre": "Contrarreloj (Aero)",
        "descripcion": "Acoplado sobre extensiones con casco aero y mínima área frontal.",
        "area": 0.24,
        "cd": 0.62,
        "longitud": 1.60,
        "torso_angle": 14,
    },
]

ALTITUDE_PRESETS: list[dict[str, object]] = [
    {"id": "salinas", "nombre": "Salinas · Costa Ec.", "altitud": 0, "nota": "Costa ecuatoriana del Pacífico (0 msnm)"},
    {"id": "medellin", "nombre": "Medellín", "altitud": 1500, "nota": "Valle de Aburrá, Colombia"},
    {"id": "bogota", "nombre": "Bogotá", "altitud": 2640, "nota": "Altiplano cundiboyacense, Colombia"},
    {"id": "base_sim", "nombre": "Base simulador", "altitud": 3000, "nota": "Valor inicial de referencia"},
    {"id": "letras", "nombre": "Alto de Letras", "altitud": 3700, "nota": "Puerto mítico de Colombia"},
    {"id": "chimborazo", "nombre": "Base Chimborazo", "altitud": 4200, "nota": "El Arenal / Base del volcán Chimborazo, Ecuador"},
    {"id": "cumbre", "nombre": "Alta montaña", "altitud": 5000, "nota": "Límite troposférico del modelo"},
]
