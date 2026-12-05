# AeroSim · Simulador Interactivo de Resistencia Aerodinámica de un Ciclista

Aplicación web interactiva construida desde cero en Python (Flask + NumPy) y HTML5 Canvas para estudiar la dinámica de fluidos aplicada a un ciclista en un rango troposférico de **0 a 5000 metros** de altitud.

## Características principales

- **Túnel de viento virtual animado (60 FPS):**
  - Fondo atmosférico dinámico según la altitud (cielo costero a alta montaña) con altímetro lateral.
  - Silueta articulada del ciclista que ajusta su ángulo de torso y casco según el área frontal ($A$) y el coeficiente $C_D$.
  - Visualización de líneas de corriente, densidad de partículas proporcional a $\rho$, estela turbulenta y vector de fuerza $F_D$.
- **Controles en tiempo real y preajustes:**
  - Sliders continuos para altitud, velocidad, área frontal, $C_D$, longitud característica y viento relativo.
  - Preajustes de postura ciclista (*Erguido*, *Manillar superior*, *Drops*, *Contrarreloj*) y altitudes reales (*Nivel del mar*, *Medellín*, *Bogotá*, *Alto de Letras*, *5000 m*).
- **Comparación A/B ("Fijar referencia"):**
  - Permite fijar cualquier configuración (por ejemplo, 0 m) y visualizar en tiempo real la diferencia absoluta y porcentual en $\rho$, $F_D$, $P_D$ y $C_D \cdot A$, junto con curvas punteadas comparativas.
- **Gráficas interactivas con inspección por cursor:**
  - *Curvas Aerodinámicas:* $F_D$ vs Velocidad, $P_D$ vs Velocidad, $F_D$ vs Altitud y $P_D$ vs Altitud.
  - *Perfil Atmosférico:* Densidad ($\rho$), Presión ($p$), Temperatura ($T$) y Viscosidad ($\mu$) vs Altitud.
- **Exportación CSV:** Descarga el estado actual y las series completas desde el botón **Exportar CSV**.

## Estructura del proyecto

```text
aero_ciclista_sim/
├── aero_sim/
│   ├── __init__.py
│   ├── physics.py      # Modelo atmosférico ISA, Sutherland y aerodinámica
│   ├── presets.py      # Preajustes de postura y altitud
│   └── app.py          # Servidor Flask y API REST (/api/simulate, /api/presets, /api/export.csv)
├── static/
│   ├── css/styles.css
│   └── js/
│       ├── windtunnel.js
│       ├── charts.js
│       └── app.js
├── templates/
│   └── index.html
├── tests/
│   └── test_physics.py
├── requirements.txt
├── run.py
└── README.md
```

## Ejecución

1. Instala dependencias (si no están ya instaladas):
   ```bash
   pip install -r requirements.txt
   ```
2. Inicia el simulador:
   ```bash
   python run.py
   ```
   Se abrirá automáticamente en `http://127.0.0.1:5050` (puedes cambiar el puerto con `--port 8080` o desactivar la apertura del navegador con `--no-browser`).

## Pruebas

```bash
python -m unittest discover -s tests -v
```
