"""Modelo físico atmosférico (ISA) y aerodinámico para un ciclista."""

from __future__ import annotations

from typing import Any

import numpy as np
from numpy.typing import ArrayLike, NDArray

# Constantes físicas (Atmósfera Estándar Internacional y Sutherland)
R_AIRE: float = 287.05       # Constante específica del aire (J/(kg·K))
G: float = 9.80665           # Gravedad estándar (m/s²)
MU_0: float = 1.716e-5       # Viscosidad dinámica de referencia (Pa·s)
T_0: float = 273.15          # Temperatura de referencia (K)
S: float = 110.4             # Constante de Sutherland (K)
T_SEA_LEVEL: float = 288.15  # Temperatura ISA al nivel del mar (K)
P_SEA_LEVEL: float = 101325.0  # Presión ISA al nivel del mar (Pa)
LAPSE_RATE: float = 0.0065   # Gradiente térmico vertical troposférico (K/m)
BAROMETRIC_EXP: float = 5.25588
WATTS_PER_HP: float = 745.7


def propiedades_aire(
    altitud: float | ArrayLike,
) -> tuple[NDArray[np.float64], NDArray[np.float64], NDArray[np.float64], NDArray[np.float64], NDArray[np.float64]]:
    """Calcula propiedades atmosféricas del aire entre 0 y 5000 m.

    Soporta tanto valores escalares como arreglos NumPy.

    Retorna:
        Tupla `(T, p, rho, mu, nu)` donde:
        - `T`: Temperatura absoluta (K)
        - `p`: Presión atmosférica (Pa)
        - `rho`: Densidad del aire (kg/m³)
        - `mu`: Viscosidad dinámica por Sutherland (Pa·s)
        - `nu`: Viscosidad cinemática (m²/s)
    """
    h = np.asarray(altitud, dtype=np.float64)

    T = T_SEA_LEVEL - LAPSE_RATE * h
    p = P_SEA_LEVEL * (T / T_SEA_LEVEL) ** BAROMETRIC_EXP
    rho = p / (R_AIRE * T)
    mu = MU_0 * (T / T_0) ** 1.5 * ((T_0 + S) / (T + S))
    nu = mu / rho

    return T, p, rho, mu, nu


def clasificar_reynolds(reynolds: float) -> str:
    """Clasifica de manera orientativa el régimen de flujo externo."""
    if reynolds <= 0.0:
        return "Reposo"
    if reynolds < 2.0e5:
        return "Subcrítico"
    if reynolds < 5.0e5:
        return "Transición crítica"
    return "Turbulento desarrollado"


def calcular_aerodinamica(
    altitud: float,
    velocidad_kmh: float,
    area: float,
    cd: float,
    longitud: float,
    viento_kmh: float = 0.0,
) -> dict[str, Any]:
    """Calcula parámetros atmosféricos y aerodinámicos puntuales.

    Args:
        altitud: Altitud sobre el nivel del mar (m).
        velocidad_kmh: Velocidad de desplazamiento del ciclista (km/h).
        area: Área frontal proyectada (m²).
        cd: Coeficiente de arrastre aerodinámico (adimensional).
        longitud: Longitud característica para el número de Reynolds (m).
        viento_kmh: Componente de viento frontal positivo en contra / negativo a favor (km/h).
    """
    T, p, rho, mu, nu = propiedades_aire(altitud)
    _, p0, rho0, _, _ = propiedades_aire(0.0)

    v_ciclista_ms = max(0.0, float(velocidad_kmh)) / 3.6
    v_aire_rel_ms = max(0.0, float(velocidad_kmh) + float(viento_kmh)) / 3.6

    re = (float(rho) * v_aire_rel_ms * float(longitud)) / float(mu)
    fd = 0.5 * float(rho) * float(cd) * float(area) * (v_aire_rel_ms ** 2)
    pd = fd * v_ciclista_ms

    return {
        "altitud": float(altitud),
        "velocidad_kmh": float(velocidad_kmh),
        "velocidad_ms": float(v_ciclista_ms),
        "viento_kmh": float(viento_kmh),
        "velocidad_relativa_kmh": max(0.0, float(velocidad_kmh) + float(viento_kmh)),
        "velocidad_relativa_ms": float(v_aire_rel_ms),
        "area": float(area),
        "cd": float(cd),
        "cda": float(cd) * float(area),
        "longitud": float(longitud),
        "temperatura_k": float(T),
        "temperatura_c": float(T) - 273.15,
        "presion_pa": float(p),
        "presion_hpa": float(p) / 100.0,
        "presion_rel_mar_pct": (float(p) / float(p0)) * 100.0,
        "densidad": float(rho),
        "densidad_rel_mar_pct": (float(rho) / float(rho0)) * 100.0,
        "viscosidad_dinamica": float(mu),
        "viscosidad_cinematica": float(nu),
        "reynolds": float(re),
        "regimen": clasificar_reynolds(re),
        "fuerza": float(fd),
        "potencia": float(pd),
        "potencia_hp": float(pd) / WATTS_PER_HP,
    }


def generar_curvas(
    altitud: float,
    velocidad_kmh: float,
    area: float,
    cd: float,
    longitud: float,
    viento_kmh: float = 0.0,
    n_puntos: int = 101,
) -> dict[str, Any]:
    """Genera el estado actual y las series vectorizadas para graficar."""
    actual = calcular_aerodinamica(
        altitud=altitud,
        velocidad_kmh=velocidad_kmh,
        area=area,
        cd=cd,
        longitud=longitud,
        viento_kmh=viento_kmh,
    )

    velocidades = np.linspace(0.0, 60.0, n_puntos)
    altitudes = np.linspace(0.0, 5000.0, n_puntos)

    # Barrido de velocidad manteniendo altitud fija
    _, _, rho_h, _, _ = propiedades_aire(altitud)
    v_cic_ms = velocidades / 3.6
    v_rel_ms = np.maximum(0.0, velocidades + float(viento_kmh)) / 3.6
    fd_vel = 0.5 * float(rho_h) * float(cd) * float(area) * (v_rel_ms ** 2)
    pd_vel = fd_vel * v_cic_ms

    # Barrido de altitud manteniendo velocidad fija
    T_alt, p_alt, rho_alt, mu_alt, _ = propiedades_aire(altitudes)
    v_cte_cic_ms = max(0.0, float(velocidad_kmh)) / 3.6
    v_cte_rel_ms = max(0.0, float(velocidad_kmh) + float(viento_kmh)) / 3.6
    fd_alt = 0.5 * rho_alt * float(cd) * float(area) * (v_cte_rel_ms ** 2)
    pd_alt = fd_alt * v_cte_cic_ms

    return {
        "actual": actual,
        "curva_velocidad": {
            "velocidades_kmh": np.round(velocidades, 4).tolist(),
            "fuerza_n": np.round(fd_vel, 4).tolist(),
            "potencia_w": np.round(pd_vel, 4).tolist(),
        },
        "curva_altitud": {
            "altitudes_m": np.round(altitudes, 2).tolist(),
            "fuerza_n": np.round(fd_alt, 4).tolist(),
            "potencia_w": np.round(pd_alt, 4).tolist(),
            "densidad": np.round(rho_alt, 5).tolist(),
            "presion_hpa": np.round(p_alt / 100.0, 2).tolist(),
            "temperatura_c": np.round(T_alt - 273.15, 2).tolist(),
            "viscosidad_dinamica": mu_alt.tolist(),
        },
    }
