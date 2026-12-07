#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');

const clientRoot = path.resolve(__dirname, '..');
const publicDir = path.join(clientRoot, 'public');
const distDir = path.join(clientRoot, 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  console.error(`Missing exported HTML file at ${indexHtmlPath}`);
  process.exit(1);
}

// Ensure public PWA files are always copied into dist/
for (const filename of [
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
]) {
  const src = path.join(publicDir, filename);
  const dest = path.join(distDir, filename);
  if (fs.existsSync(src) && !fs.existsSync(dest)) {
    fs.copyFileSync(src, dest);
  }
}

const pwaHeadTags = [
  {
    check: 'rel="manifest"',
    tag: '<link rel="manifest" href="/manifest.json" />',
  },
  {
    check: 'rel="apple-touch-icon"',
    tag: '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />',
  },
  {
    check: 'href="/icon-192.png"',
    tag: '<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />',
  },
  {
    check: 'href="/icon-512.png"',
    tag: '<link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png" />',
  },
  {
    check: 'name="theme-color"',
    tag: '<meta name="theme-color" content="#A71930" />',
  },
];

let html = fs.readFileSync(indexHtmlPath, 'utf8');
const tagsToInsert = pwaHeadTags
  .filter((entry) => !html.includes(entry.check))
  .map((entry) => entry.tag);

if (tagsToInsert.length > 0) {
  if (!html.includes('</head>')) {
    console.error('Could not find </head> in dist/index.html');
    process.exit(1);
  }
  html = html.replace('</head>', `${tagsToInsert.join('\n')}\n</head>`);
  fs.writeFileSync(indexHtmlPath, html, 'utf8');
  console.log(`Injected ${tagsToInsert.length} PWA head tag(s) into dist/index.html`);
} else {
  console.log('PWA head tags already present in dist/index.html');
}
