# Folio

Minimalist Ebook, STEM/Finance & Sheet Music Reader.

![Folio Screenshot](docs/screenshot.png)

## Features

- **Personal Library** — Organize books by category with persistent local storage.
- **EPUB & PDF Support** — Read EPUBs (`epubjs`) and multi-page PDF spreads (`pdfjs-dist`), including STEM/finance texts and sheet music.
- **Math Rendering** — Clean mathematical typesetting with KaTeX.
- **Snipping & Overlay** — Capture regions of a page and save snips for quick reference.
- **Reader Toolbar & TOC** — Theme switching, table of contents drawer, and an integrated AI chat panel.
- **Desktop App** — Runs in the browser via Vite or as a standalone desktop app with Electron.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Document Rendering:** `epubjs`, `pdfjs-dist`, KaTeX, `jspdf`
- **Desktop:** Electron, `electron-builder`

## Getting Started

```bash
npm install
```

Run the web dev server:

```bash
npm run dev
```

Run as an Electron desktop app:

```bash
npm run electron:dev
```

Build for production:

```bash
npm run build
```
