
import test from "node:test";
import assert from "node:assert/strict";
import { Infection } from "../src/experts/Infection.js";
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

test("Detects high fever", () => {
    const board = createMockBlackboard(
        createPatient(["fever"], { temperature: 39.5 })
    );

    assert.equal(Infection.canContribute(board), true);

    Infection.contribute(board);

    assert.equal(board.hasFinding("high-fever"), true);
    assert.equal(board.getFindings().length, 1);
    assert.equal(board.getFindings()[0].source, "Infection");
});

test("Does not produce high fever finding below threshold", () => {
    const board = createMockBlackboard(
        createPatient(["fever"], { temperature: 38.5 })
    );

    Infection.contribute(board);

    assert.equal(board.hasFinding("high-fever"), false);
});

test("Produces high fever finding at exact threshold", () => {
    const board = createMockBlackboard(
        createPatient(["fever"], { temperature: 39 })
    );

    Infection.contribute(board);

    assert.equal(board.hasFinding("high-fever"), true);
});

test("Creates influenza hypothesis for fever and muscle aches", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "muscle-aches"])
    );

    Infection.contribute(board);

    const hypothesis = board.getHypotheses()[0];

    assert.equal(hypothesis.diagnosis, "influenza");
    assert.equal(hypothesis.confidence, 0.4);
    assert.equal(hypothesis.source, "Infection");
});

test("Detects fever from temperature without fever symptom", () => {
    const board = createMockBlackboard(
        createPatient(["muscle-aches"], { temperature: 38.5 })
    );

    Infection.contribute(board);

    assert.equal(board.getHypotheses()[0].diagnosis, "influenza");
    assert.equal(board.getHypotheses()[0].confidence, 0.4);
});

test("Detects fever at exact fever threshold", () => {
    const board = createMockBlackboard(
        createPatient(["muscle-aches"], { temperature: 38 })
    );

    Infection.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.4);
});

test("Does not detect fever below threshold without fever symptom", () => {
    const board = createMockBlackboard(
        createPatient(["muscle-aches"], { temperature: 37.9 })
    );

    assert.equal(Infection.canContribute(board), false);

    Infection.contribute(board);

    assert.equal(board.getHypotheses().length, 0);
});

test("Strengthens influenza hypothesis when chills are present", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "muscle-aches", "chills"])
    );

    Infection.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.6);
});

test("Strengthens influenza hypothesis when fatigue is present", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "muscle-aches", "fatigue"])
    );

    Infection.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.6);
});

test("Uses its own high fever finding for influenza hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["muscle-aches"], { temperature: 39.5 })
    );

    Infection.contribute(board);

    assert.equal(board.hasFinding("high-fever"), true);
    assert.equal(board.getHypotheses()[0].confidence, 0.7);
});

test("Creates pneumonia hypothesis for fever and cough", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "cough"])
    );

    Infection.contribute(board);

    const hypothesis = board.getHypotheses()[0];

    assert.equal(hypothesis.diagnosis, "pneumonia");
    assert.equal(hypothesis.confidence, 0.4);
});

test("Uses inflammation finding for pneumonia hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "cough"])
    );

    board.addFinding({
        id: "inflammation",
        source: "Lab Analysis",
        detail: "CRP: 25 mg/L"
    });

    Infection.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.6);
});

test("Uses inflammation and low oxygen findings together", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "cough"])
    );

    board.addFinding({
        id: "inflammation",
        source: "Lab Analysis",
        detail: "CRP: 25 mg/L"
    });

    board.addFinding({
        id: "low-oxygen",
        source: "Respiratory",
        detail: "Oxygen saturation is 91%"
    });

    Infection.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.7);
});

test("Low oxygen alone does not strengthen pneumonia hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "cough"])
    );

    board.addFinding({
        id: "low-oxygen",
        source: "Respiratory",
        detail: "Oxygen saturation is 91%"
    });

    Infection.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.4);
});

test("Produces multiple hypotheses when applicable", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "cough", "muscle-aches"])
    );

    Infection.contribute(board);

    const hypotheses = board.getHypotheses();

    assert.equal(hypotheses.length, 2);
    assert.ok(hypotheses.some(h => h.diagnosis === "influenza"));
    assert.ok(hypotheses.some(h => h.diagnosis === "pneumonia"));
});

test("Handles missing temperature", () => {
    const board = createMockBlackboard(
        createPatient(["fever", "muscle-aches"])
    );

    Infection.contribute(board);

    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses()[0].confidence, 0.4);
});

test("Does not contribute for unrelated symptoms", () => {
    const board = createMockBlackboard(
        createPatient(["chest-pain", "palpitations"])
    );

    assert.equal(Infection.canContribute(board), false);

    Infection.contribute(board);

    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses().length, 0);
});

test("Does not contribute when no patient exists", () => {
    const board = createMockBlackboard(null);

    assert.equal(Infection.canContribute(board), false);

    Infection.contribute(board);

    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses().length, 0);
});

test("Prevents duplicate findings and unchanged hypotheses", () => {
    const board = createMockBlackboard(
        createPatient(["muscle-aches"], { temperature: 39.5 })
    );

    Infection.contribute(board);

    assert.equal(Infection.canContribute(board), false);

    Infection.contribute(board);

    assert.equal(board.getFindings().length, 1);
    assert.equal(board.getHypotheses().length, 1);
});

test("canContribute does not modify the blackboard", () => {
    const board = createMockBlackboard(
        createPatient(["muscle-aches"], { temperature: 39.5 })
    );

    assert.equal(Infection.canContribute(board), true);
    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses().length, 0);
});

test("Infection high fever finding strengthens Respiratory hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(
            ["fever", "cough", "shortness-of-breath"],
            { temperature: 39.5 }
        )
    );

    Respiratory.contribute(board);

    assert.equal(board.getHypotheses()[0].confidence, 0.4);

    Infection.contribute(board);

    assert.equal(board.hasFinding("high-fever"), true);
    assert.equal(Respiratory.canContribute(board), true);

    Respiratory.contribute(board);

    const respiratoryHypothesis = board.getHypotheses().find(
        h => h.source === "Respiratory"
    );

    assert.equal(respiratoryHypothesis.confidence, 0.7);
    assert.equal(board.getHypotheses().length, 2);
});

test("Three experts collaborate and reach a stable Blackboard state", () => {
    const board = createMockBlackboard(
        createPatient(
            ["fever", "cough", "shortness-of-breath"],
            { temperature: 39.5, spo2: 91 },
            { crp: 25 }
        )
    );

    // Initial Respiratory contribution.
    Respiratory.contribute(board);

    assert.equal(board.hasFinding("low-oxygen"), true);

    let respiratoryHypothesis = board.getHypotheses().find(
        h => h.source === "Respiratory"
    );

    assert.equal(respiratoryHypothesis.confidence, 0.6);

    // Initial Infection contribution.
    Infection.contribute(board);

    assert.equal(board.hasFinding("high-fever"), true);

    let infectionHypothesis = board.getHypotheses().find(
        h => h.source === "Infection"
    );

    assert.equal(infectionHypothesis.confidence, 0.4);

    // Lab Analysis contributes new information.
    LabAnalysis.contribute(board);

    assert.equal(board.hasFinding("inflammation"), true);

    // Both experts can now refine their hypotheses.
    assert.equal(Respiratory.canContribute(board), true);
    assert.equal(Infection.canContribute(board), true);

    Respiratory.contribute(board);
    Infection.contribute(board);

    respiratoryHypothesis = board.getHypotheses().find(
        h => h.source === "Respiratory"
    );

    infectionHypothesis = board.getHypotheses().find(
        h => h.source === "Infection"
    );

    assert.equal(respiratoryHypothesis.confidence, 0.7);
    assert.equal(infectionHypothesis.confidence, 0.7);

    // Separate hypotheses for the same diagnosis are preserved.
    assert.equal(board.getHypotheses().length, 2);
    assert.ok(board.getHypotheses().every(
        h => h.diagnosis === "pneumonia"
    ));

    // All three findings are preserved.
    assert.equal(board.getFindings().length, 3);

    // No further contributions are possible.
    assert.equal(Respiratory.canContribute(board), false);
    assert.equal(Infection.canContribute(board), false);
    assert.equal(LabAnalysis.canContribute(board), false);
});
