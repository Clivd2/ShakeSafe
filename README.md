# ShakeSafe

An educational structural dynamics and earthquake-response simulator with an interactive procedural 3D residential neighborhood.

## Run locally

This is a static frontend project. From the project directory, start a local server:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

You can also use the VS Code Live Server extension.

## Notes

- The structural model, time integration, response analysis, and charts are retained from the supplied project.
- The city scene is generated procedurally with Three.js and provides three selectable structural examples: Parkline Residence, Terrace Tower, and Garden Court. Other buildings are visual context only.
- The selected building's floor-by-floor lateral animation is driven by the existing multi-degree-of-freedom simulation state.
- Three.js, Chart.js, Math.js, and Google Fonts are loaded from CDNs, so an internet connection is required when running locally.
- The model is educational and is not a substitute for a professional seismic assessment or building safety certification.
