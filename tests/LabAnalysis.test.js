
import test from "node:test";
import assert from "node:assert/strict";
import { LabAnalysis } from "../src/experts/LabAnalysis.js";

// Temporary mock following the agreed Blackboard interface.
function createMockBlackboard(patient) {
    const findings = [];

    return {
        getPatient() {
            return patient;
        },

        hasFinding(id) {
            return findings.some(finding => finding.id === id);
        },

        addFinding(finding) {
            findings.push(finding);
        },

        getFindings() {
            return [...findings];
        }
    };
}

// Patient data follows Person 1's format.
function createPatient(labs = {}) {
    return {
        age: 58,
        sex: "male",
        symptoms: ["chest-pain"],
        labs: {
            glucose: null,
            troponin: null,
            wbc: null,
            crp: null,
            ...labs
        }
    };
}

test("Detects elevated troponin", () => {
    const board = createMockBlackboard(
        createPatient({ troponin: 80 })
    );

    assert.equal(LabAnalysis.canContribute(board), true);

    LabAnalysis.contribute(board);

    assert.equal(board.hasFinding("elevated-troponin"), true);
    assert.equal(board.getFindings().length, 1);
});

test("Detects inflammation from elevated WBC", () => {
    const board = createMockBlackboard(
        createPatient({ wbc: 15 })
    );

    LabAnalysis.contribute(board);

    assert.equal(board.hasFinding("inflammation"), true);
});

test("Detects inflammation from elevated CRP", () => {
    const board = createMockBlackboard(
        createPatient({ crp: 25 })
    );

    LabAnalysis.contribute(board);

    assert.equal(board.hasFinding("inflammation"), true);
});

test("Produces multiple findings when applicable", () => {
    const board = createMockBlackboard(
        createPatient({ troponin: 80, wbc: 15, crp: 25 })
    );

    LabAnalysis.contribute(board);

    assert.equal(board.hasFinding("elevated-troponin"), true);
    assert.equal(board.hasFinding("inflammation"), true);
    assert.equal(board.getFindings().length, 2);
});

test("Does not contribute for values below thresholds", () => {
    const board = createMockBlackboard(
        createPatient({ troponin: 5, wbc: 7, crp: 3 })
    );

    assert.equal(LabAnalysis.canContribute(board), false);

    LabAnalysis.contribute(board);

    assert.equal(board.getFindings().length, 0);
});

test("Handles missing laboratory values", () => {
    const board = createMockBlackboard(createPatient());

    assert.equal(LabAnalysis.canContribute(board), false);

    LabAnalysis.contribute(board);

    assert.equal(board.getFindings().length, 0);
});

test("Does not contribute when no patient exists", () => {
    const board = createMockBlackboard(null);

    assert.equal(LabAnalysis.canContribute(board), false);

    LabAnalysis.contribute(board);

    assert.equal(board.getFindings().length, 0);
});

test("Prevents duplicate findings in subsequent rounds", () => {
    const board = createMockBlackboard(
        createPatient({ troponin: 80, wbc: 15 })
    );

    LabAnalysis.contribute(board);

    assert.equal(LabAnalysis.canContribute(board), false);

    LabAnalysis.contribute(board);

    assert.equal(board.getFindings().length, 2);
});

test("canContribute does not modify the blackboard", () => {
    const board = createMockBlackboard(
        createPatient({ troponin: 80 })
    );

    assert.equal(LabAnalysis.canContribute(board), true);
    assert.equal(board.getFindings().length, 0);
});

test("Does not contribute at exact threshold values", () => {
    const board = createMockBlackboard(
        createPatient({ troponin: 14, wbc: 11, crp: 10 })
    );

    assert.equal(LabAnalysis.canContribute(board), false);
});
