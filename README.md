# METRO CITY 1000 — Open-World Action Sandbox

A modular, multi-file top-down open-world action & driving sandbox set in a massive **1,000 × 1,000 tile city (1,000,000 sectors / 48,000 × 48,000 px)** built with pure HTML5 Canvas, CSS3, and modular ES6 JavaScript.

## Folder Structure

```text
metro_city_1000/
├── index.html
├── README.md
├── css/
│   └── style.css
└── js/
    ├── config.js
    ├── world/
    │   └── mapGenerator.js
    ├── entities/
    │   ├── weapons.js
    │   ├── vehicles.js
    │   └── npcs.js
    ├── systems/
    │   ├── audio.js
    │   └── missions.js
    └── engine/
        ├── renderer.js
        └── game.js
```

## Key Features

- **1,000 × 1,000 Tile City (1,000,000 Sectors):** 6 distinct districts (*Downtown Financial*, *Northpoint Airbase*, *Industrial Foundry*, *Neon Harbor & Docks*, *Sunset Vinewood Hills*, and *Southside Barrio & Strip*), 50 hidden Quantum Data Cores, 24 Stunt Jump Ramps, and 18 Service Stations.
- **Interactive Satellite Map (`[M]`):** Full `1000 × 1000` live map overview with zoom, pan, district overlays, and click-to-set GPS waypoints.
- **9 Weapons + Frag Grenades (`[1-9]` / `[G]`):** Tactical Baton, 9mm Pistol, Heavy .50 Deagle, Micro SMG, Combat Pump Shotgun, M4A1 Carbine Rifle, LSR-90 Plasma Repeater, RPG-7 Rocket Launcher, and M82 Rail Sniper.
- **13 Vehicles + Arcade Drift Physics (`[E]` / `[SPACE]`):** Supercars (`Infernus V12`, `Banshee GT`, `Cheetah X-Proto`), Muscle & Tuners (`Dominator V8`, `Elegy Drift Spec`, `Sabre Turbo`), Service & Emergency (`Metro Taxi Cab`, `Metro Cruiser`, `SWAT Enforcer`, `Metro Ambulance`), Heavy (`Titan Hauler`), and the playable `Rhino Apex Tank` with a 120mm cannon.
- **Contract Missions (`[TAB]`) & Vehicle Side Jobs (`[J]`):** Story contracts plus dynamic Taxi Fare, Paramedic Rescue, and Vigilante Pursuit side jobs.
- **Procedural Web Audio Synthesizer (`[Q]`):** Zero external audio dependencies — synthesizes weapon fire, explosions, sirens, and 3 procedural radio stations (`Synthwave FM`, `West Coast Beats`, `Cyber Pulse Radio`).

## How to Run or Deploy to GitHub Pages

1. **Run Locally:** Unzip the archive and open `index.html` in any modern web browser.
2. **Deploy to GitHub Pages:** Upload the contents of the unzipped folder (keeping the `css/` and `js/` subfolders intact!) to the root of your GitHub repository.
