# GUCC title typography

Seven OFL-licensed display faces are prepared from a pinned Fontsource repository revision with Git blob integrity checks. Run `node scripts/prepare-game-title-fonts.cjs` after a local checkout to reproduce the production font files. CI and Pages run the same preparation automatically. Each font's original license is copied beside the generated WOFF2 assets. Fonts are loaded on demand; fallback remains GUCC Sans if a font is unavailable. No game assets or proprietary official fonts are used.
