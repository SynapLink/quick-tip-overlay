# Quick Tip Overlay v3

A Chrome MV3 extension that sends selected text to a configured provider from the context menu and displays a short response in a lightweight page overlay.

## Features

- Right-click selected text and choose **Ask**
- **Quick Ask shortcut**: select text and press `Alt+A` to ask without the context menu. Change the shortcut in Options (any key combination; shortcuts without Ctrl/Alt/Cmd must be pressed twice quickly) and turn it on or off from the popup. Also works on text selected inside text fields, except password fields
- Supports Gemini, OpenAI-compatible, Anthropic, xAI, and custom REST configurations
- Editable system prompt and prompt template with `{{selection}}`, `{{simpleWordLimit}}`, and `{{complexWordLimit}}` placeholders
- Optional **reference file**: attach a PDF or text document (`.txt`, `.md`, `.csv`, `.json`, ...) in settings and it is sent with every query as context. Text is prepended automatically, or placed wherever `{{fileContent}}` / `{{fileName}}` appear in the template; PDFs (up to 5 MB) are sent as native documents to Gemini, Claude, and OpenAI (not supported for xAI or custom endpoints). Stored in `chrome.storage.local`, text capped at 200k characters, and toggleable from the popup
- Gemini config exposes `system_instruction` and `generationConfig` (temperature, `maxOutputTokens`, `topP`); the key is sent in the `x-goog-api-key` header
- Gemini model settings panel: temperature, Top P, output length, stop sequences, thinking level, media resolution, safety threshold, grounding (Google Search, URL context, Maps), code execution, function calling, and structured JSON output
- Custom REST endpoints to any host; host access is requested on save
- **Load Models** fetches current model IDs from the provider's own `/models` endpoint (Gemini, OpenAI, Anthropic, xAI) into an autocomplete list, so you do not mistype or pick an outdated model
- Configurable model, response length, overlay position, duration, and color
- Optional fallback API key for rate-limit recovery, with a 20s request timeout
- Shadow DOM overlay to avoid page style conflicts
- Works on regular `http` and `https` websites, with on-demand injection fallback for already-open tabs
- Provider test action in settings
- Optional loading state and local request history
- Popup with quick toggles for enablement, copying, loading state, and history

Chrome does not allow extensions to inject scripts into browser-owned pages such as `chrome://`, the Chrome Web Store, or other extension pages.

## Development

Install dependencies:

```bash
npm install
```

Build:

```bash
npm run build
```

Watch:

```bash
npm run watch
```

Clean generated output:

```bash
npm run clean
```

## Load in Chrome

1. Build the extension.
2. Open `chrome://extensions/`.
3. Enable **Developer mode**.
4. Click **Load unpacked**.
5. Select this project directory.
6. Open extension options and configure a provider key.

## Project Layout

- `manifest.json`: MV3 extension manifest
- `background.ts`: context menu, settings, provider calls, and tab messaging
- `content/overlay.ts`: page overlay rendering
- `options.html`, `options.ts`, `options.css`: extension settings UI
- `icons/`: extension icons

## Packaging Notes

Do not commit private signing keys, `.crx` packages, generated zips, `dist/`, or `node_modules/`. The repository should contain source, lockfiles, icons, and documentation only.
