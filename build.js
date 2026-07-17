#!/usr/bin/env node
// HIGHBALL — single-file concatenation build (MITHRIL playbook §2.13).
// node build.js  →  index.html (GitHub Pages) + fragment.html (headless)
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const parts = [
  '01-tokens.css',
  '02-shell.css',
  '03-body.html',
  '10-boot.js',
  '20-geom.js',
  '30-physics.js',
  '40-rules.js',
  '50-render.js',
  '60-sound.js',
  '70-interact.js',
  '80-arrival.js',
];

const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');
const css = parts.filter(f => f.endsWith('.css')).map(read).join('\n\n');
const body = parts.filter(f => f.endsWith('.html')).map(read).join('\n\n');
const js = parts.filter(f => f.endsWith('.js')).map(read).join('\n\n');

const fragment = `<style>\n${css}\n</style>\n${body}\n<script>\n${js}\n</script>`;

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Highball · a Desert Data Labs experience</title>
<meta name="description" content="A 1978 solid-state pinball table with real physics. Railroad rules: clear track, full speed. Three balls, one Express.">
<meta property="og:title" content="Highball · Desert Data Labs">
<meta property="og:description" content="A full pinball machine in vanilla JS: real physics, chime-box scoring, drop targets, a spinner, and THE EXPRESS. Clear track, full speed.">
<meta property="og:type" content="website">
<meta property="og:url" content="https://tgilbert14.github.io/highball/">
<meta property="og:image" content="https://tgilbert14.github.io/highball/og-card.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://tgilbert14.github.io/highball/og-card.jpg">
<meta name="theme-color" content="#160f0a">
<link rel="canonical" href="https://tgilbert14.github.io/highball/">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='32' cy='32' r='24' fill='none' stroke='%23d8b25a' stroke-width='5'/%3E%3Ccircle cx='32' cy='32' r='9' fill='%23e8e2d4'/%3E%3C/svg%3E">
</head>
<body>
${fragment}
</body>
</html>`;

const leftover = page.match(/__[A-Z][A-Z0-9_]+__/g);
if (leftover) {
  console.error('BUILD FAILED — surviving placeholders:', [...new Set(leftover)].join(', '));
  process.exit(1);
}

fs.writeFileSync(path.join(__dirname, 'index.html'), page);
fs.writeFileSync(path.join(__dirname, 'fragment.html'), fragment);
const kb = (n) => (Buffer.byteLength(n, 'utf8') / 1024).toFixed(1) + ' KB';
console.log(`built: index.html ${kb(page)} · fragment.html ${kb(fragment)} · css ${kb(css)} · js ${kb(js)}`);
