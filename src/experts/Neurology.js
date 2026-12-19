
// Simplified rules for an educational architecture prototype.
// Confidence scores are not clinically validated.

const SOURCE = "Neurology";

function getNewHypotheses(blackboard) {
    const patient = blackboard.getPatient();

    if (!patient) {
        return [];
    }

    const hypotheses = [];
    const symptoms = patient.symptoms;

    const headache = symptoms.includes("headache");
    const stiffNeck = symptoms.includes("stiff-neck");
    const confusion = symptoms.includes("confusion");
    const nausea = symptoms.includes("nausea");

    // Read intermediate findings from the blackboard.
    const highFever = blackboard.hasFinding("high-fever");
    const inflammation = blackboard.hasFinding("inflammation");

    // Migraine hypothesis.
    if (headache) {
        let confidence = 0.3;
        let reason = "Headache reported";

        if (nausea) {
            confidence = 0.6;
            reason = "Headache with nausea";
        }

        hypotheses.push({
            diagnosis: "migraine",
            confidence,
            source: SOURCE,
            reason
        });
    }

    // Meningitis hypothesis.
    if (headache && stiffNeck) {
        let confidence = 0.4;
        let reason = "Headache with stiff neck";

        if (confusion) {
            confidence = 0.6;
            reason = "Headache and stiff neck with confusion";
        }

        if (highFever || inflammation) {
            confidence = 0.7;
            reason =
                "Headache and stiff neck with high fever or inflammation";
        }

        if (highFever && inflammation) {
            confidence = 0.8;
            reason =
                "Headache and stiff neck with high fever and inflammation";
        }

        hypotheses.push({
            diagnosis: "meningitis",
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

export const Neurology = {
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
