# AI-Guided Workout Engine

An interactive, AI-guided workout engine powered by a structured **OpenUI** rendering protocol, client-side state navigation, live workout timers, and a local browser test harness.

## Preview

| Start Screen | Active Workout State |
| :---: | :---: |
| <img src="evidence/screenshots/01-start.png" alt="Start Screen" width="420"/> | <img src="evidence/screenshots/02-workout-state.png" alt="Active Workout State" width="420"/> |

<details>
<summary><strong>View Mobile Layout</strong></summary>
<br>
<img src="evidence/screenshots/03-mobile.png" alt="Mobile View" width="280"/>
</details>

## Overview

This project implements an end-to-end guided workout flow where structured model outputs are parsed, validated, and rendered into interactive browser components. It runs locally with no external API keys required via a built-in mock transport, while supporting optional live model adapters.

### Key Features

* **Structured OpenUI Protocol:** Custom parser, component registry, schema validation, and serialization in `src/shared/openui/` for translating AI responses into UI components.
* **Interactive Workout Flow:** Multi-step navigation (`next` / `back`), live state updates, and integrated workout timers.
* **Skill-Driven Interaction:** Prompt context and workout interaction logic separated cleanly into `skills/workout.md` and `prompts/` so instructions hot-reload on the next request.
* **Zero-Config Local Harness:** Runs out of the box in Mock mode (supporting `/demo`, `next`, `back`, and value updates) with optional adapter support for OpenAI and Claude.
* **Automated E2E Verification:** Browser-level test coverage powered by Playwright against a local mock server.

## Tech Stack

* **Runtime & Language:** Node.js (22.18+), TypeScript
* **Frontend:** Browser renderers & structured OpenUI components
* **Testing:** Playwright

## Getting Started

### Prerequisites

* [Node.js](https://nodejs.org/) `22.18` or later
* `npm`

### Run Locally

```bash
npm ci --ignore-scripts
npm start
```

Open **`[http://127.0.0.1:4319](http://127.0.0.1:4319)`** in your browser. Press `Ctrl+C` to stop the server. To use a custom port, set `PORT` in a local `.env` file (see `.env.example`).

> **Note:** The app starts in **Mock mode** by default—no API keys or accounts are needed. Click **Load wiring sample** to inspect component examples, or try commands like `/demo`, `next`, `back`, and `change value to 6`.

### Development Notes

* Edits to `prompts/` and `skills/workout.md` load automatically on the next request.
* Changes under `src/` require a server restart and browser reload.

## Running Checks & Tests

Run type/build checks:

```bash
npm run check
```

Install Playwright Chromium and run the end-to-end UI test suite:

```bash
npx playwright install chromium
npm run test:ui
```

> The Playwright suite spins up a dedicated mock server on port `4320`. To use an already installed Chrome binary instead, set `PLAYWRIGHT_CHROME_PATH` to its absolute executable path.

## Project Structure

```text
├── src/
│   ├── shared/openui/   # Parser, component registry, validation, navigation, timers & serialization
│   ├── web/             # Browser renderers and presentation layer
│   └── server/          # Prompt loading, local HTTP server, mock & model adapters
├── skills/
│   └── workout.md       # Guided workout interaction instructions
├── prompts/             # Output protocol and current-turn context templates
├── examples/
│   └── wiring.openui    # Offline sample fixture demonstrating UI components
├── tests/               # Playwright E2E and harness tests
├── scripts/             # Utility and packaging scripts
└── evidence/
    └── screenshots/     # UI screenshots and visual captures
```

## Notes & Limitations

* Automated tests run against fake transports in Mock mode; live OpenAI and Claude API integrations have not been verified in this local harness.
* Keep API credentials out of source files and local run exports.
