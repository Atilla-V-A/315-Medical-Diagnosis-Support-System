import { Cardiology } from "./Cardiology.js";
import { Respiratory } from "./Respiratory.js";
import { Neurology } from "./Neurology.js";
import { Infection } from "./Infection.js";
import { LabAnalysis } from "./LabAnalysis.js";

// Register all independent knowledge sources.
export const experts = [
    Cardiology,
    Respiratory,
    Neurology,
    Infection,
    LabAnalysis
];