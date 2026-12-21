// Adaptador SIAF-CMO Pediatría para el CMO Clinical Extractor (núcleo común, DS 0.4.0).
// Propone valores 'yes'/'no' de los 20 ítems puntuables de clinical.js y la edad en años (el tramo de edad lo calcula
// calculate()). No asigna puntos ni umbrales: el único motor es calculate() (clinical.js, sin cambios). La ausencia de
// información NUNCA se propone como «No». Solo se aplican los cortes que define el propio modelo (≥2 ingresos/≥3 urgencias
// en 12 meses, ≥5 principios activos). Los listados externos (ISMP, medicamentos peligrosos) no se reproducen: [PENDIENTE].
// Alcance de idioma: español (léxico del núcleo). Texto de familiares nunca se atribuye al paciente (lo gestiona el núcleo).
import {VARIABLES} from './clinical.js';
import {evidenceOf, contextOf as coreContextOf} from './cmo-ds/cmo-extractor-core.js';

export const ADAPTER_VERSION = '1.0.0';
const NUM_WORDS = {un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, ningun: 0, ninguno: 0, ninguna: 0, cero: 0};
const NUM = '(\\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|diecisiete|dieciocho|cero|ningun|ninguno|ninguna)';
const toNumber = s => { if (s == null) return null; const k = String(s).trim(); if (k in NUM_WORDS) return NUM_WORDS[k]; const n = Number(k.replace(',', '.')); return Number.isFinite(n) ? n : null; };
const sentenceText = (doc, i) => { const s = doc.sentenceAt(i); return doc.t.slice(s.start, s.end); };
const fn = f => (m, doc, opts) => f(m, doc, opts, sentenceText(doc, m.index));
const rev = (reason, value = null) => ({review: true, value, reason});
const ok = (value, reason) => ({value, reason});
const PEND_LIST = '[PENDIENTE: el listado externo no está incorporado]';

const AGE_UNIT = '(anos|ano|meses|mes|semanas|semana|dias)';
const AGE_RE = new RegExp('(?:\\b(?:nino|nina|lactante|paciente|adolescente|preescolar|escolar|menor|varon|mujer|hombre|recien nacido|neonato|bebe|nene|nena|chico|chica)(?:\\s+(?:varon|mujer|hombre))?\\s*,?\\s*(?:de|con)\\s+' + NUM + '\\s*' + AGE_UNIT + '(?!\\s*(?:de evolucion|de seguimiento|de tratamiento|desde|tras|despues|con (?:el )?diagnostico))|\\bedad\\s*(?:de|:|=)?\\s*' + NUM + '\\s*' + AGE_UNIT + '|\\b' + NUM + '\\s*' + AGE_UNIT + '\\s+de\\s+edad\\b|^\\s*' + NUM + '\\s*(anos|meses)\\s*[,.;]|\\b(?:varon|mujer|nino|nina|paciente)\\s*,\\s*' + NUM + '\\s*' + AGE_UNIT + '\\b(?!\\s*(?:de evolucion|desde)))');
function ageValue(m) {
  const g = m.slice(1).filter(x => x !== undefined);
  const n = toNumber(g[0]), u = g[1]; if (n === null) return null;
  const years = /mes/.test(u) ? n / 12 : /semana/.test(u) ? n / 52 : /dia/.test(u) ? n / 365 : n;
  return Math.round(years * 100) / 100;
}

const DEVICE = /\b(?:gastrostomia|peg\b|boton gastrico|sonda (?:nasogastrica|nasoyeyunal|enteral|gastrica|vesical|de alimentacion)|\bsng\b|\bsonda\b|ostomia|ileostomia|colostomia|urostomia|traqueostomia|traqueotomia|respirador|ventilacion mecanica(?: domiciliaria| no invasiva)?|vmni|cpap)\b/;
const IMMUNO = /\b(?:inmunosupresor(?:a|es|as)?|inmunomodulador(?:a|es|as)?|tratamiento inmunosupresor|inmunosupresion|tratamiento biologico|biologico)\b/;
const IMMUNO_CLASSES = /(inmunosupresor|anti-TNF|biologico|FAME|JAK|anti-IL|anti-CD20|anticuerpo monoclonal)/i;

const RULES = {
  age: [{id: 'age.1', re: AGE_RE, ignoreNegation: true, description: 'Edad explícita (el tramo se calcula en el motor)', value: m => { const y = ageValue(m); if (y === null || y > 120) return rev('Edad fuera de rango plausible'); if (y > 18) return rev(`Edad ${y} años fuera del rango pediátrico: confirmar`, String(y)); return ok(String(y), `Edad ${y} años`); }}],
  nutritionalStatus: [
    {id: 'nutritionalStatus.1', description: 'Obesidad o desnutrición mencionada de forma expresa', whenNegated: 'no', re: /\b(?:obesidad(?: infantil)?|obeso|obesa|desnutricion(?: proteico-calorica| cronica| aguda)?|malnutricion|desnutrid[oa]|bajo peso)\b/, value: 'yes'},
    {id: 'nutritionalStatus.2', ignoreNegation: true, description: 'Normopeso o estado nutricional normal', re: /\b(?:normopeso|estado nutricional (?:normal|adecuado|conservado)|peso adecuado para (?:su )?edad|eutrofic[oa])\b/, value: 'no'},
    {id: 'nutritionalStatus.3', ignoreNegation: true, description: 'Percentil/IMC/sobrepeso: el criterio depende del hospital (nota de la Tabla 2)', re: /\b(?:percentil|imc|indice de masa corporal|sobrepeso|z-?score)\b/, exclude: /\b(?:obesidad|obeso|obesa|desnutricion|desnutrid[oa]|malnutricion|bajo peso|normopeso)\b/, reviewOnly: true}],
  hospitalUrgency: [
    {id: 'hospitalUrgency.1', ignoreNegation: true, ignoreTemporal: true, description: 'Recuento de ingresos/urgencias en el último año (cortes del modelo: ≥2 ingresos o ≥3 urgencias, por mal control)', re: new RegExp('\\b' + NUM + '\\s+(ingresos?|hospitalizaciones?|visitas? a urgencias|visitas? urgentes|asistencias? a urgencias|urgencias)\\b'),
      value: fn((m, doc, o, s) => { const n = toNumber(m[1]); if (n === null) return undefined; const hosp = /ingres|hospital/.test(m[2]); const lastYear = /(ultimo ano|ultimos (?:12|doce) meses|este ano|ultimo? ano|\b12 meses\b)/.test(s);
        const control = /(mal control|descompensa|reagudizacion|crisis|exacerbacion|brote|por (?:su )?(?:patologia|enfermedad)|relacionad[oa]s? con)/.test(s);
        if (n === 0 && lastYear) return ok('no', 'Sin ingresos/urgencias en el último año');
        if (!lastYear) return rev('Recuento de ingresos/urgencias sin periodo: el modelo evalúa los últimos 12 meses', n >= (hosp ? 2 : 3) ? 'yes' : null);
        if (n >= (hosp ? 2 : 3)) return control ? ok('yes', `${n} ${hosp ? 'ingreso(s)' : 'visita(s) a urgencias'} en el último año por mal control (corte del modelo: ≥${hosp ? 2 : 3})`) : rev(`${n} ${hosp ? 'ingreso(s)' : 'visita(s) a urgencias'} en el último año: el modelo exige que se relacionen con mal control de la patología`, 'yes');
        return rev(`${n} ${hosp ? 'ingreso(s)' : 'visita(s) a urgencias'} en el último año: por debajo del corte para este tipo, pero los otros recuentos no constan`); })},
    {id: 'hospitalUrgency.2', ignoreNegation: true, ignoreTemporal: true, description: 'Sin ingresos ni urgencias', re: /\b(?:sin (?:ingresos?|hospitalizaciones?|visitas a urgencias|urgencias)|no (?:ha )?(?:tenido|precisado|requerido|presentado) (?:ingresos?|hospitalizaciones?|visitas a urgencias)|niega (?:ingresos?|hospitalizaciones?)|ningun ingreso)\b/,
      value: fn((m, doc, o, s) => /(ultimo ano|ultimos (?:12|doce) meses|este ano|\b12 meses\b)/.test(s) ? ok('no', 'Sin ingresos/urgencias en el último año') : rev('Sin ingresos: periodo no especificado (el modelo evalúa los últimos 12 meses)', 'no'))},
    {id: 'hospitalUrgency.3', ignoreNegation: true, description: 'Ingreso o urgencias mencionados sin recuento', re: /\b(?:ingres(?:o|ado|ada)|hospitalizacion|hospitalizad[oa]|visita a urgencias|acudio a urgencias|urgencias)\b/, exclude: /\b(?:sin|no (?:ha )?(?:tenido|precisado|requerido|presentado)|niega|ningun)\b/, reviewOnly: true}],
  externalDevices: [
    {id: 'externalDevices.1', description: 'Dispositivo externo (sonda, ostomía, respirador…)', whenNegated: 'no', re: DEVICE, exclude: /\bsin (?:sonda|ostomia|gastrostomia|respirador)\b/, value: 'yes'},
    {id: 'externalDevices.2', ignoreNegation: true, description: 'Niega dispositivos', re: /\b(?:sin dispositivos(?: externos)?|no (?:porta|lleva|precisa|requiere) (?:ningun )?(?:dispositivo|sonda|ostomia|gastrostomia)|no (?:es )?portador de (?:sonda|ostomia|gastrostomia|dispositivos?))\b/, value: 'no'}],
  complexChronic: [
    {id: 'complexChronic.1', description: 'Paciente crónico complejo (declarado)', whenNegated: 'no', re: /\b(?:paciente cronico complejo|cronic[oa] complej[oa]|pcc|nino con complejidad medica|complejidad medica)\b/, value: 'yes'},
    {id: 'complexChronic.2', ignoreNegation: true, description: 'Tecnología de apoyo (bomba, vía central…): el criterio exige además ≥2 sistemas y ≥12 meses', re: /\b(?:bomba de infusion continua|via central|reservorio subcutaneo|port-?a-?cath|dependiente de (?:la )?tecnologia|dependencia tecnologica)\b/, reviewOnly: true}],
  immunosuppressant: [
    {id: 'immunosuppressant.1', description: 'Tratamiento inmunosupresor/inmunomodulador declarado', whenNegated: 'no', re: IMMUNO, exclude: /\b(?:previo|suspendid|retirad|antes de)\b/, value: 'yes'},
    {id: 'immunosuppressant.2', ignoreNegation: true, description: 'Niega inmunosupresión', re: /\b(?:sin tratamiento inmunosupresor|sin inmunosupresores?|no (?:recibe|toma|precisa) (?:ningun )?(?:tratamiento )?inmunosupresor(?:es)?)\b/, value: 'no'}],
  multimorbidity: [
    {id: 'multimorbidity.1', description: 'Pluripatología/comorbilidades declarada', whenNegated: 'no', re: /\b(?:pluripatologia|pluripatologico|multimorbilidad|varias comorbilidades|comorbilidades multiples|dos o mas patologias)\b/, value: 'yes'},
    {id: 'multimorbidity.2', ignoreNegation: true, description: 'Comorbilidades sin recuento: el modelo exige ≥2 con tratamiento activo [PENDIENTE: lista de patologías]', re: /\bcomorbilidad(?:es)?\b/, exclude: /\b(?:sin|no (?:presenta|tiene|refiere)|niega)\b[^.;]{0,20}comorbilidad|pluripatolog|multimorbilidad|varias comorbilidades|comorbilidades multiples/, reviewOnly: true},
    {id: 'multimorbidity.3', ignoreNegation: true, description: 'Niega comorbilidades', re: /\b(?:sin comorbilidades?|sin otras patologias|no presenta (?:otras )?(?:patologias|comorbilidades)|unica patologia|sin otros diagnosticos)\b/, value: 'no'}],
  regimenChanges: [
    {id: 'regimenChanges.1', ignoreNegation: true, ignoreTemporal: true, description: 'Cambio de pauta desde la última visita', re: /\b(?:cambio (?:de|en la|en el|del) (?:dosis|pauta|tratamiento|medicacion|farmaco)|modificacion (?:de|en) (?:la )?(?:pauta|dosis|tratamiento)|ajuste de (?:la )?(?:dosis|pauta)|se (?:ha )?(?:aumenta(?:do)?|reduce|reducido|disminuye|disminuido|suspende|suspendido|inicia|iniciado|sustituye|sustituido|cambia(?:do)?|modifica(?:do)?)\b[^.;]{0,30}\b(?:dosis|pauta|tratamiento|farmaco)|se (?:ha )?(?:iniciado|introducido|anadido) (?:un |el )?(?:nuevo )?(?:farmaco|medicamento|tratamiento))\b/,
      value: fn((m, doc, o, s) => { if (/\bsin (?:cambios|modificaciones)\b/.test(s)) return undefined; return /(hace (?:\d+|un|dos|tres|cuatro|cinco|seis|varios) (?:anos?|meses|mes)|antes de la ultima visita|previa(?:mente)?)/.test(s) && !/(desde la ultima (?:visita|revision)|ultimo mes|esta semana|recientemente)/.test(s) ? rev('Cambio de pauta con fecha: el modelo evalúa los cambios desde la última visita de AF; confirmar', 'yes') : /(desde la ultima (?:visita|revision|consulta)|en la ultima (?:visita|revision)|recientemente)/.test(s) ? ok('yes', 'Cambio de pauta desde la última visita') : rev('Cambio de pauta sin referencia a la última visita: confirmar', 'yes'); })},
    {id: 'regimenChanges.2', ignoreNegation: true, description: 'Sin cambios desde la última visita', re: /\bsin (?:cambios|modificaciones) (?:en |de |del )?(?:el |la )?(?:tratamiento|medicacion|pauta|regimen)\b/, value: fn((m, doc, o, s) => /desde la ultima (?:visita|revision|consulta)/.test(s) ? ok('no', 'Sin cambios desde la última visita de AF') : rev('Sin cambios: no se indica desde cuándo (el modelo evalúa desde la última visita de AF)', 'no'))}],
  regimenComplexity: [
    {id: 'regimenComplexity.1', description: 'Pauta compleja (dosis distintas a lo largo del día/semana, ascenso/descenso, alterna)', whenNegated: 'no', re: /\b(?:pauta compleja|regimen complejo|pauta (?:en )?(?:ascenso|descenso|alterna|escalonada)|pauta descendente|pauta ascendente|dosis ascendente|dosis descendente|dosis (?:diferentes|distintas) (?:a lo largo del dia|segun el dia|en dias alternos|cada dia)|dosis alternas|dias alternos|pauta de corticoides en descenso|pauta decreciente|esquema de titulacion)\b/, value: 'yes'},
    {id: 'regimenComplexity.2', ignoreNegation: true, description: 'Pauta simple', re: /\b(?:pauta simple|regimen sencillo|pauta sencilla|una vez al dia sin cambios de dosis)\b/, value: 'no'}],
  dispensingConditions: [],
  highRiskMeds: [
    {id: 'highRiskMeds.1', description: 'Mención expresa de medicamento de alto riesgo / estrecho margen / altamente tóxico', whenNegated: 'no', re: /\b(?:medicamentos? de alto riesgo|alto riesgo (?:segun )?ismp|lista ismp|ismp|estrecho margen terapeutico|estrecho margen|altamente toxico|medicamento toxico)\b/, value: 'yes'}],
  domicileHandling: [
    {id: 'domicileHandling.1', description: 'Manipulación de la medicación en el domicilio', whenNegated: 'no', re: /\b(?:tritura(?:r|n|do|da)?|machaca(?:r|n|do)?|parte(?:n)? (?:los |las |el |la )?(?:comprimidos?|pastillas?)|partir (?:los |las |el |la )?(?:comprimidos?|pastillas?)|fracciona(?:r|n|do)? (?:los |las |el |la )?comprimidos?|abre(?:n)? (?:las )?capsulas|abrir (?:las )?capsulas|disuelve(?:n)? (?:el |la |los |las )?(?:comprimido|capsula|sobre)s?|disolver (?:el |la |los |las )?(?:comprimido|capsula|sobre)s?|coger (?:la )?(?:parte|mitad)|individualiza(?:r|n)? la dosis en (?:el )?domicilio|medio comprimido|1\/2 comprimido|1\/4 de comprimido|cuarto de comprimido)\b/, value: 'yes'},
    {id: 'domicileHandling.2', ignoreNegation: true, description: 'Sin manipulación', re: /\b(?:sin (?:necesidad de )?manipula(?:r|cion)|presentacion (?:adecuada|pediatrica) (?:disponible|comercializada)|no (?:precisa|requiere) manipula(?:r|cion))\b/, value: 'no'}],
  hazardousMeds: [
    {id: 'hazardousMeds.1', description: 'Mención expresa de medicamento peligroso / citotóxico', whenNegated: 'no', re: /\b(?:medicamentos? peligrosos?|citotoxic[oa]s?|antineoplasic[oa]s?|quimioterapia oral)\b/, value: 'yes'}],
  polypharmacy: [
    {id: 'polypharmacy.1', ignoreNegation: true, description: 'Recuento de principios activos (corte del modelo: ≥5)', re: new RegExp('\\b(?:toma|tomando|polimedicad[oa] con|en tratamiento con|tratamiento con|con|total de|mas de)\\s+' + NUM + '\\s+(?:principios activos|medicamentos|farmacos|medicaciones)\\b'),
      value: fn((m, doc, o, s) => { const n = toNumber(m[1]); if (n === null) return undefined; if (/mas de/.test(m[0]) && n >= 4) return ok('yes', `Más de ${n} principios activos (corte del modelo: ≥5)`); if (/\b(?:si precisa|a demanda|puntual(?:mente)?)\b/.test(s)) return rev(`${n} medicamentos con alguno «si precisa»: el modelo cuenta solo los concurrentes y crónicos`, n >= 5 ? 'yes' : null); return ok(n >= 5 ? 'yes' : 'no', `${n} principios activos (corte del modelo: ≥5)`); })},
    {id: 'polypharmacy.2', description: 'Polimedicación declarada sin cifra', whenNegated: 'review', re: /\bpolimedicad[oa]\b|\bpolimedicacion\b/, value: rev('Polimedicación declarada sin cifra: el modelo exige ≥5 principios activos concurrentes y crónicos', 'yes')}],
  adherenceSuspicion: [
    {id: 'adherenceSuspicion.1', description: 'Sospecha/falta de adherencia', whenNegated: 'no', re: /\b(?:sospecha de (?:falta de )?(?:mala )?adherencia|falta de adherencia|(?:mala|baja|escasa|irregular|deficiente|suboptima|pobre) adherencia|adherencia (?:suboptima|insuficiente|baja|mala|deficiente|irregular)|no adherente|incumplimiento(?: terapeutico)?|persistencia suboptima|olvid(?:a|o|os) (?:de )?(?:alguna |varias |frecuentes )?(?:dosis|tomas)|rechaza (?:la |el )?(?:medicacion|tratamiento)|se niega a tomar|no toma (?:la medicacion|el tratamiento) segun lo pautado)\b/, whenSuspected: 'yes', value: 'yes'},
    {id: 'adherenceSuspicion.2', description: 'Buena adherencia documentada', whenNegated: 'review', re: /\b(?:(?:buena|correcta|adecuada|optima) adherencia|adherencia (?:buena|correcta|adecuada|optima)|adherente|cumplimiento (?:correcto|adecuado))\b/, value: 'no'}],
  adverseEffects: [
    {id: 'adverseEffects.1', ignoreNegation: true, description: 'Efecto adverso (declarado)', re: /\b(?:efectos? advers[oa]s?|reaccion(?:es)? advers[ao]s?|\bram\b|toxicidad|reaccion alergica|intolerancia(?: digestiva)? al? (?:farmaco|medicamento)|(?:nauseas|vomitos|cefalea|somnolencia|exantema|rash) (?:tras|con|por|secundari[oa]s? a)\b[^.;]{0,30}(?:farmaco|medicacion|tratamiento|dosis|inicio))\b/,
      value: fn((m, doc, o, s) => { if (/\b(?:sin|no (?:ha )?(?:tenido|presentado|referido|refiere|se (?:han )?(?:objetivado|detectado))|niega|ningun[oa]?)\b[^.;]{0,30}$/.test(s.slice(0, m.index - doc.sentenceAt(m.index).start))) return undefined;
        if (/\b(?:posible|probable|sospech\w+|compatible con)\b/.test(s)) return ok('yes', 'Efecto adverso sospechado (el criterio del modelo incluye la sospecha)');
        if (/\b(?:antiguo|previo|en el pasado|hace (?:\d+|un|dos|tres|cuatro|cinco) anos|resuelt[oa])\b/.test(s)) return rev('Efecto adverso antiguo o resuelto: confirmar si está vigente', 'yes');
        return ok('yes', 'Efecto adverso declarado'); })},
    {id: 'adverseEffects.2', ignoreNegation: true, description: 'Sin efectos adversos', re: /\b(?:sin (?:reacciones|efectos) advers[oa]s?|no (?:ha )?(?:presentado|tenido|referido|refiere) (?:reacciones|efectos) advers[oa]s?|ninguna reaccion adversa|buena tolerancia|bien tolerad[oa]|niega (?:reacciones|efectos) advers[oa]s?)\b/, value: 'no'}],
  schoolMedication: [
    {id: 'schoolMedication.1', description: 'Medicación en horario escolar', whenNegated: 'no', re: /\b(?:medicacion en horario escolar|toma(?:s)? (?:de )?(?:medicacion|medicamento|dosis)[^.;]{0,40}(?:colegio|escuela|centro escolar|horario escolar)|(?:administracion|dosis) en (?:el )?(?:colegio|centro escolar|horario escolar)|medicacion en el colegio|(?:colegio|escuela|centro escolar)[^.;]{0,30}(?:administra|toma)\b[^.;]{0,20}(?:medicacion|dosis|medicamento))\b/,
      value: fn((m, doc, o, s) => /\b(?:sin|no (?:hay|dispone de|cuenta con)|ausencia de) (?:una |la )?(?:enfermera|medico|personal sanitario)\b/.test(s) ? ok('yes', 'Medicación en horario escolar y sin enfermera/médico en el centro') : rev('Medicación en horario escolar: el criterio del modelo exige además ausencia de enfermera/médico en el centro', 'yes'))},
    {id: 'schoolMedication.2', ignoreNegation: true, description: 'Sin medicación en horario escolar', re: /\b(?:no (?:precisa|requiere|toma|recibe) (?:ninguna )?(?:medicacion|dosis|medicamento)s? (?:en|durante el) (?:horario escolar|colegio|centro escolar)|sin medicacion en (?:horario escolar|el colegio)|pautas? fuera del horario escolar|dosis (?:solo )?en casa)\b/, value: 'no'}],
  languageBarrier: [
    {id: 'languageBarrier.1', ignoreFamily: true, description: 'Barrera idiomática / analfabetismo', whenNegated: 'no', exclude: /\bno (?:habla|domina|entiende)\b/, re: /\b(?:barreras? (?:de )?(?:idiom\w+|linguistic\w+|comunicacion)|desconocimiento del (?:idioma|espanol)|necesita interprete|precisa interprete|analfabet\w+|dificultad(?:es)? (?:de |para la )?(?:comprension|comunicacion)|familia no hispanohablante|poco dominio del espanol)\b/, value: 'yes'},
    {id: 'languageBarrier.2', ignoreFamily: true, ignoreNegation: true, description: 'No habla el idioma', re: /\bno (?:habla|domina|entiende) (?:bien )?(?:el )?(?:espanol|castellano|idioma)\b/, value: 'yes'}],
  familyEnvironment: [
    {id: 'familyEnvironment.1', ignoreFamily: true, description: 'Vulnerabilidad/entorno familiar difícil (declarado)', whenNegated: 'no', re: /\b(?:vulnerabilidad social|riesgo social|situacion socioeconomica (?:desfavorable|precaria|dificil)|entorno familiar (?:dificil|desfavorable|disfuncional)|situacion familiar (?:dificil|compleja)|familia desestructurada|exclusion social|servicios sociales|trabajador(?:a)? social|pobreza|precariedad economica)\b/, value: 'yes'}],
  largeFamily: [
    {id: 'largeFamily.1', ignoreFamily: true, description: 'Familia numerosa o monoparental con dos hijos (criterio del modelo)', whenNegated: 'no', re: /\b(?:familia numerosa|familia monoparental con (?:dos|2) hijos)\b/, value: 'yes'},
    {id: 'largeFamily.2', ignoreFamily: true, ignoreNegation: true, description: 'Hermanos/hijos: el recuento depende de los progenitores', re: new RegExp('\\b(?:' + NUM + '\\s+(?:hermanos|hijos)|(?:\\w+\\s+)?hermanos? mayor(?:es)?|hijo unico)\\b'), reviewOnly: true}]
};

const MANUAL = new Set(['highRiskMeds', 'hazardousMeds', 'familyEnvironment']);
const DERIVABLE = new Set(['hospitalUrgency', 'multimorbidity', 'dispensingConditions', 'polypharmacy', 'immunosuppressant', 'complexChronic']);
const IV = {
  age: ['other', 'Confirme la edad (años o meses).', 'Determina el tramo de edad que puntúa (≤2 años: 4; 3-5: 2; 6-11: 1; 12-18: 3).'],
  nutritionalStatus: ['clinical', '¿Tiene obesidad o desnutrición según el criterio de su hospital (percentiles o IMC)?', 'El modelo no unifica el criterio [PENDIENTE].'],
  hospitalUrgency: ['clinical', '¿≥2 ingresos o ≥3 visitas a urgencias en el último año por mal control de la patología?', 'Cortes del modelo.'],
  externalDevices: ['clinical', '¿Usa dispositivos externos que condicionan la administración del fármaco (sonda, ostomía, respirador)?', 'Criterio del modelo.'],
  complexChronic: ['clinical', '¿Es paciente crónico complejo (≥2 sistemas, ≥12 meses, tecnología ≥6 meses)?', 'Criterio compuesto.'],
  immunosuppressant: ['clinical', '¿Recibe tratamiento inmunosupresor/inmunomodulador?', 'Criterio del modelo.'],
  multimorbidity: ['clinical', '¿Tiene ≥2 patologías/comorbilidades con tratamiento activo (sin ser crónico complejo)?', 'El modelo no lista patologías [PENDIENTE].'],
  regimenChanges: ['clinical', '¿Ha cambiado la pauta desde la última visita de AF?', 'Criterio del modelo.'],
  regimenComplexity: ['clinical', '¿Hay pautas complejas (dosis distintas en el día/semana, ascenso/descenso, alternas)?', 'Criterio del modelo.'],
  dispensingConditions: ['clinical', '¿Hay ≥2 fármacos/soporte nutricional con condiciones de dispensación distintas (extranjero, fórmula magistral, visado, estupefaciente)?', 'Criterio del modelo.'],
  highRiskMeds: ['clinical', 'Revise el listado ISMP, estrecho margen y toxicidad [PENDIENTE: listado no incorporado].', 'Listados externos.'],
  domicileHandling: ['clinical', '¿Hay que partir, triturar, abrir o disolver la medicación en casa?', 'Criterio del modelo.'],
  hazardousMeds: ['clinical', 'Revise el listado de medicamentos peligrosos del centro [PENDIENTE: listado no incorporado].', 'Listado externo.'],
  polypharmacy: ['clinical', '¿Cuántos principios activos toma de forma concurrente y crónica (≥5)?', 'Corte del modelo.'],
  adherenceSuspicion: ['adherence', 'Valore la adherencia (dispensación, entrevista, cuestionario del centro).', 'Instrumento no definido en el modelo [PENDIENTE].'],
  adverseEffects: ['clinical', '¿Hay efectos adversos reportados, confirmados o sospechados?', 'Criterio del modelo.'],
  schoolMedication: ['socialSupport', '¿Toma medicación en horario escolar y falta enfermera/médico en el centro?', 'Criterio del modelo.'],
  languageBarrier: ['healthLiteracy', '¿Hay barrera idiomática o analfabetismo del paciente/familia?', 'Criterio del modelo.'],
  familyEnvironment: ['socialSupport', '¿Hay situación familiar difícil o vulnerabilidad social?', 'Criterio no operativo en el modelo [PENDIENTE].'],
  largeFamily: ['socialSupport', '¿Familia numerosa (≥3 hijos con 2 ascendientes) o monoparental con 2 hijos?', 'Criterio del modelo.']
};

export const variables = VARIABLES.map(v => ({id: v.id, label: v.label, dimension: v.dim, kind: v.type === 'age' ? 'number' : 'yesno',
  resolution: MANUAL.has(v.id) ? 'manual' : DERIVABLE.has(v.id) ? 'derivable' : 'extractable',
  interview: {category: IV[v.id][0], question: IV[v.id][1], why: IV[v.id][2]},
  windowMonths: v.id === 'hospitalUrgency' ? 12 : undefined, rules: RULES[v.id] || []}));

// ---- Condiciones de dispensación distintas (derivado de menciones expresas) ---------------------------------------------
const DISP = [['formula magistral', /\bformula(?:s)? magistral(?:es)?\b/], ['medicamento extranjero', /\bmedicament(?:o|os) extranjer[oa]s?|\bextranjero\b[^.;]{0,15}\bmedicamento|\buso compasivo\b/], ['visado', /\bvisado(?: de inspeccion)?\b|\bhomologacion\b/], ['estupefaciente', /\bestupefaciente(?:s)?\b|\bopioide(?:s)? (?:mayor|potente)\b/], ['soporte nutricional', /\bsoporte nutricional\b|\bnutricion (?:enteral|parenteral)\b|\bformula (?:especial|elemental|hipercalorica)\b/]];
function dispensingProposals(doc, api, opts) {
  const seen = new Map();
  for (const [name, re] of DISP) { const m = doc.t.match(re); if (!m) continue; const c = coreContextOf(doc, m.index, m.index + m[0].length, {referenceDate: opts.referenceDate}); if (c.family || c.negated || c.uncertain || c.noInfo || c.resolved || c.planned) continue; seen.set(name, m); }
  const list = [...seen.entries()]; if (!list.length) return [];
  const ev = evidenceOf(doc, list[0][1].index, list[0][1].index + list[0][1][0].length, null), sup = list.map(x => ({text: x[0], rule: 'condición de dispensación'}));
  return [list.length >= 2
    ? api.derived('dispensingConditions', {rule: 'dispensingConditions.recuento', value: 'yes', derived: false, evidence: ev, supporting: sup, reason: `${list.length} condiciones de dispensación distintas mencionadas (${list.map(x => x[0]).join(', ')}); criterio del modelo: ≥2 con condiciones distintas.`})
    : api.derived('dispensingConditions', {rule: 'dispensingConditions.una', value: 'yes', review: true, evidence: ev, supporting: sup, reason: `Una sola condición mencionada (${list[0][0]}): el modelo exige ≥2 fármacos/soporte con condiciones distintas; confirmar.`})];
}

export const adapter = {
  id: 'cmo-pediatria', name: 'SIAF-CMO Pediatría', version: ADAPTER_VERSION,
  vocabulary: ['gastrostomia', 'inmunosupresor', 'adherencia', 'ingreso', 'urgencias', 'polimedicacion', 'comorbilidades', 'desnutricion', 'obesidad', 'traqueostomia', 'barrera', 'idiomatica', 'colegio', 'escolar', 'lactante', 'preescolar', 'adolescente', 'formula', 'magistral', 'extranjero'],
  variables,
  derive({doc, opts}, api) { return dispensingProposals(doc, api, opts); },
  fromMeds(meds, api) {
    const out = [], ev = e => evidenceOf(api.doc, e.start, e.end, null);
    const active = meds.entries.filter(e => e.status === 'active'), chronic = active.filter(e => e.regimen !== 'prn');
    const keys = new Set(chronic.map(e => (e.principles || []).slice().sort().join('+')));
    if (keys.size >= 5) out.push(api.derived('polypharmacy', {rule: 'polypharmacy.lista', value: 'yes', evidence: ev(chronic[0]), reason: `${keys.size} principios activos crónicos distintos con estado activo (≥5), contados como principios (una asociación = 1) (derivado).`, supporting: chronic.slice(0, 12).map(e => ({text: e.product, rule: 'principio activo crónico'}))}));
    for (const e of active.filter(e => IMMUNO_CLASSES.test(e.class || ''))) out.push(api.derived('immunosuppressant', {rule: 'immunosuppressant.farmaco', value: 'yes', derived: false, evidence: ev(e), reason: `${e.product} (${e.class}): fármaco inmunosupresor/inmunomodulador activo según el diccionario [PENDIENTE: revisión por farmacéutico de hospital].`}));
    for (const e of active.filter(e => /(corticoide sistemico)/i.test(e.class || ''))) out.push(api.derived('immunosuppressant', {rule: 'immunosuppressant.corticoide', value: 'yes', review: true, evidence: ev(e), reason: `${e.product}: corticoide sistémico; el modelo no precisa si cuenta como inmunosupresor: confirmar.`}));
    for (const e of active.filter(e => /(antiepileptico|antiarritmico|antivitamina k|ACOD|inmunosupresor)/i.test(e.class || ''))) out.push(api.derived('highRiskMeds', {rule: 'highRiskMeds.clase', value: 'yes', review: true, evidence: ev(e), reason: `${e.product} (${e.class}): posible medicamento de estrecho margen/alto riesgo; los listados no están incorporados ${PEND_LIST}.`}));
    return out;
  },
  uncertainty: null
};

/** Incertidumbre con el motor ORIGINAL calculate(). El dominio de la edad: un representante por tramo. */
export function withCase(calculate) {
  const domain = Object.fromEntries(VARIABLES.filter(v => v.type !== 'age').map(v => [v.id, ['yes', 'no']]));
  domain.age = ['1', '4', '8', '15'];
  return {...adapter, uncertainty: {domain, levelOrder: ['P3', 'P2', 'P1'],
    evaluate: values => { const {age, ...rest} = values; const r = calculate({values: rest, ageYears: age === undefined ? undefined : Number(age)}); return {score: r.total, level: r.finalPriority}; }}};
}
