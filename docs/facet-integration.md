# Facet integration handoff

Facet 0.8.0 is the selected kOA visual direction. This repository's integration profile is `konstellation`. The central owner is [kOA UI Design Definition](https://github.com/Rejean-McCormick/kOA-UI_Design-Definition); do not create a second palette or fork shared primitives.

## Source review (2026-12-07)

- Cohort: `svelte5-astro7`.
- Entry point: `src/styles/global.css`.
- Declared dependencies: `@astrojs/svelte` 9.0.1, `astro` 7.3.5, `svelte` 5.57.1.
- Status: source reviewed; no adapter runtime or visual migration certified.

## Adoption

Use the central `scripts/stage-consumer.py` to produce a pinned candidate bundle outside the checkout. Review the receipt and import scoped primitives into the existing host only after qualification. Keep existing routes, application state, language, authentication, accessibility and build tooling. Do not replace existing theme providers or install a second appearance authority. Run local typecheck/build, behavioral tests and representative Light/Dark/mobile visual comparisons. Semantic graphs retain exactly declared edges.

## Documentation

The [GitHub Wiki](https://github.com/Rejean-McCormick/Konstellation/wiki) remains the editorial source where present. Facet Pages is not yet activated; the central generator produces a candidate workflow once the actual immutable design commit is available. Verify public visibility, disclosure approval and Pages ownership before publishing. Do not enable a second publisher if this repository already owns a Pages site.
