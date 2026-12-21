import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {evaluate, legacy, current, levelOf} from '../scripts/eval-extractor.js';
import {GOLD, REFERENCE_DATE} from './fixtures/extractor-gold.js';
import {extract, analyzeUncertainty, buildInterview} from '../src/cmo-ds/cmo-clinical-extractor.js';
import {adapter, withCase} from '../src/extractor-adapter.js';
import {VARIABLES, calculate} from '../src/clinical.js';

const run = (t, o = {}) => extract(t, adapter, {referenceDate: REFERENCE_DATE, ...o});

test('banco sintético: ≥30 casos, conjuntos dev/eval separados, ids únicos', () => {
  assert.ok(GOLD.length >= 30); assert.equal(new Set(GOLD.map(c => c.id)).size, GOLD.length);
  assert.ok(GOLD.filter(c => c.set === 'dev').length >= 10 && GOLD.filter(c => c.set === 'eval').length >= 15);
});
for (const set of ['dev', 'eval']) test(`evaluación (${set}): sin firmes indebidas, sin errores de valor/puntuación y mejor sensibilidad que el extractor anterior`, () => {
  const cs = GOLD.filter(c => c.set === set), a = evaluate(legacy, cs).t, b = evaluate(current, cs).t;
  assert.equal(b.unsafe, 0); assert.equal(b.wrongValue, 0); assert.equal(b.scoring, 0); assert.equal(b.priorityDiff, 0);
  assert.ok(b.tp >= a.tp && b.fp <= a.fp);
});
test('regresión: el motor original calculate() da lo mismo para las respuestas de referencia (instantánea)', () => {
  const snap = JSON.parse(fs.readFileSync(new URL('./fixtures/calc-snapshot.json', import.meta.url), 'utf8'));
  for (const c of GOLD) assert.deepEqual(levelOf(Object.entries(c.gold).filter(([, g]) => g !== 'review')), snap[c.id], c.id);
});
test('las propuestas usan solo valores del modelo (yes/no; edad numérica)', () => {
  for (const c of GOLD) for (const v of Object.values(run(c.text).variables)) for (const p of v.proposals) if (p.value != null && typeof p.value !== 'object') {
    if (v.id === 'age') assert.ok(Number.isFinite(Number(p.value)), `${c.id}/age`); else assert.ok(['yes', 'no'].includes(p.value), `${c.id}/${v.id}: ${p.value}`);
  }
});
test('edad: años y meses; «desde hace 3 años» no es la edad', () => {
  assert.equal(run('Niño de 7 años con asma.').variables.age.value, '7');
  assert.equal(run('Lactante de 8 meses.').variables.age.value, '0.67');
  assert.equal(run('Paciente con asma desde hace 3 años.').variables.age.status, 'grey');
  assert.notEqual(run('Paciente de 25 años.').variables.age.status, 'green');
});
test('antecedentes familiares no se atribuyen al paciente; la barrera idiomática del cuidador sí cuenta', () => {
  assert.notEqual(run('Madre con obesidad.').variables.nutritionalStatus.status, 'green');
  assert.notEqual(run('Hermano en tratamiento inmunosupresor.').variables.immunosuppressant.status, 'green');
  assert.equal(run('La madre no habla español y precisa intérprete.').variables.languageBarrier.value, 'yes');
  assert.equal(run('No precisa intérprete.').variables.languageBarrier.value, 'no');
});
test('la ausencia de información nunca es un valor seguro', () => {
  const r = run('Paciente en seguimiento.').variables;
  for (const id of Object.keys(r)) assert.equal(r[id].status, 'grey', id);
});
test('cortes del propio modelo: ≥2 ingresos o ≥3 urgencias por mal control, ≥5 principios activos', () => {
  assert.equal(run('3 ingresos en el último año por reagudización.').variables.hospitalUrgency.value, 'yes');
  assert.notEqual(run('2 ingresos en el último año.').variables.hospitalUrgency.status, 'green'); // sin relación con mal control
  assert.notEqual(run('1 ingreso en el último año.').variables.hospitalUrgency.status, 'green');
  assert.notEqual(run('4 hospitalizaciones.').variables.hospitalUrgency.status, 'green');
  assert.equal(run('Toma 5 medicamentos.').variables.polypharmacy.value, 'yes'); assert.equal(run('Toma 4 medicamentos.').variables.polypharmacy.value, 'no');
});
test('listados externos (ISMP, peligrosos) y entorno familiar: nunca verdes ni confirmables en bloque', () => {
  const r = run('Medicamento de alto riesgo ISMP. Medicamento peligroso. Vulnerabilidad social. Recibe tacrolimus.');
  for (const v of Object.values(r.variables)) if (v.resolution === 'manual') { assert.notEqual(v.status, 'green', v.id); assert.equal(v.batchConfirmable, false, v.id); }
});
test('medicación en horario escolar: firme solo si consta la ausencia de enfermera/médico', () => {
  assert.equal(run('Toma medicación en el colegio, sin enfermera en el centro.').variables.schoolMedication.value, 'yes');
  assert.notEqual(run('Toma medicación en el colegio.').variables.schoolMedication.status, 'green');
});
test('determinismo', () => { const t = 'Niña de 4 años. Gastrostomía. Toma 6 medicamentos.'; assert.deepEqual(run(t).variables, run(t).variables); });
test('entrevista local y análisis de incertidumbre con el motor original', () => {
  const res = run('Niña de 4 años. Toma 6 medicamentos.'); assert.ok(buildInterview(res, adapter).items.length > 0);
  const confirmed = Object.fromEntries(Object.values(res.variables).filter(v => v.status === 'green').map(v => [v.id, v.value]));
  const u = analyzeUncertainty(withCase(calculate), confirmed);
  assert.equal(typeof u.reliable, 'boolean'); if (!u.reliable) assert.ok(u.reason);
});
test('cobertura: el adaptador declara las 20 variables del modelo', () => {
  assert.deepEqual(adapter.variables.map(v => v.id), VARIABLES.map(v => v.id));
});
test('privacidad: sin red, almacenamiento persistente, consola ni reloj en el adaptador', () => {
  const src = fs.readFileSync(new URL('../src/extractor-adapter.js', import.meta.url), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|console\.|new Date\(|Date\.now/.test(src));
});
test('el motor y el extractor anterior siguen fijados por hash (sin modificaciones)', () => {
  const expected = JSON.parse(fs.readFileSync(new URL('./fixtures/clinical.sha256.json', import.meta.url), 'utf8'));
  const norm = t => t.replace(/export const VERSION = '[^']*';/, 'export const VERSION = X;');
  assert.equal(crypto.createHash('sha256').update(norm(fs.readFileSync(new URL('../src/clinical.js', import.meta.url), 'utf8'))).digest('hex'), expected['clinical.js']);
  assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL('../src/extractor.js', import.meta.url))).digest('hex'), expected['extractor.js']);
});
