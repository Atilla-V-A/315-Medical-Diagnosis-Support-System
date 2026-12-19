// Step-by-step patient form (P3). Only one step is visible at a time.
// When a step is done the next one slides in; Back slides the previous one in.
// After age and sex are given, the form moves on by itself.
import { LIMITS } from '../models/Patient.js';

const STEPS = ['basic', 'symptoms', 'vitals', 'labs'];
const SLIDE_MS = 220; // length of the slide-out animation in styles.css

let current = 0;
let autoAdvanced = false; // the form moves on by itself only once, the first time

export function setupReveal(form) {
  form.querySelector('#next-button').addEventListener('click', () => goToStep(form, current + 1));
  form.querySelector('#back-button').addEventListener('click', () => goToStep(form, current - 1));
  form.querySelectorAll('[data-go]').forEach((button) => {
    button.addEventListener('click', () => goToStep(form, STEPS.indexOf(button.dataset.go)));
  });

  // Age typed and sex chosen: wait a moment so the choice is seen, then go on.
  form.addEventListener('change', () => {
    if (current === 0 && !autoAdvanced && basicDone(form)) {
      autoAdvanced = true;
      setTimeout(() => { if (current === 0) goToStep(form, 1); }, 350);
    }
  });
  form.addEventListener('input', () => updateButtons(form));
  form.addEventListener('change', () => updateButtons(form));
  resetReveal(form);
}

// Back to the first step (used by the Start over button).
export function resetReveal(form) {
  autoAdvanced = false;
  current = 0;
  steps(form).forEach((step, index) => {
    step.hidden = index !== 0;
    step.classList.remove('enter-forward', 'enter-back', 'leave-forward', 'leave-back');
  });
  updateButtons(form);
}

// Shows the last step, for example after a sample patient was filled in.
export function revealAll(form) {
  goToStep(form, STEPS.length - 1);
}

// After a failed check, opens the first step that has an error message.
export function revealErrors(form) {
  const index = steps(form).findIndex((step) => step.querySelector('.error:not(:empty)'));
  if (index >= 0) goToStep(form, index);
}

function goToStep(form, index) {
  if (index < 0 || index >= STEPS.length || index === current) return;
  const all = steps(form);
  const forward = index > current;
  const leaving = all[current];
  const entering = all[index];
  current = index;

  leaving.classList.add(forward ? 'leave-forward' : 'leave-back');
  setTimeout(() => {
    leaving.hidden = true;
    leaving.classList.remove('leave-forward', 'leave-back');
    // a later click may have moved on already; only show the step that is current now
    if (all[current] !== entering) return;
    entering.classList.remove('enter-forward', 'enter-back');
    void entering.offsetWidth; // restart the animation
    entering.classList.add(forward ? 'enter-forward' : 'enter-back');
    entering.hidden = false;
    entering.querySelector('input')?.focus({ preventScroll: true });
  }, SLIDE_MS);
  updateButtons(form);
}

// Back is hidden on the first step; Next becomes Skip when the step is empty;
// the run buttons appear only on the last step.
function updateButtons(form) {
  const last = current === STEPS.length - 1;
  const next = form.querySelector('#next-button');
  form.querySelector('#back-button').hidden = current === 0;
  next.hidden = last;
  next.textContent = stepEmpty(form, STEPS[current]) && current > 0 ? 'Skip' : 'Next';
  form.querySelector('#run-button').hidden = !last;
  form.querySelector('#step-start').hidden = !last;

  form.querySelectorAll('.progress li').forEach((item, index) => {
    item.classList.toggle('current', index === current);
    item.classList.toggle('done', index < current || !stepEmpty(form, STEPS[index]));
    const button = item.querySelector('button');
    if (index === current) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
}

function basicDone(form) {
  return hasValue(form, 'age') && form.elements.sex.value !== '';
}

function stepEmpty(form, id) {
  if (id === 'basic') return !basicDone(form);
  if (id === 'symptoms') return !form.querySelector('input[data-group="symptoms"]:checked');
  const keys = Object.keys(id === 'vitals' ? LIMITS.vitals : LIMITS.labs);
  return !keys.some((key) => hasValue(form, key));
}

function steps(form) {
  return STEPS.map((id) => form.querySelector(`[data-step="${id}"]`));
}

function hasValue(form, key) {
  const input = form.elements[key];
  return input.value.trim() !== '' || input.validity.badInput;
}
