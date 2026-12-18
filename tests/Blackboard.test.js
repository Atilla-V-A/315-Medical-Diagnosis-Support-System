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

const TROPONIN = {id: 'elevated-troponin', source: 'Lab Analysis', detail: 'troponin is 80 ng/L'};
const HEART_ATTACK = {diagnosis: 'heart-attack', confidence: 0.5, source: 'Cardiology', reason: 'Chest pain and sweating'};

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
  test('stores a finding that other experts can check for', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    assert.ok(board.hasFinding('elevated-troponin'));
    assert.ok(!board.hasFinding('low-oxygen'));
    assert.equal(board.getFinding('elevated-troponin').source, 'Lab Analysis');
    assert.ok(board.hasContribution('Lab Analysis'));
  });

  test('rejects an invalid finding without changing the board', () => {
    const board = boardWithPatient();
    const version = board.getVersion();
    assert.throws(() => board.addFinding({...TROPONIN, id: 'high-troponin'}), ValidationError);
    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getVersion(), version);
  });

  test('ignores a finding whose id is already on the board', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    const version = board.getVersion();
    assert.equal(board.addFinding({...TROPONIN, source: 'Cardiology'}), null);
    assert.equal(board.getFindings().length, 1);
    assert.equal(board.getVersion(), version, 'nothing new, so the version stays the same');
  });

   test('cannot add findings before a patient is entered', () => {
    assert.throws(() => new Blackboard().addFinding(TROPONIN), BlackboardError);
  });

   test('filters findings by expert', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    board.addFinding({ id: 'high-fever', source: 'Infection', detail: '39.5 °C'});
    assert.equal(board.getFindings({source: 'Infection'}).length, 1);
    assert.equal(board.getFindings().length, 2);
  });
});

describe('Blackboard: conclusion, reset and history', () => {
  test('stores the conclusion and closes the session', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    board.complete({ summary: 'Possible heart attack', confidence:0.8, supportingFindingIds: ['elevated-troponin']});
    assert.equal(board.getStatus(), STATUS.COMPLETE);
    assert.deepEqual([...board.getConclusion().supportingFindingIds], ['elevated-troponin']);
    assert.throws(() => board.addHypothesis(HEART_ATTACK), /already complete/);
  });
 
  test('rejects an invalid conclusion', () => {
    const board = boardWithPatient();
    assert.throws(() => board.complete({summary: '', confidence: 5, supportingFindingIds: ['low-oxygen']}),
  (error) => error instanceof ValidationError && error.details.length === 3);
  assert.equal(board.getStatus(), STATUS.IN_PROGRESS);
  });

  test('keeps a history of contributions in order', () => {
    const board = boardWithPatient();
    board.addHypothesis(HEART_ATTACK);
        board.addFinding(TROPONIN);
    board.addHypothesis({...HEART_ATTACK, confidence: 0.8})
    assert.deepEqual(board.getHistory().map((h) => `${h.seq}. ${h.source}`),
    ['1. User', '2. Cardiology', '3. Lab Analysis', '4. Cardiology']);
    assert.match(board.getHistory()[3].message, /updated from 0.5 to 0.8/);
  });

  test('reset empties the board but the version keeps going up', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    board.addHypothesis(HEART_ATTACK);
    const version = board.getVersion();
    board.reset();
    assert.equal(board.getStatus(), STATUS.EMPTY);
    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHistory().length, 0);
    assert.equal(board.getHypotheses().length, 0);
    assert.ok(board.getVersion() > version);

  });

 test('snapshot returns everything for the UI', () => {
    const board = boardWithPatient();
    board.addFinding(TROPONIN);
    board.addHypothesis(HEART_ATTACK);
    const snap = board.snapshot();
    assert.equal(snap.status, STATUS.IN_PROGRESS);
    assert.equal(snap.findings.length, 1);
    assert.equal(snap.hypotheses.length, 1);
    assert.equal(snap.history.length, 3);
  
 });
});


describe('Blackboard: change notifications', () => {
  test('notifies subscriber of every change, in order', () => {
    const board = new Blackboard();
    const events = [];
    board.subscribe((event) => events.push(`${event.version}:${event.type}`));
    board.setPatient(PATIENT);
    board.addFinding(TROPONIN);
    board.addHypothesis(HEART_ATTACK);
    board.reset();
    assert.deepEqual(events, ['1:patient', '2:finding', '3:hypothesis', '4:reset']);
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

  test('sends the new entry as the event data', () => {
    const board = boardWithPatient();
    let recieved = null;
    board.subscribe((event) => {recieved = event.data;});
    board.addHypothesis(HEART_ATTACK);
    assert.equal(recieved.diagnosis, 'heart-attack');
  })
  test('a failing subscriber does not stop the others', (t) => {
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

describe('Blackboard: hypotheses', () => {
  test('stores a hypothesis', () => {
    const board = boardWithPatient();
    const stored = board.addHypothesis(HEART_ATTACK);
    assert.equal(stored.confidence, 0.5);
    assert.equal(board.getHypotheses().length, 1);
  });

  test('replaces an expert\'s hypothesis when it changes its confidence', () => {
    const board =  boardWithPatient();
    board.addHypothesis(HEART_ATTACK);
    board.addFinding(TROPONIN);
    board.addHypothesis({...HEART_ATTACK, confidence: 0.8, reason: 'Chest pain with high troponin'});
    const hypothesis = board.getHypotheses({diagnosis: 'heart-attack'});
    assert.equal(hypothesis.length, 1, 'replaced, not added twice');
    assert.equal(hypothesis[0].confidence, 0.8);
  });

  test('keeps hypotheses from different experts about the same diagnosis', () => {
    const board = boardWithPatient();
    board.addHypothesis({diagnosis: 'pneumonia', confidence: 0.6, source: 'Respiratory', reason: 'Cough and low oxygen'});
    board.addHypothesis({diagnosis: 'pneumonia', confidence: 0.4, source: 'Infection', reason: 'Fever and inflammation'});
    assert.equal(board.getHypotheses({diagnosis: 'pneumonia'}).length, 2);
  });

  test('an identical hypothesis is not a change', (t) => {
    const board = boardWithPatient();
    board.addHypothesis(HEART_ATTACK);
    const version = board.getVersion();
    assert.equal(board.addHypothesis(HEART_ATTACK), null);
    assert.equal(board.getVersion(), version);
  });

  test('rejects an invalid confidence', () => {
   const board = boardWithPatient();
   assert.throws(() => board.addHypothesis({...HEART_ATTACK, confidence: 1.5}),
  (error) => error instanceof ValidationError && error.details.includes('confidence must be a number between 0 and 1'));
  });

  test('returns hypotheses most confident first', () => {
    const board = boardWithPatient();
    board.addHypothesis({diagnosis: 'pneumonia', confidence: 0.3, source: 'Respiratory', reason: 'Cough'});
    board.addHypothesis({...HEART_ATTACK, confidence: 0.8});
    assert.deepEqual(board.getHypotheses().map((h) => h.diagnosis), ['heart-attack', 'pneumonia']);
  });
});