// Starting point of the app (P3): connects the blackboard (P1), the experts (P2),
// the Controller and the page, and tells the buttons what to do.
import { Blackboard } from './blackboard/Blackboard.js';
import { experts } from './experts/index.js';
import { Controller } from './controller/Controller.js';
import { buildPatientForm, readPatientForm, renderSummary, showErrors, clearErrors } from './ui/form.js';
import { render } from './ui/render.js';
import { setupReveal, resetReveal, revealErrors } from './ui/reveal.js';
import { setupRouter, goTo } from './ui/router.js';
import { startDemo } from './ui/demo.js';

const blackboard = new Blackboard();
const controller = new Controller(blackboard, experts);

const form = document.getElementById('patient-form');
const view = {
  status: document.getElementById('status'),
  log: document.getElementById('log'),
  results: document.getElementById('results'),
};
const stepButton = document.getElementById('step-button');
const runRestButton = document.getElementById('run-rest');
const summary = document.getElementById('summary');

// Reads the form and starts a new diagnosis. Returns false if the data is wrong.
function begin() {
  clearErrors(form);
  try {
    controller.start(readPatientForm(form));
    return true;
  } catch (error) {
    showErrors(form, error); // P1's ValidationError lists every problem
    revealErrors(form);      // an error message must never sit in a hidden part of the form
    addSummary('Some values are missing or invalid. Fix the fields marked in red and try again.');
    blackboard.reset();      // do not keep showing the previous patient's results
    update();
    return false;
  }
}

function addSummary(message) {
  const box = form.querySelector('#form-errors');
  const item = document.createElement('li');
  item.textContent = message;
  box.prepend(item);
  box.hidden = false;
}

// Draws the Diagnosis page and enables only the buttons that make sense now.
function update() {
  render(view, controller, blackboard);
  const running = blackboard.getPatient() !== null && !controller.getStatus().finished;
  stepButton.disabled = !running;
  runRestButton.disabled = !running;
}

// Patient page, "Run diagnosis": start, run until the Controller stops, show the result.
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!begin()) return;
  controller.run();
  update();
  goTo('diagnosis');
});

// Patient page, "Step by step": start, run the first expert, then continue on the Diagnosis page.
document.getElementById('step-start').addEventListener('click', () => {
  if (!begin()) return;
  controller.step();
  update();
  goTo('diagnosis');
});

// Diagnosis page, "Next step": one more expert's turn.
stepButton.addEventListener('click', () => {
  controller.step();
  update();
});

// Diagnosis page, "Run to the end": all remaining turns at once.
runRestButton.addEventListener('click', () => {
  controller.run();
  update();
});

// Patient page, "Reset": empty form, empty blackboard.
document.getElementById('reset-button').addEventListener('click', () => {
  form.reset();
  clearErrors(form);
  resetReveal(form);
  renderSummary(form, summary);
  blackboard.reset();
  update();
});

// The summary next to the form grows with every piece of information entered.
form.addEventListener('input', () => renderSummary(form, summary));
form.addEventListener('change', () => renderSummary(form, summary));

buildPatientForm(form);
setupReveal(form);
setupRouter();
startDemo();
renderSummary(form, summary);
update();
