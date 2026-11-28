# STAGE Streaming Platform

A Netflix-style React 18 and TypeScript streaming demo with configurable Flagsmith experiment rails and metrics.

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Environment variables:

- `VITE_FLAGSMITH_ENVIRONMENT_ID`: Flagsmith environment key. Do not commit it.
- `VITE_METRICS_ENDPOINT`: optional endpoint that receives metric batches. Console output is used by default.

The supplied catalogue JSON files are stored in `src/data`.

## Experiment

The app reads the `dynamic_rails_experiment` Flagsmith variant (`treatment`, `control`, or default `outside`) and `experiment_config` JSON at login. Changing the Flagsmith allocation requires no redeploy.

See [Flagsmith setup](docs/FLAGSMITH_SETUP.md) and [metrics schema](docs/METRICS_SCHEMA.md).

## Validation

```bash
npm run build
npm test
npm run lint
```

## Bot simulator

```bash
cd tools/bot-simulator
npm install
npm run simulate -- --users 6000 --active 4000 --pool 1200
```

Set `METRICS_ENDPOINT` to POST generated events to an endpoint. Seeded randomness makes runs reproducible.
