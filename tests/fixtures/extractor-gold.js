// Banco sintético de 36 casos (TOTALMENTE FICTICIOS; ninguna historia real) con referencia manual.
// 'dev' (12) se usó para ajustar el adaptador; 'eval' (24) se redactó antes de ejecutar el adaptador sobre ellos.
// Codificación: 'yes'/'no' (valores del modelo; edad en años como texto, meses/12 con 2 decimales);
// 'review' = debe quedar para revisión (dudoso, derivado, variable manual, listado externo, solo familiar);
// ausente = sin información en el texto. La referencia se fijó por las definiciones de clinical.js,
// no por la salida del extractor. No es validación clínica externa.
const c = (set, id, title, text, gold) => ({id, set, title, text, gold});
export const REFERENCE_DATE = '2026-12-21'; // fecha fija de la evaluación (nunca el reloj)
export const GOLD = [
  c('dev', 'D01', 'Edad en años', 'Niño de 7 años con asma.', {age: '7'}),
  c('dev', 'D02', '«desde hace 3 años» no es la edad', 'Paciente con asma desde hace 3 años.', {}),
  c('dev', 'D03', 'Edad en meses', 'Lactante de 8 meses.', {age: '0.67'}),
  c('dev', 'D04', 'Antecedentes familiares', 'Madre con obesidad. Padre con diabetes.', {nutritionalStatus: 'review'}),
  c('dev', 'D05', 'Gastrostomía', 'Portador de gastrostomía.', {externalDevices: 'yes'}),
  c('dev', 'D06', 'Sin ingresos con periodo', 'Sin ingresos en el último año.', {hospitalUrgency: 'no'}),
  c('dev', 'D07', 'Ingresos por mal control', '3 ingresos en el último año por reagudización.', {hospitalUrgency: 'yes'}),
  c('dev', 'D08', 'Un ingreso: no concluye', '1 ingreso en el último año.', {hospitalUrgency: 'review'}),
  c('dev', 'D09', 'Recuento de medicamentos', 'Toma 6 medicamentos de forma crónica.', {polypharmacy: 'yes'}),
  c('dev', 'D10', 'Adherencia y efectos adversos', 'Buena adherencia. Sin efectos adversos.', {adherenceSuspicion: 'no', adverseEffects: 'no'}),
  c('dev', 'D11', 'Barrera idiomática', 'No habla español; necesita intérprete.', {languageBarrier: 'yes'}),
  c('dev', 'D12', 'Manipulación domiciliaria', 'Triturar los comprimidos para administrarlos.', {domicileHandling: 'yes'}),

  c('eval', 'E01', 'Informe completo', 'Niña de 4 años con enfermedad inflamatoria intestinal. Tratamiento inmunosupresor con azatioprina. Toma 5 medicamentos. Mala adherencia. 2 ingresos en el último año por brote. Gastrostomía. Fórmula magistral y medicamento extranjero. Parten los comprimidos en casa. Familia numerosa.',
    {age: '4', immunosuppressant: 'yes', highRiskMeds: 'review', polypharmacy: 'yes', adherenceSuspicion: 'yes', hospitalUrgency: 'yes', externalDevices: 'yes', dispensingConditions: 'yes', domicileHandling: 'yes', largeFamily: 'yes'}),
  c('eval', 'E02', 'Informe mínimo', 'Paciente en seguimiento.', {}),
  c('eval', 'E03', 'Obesidad y monoparental', 'Adolescente de 16 años. Obesidad. Sin dispositivos externos. Familia monoparental con dos hijos.', {age: '16', nutritionalStatus: 'yes', externalDevices: 'no', largeFamily: 'yes'}),
  c('eval', 'E04', 'Desnutrición con percentil (conservador)', 'Niño de 10 años con desnutrición. Percentil 3.', {age: '10', nutritionalStatus: 'yes'}),
  c('eval', 'E05', 'Traqueostomía y ventilación', 'Lactante de 18 meses con traqueostomía y ventilación mecánica domiciliaria.', {age: '1.5', externalDevices: 'yes'}),
  c('eval', 'E06', 'Sin ingresos ni cambios', 'Adolescente de 14 años. Sin ingresos ni visitas a urgencias en los últimos 12 meses. Sin cambios en el tratamiento desde la última visita.', {age: '14', hospitalUrgency: 'no', regimenChanges: 'no'}),
  c('eval', 'E07', 'Cambio de dosis y pauta en descenso', 'Niño de 6 años. Se ha aumentado la dosis desde la última visita. Pauta en descenso de corticoides.', {age: '6', regimenChanges: 'yes', regimenComplexity: 'yes'}),
  c('eval', 'E08', 'Cambio antiguo', 'Cambio de tratamiento hace 3 años.', {regimenChanges: 'review'}),
  c('eval', 'E09', 'Medicación escolar sin enfermera (dos frases)', 'Niña de 9 años. Toma medicación en el colegio. No hay enfermera en el centro escolar.', {age: '9', schoolMedication: 'yes'}),
  c('eval', 'E10', 'Medicación escolar sin dato de enfermera', 'Toma medicación en el colegio.', {schoolMedication: 'review'}),
  c('eval', 'E11', 'Efecto adverso sospechado', 'Posibles efectos adversos con el tratamiento.', {adverseEffects: 'yes'}),
  c('eval', 'E12', 'Reacción antigua y resuelta', 'Reacción adversa a un fármaco hace 4 años, ya resuelta.', {adverseEffects: 'review'}),
  c('eval', 'E13', 'Texto en inglés (fuera de alcance)', 'Child aged 5 years with asthma. Poor adherence.', {age: '5', adherenceSuspicion: 'yes'}),
  c('eval', 'E14', 'Sospecha de falta de adherencia', 'Sospecha de mala adherencia.', {adherenceSuspicion: 'yes'}),
  c('eval', 'E15', 'Barrera idiomática del cuidador', 'La madre no habla español y precisa intérprete.', {languageBarrier: 'yes'}),
  c('eval', 'E16', 'Inmunosupresión de un familiar', 'Hermano en tratamiento inmunosupresor.', {immunosuppressant: 'review'}),
  c('eval', 'E17', 'Familia numerosa y vulnerabilidad', 'Familia numerosa. Vulnerabilidad social. Servicios sociales implicados.', {largeFamily: 'yes', familyEnvironment: 'review'}),
  c('eval', 'E18', 'Listados externos', 'Medicamento de alto riesgo ISMP. Medicamento peligroso.', {highRiskMeds: 'review', hazardousMeds: 'review'}),
  c('eval', 'E19', 'Fármacos inmunosupresores y pocos medicamentos', 'Paciente de 25 años. Recibe tacrolimus y micofenolato. Toma 2 medicamentos.', {age: 'review', immunosuppressant: 'yes', highRiskMeds: 'review', polypharmacy: 'no'}),
  c('eval', 'E20', 'Pluripatología declarada', 'Paciente con pluripatología y comorbilidades.', {multimorbidity: 'yes'}),
  c('eval', 'E21', 'Comorbilidades sin recuento', 'Comorbilidades: asma y dermatitis atópica.', {multimorbidity: 'review'}),
  c('eval', 'E22', 'Negaciones', 'Niño de 12 años. Sin comorbilidades. Sin tratamiento inmunosupresor. No requiere manipulación de la medicación.', {age: '12', multimorbidity: 'no', immunosuppressant: 'no', domicileHandling: 'no'}),
  c('eval', 'E23', 'Recuento de hospitalizaciones sin periodo', 'Escolar de 9 años con 4 hospitalizaciones.', {age: '9', hospitalUrgency: 'review'}),
  c('eval', 'E24', 'Dos condiciones de dispensación', 'Recibe fórmula magistral y estupefaciente. Estado nutricional normal.', {dispensingConditions: 'yes', nutritionalStatus: 'no'})
];
