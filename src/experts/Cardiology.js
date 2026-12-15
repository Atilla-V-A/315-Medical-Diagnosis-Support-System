
// Simplified rules for an educational architecture prototype.
// Confidence scores are not clinical probabilities.

const SOURCE = "Cardiology";

function getNewHypotheses(blackboard) {
    const patient = blackboard.getPatient();

    if (!patient) {
        return [];
    }

    const hypotheses = [];
    const symptoms = patient.symptoms;
    const heartRate = patient.vitals.heartRate;

    const chestPain = symptoms.includes("chest-pain");
    const sweating = symptoms.includes("sweating");
    const palpitations = symptoms.includes("palpitations");
    const dizziness = symptoms.includes("dizziness");

    // Read an intermediate finding from the shared blackboard.
    const elevatedTroponin =
        blackboard.hasFinding("elevated-troponin");

    // Heart attack hypothesis.
    if (chestPain) {
        let confidence = 0.3;
        let reason = "Chest pain reported";

        if (sweating) {
            confidence = 0.5;
            reason = "Chest pain with sweating";
        }

        if (elevatedTroponin) {
            confidence = 0.8;
            reason = "Chest pain with elevated troponin finding";
        }

        hypotheses.push({
            diagnosis: "heart-attack",
            confidence,
            source: SOURCE,
            reason
        });
    }

    // Arrhythmia hypothesis.
    if (palpitations) {
        let confidence = 0.4;
        let reason = "Palpitations reported";

        const abnormalHeartRate =
            heartRate != null &&
            (heartRate < 60 || heartRate > 100);

        if (dizziness || abnormalHeartRate) {
            confidence = 0.7;
            reason = "Palpitations with dizziness or abnormal heart rate";
        }

        hypotheses.push({
            diagnosis: "arrhythmia",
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

export const Cardiology = {
    name: SOURCE,

    canContribute(blackboard) {
        return getNewHypotheses(blackboard).length > 0;
    },

    contribute(blackboard) {
        const hypotheses = getNewHypotheses(blackboard);

        for (const hypothesis of hypotheses) {
            blackboard.addHypothesis(hypothesis);
        }
    }
};
