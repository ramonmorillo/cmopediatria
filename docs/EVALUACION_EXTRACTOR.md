# Evaluación del CMO Clinical Extractor en SIAF-CMO Pediatría (diciembre de 2026)

> **Aviso.** Banco **sintético** redactado por el equipo de desarrollo (36 casos ficticios; ninguna historia real). Mide la mecánica del extractor, **no** su validez clínica. La validación clínica con casos reales desidentificados está **[PENDIENTE: protocolo y revisión por farmacéutico de hospital y pediatra]**.

## Alcance y garantías
- Se añade `src/extractor-adapter.js` (20 variables puntuables, declarativo) sobre el núcleo común DS 0.4.0 (`src/cmo-ds/`).
- **No se modifican** `src/clinical.js` (variables, pesos, cortes 17/31, ausencia de prioridad automática) ni `src/extractor.js` (extractor anterior, conservado como línea base): siguen fijados por hash (`tests/fixtures/clinical.sha256.json`). La puntuación sigue siendo únicamente `calculate()`.
- Toda extracción es una **propuesta pendiente de validación profesional**; solo lo verde con evidencia explícita es confirmable en bloque. Derivadas y manuales nunca son verdes (salvo criterios que el propio modelo define como recuento expreso).
- Local, sin red ni almacenamiento persistente; la fecha de referencia se pasa como parámetro. `dist/` no se ha regenerado (paso de publicación).
- Solo se aplican los cortes que define el modelo (≥2 ingresos o ≥3 urgencias en 12 meses por mal control; ≥5 principios activos). El tramo de edad lo calcula `calculate()`; el adaptador propone la edad en años (meses/12).

## Cobertura por variable
| Resolución | Variables |
|---|---|
| Extraíble (verde si es explícito) | edad, estado nutricional (obesidad/desnutrición expresas), dispositivos externos, crónico complejo (si se declara), inmunosupresión (declarada o fármaco del diccionario), cambios de régimen, complejidad del régimen, manipulación domiciliaria, adherencia, efectos adversos (incluye sospechados), medicación escolar (con ausencia de enfermera), barrera idiomática, familia numerosa |
| Derivable | ingresos/urgencias (recuento + periodo + mal control), polimedicación (recuento o lista de fármacos activos; la lista queda en ámbar), condiciones de dispensación (≥2 distintas mencionadas), pluripatología |
| Manual / entrevista (nunca verde) | medicamentos de alto riesgo/ISMP/estrecho margen, medicamentos peligrosos, entorno familiar y situación socioeconómica (sin criterio operativo; listados externos **[PENDIENTE: no incorporados]**) |

## Resultados (`npm run eval:extractor`)
| Conjunto | Versión | Sensibilidad | VPP | F1 | FN | FP | Firmes correctas/esperadas | Firmes indebidas | Valor erróneo | Errores puntuación | Prioridad sobreestimada | ms/caso |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dev (12) | extractor anterior (prestratify) | 58,3 % (7/12) | 87,5 % | 70,0 | 5 | 1 | 6/10 | 2 | 0 | 2 | 0 | 0,26 |
| Dev (12) | CMO Clinical Extractor | 100,0 % (12/12) | 100,0 % | 100,0 | 0 | 0 | 10/10 | 0 | 0 | 0 | 0 | 5,39 |
| Eval (24) | extractor anterior (prestratify) | 69,8 % (37/53) | 94,9 % | 80,4 | 16 | 2 | 26/41 | 11 | 1 | 12 | 0 | 0,06 |
| Eval (24) | CMO Clinical Extractor | 96,2 % (51/53) | 100,0 % | 98,1 | 2 | 0 | 37/41 | 0 | 0 | 0 | 0 | 1,23 |
| Total (36) | extractor anterior (prestratify) | 67,7 % (44/65) | 93,6 % | 78,6 | 21 | 3 | 32/51 | 13 | 1 | 14 | 0 | 0,04 |
| Total (36) | CMO Clinical Extractor | 96,9 % (63/65) | 100,0 % | 98,4 | 2 | 0 | 47/51 | 0 | 0 | 0 | 0 | 0,77 |

Definiciones: la referencia codifica cada variable como valor del modelo (`yes`/`no`; edad), `review` (dudoso, derivado, manual, listado externo, solo familiar) o sin información. «Firme» = verde con valor; ámbar/rojo = revisión; gris = sin información. Para el extractor anterior, `dudoso` = revisión; `detectado`/`ausencia_explicita` = firme. Los ms/caso incluyen la compilación inicial de expresiones y no miden rendimiento. Prioridad sobreestimada: nivel numérico menor (más urgente) que el de la referencia con el motor original.

## Lectura crítica (interpretación, no dato)
1. **Lo robusto:** 0 propuestas firmes indebidas, 0 errores de valor/puntuación y 0 sobreestimación de prioridad en este banco, frente a 13 firmes indebidas y 14 errores de puntuación del extractor anterior (p. ej. cualquier «N años» leído como edad —«asma desde hace 3 años»—, antecedentes familiares atribuidos al paciente, «sonda»/«obesidad» sin contexto, «colegio» sin criterio de enfermera, recuentos de ingresos sin periodo).
2. **Sesgo de la referencia:** la escribió el mismo equipo que el adaptador; el conjunto de evaluación no es ciego. 96,9 % / 100 % no debe leerse como rendimiento esperado en práctica real.
3. **Correcciones posteriores (transparencia):** el adaptador se ajustó con pruebas de humo sobre frases equivalentes a los casos E04, E15 y E20 de la evaluación (percentil junto a desnutrición, barrera idiomática del cuidador con negación, «comorbilidades» junto a «pluripatología») antes de la primera ejecución del banco. Por ello el conjunto *eval* no es estrictamente ciego. En la primera ejecución completa no quedó ningún error de valor.
4. **Límite de idioma:** el caso E13 (inglés) no se detecta (2 FN). El léxico del núcleo es español.
5. **Coste de la prudencia:** 47/51 variables con valor firme esperado se proponen en verde; el resto queda en ámbar. Por ejemplo, la ausencia de enfermera en el colegio expresada en otra frase (E09) y el «percentil» junto a «desnutrición» (E04) se dejan en revisión.

## Supuestos a validar clínicamente
- **Cuidadores:** en pediatría los datos del padre/madre/cuidador son relevantes para las variables sociosanitarias (barrera idiomática, entorno familiar, familia numerosa): esas reglas ignoran el filtro de «antecedente familiar». Para las demás variables, una mención sobre un familiar nunca se atribuye al paciente.
- **Estado nutricional:** el modelo no fija percentil/IMC (nota de la Tabla 2) **[PENDIENTE]**; solo se propone en firme ante «obesidad»/«desnutrición» expresas, y percentil/IMC/sobrepeso van a revisión.
- **Ingresos/urgencias:** el modelo exige relación con mal control; sin ella (o sin periodo) la propuesta es ámbar.
- **Pluripatología:** el modelo no lista patologías **[PENDIENTE]**; solo «pluripatología/multimorbilidad» expresas son firmes; el recuento de comorbilidades queda en revisión.
- **Crónico complejo:** criterio compuesto; solo es firme si el texto lo declara. Tecnología (bomba, vía central) → revisión.
- **Inmunosupresión por fármaco:** se propone en firme si el diccionario clasifica el fármaco como inmunosupresor/biológico/FAME/JAK **[PENDIENTE: revisión por farmacéutico de hospital]**; corticoide sistémico → revisión (el modelo no lo precisa).
- **Alto riesgo/peligrosos:** listados externos no incorporados; antiepilépticos, antiarrítmicos, anticoagulantes e inmunosupresores activos generan solo una sugerencia en revisión.
- **Edad >18 años:** fuera del rango pediátrico: revisión.
- **Grupos de patologías (elegibilidad):** no puntúan y no se extraen.

## Limitaciones
- Sin integración aún en la interfaz (`src/app.js` sigue usando `extractor.js`): el panel «Extracción asistida de información clínica» queda **[PENDIENTE]**.
- El extractor anterior declara una «certeza» cualitativa sin base empírica; no se modifica (fijado por hash) y no debe interpretarse como probabilidad. El adaptador nuevo no emite porcentajes.
- Texto libre en español; no se evalúan tablas pegadas ni OCR.
- Pruebas: `npm test` (54/54: 38 previas + 16 nuevas). Sin validación clínica externa.

## Reproducir
```bash
npm test
npm run eval:extractor      # añadir -v para ver los errores por caso
node scripts/make-snapshot.mjs   # solo si cambia el banco de referencia
```

## Interfaz: panel «Extracción asistida de información clínica»
Integrado con el componente común del DS (`src/cmo-ds/cmo-extractor-panel.js` + `.css`, clases `.cmo-xp*`, sin `!important`) sobre el adaptador de esta herramienta. Sustituye al panel básico anterior (lista de propuestas con «Confirmar/Descartar») y conserva el aviso de posibles identificadores.
- Confirmar / corregir / rechazar / deshacer / limpiar; icono + texto de estado (✔ ⚠ ✖ ○, sin porcentajes); evidencia con la expresión localizada; «Pregunta sugerida» por variable no firme; entrevista farmacéutica sugerida (reglas locales); análisis de incertidumbre con el algoritmo ORIGINAL (si no es fiable, lo dice).
- Nunca sobrescribe un dato manual sin confirmación explícita; la confirmación en bloque solo incorpora propuestas explícitas ya revisadas; manuales y derivadas nunca son confirmables en bloque.
- El texto pegado se borra al analizar y no se guarda; el contenido dinámico se escapa. **[PENDIENTE]** evaluación de usabilidad con farmacéuticos.
