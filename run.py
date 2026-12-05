"""Punto de entrada para ejecutar el Simulador de Resistencia Aerodinámica."""

from __future__ import annotations

import argparse
import os
import threading
import webbrowser

from aero_sim.app import create_app


def resolve_server_config(
    host: str | None = None,
    port: int | None = None,
    no_browser: bool = False,
) -> tuple[str, int, bool]:
    """Resuelve host, puerto y apertura de navegador para entorno local o nube (Render)."""
    env_port = os.environ.get("PORT")
    is_cloud = bool(env_port or os.environ.get("RENDER"))

    resolved_host = host or ("0.0.0.0" if is_cloud else "127.0.0.1")
    resolved_port = port if port is not None else (int(env_port) if env_port else 5050)
    resolved_no_browser = no_browser or is_cloud

    return resolved_host, resolved_port, resolved_no_browser


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Simulador interactivo de resistencia aerodinámica para un ciclista."
    )
    parser.add_argument("--host", default=None, help="Dirección IP de escucha")
    parser.add_argument("--port", type=int, default=None, help="Puerto HTTP")
    parser.add_argument(
        "--no-browser",
        action="store_true",
        help="No abrir automáticamente el navegador al iniciar",
    )
    args = parser.parse_args()

    host, port, no_browser = resolve_server_config(
        host=args.host,
        port=args.port,
        no_browser=args.no_browser,
    )

    app = create_app()
    url = f"http://{host}:{port}"

    print("=" * 60)
    print("  AeroSim · Simulador de Resistencia Aerodinámica")
    print(f"  Servidor disponible en: {url}")
    print("=" * 60)

    if not no_browser:
        threading.Timer(0.9, lambda: webbrowser.open(url)).start()

    app.run(host=host, port=port, debug=False)


if __name__ == "__main__":
    main()
