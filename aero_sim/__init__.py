"""Paquete de simulación aerodinámica y atmosférica para ciclismo."""

from .physics import (
    G,
    MU_0,
    R_AIRE,
    S,
    T_0,
    WATTS_PER_HP,
    calcular_aerodinamica,
    generar_curvas,
    propiedades_aire,
)
from .presets import ALTITUDE_PRESETS, POSTURE_PRESETS

__all__ = [
    "R_AIRE",
    "G",
    "MU_0",
    "T_0",
    "S",
    "WATTS_PER_HP",
    "propiedades_aire",
    "calcular_aerodinamica",
    "generar_curvas",
    "POSTURE_PRESETS",
    "ALTITUDE_PRESETS",
]
