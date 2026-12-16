// Generate a standalone preview from the same React markup, CSS, image and messages.
/* global console */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { URL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const loadDependency = createRequire(import.meta.url);

const root = fileURLToPath(new URL('../', import.meta.url));
const feature = path.join(root, 'client/src/features/loading');
function compile(file, dependencies = {}) {
  const source = fs.readFileSync(file, 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, { exports, require: name => {
    if (name.endsWith('.css')) return {};
    return dependencies[name] ?? loadDependency(name);
  } });
  return exports;
}
const messages = compile(path.join(feature, 'loadingMessages.ts'));
const { default: LoadingPage } = compile(path.join(feature, 'LoadingPage.tsx'), { './loadingMessages': messages });
const markup = renderToStaticMarkup(React.createElement(LoadingPage)).replaceAll('/loading/takoyaki.png', './loading/takoyaki.png');
const css = fs.readFileSync(path.join(root, 'client/src/styles/tokens.css'), 'utf8') + '\n' +
  fs.readFileSync(path.join(feature, 'loading.css'), 'utf8');
const html = `<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TAKOYAKI · 準備冒險中</title>
<style>${css}\nbody { margin: 0; font-family: var(--font-body); background: var(--color-bg-page); }</style>
</head><body>${markup}
<script>
const messages = ${JSON.stringify(messages.loadingMessages)};
const intervalMs = ${messages.LOADING_MESSAGE_INTERVAL_MS};
const startedAt = Date.now();
const caption = document.querySelector('.takoyaki-loading__caption > span');
function tick() { caption.textContent = messages[Math.floor(Math.max(0, Date.now() - startedAt) / intervalMs) % messages.length]; }
setInterval(tick, intervalMs);
document.addEventListener('visibilitychange', tick);
</script></body></html>`;
fs.writeFileSync(path.join(root, 'client/public/loading-preview.html'), html);
console.log('Generated loading-preview.html from the React component.');
