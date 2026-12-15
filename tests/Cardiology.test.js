
import test from "node:test";
import assert from "node:assert/strict";
import { Cardiology } from "../src/experts/Cardiology.js";
import { LabAnalysis } from "../src/experts/LabAnalysis.js";

// Temporary mock following the agreed Blackboard interface.
function createMockBlackboard(patient) {
    const findings = [];
    const hypotheses = [];

    return {
        getPatient() {
            return patient;
        },

        hasFinding(id) {
            return findings.some(finding => finding.id === id);
        },

        addFinding(finding) {
            if (!this.hasFinding(finding.id)) {
                findings.push(finding);
            }
        },

        getFindings() {
            return findings.map(finding => ({ ...finding }));
        },

        getHypotheses() {
            return hypotheses.map(hypothesis => ({ ...hypothesis }));
        },

        addHypothesis(hypothesis) {
            const index = hypotheses.findIndex(
                existing =>
                    existing.diagnosis === hypothesis.diagnosis &&
                    existing.source === hypothesis.source
            );

            if (index === -1) {
                hypotheses.push(hypothesis);
            } else {
                hypotheses[index] = hypothesis;
            }
        }
    };
}

// Patient data follows Person 1's format.
function createPatient(symptoms = [], vitals = {}, labs = {}) {
    return {
        age: 58,
        sex: "male",
        symptoms,
        history: [],
        vitals: {
            temperature: null,
            heartRate: null,
            respiratoryRate: null,
            systolicBP: null,
            diastolicBP: null,
            spo2: null,
            ...vitals
        },
        labs: {
            glucose: null,
            troponin: null,
            wbc: null,
            crp: null,
            ...labs
        }
    };
}

test("Creates heart attack hypothesis for chest pain", () => {
    const board = createMockBlackboard(
        createPatient(["chest-pain"])
    );

    assert.equal(Cardiology.canContribute(board), true);

    Cardiology.contribute(board);

    const hypothesis = board.getHypotheses()[0];

    assert.equal(hypothesis.diagnosis, "heart-attack");
    assert.equal(hypothesis.confidence, 0.3);
    assert.equal(hypothesis.source, "Cardiology");
});

test("Assigns higher confidence for chest pain and sweating", () => {
    const board = createMockBlackboard(
        createPatient(["chest-pain", "sweating"])
    );

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.5);
});

test("Uses elevated troponin finding", () => {
    const board = createMockBlackboard(
        createPatient(["chest-pain"])
    );

    board.addFinding({
        id: "elevated-troponin",
        source: "Lab Analysis",
        detail: "Troponin is 80 ng/L"
    });

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.8);
});

test("Creates arrhythmia hypothesis for palpitations", () => {
    const board = createMockBlackboard(
        createPatient(["palpitations"])
    );

    Cardiology.contribute(board);

    const hypothesis = board.getHypotheses()[0];

    assert.equal(hypothesis.diagnosis, "arrhythmia");
    assert.equal(hypothesis.confidence, 0.4);
});

test("Assigns higher confidence for palpitations and dizziness", () => {
    const board = createMockBlackboard(
        createPatient(["palpitations", "dizziness"])
    );

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.7);
});

test("Uses elevated heart rate for arrhythmia hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["palpitations"], { heartRate: 120 })
    );

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.7);
});

test("Uses low heart rate for arrhythmia hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["palpitations"], { heartRate: 50 })
    );

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.7);
});

test("Handles missing heart rate", () => {
    const board = createMockBlackboard(
        createPatient(["palpitations"], { heartRate: null })
    );

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.4);
});

test("Produces multiple hypotheses when applicable", () => {
    const board = createMockBlackboard(
        createPatient(["chest-pain", "palpitations"])
    );

    Cardiology.contribute(board);

    const hypotheses = board.getHypotheses();

    assert.equal(hypotheses.length, 2);
    assert.ok(hypotheses.some(h => h.diagnosis === "heart-attack"));
    assert.ok(hypotheses.some(h => h.diagnosis === "arrhythmia"));
});

test("Does not contribute for unrelated symptoms", () => {
    const board = createMockBlackboard(
        createPatient(["cough", "sore-throat"])
    );

    assert.equal(Cardiology.canContribute(board), false);

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses().length, 0);
});

test("Does not contribute when no patient exists", () => {
    const board = createMockBlackboard(null);

    assert.equal(Cardiology.canContribute(board), false);

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses().length, 0);
});

test("Does not repeatedly contribute unchanged hypotheses", () => {
    const board = createMockBlackboard(
        createPatient(["chest-pain"])
    );

    Cardiology.contribute(board);

    assert.equal(Cardiology.canContribute(board), false);

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses().length, 1);
});

test("canContribute does not modify the blackboard", () => {
    const board = createMockBlackboard(
        createPatient(["chest-pain"])
    );

    assert.equal(Cardiology.canContribute(board), true);
    assert.equal(board.getHypotheses().length, 0);
    assert.equal(board.getFindings().length, 0);
});

test("Updates hypothesis after Lab Analysis contributes a finding", () => {
    const board = createMockBlackboard(
        createPatient(
            ["chest-pain", "sweating"],
            {},
            { troponin: 80 }
        )
    );

    // Round 1: Cardiology creates an initial hypothesis.
    Cardiology.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.5);
    assert.equal(Cardiology.canContribute(board), false);

    // Lab Analysis contributes new information.
    assert.equal(LabAnalysis.canContribute(board), true);
    LabAnalysis.contribute(board);

    assert.equal(board.hasFinding("elevated-troponin"), true);

    // Round 2: Cardiology reacts to the new finding.
    assert.equal(Cardiology.canContribute(board), true);

    Cardiology.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.8);

    // The old hypothesis is replaced, not duplicated.
    assert.equal(board.getHypotheses().length, 1);

    // Neither expert has anything new to contribute.
    assert.equal(Cardiology.canContribute(board), false);
    assert.equal(LabAnalysis.canContribute(board), false);
});
