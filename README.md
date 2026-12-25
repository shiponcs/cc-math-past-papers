# Past Paper Navigator

Static web app (no build step) for browsing topical past-paper questions and mark schemes.

## Run
    python3 -m http.server 8000 -d public     # then open http://localhost:8000

## Test
    node --test tests/*.test.mjs

## Keyboard shortcuts
J/K move (also ↑/↓ in the list, ←/→ in the reader) · Enter open · M mark scheme · D done · S star · R review ·
/ search · Esc back

## Add more papers
    python3 tools/ingest.py path/to/new-pastopic-file.pdf [more.pdf ...]

Needs `poppler-utils` (pdftotext, pdfimages, pdftohtml). The script reads the subject code and topic from the PDF
title, splits it into per-question / mark-scheme images, and merges them into `public/data/questions.json`.
Re-ingesting is safe; a question appearing in several topic PDFs gets multiple topics. Filters, counts and
topic chips appear automatically (the Topic/Subject filters show once there is more than one).

## Deploy
Upload `public/` to any static host (Netlify, GitHub Pages, Cloudflare Pages).
