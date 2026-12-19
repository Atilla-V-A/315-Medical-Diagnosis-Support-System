
// Illustrative thresholds for an educational prototype.
// These are not clinically validated diagnostic criteria.
const TROPONIN_THRESHOLD = 14;
const WBC_THRESHOLD = 11;
const CRP_THRESHOLD = 10;

// Determines which findings can be contributed.
function getNewFindings(blackboard) {
    const patient = blackboard.getPatient();

    if (!patient) {
        return [];
    }

    const findings = [];
    const { troponin, wbc, crp } = patient.labs;

    // Check troponin.
    if (
        troponin != null &&
        troponin > TROPONIN_THRESHOLD &&
        !blackboard.hasFinding("elevated-troponin")
    ) {
        findings.push({
            id: "elevated-troponin",
            source: "Lab Analysis",
            detail: `Troponin is ${troponin} ng/L`
        });
    }

    // Check inflammatory markers.
    const inflammationMarkers = [];

    if (wbc != null && wbc > WBC_THRESHOLD) {
        inflammationMarkers.push(`WBC: ${wbc} × 10^9/L`);
    }

    if (crp != null && crp > CRP_THRESHOLD) {
        inflammationMarkers.push(`CRP: ${crp} mg/L`);
    }

    if (
        inflammationMarkers.length > 0 &&
        !blackboard.hasFinding("inflammation")
    ) {
        findings.push({
            id: "inflammation",
            source: "Lab Analysis",
            detail: inflammationMarkers.join(", ")
        });
    }

    return findings;
}

export const LabAnalysis = {
    name: "Lab Analysis",

    canContribute(blackboard) {
        return getNewFindings(blackboard).length > 0;
    },

    contribute(blackboard) {
        const findings = getNewFindings(blackboard);

        for (const finding of findings) {
            blackboard.addFinding(finding);
        }
    }
};
