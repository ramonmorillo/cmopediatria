// Regresión de seguridad: los datos tecleados, pegados o importados se escapan antes de insertarse como HTML.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('el aviso de identificadores se escapa y la extracción usa el panel común (que escapa su contenido)', () => {
  const src = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(src, /escapeHtml\(String\(i\.type\)\)/);
  assert.match(src, /mountExtractorPanel\(/);
  assert.doesNotMatch(src, /\$\{x\.fragment\}/);
  assert.match(fs.readFileSync(new URL('../src/cmo-ds/cmo-extractor-panel.js', import.meta.url), 'utf8'), /escapeHtml/);
});
