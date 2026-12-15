
// Simplified rules for an educational architecture prototype.
// Thresholds and confidence scores are not clinically validated.

const SOURCE = "Infection";
const HIGH_FEVER_THRESHOLD = 39;
const FEVER_THRESHOLD = 38;

// Determines which new findings can be contributed.
function getNewFindings(blackboard) {
    const patient = blackboard.getPatient();

    if (!patient) {
        return [];
    }

    const findings = [];
    const temperature = patient.vitals.temperature;

    if (
        temperature != null &&
        temperature >= HIGH_FEVER_THRESHOLD &&
        !blackboard.hasFinding("high-fever")
    ) {
        findings.push({
            id: "high-fever",
            source: SOURCE,
            detail: `Temperature is ${temperature}°C`
        });
    }

    return findings;
}

// Determines which new or updated hypotheses can be contributed.
function getNewHypotheses(blackboard) {
    const patient = blackboard.getPatient();

    if (!patient) {
        return [];
    }

    const hypotheses = [];
    const symptoms = patient.symptoms;
    const temperature = patient.vitals.temperature;

    const fever =
        symptoms.includes("fever") ||
        (temperature != null && temperature >= FEVER_THRESHOLD);

    const chills = symptoms.includes("chills");
    const fatigue = symptoms.includes("fatigue");
    const muscleAches = symptoms.includes("muscle-aches");
    const cough = symptoms.includes("cough");

    // Read intermediate findings from the blackboard.
    const highFever = blackboard.hasFinding("high-fever");
    const inflammation = blackboard.hasFinding("inflammation");
    const lowOxygen = blackboard.hasFinding("low-oxygen");

    // Influenza hypothesis.
    if (fever && muscleAches) {
        let confidence = 0.4;
        let reason = "Fever with muscle aches";

        if (chills || fatigue) {
            confidence = 0.6;
            reason = "Fever and muscle aches with chills or fatigue";
        }

        if (highFever) {
            confidence = 0.7;
            reason = "Fever and muscle aches with high fever finding";
        }

        hypotheses.push({
            diagnosis: "influenza",
            confidence,
            source: SOURCE,
            reason
        });
    }

    // Pneumonia hypothesis.
    if (fever && cough) {
        let confidence = 0.4;
        let reason = "Fever with cough";

        if (inflammation) {
            confidence = 0.6;
            reason = "Fever and cough with inflammation";
        }

        if (inflammation && lowOxygen) {
            confidence = 0.7;
            reason = "Fever and cough with inflammation and low oxygen";
        }

        hypotheses.push({
            diagnosis: "pneumonia",
            confidence,
            source: SOURCE,
            reason
        });
    }

    // Only return new or updated hypotheses.
    const existingHypotheses = blackboard.getHypotheses();

    return hypotheses.filter(candidate => {
        const existing = existingHypotheses.find(
            hypothesis =>
                hypothesis.diagnosis === candidate.diagnosis &&
                hypothesis.source === candidate.source
        );

        return !existing ||
            existing.confidence !== candidate.confidence ||
            existing.reason !== candidate.reason;
    });
}

export const Infection = {
    name: SOURCE,

    canContribute(blackboard) {
        return getNewFindings(blackboard).length > 0 ||
            getNewHypotheses(blackboard).length > 0;
    },

    contribute(blackboard) {
        // Contribute findings first.
        const findings = getNewFindings(blackboard);

        for (const finding of findings) {
            blackboard.addFinding(finding);
        }

        // Evaluate hypotheses using the updated blackboard.
        const hypotheses = getNewHypotheses(blackboard);

        for (const hypothesis of hypotheses) {
            blackboard.addHypothesis(hypothesis);
        }
    }
};
