import {ValidationError} from '../errors.js';

//symptoms the user can select. expert compare these ids
export const SYMPTOMS = Object.freeze([
  'fever', 'chills', 'cough', 'sore-throat', 'runny-nose', 'shortness-of-breath', 'chest-pain',
  'palpitations', 'sweating', 'fatigue', 'muscle-aches', 'headache', 'stiff-neck',
  'confusion', 'nausea', 'dizziness'
]);

//relevant medical history the user can select
export const CONDITIONS = Object.freeze([
  'asthma', 'copd', 'diabetes', 'hypertension', 'heart-disease', 'smoker',
  'immunocompromised', 'pregnant'
]);

export const SEXES = Object.freeze(['female', 'male']);
//accepted ranges for patient input, values outside these intervals are
//treated as input errors/typos
export const LIMITS = Object.freeze({
  age: {min:0, max:120},
  heightCm: {min: 40, max: 250},
  weightKg: {min:2, max: 350},
  symptomDays: {min:0, max:365},
  vitals :Object.freeze({
    temperature: {min:30, max:45}, //°C
    heartRate: {min: 20, max: 250}, // beats per minute
    respiratoryRate: {min: 5, max:60}, //breaths per minute
    systolicBP: {min: 50, max: 260}, // mmHg
    diastolicBP: {min: 30, max: 160}, // mmHg
    spo2: {min: 50, max:100} // %
  }),
  labs: Object.freeze({
    glucose: {min:20, max:600}, // mg/dL
    troponin: {min:0, max:50000}, // ng/L
    wbc: {min:0, max: 100}, // white blood cells 10^9 L
    crp: {min:0, max:500} // C-reactive protien, mg/L
  })
 

});

//patient information is entered by the user and is immutable once entered
export class Patient {

   //
    /**
     * @param {object} data
     * @param {number} data.age
     * @param {string} data.sex
     * @param {string[]} [data.symptoms] - each id assigned a symptom
     * @param {number} [data.symptomDays] - how long the symptoms have lasted
     * @param {number} [data.heightCm]
     * @param {number} [data.weightKg]
     * @param {object} [data.vitals] - keys from LIMITS.vitals
     * @param {object} [data.labs] - keys from LIMITS.labs
     * @param {string[]} [data.history] - ids from CONDITIONS
     */
    //
    
  constructor(data){
    const errors = Patient.validate(data);
    if(errors.length > 0){
      throw new ValidationError('Invalid patient data', errors);
    }

   
    //the use of freeze to allow expeetrs to read-only pstients data
    this.age = data.age;
    this.sex = data.sex.trim().toLowerCase();
    this.symptoms = Object.freeze(normalizeList(data.symptoms));
    this.symptomDays = data.symptomDays ?? null;
    this.heightCm = data.heightCm ?? null;
    this.weightKg = data.weightKg ?? null;
    this.bmi = calculateBmi(this.heightCm, this.weightKg);
    this.vitals = Object.freeze(pickValues(data.vitals, LIMITS.vitals));
    this.labs = Object.freeze(pickValues(data.labs, LIMITS.labs));
    this.history = Object.freeze(normalizeList(data.history));
    Object.freeze(this);
  }

  static validate(data){
    if(data===null || typeof data !== 'object'){
      return ['Patient data must be an object'];
    }

    const errors = [];

    checkNumber(errors, 'age', data.age, LIMITS.age, true);

    if (typeof data.sex !== 'string' || !SEXES.includes(data.sex.trim().toLowerCase())){
      errors.push(`sex must be one of: ${SEXES.join(', ')}`);
    }
    checkNumber(errors, 'symptomDays', data.symptomDays, LIMITS.symptomDays, false);
    checkNumber(errors, 'heightCm', data.heightCm, LIMITS.heightCm, false);
    checkNumber(errors, 'weightKg', data.weightKg, LIMITS.weightKg, false);

    checkList(errors, 'symptoms', data.symptoms, SYMPTOMS);
    checkList(errors, 'history', data.history, CONDITIONS);
    checkGroup(errors, 'vitals', data.vitals, LIMITS.vitals);
    checkGroup(errors, 'labs', data.labs, LIMITS.labs);

    const vitals = isObject(data.vitals) ? data.vitals: {};
    if(isNumber(vitals.systolicBP) && isNumber(vitals.diastolicBP) && vitals.systolicBP <= vitals.diastolicBP){
      errors.push('systolic pressure must be higher than diastolic pressure')
    }
    if(Array.isArray(data.history) && data.history.map(clean).includes('pregnant') && typeof data.sex === 'string' &&
  clean(data.sex) === 'male'){
    errors.push('pregnant can only be selected for a female patient');
  }

    const hasSymptoms = Array.isArray(data.symptoms) && data.symptoms.some((s) => clean(s));
    const hasVitals = Object.keys(LIMITS.vitals).some((key) => isNumber(vitals[key]));
    if (!hasSymptoms && !hasVitals){
      errors.push('Enter at least one symptom or one vital sign');
    }
    return errors;

  }
}





//BMI = weight / Height , rounded to 1 decimal, null if either is missing
export function calculateBmi(heightCm, weightKg){
  if(!isNumber(heightCm) || !isNumber(weightKg)) return null;
  const heightM = heightCm/100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

function checkNumber(errors, name, value, {min, max}, required){
  if(value === undefined || value===null || value === ''){
    if (required) errors.push(`${name} is required`);
    return;
  }
  if (!isNumber(value)){
    errors.push(`${name} must be a number`);
  } else if (value < min || value > max) {
    errors.push(`${name} must be between ${min} and ${max}`);
  }
}

function checkList(errors, name, list, allowed){
  if(list === undefined || list === null) return;
  if (!Array.isArray(list) || !list.every((item) => typeof item === 'string')){
    errors.push(`${name} must be a list of text values`);
    return;
  }

  const unknown = list.map(clean).filter((item) => item && !allowed.includes(item));
  if (unknown.length > 0) errors.push(`unknown ${name}: ${unknown.join(', ')}`);
}

//a group of numbers (vitals/labs) checked against their ranges
function checkGroup(errors, name, group, limits){
  if (group === undefined || group === null) return;
  if(!isObject(group)){
    errors.push(`${name} must be an object`);
    return;
  }
  for (const [key, range] of Object.entries(limits)){
    checkNumber(errors, key, group[key], range, false);
  }
  const unknown = Object.keys(group).filter((key) => !(key in limits));
  if (unknown.length > 0) errors.push(`unknown ${name} field: ${unknown.join(', ')}`);
}


//a value that was nor entered becomes null
function pickValues(group, limits){
  const source = isObject(group) ? group : {};
  return Object.fromEntries(Object.keys(limits).map((key) => [key, isNumber(source[key]) ? source[key]:null]));
}

//lower case, trimmed, no empty entries and duplicates.
function normalizeList(list = []){
  return [...new Set((list ?? []).map(clean).filter(Boolean))];
}
function clean(text){
  return String(text). trim().toLowerCase();
}

function isNumber(value){
  return typeof value === 'number' && !Number.isNaN(value);
}

function isObject(value){
  return value !== null && typeof value == 'object' && !Array.isArray(value);
}
