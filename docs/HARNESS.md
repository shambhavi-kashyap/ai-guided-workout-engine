# OpenUI Browser Harness

This document outlines the architecture of the local browser harness, OpenUI protocol, and server-side prompt loading.

## Architecture

* **Client-side OpenUI engine (`src/shared/openui/`):** Provides the declarative OpenUI parser, component signatures, screen document model, navigation state, timer ledger, and client event phrases.
* **Prompt & serialization layer (`src/server/prompt.ts`):** Loads the output protocol, generated component catalog, and `skills/workout.md` on each request, along with skill frontmatter parsing and statement serialization.
* **Validation & rendering:**
  * Component definitions live in `src/shared/openui/openui-library.ts`
  * Schema and prop validators live in `src/shared/openui/validate.ts`
  * Browser DOM renderers live in `src/web/components.ts`

## OpenUI Protocol

OpenUI is declarative data. Named statements persist across turns, and repeating a statement replaces its value. `root` identifies the ordered list of screens and the optional active cursor. The parser resolves references, validation checks allowed components and props, and trusted browser renderers build DOM elements.

Requests include conversation `messages`, the current `ui_state` program, and queued `client_events`. Responses return a `reply` string containing conversational text alongside complete `openui` fences. Builder tools expose this state for inspection, local patches, and run exports.

## Scope & Limitations

This local harness omits production accounts, databases, persistent memory, native mobile UI, audio synthesis, media workers, and external tools. `Cue` output is rendered as text, and completed responses are applied atomically rather than streamed.
