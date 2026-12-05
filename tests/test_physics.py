"""Pruebas unitarias del modelo físico y de los endpoints HTTP."""

from __future__ import annotations

import math
import os
import unittest
from unittest.mock import patch

import numpy as np

from aero_sim.app import create_app
from aero_sim.physics import calcular_aerodinamica, generar_curvas, propiedades_aire
from run import resolve_server_config
import wsgi


class TestPhysicsModel(unittest.TestCase):
    def test_sea_level_isa(self) -> None:
        T, p, rho, mu, nu = propiedades_aire(0.0)
        self.assertAlmostEqual(float(T), 288.15, places=6)
        self.assertAlmostEqual(float(p), 101325.0, places=4)
        self.assertAlmostEqual(float(rho), 1.2250, places=3)
        self.assertGreater(float(mu), 1.7e-5)
        self.assertAlmostEqual(float(nu), float(mu) / float(rho), places=10)

    def test_vectorized_matches_scalar(self) -> None:
        altitudes = np.array([0.0, 1500.0, 3000.0, 5000.0])
        T_vec, p_vec, rho_vec, mu_vec, nu_vec = propiedades_aire(altitudes)
        for i, h in enumerate(altitudes):
            T_s, p_s, rho_s, mu_s, nu_s = propiedades_aire(float(h))
            self.assertAlmostEqual(float(T_vec[i]), float(T_s), places=10)
            self.assertAlmostEqual(float(p_vec[i]), float(p_s), places=8)
            self.assertAlmostEqual(float(rho_vec[i]), float(rho_s), places=10)
            self.assertAlmostEqual(float(mu_vec[i]), float(mu_s), places=12)
            self.assertAlmostEqual(float(nu_vec[i]), float(nu_s), places=12)

    def test_density_decreases_with_altitude(self) -> None:
        _, p0, rho0, _, _ = propiedades_aire(0.0)
        _, p3, rho3, _, _ = propiedades_aire(3000.0)
        _, p5, rho5, _, _ = propiedades_aire(5000.0)
        self.assertGreater(float(p0), float(p3))
        self.assertGreater(float(p3), float(p5))
        self.assertGreater(float(rho0), float(rho3))
        self.assertGreater(float(rho3), float(rho5))

    def test_power_scales_cubically_with_speed_no_wind(self) -> None:
        r20 = calcular_aerodinamica(3000.0, 20.0, 0.40, 0.90, 1.70, viento_kmh=0.0)
        r40 = calcular_aerodinamica(3000.0, 40.0, 0.40, 0.90, 1.70, viento_kmh=0.0)
        self.assertAlmostEqual(r40["fuerza"] / r20["fuerza"], 4.0, places=6)
        self.assertAlmostEqual(r40["potencia"] / r20["potencia"], 8.0, places=6)

    def test_reference_default_values(self) -> None:
        res = calcular_aerodinamica(3000.0, 40.0, 0.40, 0.90, 1.70)
        v_ms = 40.0 / 3.6
        expected_t = 288.15 - 0.0065 * 3000.0
        expected_p = 101325.0 * (expected_t / 288.15) ** 5.25588
        expected_rho = expected_p / (287.05 * expected_t)
        expected_fd = 0.5 * expected_rho * 0.90 * 0.40 * (v_ms ** 2)
        expected_pd = expected_fd * v_ms

        self.assertTrue(math.isclose(res["densidad"], expected_rho, rel_tol=1e-9))
        self.assertTrue(math.isclose(res["fuerza"], expected_fd, rel_tol=1e-9))
        self.assertTrue(math.isclose(res["potencia"], expected_pd, rel_tol=1e-9))

    def test_generar_curvas_lengths(self) -> None:
        curvas = generar_curvas(3000.0, 40.0, 0.40, 0.90, 1.70, n_puntos=51)
        self.assertEqual(len(curvas["curva_velocidad"]["velocidades_kmh"]), 51)
        self.assertEqual(len(curvas["curva_altitud"]["altitudes_m"]), 51)


class TestWebAPI(unittest.TestCase):
    def setUp(self) -> None:
        app = create_app()
        app.config["TESTING"] = True
        self.client = app.test_client()

    def test_index_loads(self) -> None:
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn(b"AeroSim", resp.data)

    def test_presets_endpoint(self) -> None:
        resp = self.client.get("/api/presets")
        self.assertEqual(resp.status_code, 200)
        payload = resp.get_json()
        self.assertGreaterEqual(len(payload["posturas"]), 4)
        self.assertGreaterEqual(len(payload["altitudes"]), 6)
        alt_values = {item["altitud"] for item in payload["altitudes"]}
        self.assertIn(0, alt_values)
        self.assertIn(4200, alt_values)

    def test_simulate_clamps_out_of_range(self) -> None:
        resp = self.client.get("/api/simulate?altitud=99999&velocidad_kmh=-10")
        self.assertEqual(resp.status_code, 200)
        payload = resp.get_json()
        self.assertEqual(payload["actual"]["altitud"], 5000.0)
        self.assertEqual(payload["actual"]["velocidad_kmh"], 0.0)

    def test_export_csv(self) -> None:
        resp = self.client.get("/api/export.csv?altitud=2640&velocidad_kmh=35")
        self.assertEqual(resp.status_code, 200)
        self.assertIn("text/csv", resp.content_type)
        self.assertIn(b"Densidad_kg_m3", resp.data)

    def test_static_assets_served(self) -> None:
        for asset in ("/static/css/styles.css", "/static/js/windtunnel.js", "/static/js/charts.js", "/static/js/app.js"):
            with self.client.get(asset) as resp:
                self.assertEqual(resp.status_code, 200, msg=f"Falló {asset}")

    def test_server_config_local_and_render(self) -> None:
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(resolve_server_config(), ("127.0.0.1", 5050, False))
        with patch.dict(os.environ, {"PORT": "10000"}, clear=True):
            self.assertEqual(resolve_server_config(), ("0.0.0.0", 10000, True))
        self.assertIsNotNone(wsgi.app)


if __name__ == "__main__":
    unittest.main()
