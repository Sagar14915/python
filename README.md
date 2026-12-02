# SVG Cleaner + Text Extractor (Mobile Web App)

A responsive browser-based version of the Python Tkinter SVG Cleaner + Text Extractor.

## Features
- Open `.svg` and `.txt` files, or paste SVG/XML code.
- Remove unfilled `path`, `line`, `polyline`, and `polygon` elements that have an explicit visible stroke (same core rule as the Python version).
- Extract real SVG `<text>` nodes directly.
- OCR vector/outlined text using Tesseract.js.
- Attempts general-purpose OCR for SVGs where each character is a separate path/polygon.
- Copy SVG/text, download cleaned SVG, and count characters with/without whitespace.
- Responsive layout for phones, tablets, and desktop.

## Run locally
You can open `index.html` in a modern browser. OCR loads Tesseract.js from jsDelivr, so an internet connection is needed for the OCR library and English language data.

For best results, run a local static server:
```bash
python -m http.server 8000
```
Then open `http://localhost:8000`.

## Publish on GitHub Pages
1. Create a new GitHub repository, for example `svg-cleaner-mobile`.
2. Upload `index.html`, `style.css`, `app.js`, and `README.md` to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main` and folder `/ (root)`, then Save.
6. Wait for GitHub Pages to publish. Your site URL will look like:
   `https://YOUR-USERNAME.github.io/svg-cleaner-mobile/`

## Notes and differences from the desktop Python version
- This is a client-side web app; it does not require Python, Tkinter, Edge/Chrome executable discovery, Pillow, or a separately installed Tesseract executable.
- OCR runs in the browser with Tesseract.js. OCR results can differ from the Python/Tesseract desktop version and may be less reliable for highly distorted or decorative fonts.
- The per-glyph mode assumes one eligible SVG path/polygon per character, so it is best suited to CAPTCHA-like SVGs. A character made from multiple paths may be read incorrectly.
- SVGs with external linked assets or fonts may render differently depending on the browser and whether those resources are accessible.
- Files are processed in your browser; the SVG content is not sent to an application backend. The OCR library and language model are downloaded from the CDN.
