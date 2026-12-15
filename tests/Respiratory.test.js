
import test from "node:test";
import assert from "node:assert/strict";
import { Respiratory } from "../src/experts/Respiratory.js";
import { LabAnalysis } from "../src/experts/LabAnalysis.js";

// Temporary mock following the Blackboard interface.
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
        age: 45,
        sex: "female",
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

test("Detects low oxygen saturation", () => {
    const board = createMockBlackboard(
        createPatient(["fatigue"], { spo2: 91 })
    );

    assert.equal(Respiratory.canContribute(board), true);

    Respiratory.contribute(board);

    assert.equal(board.hasFinding("low-oxygen"), true);
    assert.equal(board.getFindings().length, 1);
    assert.equal(board.getFindings()[0].source, "Respiratory");
});

test("Does not produce low oxygen finding for normal saturation", () => {
    const board = createMockBlackboard(
        createPatient(["fatigue"], { spo2: 98 })
    );

    assert.equal(Respiratory.canContribute(board), false);

    Respiratory.contribute(board);

    assert.equal(board.getFindings().length, 0);
});

test("Does not produce low oxygen finding at exact threshold", () => {
    const board = createMockBlackboard(
        createPatient(["fatigue"], { spo2: 94 })
    );

    Respiratory.contribute(board);

    assert.equal(board.hasFinding("low-oxygen"), false);
});

test("Creates pneumonia hypothesis for respiratory symptoms", () => {
    const board = createMockBlackboard(
        createPatient(["cough", "shortness-of-breath"])
    );

    Respiratory.contribute(board);

    const hypothesis = board.getHypotheses()[0];

    assert.equal(hypothesis.diagnosis, "pneumonia");
    assert.equal(hypothesis.confidence, 0.4);
    assert.equal(hypothesis.source, "Respiratory");
});

test("Uses its own low oxygen finding to strengthen pneumonia hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(
            ["cough", "shortness-of-breath"],
            { spo2: 91 }
        )
    );

    Respiratory.contribute(board);

    assert.equal(board.hasFinding("low-oxygen"), true);
    assert.equal(board.getHypotheses()[0].confidence, 0.6);
});

test("Uses elevated respiratory rate for pneumonia hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(
            ["cough", "shortness-of-breath"],
            { respiratoryRate: 25 }
        )
    );

    Respiratory.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.6);
});

test("Uses inflammation finding for pneumonia hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["cough", "shortness-of-breath"])
    );

    board.addFinding({
        id: "inflammation",
        source: "Lab Analysis",
        detail: "CRP: 25 mg/L"
    });

    Respiratory.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.7);
});

test("Uses high fever finding for pneumonia hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["cough", "shortness-of-breath"])
    );

    board.addFinding({
        id: "high-fever",
        source: "Infection",
        detail: "Temperature is 39.5°C"
    });

    Respiratory.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.7);
});

test("Creates common cold hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["runny-nose", "sore-throat"])
    );

    Respiratory.contribute(board);

    const hypothesis = board.getHypotheses()[0];

    assert.equal(hypothesis.diagnosis, "common-cold");
    assert.equal(hypothesis.confidence, 0.5);
});

test("Assigns higher common cold confidence when cough is present", () => {
    const board = createMockBlackboard(
        createPatient(["runny-nose", "sore-throat", "cough"])
    );

    Respiratory.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.7);
});

test("Produces multiple hypotheses when applicable", () => {
    const board = createMockBlackboard(
        createPatient([
            "cough",
            "shortness-of-breath",
            "runny-nose",
            "sore-throat"
        ])
    );

    Respiratory.contribute(board);

    const hypotheses = board.getHypotheses();

    assert.equal(hypotheses.length, 2);
    assert.ok(hypotheses.some(h => h.diagnosis === "pneumonia"));
    assert.ok(hypotheses.some(h => h.diagnosis === "common-cold"));
});

test("Handles missing vital values", () => {
    const board = createMockBlackboard(
        createPatient(["cough", "shortness-of-breath"])
    );

    Respiratory.contribute(board);

    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses()[0].confidence, 0.4);
});

test("Does not contribute for unrelated symptoms", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "dizziness"])
    );

    assert.equal(Respiratory.canContribute(board), false);

    Respiratory.contribute(board);

    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses().length, 0);
});

test("Does not contribute when no patient exists", () => {
    const board = createMockBlackboard(null);

    assert.equal(Respiratory.canContribute(board), false);

    Respiratory.contribute(board);

    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses().length, 0);
});

test("Prevents duplicate findings and unchanged hypotheses", () => {
    const board = createMockBlackboard(
        createPatient(
            ["cough", "shortness-of-breath"],
            { spo2: 91 }
        )
    );

    Respiratory.contribute(board);

    assert.equal(Respiratory.canContribute(board), false);

    Respiratory.contribute(board);

    assert.equal(board.getFindings().length, 1);
    assert.equal(board.getHypotheses().length, 1);
});

test("canContribute does not modify the blackboard", () => {
    const board = createMockBlackboard(
        createPatient(
            ["cough", "shortness-of-breath"],
            { spo2: 91 }
        )
    );

    assert.equal(Respiratory.canContribute(board), true);
    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses().length, 0);
});

test("Updates pneumonia hypothesis after Lab Analysis contributes inflammation", () => {
    const board = createMockBlackboard(
        createPatient(
            ["cough", "shortness-of-breath"],
            { spo2: 91 },
            { crp: 25 }
        )
    );

    // Respiratory contributes its initial finding and hypothesis.
    Respiratory.contribute(board);

    assert.equal(board.hasFinding("low-oxygen"), true);
    assert.equal(board.getHypotheses()[0].confidence, 0.6);
    assert.equal(Respiratory.canContribute(board), false);

    // Lab Analysis contributes additional information.
    assert.equal(LabAnalysis.canContribute(board), true);

    LabAnalysis.contribute(board);

    assert.equal(board.hasFinding("inflammation"), true);

    // Respiratory reacts to the new finding.
    assert.equal(Respiratory.canContribute(board), true);

    Respiratory.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.7);

    // No duplicate contributions.
    assert.equal(board.getHypotheses().length, 1);
    assert.equal(board.getFindings().length, 2);

    // Neither expert has anything new to contribute.
    assert.equal(Respiratory.canContribute(board), false);
    assert.equal(LabAnalysis.canContribute(board), false);
});
