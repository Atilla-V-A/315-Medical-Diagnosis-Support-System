import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import { Blackboard, STATUS } from '../src/blackboard/Blackboard.js';
import {ValidationError, BlackboardError} from '../src/errors.js';

const PATIENT = {
  age: 58,
  sex: 'male',
  symptoms: ['chest-pain', 'sweating'],
  vitals: {heartRate: 112},
  labs: {troponin: 80},
};

const TROPONIN = {source: 'LabExpert', type: 'observation', label: 'Elevated troponin', confidence: 0.9};
const HEART_ATTACK = {source: 'CardiologyExpert', type: 'hypothesis', label: 'Possible heart attack', confidence: 0.8};

// A blackboard with a fake clock (t1, t2, ...) and a patient already stored
function boardWithPatient() {
  let tick = 0;
  const board = new Blackboard({now: () => `t${++tick}`});
  board.setPatient(PATIENT);
  return board;
}

describe('Blackboard: patient', () => {
  test('starts empty', () => {
    const board = new Blackboard();
    assert.equal(board.getStatus(), STATUS.EMPTY);
    assert.equal(board.getPatient(), null);
    assert.equal(board.getVersion(), 0);
  });

  test('stores a valid patient and starts the session', () => {
    const board = boardWithPatient();
    assert.equal(board.getStatus(), STATUS.IN_PROGRESS);
    assert.equal(board.getPatient().age , 58);
  });

  test('rejects an invalid patient and stays empty', () => {
    const board = new Blackboard();
    assert.throws(() => board.setPatient({ age: 200, sex:'male', symptoms:['cough']}), ValidationError);
    assert.equal(board.getStatus(), STATUS.EMPTY);
    assert.equal(board.getVersion(), 0);
  });
});

describe('Blackboard: findings', () => {
  test('gives findings ids in order and records who wrote them', () => {
    const board = boardWithPatient();
    const first = board.addFinding(TROPONIN);
    const second = board.addFinding(HEART_ATTACK);
    assert.deepEqual([first.id, second.id], ['F1', 'F2']);
    assert.ok(board.hasContribution('LabExpert'));
    assert.ok(!board.hasContribution('RespiratoryExpert'));
  });

  test('lets an expert build on an another expert\'s finding', () => {
    const board = boardWithPatient();
    const troponin = board.addFinding(TROPONIN);
    const hypothesis = board.addFinding({...HEART_ATTACK, basedOn: [troponin.id]});
    assert.deepEqual([...hypothesis.basedOn], ['F1']);
   
  });

  test('rejects a finding based on an unknown finding', () => {
    const board = boardWithPatient();
    assert.throws(() => board.addFinding({...HEART_ATTACK, basedOn: ['F99']}),
    (error) => error instanceof ValidationError && 
    error.details.includes('basedOn refers to unknown findings: F99')); 
  });

  test('rejects an invalid finding without changing the board', () => {
    const board = boardWithPatient();
    const version = board.getVersion();
    assert.throws(() => board.addFinding({...TROPONIN, confidence: 2}), ValidationError);
    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getVersion(), version);
  });

  test('ignores the same finding written twice by the same expert', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    const version = board.getVersion();
    assert.equal(board.addFinding(TROPONIN), null);
    assert.equal(board.getFindings().length, 1);
    assert.equal(board.getVersion(), version, 'nothing new, so the version stays the same');
  });

   test('cannot add findings before a patient is entered', () => {
    assert.throws(() => new Blackboard().addFinding(TROPONIN), BlackboardError);
  });

   test('filters findings and sorts hypotheses by confidence', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    board.addFinding({ source: 'RespiratoryExpert', type: 'hypothesis', label:'Pneumonia', confidence:0.3});
    board.addFinding(HEART_ATTACK);
    assert.equal(board.getFindings({source: 'LabExpert'}).length, 1);
    assert.equal(board.getFindings({type: 'observation'}).length, 1);
    assert.deepEqual(board.getHypotheses().map((h) => h.label), ['Possible heart attack', 'Pneumonia']);
  });
});

describe('Blackboard: conclusion, reset and history', () => {
  test('stores the conclusion and closes the session', () => {
    const board = boardWithPatient();
    const troponin = board.addFinding(TROPONIN);
    board.complete({ summary: 'Possible heart attack', confidence:0.8, supportingFindingIds: [troponin.id]});
    assert.equal(board.getStatus(), STATUS.COMPLETE);
    assert.deepEqual([...board.getConclusion().supportingFindingIds], ['F1']);
    assert.throws(() => board.addFinding({...TROPONIN, label: 'Late finding'}), /already complete/);
  });
 
  test('rejects an invalid conclusion', () => {
    const board = boardWithPatient();
    assert.throws(() => board.complete({summary: '', confidence: 5, supportingFindingIds: ['F9']}),
  (error) => error instanceof ValidationError && error.details.length === 3);
  assert.equal(board.getStatus(), STATUS.IN_PROGRESS);
  });

  test('keeps a history of contributions in order', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    board.addFinding(HEART_ATTACK);
    board.complete({ summary: 'Possible heart attack', confidence: 0.8});
    assert.deepEqual(board.getHistory().map((h) => `${h.seq}. ${h.source}`),
    ['1. User', '2. LabExpert', '3. CardiologyExpert', '4. Controller']);
  });

  test('reset empties the board but the version keeps going up', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    const version = board.getVersion();
    board.reset();
    assert.equal(board.getStatus(), STATUS.EMPTY);
    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHistory().length, 0);
    assert.ok(board.getVersion() > version);
  });

 test('snapshot returns everything for the UI', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    const snap = board.snapshot();
    assert.equal(snap.status, STATUS.IN_PROGRESS);
    assert.equal(snap.findings.length, 1);
    assert.equal(snap.history.length, 2);
  
 });
});


describe('Blackboard: change notifications', () => {
  test('notifies subscriber of every change, in order', () => {
    const board = new Blackboard();
    const events = [];
    board.subscribe((event) => events.push(`${event.version}:${event.type}`));
    board.setPatient(PATIENT);
    board.addFinding(TROPONIN);
    board.complete({summary: 'Possible heart attack', confidence: 0.8});
    board.reset();
    assert.deepEqual(events, ['1:patient-set', '2:finding-added', '3:completed', '4:reset']);
  });

  test('unsubscribe stops notifications', () => {
    const board = new Blackboard();
    let count = 0;
    const unsubscribe = board.subscribe(() => count++);
    board.setPatient(PATIENT);
    unsubscribe();
    board.addFinding(TROPONIN);
    assert.equal(count, 1);
  });

  test('test a failing subscriber does not stop the others', (t) => {
    t.mock.method(console, 'error', () => {});
    const board = new Blackboard();
    let recieved = 0;
    board.subscribe(() => {throw new Error('broken listener'); });
    board.subscribe(() => {recieved++;});
    board.setPatient(PATIENT);
    board.addFinding(TROPONIN);
    assert.equal(recieved, 2);
    assert.equal(board.getFindings().length, 1);
  });

  test('rejects a listener that is not a function', () => {
    assert.throws(() => new Blackboard().subscribe('not a function'), BlackboardError);
  });
});