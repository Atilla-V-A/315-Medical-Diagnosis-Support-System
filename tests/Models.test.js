import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {Patient, calculateBmi} from '../src/models/Patient.js';
import { Finding } from '../src/models/Finding.js';
import { ValidationError } from '../src/errors.js';

const VALID_PATIENT = {
  age: 58,
  sex: 'Male',
  heightCm: 175,
  weightKg: 98,
  symptoms: ['Chest-Pain', 'sweating', 'sweating '],
  symptomDays: 2,
  vitals: {heartRate: 112, systolicBP: 150, diastolicBP: 95},
  labs: {troponin: 80},
  history: ['Hypertension', 'smoker']
};

function problemsOf(fn) {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof ValidationError, `expected ValidationError, got ${error.name}`);
    return error.details;
  }
  assert.fail('expected a ValidationError');
}

describe('Patient model', () => {
  test('stores a valid patient and cleans the lists', () => {
    const patient = new Patient(VALID_PATIENT);
    assert.equal(patient.sex, 'male');
    assert.deepEqual([...patient.symptoms], ['chest-pain', 'sweating']);
    assert.deepEqual([...patient.history], ['hypertension', 'smoker']);
  });

  test('fills values that were not entered with null', ()=> {
    const patient = new Patient(VALID_PATIENT);
    assert.equal(patient.vitals.heartRate, 112);
    assert.equal(patient.vitals.temperature, null);
    assert.equal(patient.labs.troponin, 80);
    assert.equal(patient.labs.crp, null);
  });

  test('calculates BMI from height and weight', ()=> {
    assert.equal(new Patient(VALID_PATIENT).bmi, 32);
    assert.equal(calculateBmi(160, 50), 19.5);
    assert.equal(calculateBmi(null, 70), null);
  });

  test('reports every out-of-range value at once', ()=> {
    const problems = problemsOf(() => new Patient({
      age: -5, sex:'x', symptoms: ['cough'], vitals:{temperature:60}, labs:{troponin: -1}
    }));
    assert.deepEqual(problems, [
      'age must be between 0 and 120',
      'sex must be one of: female, male',
      'temperature must be between 30 and 45',
      'troponin must be between 0 and 50000'
    ]);
  });

  test('rejects unknown symptoms, comditions and lab fields', () => {
    const problems = problemsOf(() => new Patient({
      age: 30, sex:'female', symptoms: ['coughing'], history:['flu'], labs:{sugar: 5}
    }));
    assert.ok(problems.includes('unknown symptoms: coughing'));
    assert.ok(problems.includes('unknown history: flu'));
    assert.ok(problems.includes('unknown labs field: sugar'));
  });

  test('checks rules that involve more than one field', () => {
    const problems = problemsOf(() => new Patient({
      age: 30, sex:'male', history: ['pregnant'], vitals: {systolicBP:80, diastolicBP: 90}
    }));
    assert.ok(problems.includes('systolic pressure must be higher than diastolic pressure'));
    assert.ok(problems.includes('pregnant can only be selected for a female patient'));
  });

  test('requires at least one symptom or vital sign', () => {
    assert.deepEqual(problemsOf(() => new Patient({age:30, sex: 'female'})),
     ['Enter at least one symptom or one vital sign']);
  });

  test('cannot be changed after it is created', () => {
    const patient = new Patient(VALID_PATIENT);
    assert.throws(() => {patient.age = 99;}, TypeError);
    assert.throws(() => {patient.symptoms.push('fever');}, TypeError);
    assert.throws(() => {patient.labs.troponin = 0;}, TypeError);
  });
});

describe('Finding model', () => {
  const META ={id: 'F1', createdAt: 't1'};

  test('stores a valid finding with the id and time from the blackboard', () => {
    const finding = new Finding(
      {source: ' LabExpert ', type: 'observation', label: 'Elevated troponin', confidence: 0.9}, META);
      assert.equal(finding.id, 'F1');
      assert.equal(finding.source, 'LabExpert');
      assert.equal(finding.details, '');
      assert.deepEqual([...finding.basedOn], []);
    });    

  test('rejects missing field, unknown types and invalid confidence', ()=>{    
    const problems = problemsOf(() => new Finding({source:'', type: 'guess', label:'', confidence: 1.5}, META));  
    assert.equal(problems.length, 4);
  });

  test('cannot be changed after it is created', () => {
    const finding = new Finding({source: 'LabExpert', type:'observation', label:'x', confidence: 1}, META);
    assert.throws(() => {finding.confidence = 0}, TypeError);
  });
});