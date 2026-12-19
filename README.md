# Medical Diagnosis Support System

SENG315 Homework III · Group 4

A web app that suggests possible diagnoses from a patient's symptoms, vital signs and lab results.
It is built on the **Blackboard architecture**: five independent expert modules share one
blackboard, and a controller decides who goes next and combines their opinions.

**Live site:** https://atilla-v-a.github.io/315-Medical-Diagnosis-Support-System/

> An educational project. It does not give medical advice.

## Architecture

![Architecture diagram](docs/architecture.jpg)

| Part | What it does | Files |
|---|---|---|
| **Blackboard** | Stores the patient, the findings and the hypotheses. Checks the input, keeps a history and sends a change event after every real change. | `src/blackboard/`, `src/models/`, `src/errors.js` |
| **Expert modules** | Five knowledge sources. Each one reads the blackboard and, if it has something to add, writes findings or possible diagnoses. | `src/experts/` |
| **Controller** | Gives each expert a turn, round by round, stops when nothing changes, and combines the opinions into a ranked result. | `src/controller/Controller.js` |
| **User interface** | Patient form, results and expert activity, split into three pages. | `index.html`, `styles.css`, `src/main.js`, `src/ui/` |

**Main rule:** experts never call each other. They only read from and write to the blackboard.
The exact method names and data shapes are in [docs/INTERFACES.md](docs/INTERFACES.md).

### The experts

| Expert | Looks at | Can write |
|---|---|---|
| Lab Analysis | Troponin, white blood cells, CRP | Findings *elevated troponin* and *inflammation* |
| Cardiology | Chest pain, sweating, palpitations, dizziness, heart rate, the troponin finding | Heart attack, arrhythmia |
| Respiratory | Cough, sore throat, runny nose, shortness of breath, breathing rate, SpO₂ | Finding *low oxygen*; pneumonia, common cold |
| Infection | Fever, chills, cough, fatigue, muscle aches, temperature | Finding *high fever*; influenza, pneumonia |
| Neurology | Headache, stiff neck, confusion, nausea, the fever and inflammation findings | Migraine, meningitis |

## How one diagnosis runs

1. The form sends the patient data to the controller. `Blackboard.setPatient()` checks it; if a
   value is missing or out of range it throws a `ValidationError`, and the form marks the field in red.
2. The controller gives every expert a turn. An expert first answers `canContribute(blackboard)`;
   if yes, `contribute(blackboard)` writes its findings and hypotheses.
3. The blackboard's version goes up after every real change. When a whole round passes without
   a change, or after 10 rounds, the controller stops.
4. Opinions about the same diagnosis are combined with
   `combined = 1 − (1 − c1) × (1 − c2) × …`, so experts that agree raise the confidence.
   The best result is stored with `Blackboard.complete()`.
5. If one expert throws an error, the controller records it in the log and the other experts
   keep working.

The blackboard sends its change events to the controller (`subscribe()`). The UI does not
listen to the blackboard: after each button press it redraws the page from the controller's
log, results and status.

### Example

A 58-year-old man with chest pain, sweating, fever and cough, heart rate 112 bpm, temperature
39.2 °C and troponin 80 ng/L:

| Round | Expert | Writes |
|---|---|---|
| 1 | Cardiology | Heart attack 50% |
| 1 | Infection | Finding *high fever*, Pneumonia 40% |
| 1 | Lab Analysis | Finding *elevated troponin* |
| 2 | Cardiology | Heart attack 80% (it now sees the troponin finding) |
| 3 | — | Nothing changes, so the controller stops |

Result: **Heart attack 80%**, Pneumonia 40%.

## Using the site

- **Overview:** what the system does and a replay of a real run.
- **Patient:** a four-step form (basics, symptoms, vital signs, lab results). After age and
  sex are entered it moves on by itself. **Run diagnosis** runs everything; **Step by step**
  runs one expert at a time.
- **Diagnosis:** the ranked results and every expert's contribution. **Next step** and
  **Run to the end** continue a step-by-step run.

To see the error handling, enter a heart rate of 400: the form goes back to the vital signs
step and shows *Must be between 20 and 250*.

## Running it locally

There is no build step and no backend; everything runs in the browser. Because the code uses
ES modules, open it through a local server, not as a file:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Tests

Requires Node.js 18 or newer.

```bash
npm test
```

The tests cover the blackboard and data models, every expert and the controller
(126 tests, `tests/`).

## Project structure

```
index.html            page structure (three views)
styles.css            all styles
src/
  main.js             connects the blackboard, experts, controller and page
  blackboard/         Blackboard.js
  models/             Patient, Finding, Hypothesis (input checks)
  errors.js           ValidationError, BlackboardError
  experts/            five expert modules and index.js (the list the controller uses)
  controller/         Controller.js
  ui/                 form, results, page switching, step-by-step form, overview replay
tests/                node:test files
docs/                 interfaces and architecture diagram
```

## Team

| Member | Part |
|---|---|
| P1 | Blackboard and data models |
| P2 | Expert modules |
| P3 | Controller, user interface, integration and deployment |
