# Component Interfaces

How the three parts of the system connect. **This is a draft until P1, P2 and P3 all agree.**
After that, change it only together, because everyone's code depends on it.

Educational project only. It does not give real medical advice.

| Part | Owner | Folder |
|---|---|---|
| Blackboard | P1 | `src/blackboard/` |
| Expert modules (knowledge sources) | P2 | `src/experts/` |
| Controller, UI, deployment | P3 | `src/controller/`, `src/ui/`, `src/main.js`, `index.html`, `styles.css`, `.github/workflows/` |
| Symptom list and value ranges | Shared | `src/shared/schema.js` |
| Tests | Everyone tests their own part | `tests/` |

Plain JavaScript (ES modules), no backend.

```mermaid
flowchart LR
    UI["UI (P3)"] -->|patient data| C["Controller (P3)"]
    C -->|reset, setPatient| BB[("Blackboard (P1)")]
    C -->|canContribute, contribute| E["Experts (P2)"]
    E <-->|read data, write findings and hypotheses| BB
    BB -->|change events| UI
```

**Main rule:** experts never call each other. They only communicate through the blackboard.

## 1. Patient data

The UI validates the input and builds this object. A value that was not entered is `null`.

```js
{
  age: 58,                          // years
  sex: "male",                      // "male" | "female"
  symptoms: ["chest-pain", "sweating"],
  vitals: {
    temperature: 36.9,              // °C
    heartRate: 112,                 // beats per minute
    systolic: 150,                  // mmHg
    diastolic: 95,                  // mmHg
    spo2: 96                        // %
  },
  labs: {
    wbc: null,                      // white blood cells, 10^9/L
    crp: null,                      // mg/L
    troponin: 80                    // ng/L
  }
}
```

**Symptom ids:** `chest-pain`, `sweating`, `palpitations`, `cough`, `shortness-of-breath`,
`sore-throat`, `fever`, `chills`, `fatigue`, `muscle-aches`, `headache`, `stiff-neck`,
`confusion`, `light-sensitivity`, `nausea`

**Values the UI accepts** (anything else shows an error and the diagnosis does not start):

| Field | Min | Max |
|---|---|---|
| age | 0 | 120 |
| temperature | 30 | 45 |
| heartRate | 20 | 250 |
| systolic | 50 | 260 |
| diastolic | 30 | 160 |
| spo2 | 50 | 100 |
| wbc | 0 | 100 |
| crp | 0 | 500 |
| troponin | 0 | 50000 |

Also required: age, sex and at least one symptom. Systolic must be higher than diastolic.

## 2. Blackboard (P1)

File: `src/blackboard/Blackboard.js`, exports `class Blackboard`.

| Method | What it does |
|---|---|
| `reset()` | Clears the patient, findings and hypotheses |
| `setPatient(patient)` | Stores the patient data |
| `getPatient()` | Returns the patient data, or `null` |
| `addFinding(finding)` | Adds a finding. Ignored if the same `id` already exists |
| `hasFinding(id)` | Returns `true` or `false` |
| `getFindings()` | Returns all findings |
| `addHypothesis(hypothesis)` | Adds a hypothesis. If the same expert already has one for that diagnosis, it is replaced |
| `getHypotheses()` | Returns all hypotheses |
| `getVersion()` | Returns a number that goes up by 1 on every real change |
| `subscribe(listener)` | Calls `listener(event)` on every change. Returns a function that unsubscribes |

```js
// Finding: an observation that other experts can use
{ id: "elevated-troponin", source: "Lab Analysis", detail: "Troponin is 80 ng/L" }

// Hypothesis: a possible diagnosis from one expert
{ diagnosis: "heart-attack", confidence: 0.8, source: "Cardiology", reason: "Chest pain with high troponin" }

// Event sent to listeners
{ type: "hypothesis", data: { /* the new entry */ }, version: 4 }
// type: "reset" | "patient" | "finding" | "hypothesis"
```

Rules:
- `confidence` is a number from 0 to 1. Throw an error if it is not.
- Adding something identical is **not** a change: the version stays the same and no event is sent.
- The version never goes down, not even on `reset()`.
- The getters return copies, so nobody can change the board without using its methods.

## 3. Expert modules (P2)

One file per expert, plus `src/experts/index.js`, which exports them all as an array named `experts`.

| Member | What it is |
|---|---|
| `name` | Text shown in the UI, e.g. `"Cardiology"` |
| `canContribute(blackboard)` | Returns `true` if the expert has something **new** to add. Only reads, never writes |
| `contribute(blackboard)` | Writes the expert's findings and hypotheses to the blackboard |

Rules:
- `canContribute` must return `false` once the expert has nothing new to add.
- Experts remember nothing between calls. They look at the blackboard to see what they already wrote.
- Lab and vital values can be `null`. Check before comparing.
- Every hypothesis needs a short `reason`, because the UI shows it.

**Suggested experts:** Lab Analysis, Cardiology, Respiratory, Infection, Neurology

**Diagnosis ids** (everyone must use the same ones, or the results cannot be combined):
`heart-attack`, `arrhythmia`, `pneumonia`, `common-cold`, `influenza`, `meningitis`, `migraine`

**Finding ids:** `elevated-troponin`, `inflammation`, `high-fever`, `low-oxygen`

## 4. Controller (P3)

File: `src/controller/Controller.js`, exports `class Controller`. It contains **no medical rules**.

| Method | What it does |
|---|---|
| `new Controller(blackboard, experts, { maxRounds: 10 })` | Connects the parts |
| `start(patient)` | Resets the blackboard and stores the new patient |
| `step()` | Runs the next expert that can contribute, then pauses. Returns its log entry, or `null` when finished |
| `run()` | Repeats `step()` until finished |
| `getLog()` | Returns which expert did what, and in which round |
| `getResults()` | Returns the combined diagnoses, highest confidence first |

**One round:** go through the experts in order. If `canContribute` is `true`, call `contribute`.

**It stops when** a full round changes nothing (the version is the same at the end as at the start),
or when `maxRounds` is reached. The limit protects us from an endless loop.

**If an expert throws an error,** the Controller logs it and continues with the next expert.

**Combining confidences:** when several experts suggest the same diagnosis:

```
combined = 1 - (1 - c1) * (1 - c2) * ...
```

Example: Respiratory says pneumonia 0.6 and Infection says pneumonia 0.4.
Combined: `1 - 0.4 * 0.6 = 0.76`. Agreement raises the confidence, but it never goes above 1.

## 5. Example run

The patient from section 1, with the expert order Cardiology, then Lab Analysis:

| Round | Expert | Writes to the blackboard |
|---|---|---|
| 1 | Cardiology | hypothesis `heart-attack` 0.5 (chest pain and sweating) |
| 1 | Lab Analysis | finding `elevated-troponin` |
| 2 | Cardiology | sees the new finding, raises `heart-attack` to 0.8 |
| 3 | nobody | nothing changed, so the Controller stops |

Result: `heart-attack`, 0.8. Cardiology never called Lab Analysis. It only reacted to the blackboard.

## To agree on together

- [ ] P1: are the blackboard methods and rules OK?
- [ ] P2: are the experts, symptoms, labs and diagnosis ids OK? Anything missing?
- [ ] All: do we agree on the confidence formula?
