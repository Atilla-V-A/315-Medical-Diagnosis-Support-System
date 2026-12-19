// Starting point of the app (P3): connects the blackboard (P1), the experts (P2),
// the Controller and the page, and tells the buttons what to do.
import { Blackboard } from './blackboard/Blackboard.js';
import { experts } from './experts/index.js';
import { Controller } from './controller/Controller.js';
import { buildPatientForm, readPatientForm, showErrors, clearErrors } from './ui/form.js';
import { render } from './ui/render.js';

const blackboard = new Blackboard();
const controller = new Controller(blackboard, experts);

const form = document.getElementById('patient-form');
const view = {
  status: document.getElementById('status'),
  log: document.getElementById('log'),
  results: document.getElementById('results'),
};

let needsStart = true; // true when the next Step must first load the form data

// Reads the form and starts a new diagnosis. Returns false if the data is wrong.
function begin() {
  clearErrors(form);
  try {
    controller.start(readPatientForm(form));
    needsStart = false;
    return true;
  } catch (error) {
    showErrors(form, error); // P1's ValidationError lists every problem
    blackboard.reset();      // do not keep showing the previous patient's results
    needsStart = true;
    return false;
  }
}

function update() {
  render(view, controller, blackboard);
}

function showInputProblem() {
  update();
  view.status.textContent = 'Some values are missing or invalid. Fix the fields marked in red and try again.';
}

// "Run diagnosis": start and run until the Controller stops.
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!begin()) return showInputProblem();
  controller.run();
  update();
});

// "Step": run one expert at a time, to show the pattern working.
document.getElementById('step-button').addEventListener('click', () => {
  if (needsStart || controller.getStatus().finished) {
    if (!begin()) return showInputProblem();
  }
  controller.step();
  update();
});

// "Reset": empty form, empty blackboard.
document.getElementById('reset-button').addEventListener('click', () => {
  form.reset();
  clearErrors(form);
  blackboard.reset();
  needsStart = true;
  update();
});

// Changing the data in the middle of a step-by-step run starts a new run.
form.addEventListener('input', () => { needsStart = true; });

buildPatientForm(form);
update();
