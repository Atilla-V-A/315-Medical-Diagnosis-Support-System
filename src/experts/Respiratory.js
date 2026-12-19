
// Simplified rules for an educational architecture prototype.
// Thresholds and confidence scores are not clinically validated.

const SOURCE = "Respiratory";
const SPO2_THRESHOLD = 94;
const RESPIRATORY_RATE_THRESHOLD = 20;

// Determines which new findings can be contributed.
function getNewFindings(blackboard) {
    const patient = blackboard.getPatient();

    if (!patient) {
        return [];
    }

    const findings = [];
    const spo2 = patient.vitals.spo2;

    if (
        spo2 != null &&
        spo2 < SPO2_THRESHOLD &&
        !blackboard.hasFinding("low-oxygen")
    ) {
        findings.push({
            id: "low-oxygen",
            source: SOURCE,
            detail: `Oxygen saturation is ${spo2}%`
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

    const cough = symptoms.includes("cough");
    const shortnessOfBreath =
        symptoms.includes("shortness-of-breath");
    const runnyNose = symptoms.includes("runny-nose");
    const soreThroat = symptoms.includes("sore-throat");

    const respiratoryRate = patient.vitals.respiratoryRate;

    const elevatedRespiratoryRate =
        respiratoryRate != null &&
        respiratoryRate > RESPIRATORY_RATE_THRESHOLD;

    // Read intermediate findings from the blackboard.
    const lowOxygen = blackboard.hasFinding("low-oxygen");
    const inflammation = blackboard.hasFinding("inflammation");
    const highFever = blackboard.hasFinding("high-fever");

    // Pneumonia hypothesis.
    if (cough && shortnessOfBreath) {
        let confidence = 0.4;
        let reason = "Cough with shortness of breath";

        if (lowOxygen || elevatedRespiratoryRate) {
            confidence = 0.6;
            reason =
                "Respiratory symptoms with low oxygen or elevated respiratory rate";
        }

        if (inflammation || highFever) {
            confidence = 0.7;
            reason =
                "Respiratory symptoms with inflammation or high fever";
        }

        hypotheses.push({
            diagnosis: "pneumonia",
            confidence,
            source: SOURCE,
            reason
        });
    }

    // Common cold hypothesis.
    if (runnyNose && soreThroat) {
        let confidence = 0.5;
        let reason = "Runny nose with sore throat";

        if (cough) {
            confidence = 0.7;
            reason = "Runny nose, sore throat and cough";
        }

        hypotheses.push({
            diagnosis: "common-cold",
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

export const Respiratory = {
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
