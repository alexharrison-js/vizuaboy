# vizuaboy
Deepseek generated music visualization service that runs in a browser to help musicians create visual stuff to post their music to primarily visual platforms like insta or w/e

deepseeks readme:
# Vizuaboy — SEQUENCE / VISUAL

Audio-reactive visualizer and video exporter for MPC One exports, stems, mixdowns, and MIDI.

## Features

- Multi-source audio engine (Web Audio API + FFT)
- Optional MIDI import (Standard MIDI File parser)
- Visual modes:
  - Dashboard (Vector, Spectrum, Roll, Aux, Lanes, Keys)
  - 3D Terrain
  - Orbit / Scope
  - Spectral Bars
  - Particles
  - Y2K Matrix
  - Chromatic Prism
  - Point Cloud
  - Glitch Mosaic
  - Hybrid
  - Minimal
- **Background media distortion engine**: upload an image or short video and warp it live with:
  - Chromatic / Prism Warp
  - Audio Ripple / Melt
  - Glitch Slice Displacement
  - Pixel Sort / Shards
  - Particle Dissolve
  - Feedback Echo / Trail
  - Y2K CRT Distortion
- Export **one social-ready video file** (WebM with audio embedded) or a ZIP containing WebM + WAV
- Aspect ratios: 16:9, 9:16, 1:1
- Frame rates: 24 / 30 / 60 fps
- Quality: 2 / 5 / 8 Mbps

## Local development

No build step. Any static server works:

```bash
# Python
python3 -m http.server 8080

# Node
npx serve .