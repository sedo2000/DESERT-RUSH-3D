# DESERT RUSH 3D

A cinematic browser-based off-road racing game built with Three.js, Rapier 3D physics, Vite, and TypeScript.

## Features
- Rigid-body buggy physics with acceleration, braking, steering torque, tire grip, handbrake drift, gravity, and collision response.
- Procedural red-rock canyon, displaced desert terrain, layered rock formations, road mesh, distant mesas, and scattered boulders.
- Six checkpoint gates and a timed checkpoint run.
- Rival buggies, pooled tire-dust particles, synthesized engine tone, fog, soft shadows, ACES tone mapping, and bloom.
- Third-person chase, close chase, and cockpit-style camera modes (`C`).
- Responsive HUD, touch controls, pause/restart/finish screens, and vehicle recovery.

## Run locally
```bash
npm install
npm run dev
```

Production build:
```bash
npm run build
npm run preview
```

## Controls
| Action | Keyboard | Mobile |
|---|---|---|
| Accelerate | W / Arrow Up | GAS |
| Brake / reverse | S / Arrow Down | BRAKE |
| Steer | A / D or Arrow keys | Left / Right |
| Handbrake | Space | — |
| Change camera | C | — |
| Pause | Esc | Pause icon |

Play in landscape orientation.

## Graphics
Procedural terrain displacement, PBR materials, soft directional shadows, hemisphere lighting, exponential distance fog, pooled dust particles, emissive lamps, ACES filmic tone mapping, and restrained bloom. Water caustics are intentionally excluded from the dry canyon environment.

## Physics note
The buggy uses Rapier rigid-body collision physics with a custom arcade/off-road force model. It is an extensible indie web-game foundation, not a claim of AAA production fidelity or a full four-wheel suspension solver.
