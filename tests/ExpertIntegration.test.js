
import test from "node:test";
import assert from "node:assert/strict";

import { Blackboard } from "../src/blackboard/Blackboard.js";
import { Cardiology } from "../src/experts/Cardiology.js";
import { Respiratory } from "../src/experts/Respiratory.js";
import { Neurology } from "../src/experts/Neurology.js";
import { Infection } from "../src/experts/Infection.js";
import { LabAnalysis } from "../src/experts/LabAnalysis.js";
import { experts } from "../src/experts/index.js";

// Create a real Blackboard with valid patient information.
function createBlackboard(symptoms, vitals = {}, labs = {}) {
    const blackboard = new Blackboard();

    blackboard.setPatient({
        age: 45,
        sex: "female",
        symptoms,
        vitals,
        labs
    });

    return blackboard;
}

// Retrieve a specific expert's hypothesis.
function getHypothesis(blackboard, diagnosis, source) {
    return blackboard.getHypotheses().find(
        hypothesis =>
            hypothesis.diagnosis === diagnosis &&
            hypothesis.source === source
    );
}

// Test-only helper to simulate repeated expert execution.
// This is not the production Controller.
function runUntilStable(blackboard, maxRounds = 10) {
    for (let round = 1; round <= maxRounds; round++) {
        const previousVersion = blackboard.getVersion();

        for (const expert of experts) {
            if (expert.canContribute(blackboard)) {
                expert.contribute(blackboard);
            }
        }

        if (blackboard.getVersion() === previousVersion) {
            return round;
        }
    }

    assert.fail("Blackboard did not stabilize");
}

// 1. Expert registration
test("Registers all five independent knowledge sources", () => {
    assert.equal(experts.length, 5);

    assert.deepEqual(
        experts.map(expert => expert.name),
        [
            "Cardiology",
            "Respiratory",
            "Neurology",
            "Infection",
            "Lab Analysis"
        ]
    );

    for (const expert of experts) {
        assert.equal(typeof expert.canContribute, "function");
        assert.equal(typeof expert.contribute, "function");
    }
});

// 2. Cardiology and Lab Analysis collaboration
test("Cardiology refines its hypothesis using real Blackboard findings", () => {
    const blackboard = createBlackboard(
        ["chest-pain", "sweating"],
        {},
        { troponin: 80 }
    );

    Cardiology.contribute(blackboard);

    assert.equal(
        getHypothesis(blackboard, "heart-attack", "Cardiology").confidence,
        0.5
    );

    LabAnalysis.contribute(blackboard);

    assert.equal(
        blackboard.hasFinding("elevated-troponin"),
        true
    );

    assert.equal(Cardiology.canContribute(blackboard), true);

    Cardiology.contribute(blackboard);

    assert.equal(
        getHypothesis(blackboard, "heart-attack", "Cardiology").confidence,
        0.8
    );

    assert.equal(blackboard.getHypotheses().length, 1);
    assert.equal(Cardiology.canContribute(blackboard), false);
});

// 3. Respiratory and Lab Analysis collaboration
test("Respiratory uses inflammation from Lab Analysis", () => {
    const blackboard = createBlackboard(
        ["cough", "shortness-of-breath"],
        { spo2: 91 },
        { crp: 25 }
    );

    Respiratory.contribute(blackboard);

    assert.equal(blackboard.hasFinding("low-oxygen"), true);

    assert.equal(
        getHypothesis(blackboard, "pneumonia", "Respiratory").confidence,
        0.6
    );

    LabAnalysis.contribute(blackboard);

    assert.equal(blackboard.hasFinding("inflammation"), true);

    Respiratory.contribute(blackboard);

    assert.equal(
        getHypothesis(blackboard, "pneumonia", "Respiratory").confidence,
        0.7
    );

    assert.equal(blackboard.getFindings().length, 2);
    assert.equal(blackboard.getHypotheses().length, 1);
});

// 4. Three-expert collaboration
test("Respiratory, Infection and Lab Analysis collaborate", () => {
    const blackboard = createBlackboard(
        ["fever", "cough", "shortness-of-breath"],
        { temperature: 39.5, spo2: 91 },
        { crp: 25 }
    );

    Respiratory.contribute(blackboard);
    Infection.contribute(blackboard);
    LabAnalysis.contribute(blackboard);

    assert.equal(blackboard.hasFinding("low-oxygen"), true);
    assert.equal(blackboard.hasFinding("high-fever"), true);
    assert.equal(blackboard.hasFinding("inflammation"), true);

    Respiratory.contribute(blackboard);
    Infection.contribute(blackboard);

    assert.equal(
        getHypothesis(blackboard, "pneumonia", "Respiratory").confidence,
        0.7
    );

    assert.equal(
        getHypothesis(blackboard, "pneumonia", "Infection").confidence,
        0.7
    );

    assert.equal(blackboard.getHypotheses().length, 2);
    assert.equal(blackboard.getFindings().length, 3);
});

// 5. Neurological hypothesis refinement
test("Neurology progressively uses findings from two other experts", () => {
    const blackboard = createBlackboard(
        ["headache", "stiff-neck"],
        { temperature: 39.5 },
        { crp: 25 }
    );

    Neurology.contribute(blackboard);

    assert.equal(
        getHypothesis(blackboard, "meningitis", "Neurology").confidence,
        0.4
    );

    Infection.contribute(blackboard);
    Neurology.contribute(blackboard);

    assert.equal(
        getHypothesis(blackboard, "meningitis", "Neurology").confidence,
        0.7
    );

    LabAnalysis.contribute(blackboard);
    Neurology.contribute(blackboard);

    assert.equal(
        getHypothesis(blackboard, "meningitis", "Neurology").confidence,
        0.8
    );

    assert.equal(
        getHypothesis(blackboard, "migraine", "Neurology").confidence,
        0.3
    );

    assert.equal(blackboard.getHypotheses().length, 2);
});

// 6. Convergence of all registered experts
test("All registered experts reach a stable Blackboard state", () => {
    const blackboard = createBlackboard(
        ["fever", "cough", "shortness-of-breath"],
        { temperature: 39.5, spo2: 91 },
        { crp: 25 }
    );

    const rounds = runUntilStable(blackboard);

    assert.ok(rounds <= 10);

    assert.equal(blackboard.getFindings().length, 3);
    assert.equal(blackboard.getHypotheses().length, 2);

    for (const expert of experts) {
        assert.equal(expert.canContribute(blackboard), false);
    }
});

// 7. Duplicate prevention
test("Repeated expert execution does not create duplicate contributions", () => {
    const blackboard = createBlackboard(
        ["chest-pain", "sweating"],
        {},
        { troponin: 80 }
    );

    runUntilStable(blackboard);

    const previousVersion = blackboard.getVersion();
    const previousFindings = blackboard.getFindings();
    const previousHypotheses = blackboard.getHypotheses();
    const previousHistory = blackboard.getHistory();

    for (const expert of experts) {
        expert.contribute(blackboard);
    }

    assert.equal(blackboard.getVersion(), previousVersion);

    assert.deepEqual(
        blackboard.getFindings(),
        previousFindings
    );

    assert.deepEqual(
        blackboard.getHypotheses(),
        previousHypotheses
    );

    assert.deepEqual(
        blackboard.getHistory(),
        previousHistory
    );
});

// 8. Missing optional values
test("All experts handle missing optional patient values", () => {
    const blackboard = createBlackboard(["fatigue"]);

    assert.doesNotThrow(() => runUntilStable(blackboard));

    assert.equal(blackboard.getFindings().length, 0);
    assert.equal(blackboard.getHypotheses().length, 0);
});

// 9. Patient isolation
test("Previous patient contributions do not affect a new patient", () => {
    const blackboard = createBlackboard(
        ["chest-pain", "sweating"],
        {},
        { troponin: 80 }
    );

    runUntilStable(blackboard);

    assert.equal(blackboard.hasFinding("elevated-troponin"), true);

    blackboard.setPatient({
        age: 30,
        sex: "female",
        symptoms: ["runny-nose", "sore-throat"]
    });

    assert.equal(blackboard.getFindings().length, 0);
    assert.equal(blackboard.getHypotheses().length, 0);

    runUntilStable(blackboard);

    assert.equal(blackboard.hasFinding("elevated-troponin"), false);

    assert.equal(
        getHypothesis(blackboard, "heart-attack", "Cardiology"),
        undefined
    );

    assert.equal(
        getHypothesis(blackboard, "common-cold", "Respiratory").confidence,
        0.5
    );
});

// 10. Read-only eligibility checks
test("Eligibility checks do not modify the real Blackboard", () => {
    const blackboard = createBlackboard(
        ["chest-pain", "sweating"],
        {},
        { troponin: 80 }
    );

    const previousSnapshot = blackboard.snapshot();

    for (const expert of experts) {
        expert.canContribute(blackboard);
    }

    assert.deepEqual(
        blackboard.snapshot(),
        previousSnapshot
    );
});
