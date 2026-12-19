# Component Interfaces

How the three parts of the system connect. Updated on 2026-12-19 to match the code that
P1 (`blackboard` branch) and P2 (`feature/experts` branch) wrote. If you change one of these
interfaces, update this file in the same pull request, because everyone's code depends on it.

Educational project only. It does not give real medical advice.

| Part | Owner | Files |
|---|---|---|
| Blackboard and data models | P1 | `src/blackboard/`, `src/models/`, `src/errors.js` |
| Expert modules (knowledge sources) | P2 | `src/experts/` |
| Controller, UI, deployment | P3 | `src/controller/`, `src/ui/`, `src/main.js`, `index.html`, `styles.css`, `.github/workflows/` |
| Tests | Everyone tests their own part | `tests/` |

Plain JavaScript (ES modules), no backend. Run all tests with `npm test`.

```mermaid
flowchart LR
    UI["UI (P3)"] -->|patient data| C["Controller (P3)"]
    C -->|setPatient, complete| BB[("Blackboard (P1)")]
    C -->|canContribute, contribute| E["Experts (P2)"]
    E <-->|read data, write findings and hypotheses| BB
    BB -->|change events| C
    C -->|log, results, status| UI
```

**Main rule:** experts never call each other. They only communicate through the blackboard.

## 1. Patient data

The UI builds this object from the form. A value that was not entered is `null` or left out.

```js
{
  age: 58,                          // years, required
  sex: "male",                      // "male" | "female", required
  symptoms: ["chest-pain", "sweating"],
  symptomDays: 2,                   // how long the symptoms have lasted
  heightCm: 178,
  weightKg: 82,                     // the Patient model calculates bmi from these two
  history: ["smoker"],              // earlier conditions
  vitals: {
    temperature: 36.9,              // °C
    heartRate: 112,                 // beats per minute
    respiratoryRate: 18,            // breaths per minute
    systolicBP: 150,                // mmHg
    diastolicBP: 95,                // mmHg
    spo2: 96                        // %
  },
  labs: {
    glucose: null,                  // mg/dL
    troponin: 80,                   // ng/L
    wbc: null,                      // white blood cells, 10^9/L
    crp: null                       // mg/L
  }
}
```

The allowed values are exported by `src/models/Patient.js`, so the form and the checks use the same lists:

| Export | Contents |
|---|---|
| `SYMPTOMS` | `fever`, `chills`, `cough`, `sore-throat`, `runny-nose`, `shortness-of-breath`, `chest-pain`, `palpitations`, `sweating`, `fatigue`, `muscle-aches`, `headache`, `stiff-neck`, `confusion`, `nausea`, `dizziness` |
| `CONDITIONS` | `asthma`, `copd`, `diabetes`, `hypertension`, `heart-disease`, `smoker`, `immunocompromised`, `pregnant` |
| `SEXES` | `female`, `male` |
| `LIMITS` | the ranges below |

| Field | Min | Max |
|---|---|---|
| age | 0 | 120 |
| heightCm | 40 | 250 |
| weightKg | 2 | 350 |
| symptomDays | 0 | 365 |
| temperature | 30 | 45 |
| heartRate | 20 | 250 |
| respiratoryRate | 5 | 60 |
| systolicBP | 50 | 260 |
| diastolicBP | 30 | 160 |
| spo2 | 50 | 100 |
| glucose | 20 | 600 |
| troponin | 0 | 50000 |
| wbc | 0 | 100 |
| crp | 0 | 500 |

Other rules:
- Age and sex are required.
- At least one symptom **or** one vital sign must be entered.
- Systolic pressure must be higher than diastolic pressure.
- `pregnant` can only be selected for a female patient.
- Unknown symptoms, conditions, vital or lab fields are rejected.

**Where the checks happen:** the `Patient` model checks everything, and `blackboard.setPatient()`
throws a `ValidationError` when the data is wrong. Its `details` property lists every problem,
for example `["temperature must be between 30 and 45"]`. The UI shows these messages next to the form.

## 2. Blackboard (P1)

File: `src/blackboard/Blackboard.js`, exports `class Blackboard` and `STATUS`.

| Method | What it does |
|---|---|
| `setPatient(data)` | Checks the data, clears the board and stores the patient. Throws `ValidationError` if the data is wrong, and then the board stays as it was |
| `getPatient()` | Returns the patient (frozen), or `null` |
| `addFinding(finding)` | Adds a finding. Returns `null` if the same `id` already exists |
| `hasFinding(id)` / `getFinding(id)` | Checks for or returns one finding |
| `getFindings({ source })` | Returns all findings, or only one expert's |
| `addHypothesis(hypothesis)` | Adds a hypothesis. If the same expert already has one for that diagnosis, it is replaced. Returns `null` if nothing changed |
| `getHypotheses({ source, diagnosis })` | Returns hypotheses, most confident first, optionally filtered |
| `hasContribution(source)` | `true` if that expert has written anything |
| `complete(result)` | Stores the final result and closes the session. Called by the Controller |
| `getConclusion()` | Returns the final result, or `null` |
| `getStatus()` | `"empty"`, `"in-progress"` or `"complete"` |
| `getVersion()` | A number that goes up by 1 on every real change and never goes down |
| `getHistory()` | Who wrote what, in order |
| `snapshot()` | A copy of everything on the board |
| `reset()` | Clears the board |
| `subscribe(listener)` | Calls `listener(event)` on every change. Returns a function that unsubscribes |

```js
// Finding: an observation that other experts can use
{ id: "elevated-troponin", source: "Lab Analysis", detail: "Troponin is 80 ng/L" }

// Hypothesis: a possible diagnosis from one expert
{ diagnosis: "heart-attack", confidence: 0.8, source: "Cardiology", reason: "Chest pain with elevated troponin finding" }

// Final result, passed to complete()
{ summary: "heart-attack", confidence: 0.8, supportingFindingIds: ["elevated-troponin"] }

// Event sent to listeners
{ type: "hypothesis", version: 4, data: { /* the new entry */ } }
// type: "patient" | "finding" | "hypothesis" | "completed" | "reset"
```

Rules:
- Findings and hypotheses can only be added while the status is `"in-progress"`.
  Otherwise the blackboard throws a `BlackboardError`.
- `confidence` must be a number from 0 to 1, and ids must come from the lists below.
  Otherwise the blackboard throws a `ValidationError`.
- Adding something identical is **not** a change: the version stays the same and no event is sent.
- Everything the getters return is frozen, so nobody can change the board without its methods.

The allowed ids are exported by `src/models/Finding.js` (`FINDING_IDS`) and `src/models/Hypothesis.js` (`DIAGNOSES`).

## 3. Expert modules (P2)

One file per expert. `src/experts/index.js` exports them all as an array named `experts`,
in this order: Cardiology, Respiratory, Neurology, Infection, Lab Analysis.

Each expert is a plain object:

| Member | What it is |
|---|---|
| `name` | Text shown in the UI, e.g. `"Cardiology"` |
| `canContribute(blackboard)` | Returns `true` if the expert has something **new** to add. Only reads, never writes |
| `contribute(blackboard)` | Writes the expert's new findings and hypotheses to the blackboard |

| Expert | Writes findings | Writes hypotheses |
|---|---|---|
| Lab Analysis | `elevated-troponin`, `inflammation` | none |
| Cardiology | none | `heart-attack`, `arrhythmia` |
| Respiratory | `low-oxygen` | `pneumonia`, `common-cold` |
| Infection | `high-fever` | `influenza`, `pneumonia` |
| Neurology | none | `migraine`, `meningitis` |

Rules:
- `canContribute` returns `false` once the expert has nothing new to add.
- Experts remember nothing between calls. They look at the blackboard to see what they already wrote.
- Lab and vital values can be `null`. Experts check before comparing.
- Every hypothesis has a short `reason`, because the UI shows it.

**Diagnosis ids:** `heart-attack`, `arrhythmia`, `pneumonia`, `common-cold`, `influenza`, `meningitis`, `migraine`

**Finding ids:** `elevated-troponin`, `inflammation`, `high-fever`, `low-oxygen`

## 4. Controller (P3)

File: `src/controller/Controller.js`, exports `class Controller`. It contains **no medical rules**.

| Method | What it does |
|---|---|
| `new Controller(blackboard, experts, { maxRounds: 10 })` | Connects the parts |
| `start(patient)` | Stores the new patient with `setPatient` and starts round 1. Passes on the `ValidationError` if the data is wrong |
| `step()` | Runs the next expert that can contribute, then pauses. Returns its log entry, or `null` when finished |
| `run()` | Repeats `step()` until finished, then returns the results |
| `getLog()` | Returns all log entries |
| `getResults()` | Returns the combined diagnoses, highest confidence first |
| `getStatus()` | Returns `{ started, finished, round, stopReason }` |

```js
// Log entry returned by step()
{ round: 2, expert: "Cardiology", status: "contributed", changes: [ /* blackboard events */ ] }
{ round: 1, expert: "Neurology", status: "error", message: "...", changes: [] }

// One item of getResults()
{ diagnosis: "pneumonia", confidence: 0.91,
  supporters: [ { source: "Respiratory", confidence: 0.7, reason: "..." },
                { source: "Infection",   confidence: 0.7, reason: "..." } ] }
```

**One round:** go through the experts in order. If `canContribute` is `true`, call `contribute`.

**It stops when** a full round changes nothing (the version is the same at the end as at the start),
or when `maxRounds` is reached. The limit protects us from an endless loop.
`stopReason` is then `"no-change"` or `"max-rounds"`.

**When it stops,** the Controller calls `blackboard.complete()` with the top diagnosis, if there is one.

**If an expert throws an error,** the Controller logs it and continues with the next expert.

**Combining confidences:** when several experts suggest the same diagnosis:

```
combined = 1 - (1 - c1) * (1 - c2) * ...
```

Example: Respiratory says pneumonia 0.6 and Infection says pneumonia 0.4.
Combined: `1 - 0.4 * 0.6 = 0.76`. Agreement raises the confidence, but it never goes above 1.

## 5. Example run

The patient from section 1 (chest pain, sweating, troponin 80):

| Round | Expert | Writes to the blackboard |
|---|---|---|
| 1 | Cardiology | hypothesis `heart-attack` 0.5 (chest pain with sweating) |
| 1 | Lab Analysis | finding `elevated-troponin` |
| 2 | Cardiology | sees the new finding, raises `heart-attack` to 0.8 |
| 3 | nobody | nothing changed, so the Controller stops |

Result: `heart-attack`, 0.8. Cardiology never called Lab Analysis. It only reacted to the blackboard.
