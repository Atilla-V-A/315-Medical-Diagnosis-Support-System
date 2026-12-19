import test from 'node:test';
import assert from 'node:assert/strict';
import { Controller } from '../src/controller/Controller.js';

// A small stand-in for P1's Blackboard, with only what the Controller uses.
function createFakeBlackboard() {
  let patient = null;
  let findings = [];
  let hypotheses = [];
  let version = 0;
  const listeners = [];
  const notify = (type, data) => {
    version++;
    listeners.forEach((listener) => listener({ type, version, data }));
  };

  return {
    setPatient(data) {
      if (!data) throw new Error('Invalid patient data');
      patient = data;
      findings = [];
      hypotheses = [];
      notify('patient', data);
    },
    getPatient: () => patient,
    getVersion: () => version,
    hasFinding: (id) => findings.some((f) => f.id === id),
    getFindings: () => [...findings],
    addFinding(finding) {
      if (this.hasFinding(finding.id)) return;
      findings.push(finding);
      notify('finding', finding);
    },
    getHypotheses: () => [...hypotheses].sort((a, b) => b.confidence - a.confidence),
    addHypothesis(h) {
      const i = hypotheses.findIndex((x) => x.source === h.source && x.diagnosis === h.diagnosis);
      if (i >= 0 && hypotheses[i].confidence === h.confidence) return;
      if (i >= 0) hypotheses[i] = h;
      else hypotheses.push(h);
      notify('hypothesis', h);
    },
    subscribe: (listener) => listeners.push(listener),
  };
}

// An expert that writes one hypothesis, and a higher one once a finding exists.
function hypothesisExpert(source, diagnosis, confidence, { boostedBy, boosted } = {}) {
  const wanted = (bb) => (boostedBy && bb.hasFinding(boostedBy) ? boosted : confidence);
  return {
    name: source,
    canContribute: (bb) =>
      !bb.getHypotheses().some((h) => h.source === source && h.confidence === wanted(bb)),
    contribute: (bb) =>
      bb.addHypothesis({ diagnosis, confidence: wanted(bb), source, reason: 'test' }),
  };
}

function findingExpert(source, id) {
  return {
    name: source,
    canContribute: (bb) => !bb.hasFinding(id),
    contribute: (bb) => bb.addFinding({ id, source, detail: 'test' }),
  };
}

test('runs experts round by round and stops when a round changes nothing', () => {
  const cardiology = hypothesisExpert('Cardiology', 'heart-attack', 0.5, {
    boostedBy: 'elevated-troponin',
    boosted: 0.8,
  });
  const lab = findingExpert('Lab Analysis', 'elevated-troponin');
  const controller = new Controller(createFakeBlackboard(), [cardiology, lab]);

  controller.start({ age: 58 });
  const results = controller.run();

  assert.deepEqual(
    controller.getLog().map((e) => `${e.round} ${e.expert}`),
    ['1 Cardiology', '1 Lab Analysis', '2 Cardiology'],
  );
  assert.equal(results[0].diagnosis, 'heart-attack');
  assert.equal(results[0].confidence, 0.8);
  assert.deepEqual(controller.getStatus(), {
    started: true, finished: true, round: 3, stopReason: 'no-change',
  });
});

test('step() runs one expert at a time and returns null when finished', () => {
  const controller = new Controller(createFakeBlackboard(), [findingExpert('Lab Analysis', 'inflammation')]);
  controller.start({ age: 30 });

  const entry = controller.step();
  assert.equal(entry.expert, 'Lab Analysis');
  assert.equal(entry.changes[0].type, 'finding');
  assert.equal(controller.step(), null);
  assert.equal(controller.step(), null);
});

test('combines confidences of experts that agree', () => {
  const controller = new Controller(createFakeBlackboard(), [
    hypothesisExpert('Respiratory', 'pneumonia', 0.6),
    hypothesisExpert('Infection', 'pneumonia', 0.4),
    hypothesisExpert('Neurology', 'migraine', 0.3),
  ]);
  controller.start({ age: 40 });
  const results = controller.run();

  assert.deepEqual(results.map((r) => [r.diagnosis, r.confidence]), [['pneumonia', 0.76], ['migraine', 0.3]]);
  assert.deepEqual(results[0].supporters.map((s) => s.source), ['Respiratory', 'Infection']);
});

test('logs an expert that throws and lets the others continue', () => {
  const broken = {
    name: 'Broken',
    canContribute: () => true,
    contribute: () => {
      throw new Error('something went wrong');
    },
  };
  const controller = new Controller(createFakeBlackboard(), [broken, hypothesisExpert('Cardiology', 'arrhythmia', 0.4)]);
  controller.start({ age: 70 });
  const results = controller.run();

  const errors = controller.getLog().filter((e) => e.status === 'error');
  assert.equal(errors[0].expert, 'Broken');
  assert.equal(errors[0].message, 'something went wrong');
  assert.equal(results[0].diagnosis, 'arrhythmia');
});

test('stops after maxRounds when experts keep changing the board', () => {
  let confidence = 0;
  const restless = {
    name: 'Restless',
    canContribute: () => true,
    contribute: (bb) => {
      confidence = Math.min(1, confidence + 0.1);
      bb.addHypothesis({ diagnosis: 'influenza', confidence, source: 'Restless', reason: 'test' });
    },
  };
  const controller = new Controller(createFakeBlackboard(), [restless], { maxRounds: 3 });
  controller.start({ age: 25 });
  controller.run();

  assert.equal(controller.getLog().length, 3);
  assert.equal(controller.getStatus().stopReason, 'max-rounds');
});

test('invalid patient data is passed on and nothing starts', () => {
  const controller = new Controller(createFakeBlackboard(), [findingExpert('Lab Analysis', 'inflammation')]);

  assert.throws(() => controller.start(null), /Invalid patient data/);
  assert.equal(controller.getStatus().started, false);
  assert.throws(() => controller.step(), /start\(patient\)/);
});

test('start() clears the log of the previous patient', () => {
  const controller = new Controller(createFakeBlackboard(), [findingExpert('Lab Analysis', 'inflammation')]);
  controller.start({ age: 30 });
  controller.run();
  controller.start({ age: 31 });

  assert.equal(controller.getLog().length, 0);
  assert.equal(controller.getStatus().finished, false);
});
