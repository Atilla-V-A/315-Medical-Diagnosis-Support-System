
import test from "node:test";
import assert from "node:assert/strict";
import { Neurology } from "../src/experts/Neurology.js";
import { Infection } from "../src/experts/Infection.js";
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

// Helper for retrieving a specific Neurology hypothesis.
function getHypothesis(board, diagnosis) {
    return board.getHypotheses().find(
        h => h.diagnosis === diagnosis &&
             h.source === "Neurology"
    );
}

test("Creates migraine hypothesis for headache", () => {
    const board = createMockBlackboard(
        createPatient(["headache"])
    );

    assert.equal(Neurology.canContribute(board), true);

    Neurology.contribute(board);

    const hypothesis = getHypothesis(board, "migraine");

    assert.equal(hypothesis.confidence, 0.3);
    assert.equal(hypothesis.source, "Neurology");
});

test("Strengthens migraine hypothesis when nausea is present", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "nausea"])
    );

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "migraine").confidence,
        0.6
    );
});

test("Does not create migraine hypothesis for nausea alone", () => {
    const board = createMockBlackboard(
        createPatient(["nausea"])
    );

    assert.equal(Neurology.canContribute(board), false);

    Neurology.contribute(board);

    assert.equal(board.getHypotheses().length, 0);
});

test("Creates meningitis hypothesis for headache and stiff neck", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck"])
    );

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.4
    );
});

test("Strengthens meningitis hypothesis when confusion is present", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck", "confusion"])
    );

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.6
    );
});

test("Uses high fever finding for meningitis hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck"])
    );

    board.addFinding({
        id: "high-fever",
        source: "Infection",
        detail: "Temperature is 39.5°C"
    });

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.7
    );
});

test("Uses inflammation finding for meningitis hypothesis", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck"])
    );

    board.addFinding({
        id: "inflammation",
        source: "Lab Analysis",
        detail: "CRP: 25 mg/L"
    });

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.7
    );
});

test("Uses high fever and inflammation findings together", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck"])
    );

    board.addFinding({
        id: "high-fever",
        source: "Infection",
        detail: "Temperature is 39.5°C"
    });

    board.addFinding({
        id: "inflammation",
        source: "Lab Analysis",
        detail: "CRP: 25 mg/L"
    });

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.8
    );
});

test("Does not create meningitis hypothesis for headache alone", () => {
    const board = createMockBlackboard(
        createPatient(["headache"])
    );

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis"),
        undefined
    );
});

test("Shared findings alone do not create neurological hypotheses", () => {
    const board = createMockBlackboard(
        createPatient(["fatigue"])
    );

    board.addFinding({
        id: "high-fever",
        source: "Infection",
        detail: "Temperature is 39.5°C"
    });

    board.addFinding({
        id: "inflammation",
        source: "Lab Analysis",
        detail: "CRP: 25 mg/L"
    });

    assert.equal(Neurology.canContribute(board), false);

    Neurology.contribute(board);

    assert.equal(board.getHypotheses().length, 0);
});

test("Produces multiple hypotheses when applicable", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck", "nausea"])
    );

    Neurology.contribute(board);

    assert.equal(board.getHypotheses().length, 2);
    assert.equal(getHypothesis(board, "migraine").confidence, 0.6);
    assert.equal(getHypothesis(board, "meningitis").confidence, 0.4);
});

test("Produces hypotheses without generating findings", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck"])
    );

    Neurology.contribute(board);

    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses().length, 2);
});

test("Does not contribute for unrelated symptoms", () => {
    const board = createMockBlackboard(
        createPatient(["chest-pain", "cough"])
    );

    assert.equal(Neurology.canContribute(board), false);

    Neurology.contribute(board);

    assert.equal(board.getHypotheses().length, 0);
});

test("Does not contribute when no patient exists", () => {
    const board = createMockBlackboard(null);

    assert.equal(Neurology.canContribute(board), false);

    Neurology.contribute(board);

    assert.equal(board.getHypotheses().length, 0);
});

test("Does not repeatedly contribute unchanged hypotheses", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck"])
    );

    Neurology.contribute(board);

    assert.equal(Neurology.canContribute(board), false);

    Neurology.contribute(board);

    assert.equal(board.getHypotheses().length, 2);
});

test("canContribute does not modify the blackboard", () => {
    const board = createMockBlackboard(
        createPatient(["headache", "stiff-neck"])
    );

    assert.equal(Neurology.canContribute(board), true);
    assert.equal(board.getFindings().length, 0);
    assert.equal(board.getHypotheses().length, 0);
});

test("Updates meningitis hypothesis after Infection contributes high fever", () => {
    const board = createMockBlackboard(
        createPatient(
            ["headache", "stiff-neck"],
            { temperature: 39.5 }
        )
    );

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.4
    );

    Infection.contribute(board);

    assert.equal(board.hasFinding("high-fever"), true);
    assert.equal(Neurology.canContribute(board), true);

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.7
    );

    assert.equal(board.getHypotheses().length, 2);
    assert.equal(Neurology.canContribute(board), false);
});

test("Three experts progressively refine neurological hypotheses", () => {
    const board = createMockBlackboard(
        createPatient(
            ["headache", "stiff-neck"],
            { temperature: 39.5 },
            { crp: 25 }
        )
    );

    // Initial Neurology contribution.
    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.4
    );

    assert.equal(
        getHypothesis(board, "migraine").confidence,
        0.3
    );

    // Infection contributes high fever.
    assert.equal(Infection.canContribute(board), true);

    Infection.contribute(board);

    assert.equal(board.hasFinding("high-fever"), true);
    assert.equal(Neurology.canContribute(board), true);

    Neurology.contribute(board);

    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.7
    );

    // Lab Analysis contributes inflammation.
    assert.equal(LabAnalysis.canContribute(board), true);

    LabAnalysis.contribute(board);

    assert.equal(board.hasFinding("inflammation"), true);
    assert.equal(Neurology.canContribute(board), true);

    Neurology.contribute(board);

    // Final refined hypotheses.
    assert.equal(
        getHypothesis(board, "meningitis").confidence,
        0.8
    );

    // Migraine hypothesis remains unchanged.
    assert.equal(
        getHypothesis(board, "migraine").confidence,
        0.3
    );

    // No duplicate findings or hypotheses.
    assert.equal(board.getFindings().length, 2);
    assert.equal(board.getHypotheses().length, 2);

    // All three experts reach a stable state.
    assert.equal(Neurology.canContribute(board), false);
    assert.equal(Infection.canContribute(board), false);
    assert.equal(LabAnalysis.canContribute(board), false);
});
