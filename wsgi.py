"""Punto de entrada WSGI para despliegue en producción (Render / Gunicorn)."""

from aero_sim.app import create_app

app = create_app()
