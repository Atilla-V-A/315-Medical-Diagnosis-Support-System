// Patient form (P3). The fields are built from P1's lists in Patient.js,
// so the form always offers exactly what the Patient model accepts.
import { SYMPTOMS, CONDITIONS, SEXES, LIMITS } from '../models/Patient.js';

// Label and unit for every number field.
const NUMBER_FIELDS = {
  age: ['Age', 'years'],
  symptomDays: ['Symptom duration', 'days'],
  heightCm: ['Height', 'cm'],
  weightKg: ['Weight', 'kg'],
  temperature: ['Temperature', '°C'],
  heartRate: ['Heart rate', 'bpm'],
  respiratoryRate: ['Respiratory rate', 'breaths/min'],
  systolicBP: ['Systolic BP', 'mmHg'],
  diastolicBP: ['Diastolic BP', 'mmHg'],
  spo2: ['SpO₂', '%'],
  glucose: ['Glucose', 'mg/dL'],
  troponin: ['Troponin', 'ng/L'],
  wbc: ['WBC', '×10⁹/L'],
  crp: ['CRP', 'mg/L'],
};

const SPECIAL_NAMES = { copd: 'COPD' };

// "shortness-of-breath" -> "Shortness of breath"
export function prettyName(id) {
  if (SPECIAL_NAMES[id]) return SPECIAL_NAMES[id];
  const text = id.replaceAll('-', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------- building the form ----------

export function buildPatientForm(form) {
  const basic = form.querySelector('#basic-fields');
  basic.append(numberField('age', LIMITS.age), sexField());

  form.querySelector('#symptom-list').append(...SYMPTOMS.map((id) => checkbox('symptoms', id)));
  form.querySelector('#symptom-list').after(errorText('symptoms'));

  form.querySelector('#vital-fields')
    .append(...Object.entries(LIMITS.vitals).map(([key, range]) => numberField(key, range)));
  form.querySelector('#lab-fields')
    .append(...Object.entries(LIMITS.labs).map(([key, range]) => numberField(key, range)));

  form.querySelector('#other-fields').append(
    numberField('symptomDays', LIMITS.symptomDays),
    numberField('heightCm', LIMITS.heightCm),
    numberField('weightKg', LIMITS.weightKg),
  );
  form.querySelector('#history-list').append(...CONDITIONS.map((id) => checkbox('history', id)));
  form.querySelector('#history-list').after(errorText('history'));
}

function numberField(key, { min, max }) {
  const [label, unit] = NUMBER_FIELDS[key];
  const wrapper = element('label', 'field');
  wrapper.dataset.field = key;
  wrapper.append(element('span', 'field-label', `${label} (${unit})`));

  const input = element('input');
  input.type = 'number';
  input.name = key;
  input.step = 'any';
  input.placeholder = `${min}–${max}`;
  wrapper.append(input, errorText(key));
  return wrapper;
}

function sexField() {
  const wrapper = element('fieldset', 'field');
  wrapper.dataset.field = 'sex';
  wrapper.append(element('legend', 'field-label', 'Sex'));
  for (const sex of SEXES) {
    const option = element('label', 'chip');
    const radio = element('input');
    radio.type = 'radio';
    radio.name = 'sex';
    radio.value = sex;
    option.append(radio, ` ${prettyName(sex)}`);
    wrapper.append(option);
  }
  wrapper.append(errorText('sex'));
  return wrapper;
}

function checkbox(group, id) {
  const option = element('label', 'chip');
  const input = element('input');
  input.type = 'checkbox';
  input.value = id;
  input.dataset.group = group;
  option.append(input, ` ${prettyName(id)}`);
  return option;
}

function errorText(key) {
  const text = element('small', 'error');
  text.dataset.errorFor = key;
  return text;
}

// ---------- reading the form ----------

// Returns the patient object described in docs/INTERFACES.md, section 1.
// It does not check the values: P1's Patient model does that.
export function readPatientForm(form) {
  const number = (key) => {
    const input = form.elements[key];
    if (input.validity.badInput) return NaN; // text the browser cannot read as a number
    return input.value.trim() === '' ? null : Number(input.value);
  };
  const numbers = (group) => Object.fromEntries(Object.keys(group).map((key) => [key, number(key)]));
  const checked = (group) =>
    [...form.querySelectorAll(`input[data-group="${group}"]:checked`)].map((input) => input.value);

  return {
    age: number('age'),
    sex: form.elements.sex.value || null,
    symptoms: checked('symptoms'),
    history: checked('history'),
    symptomDays: number('symptomDays'),
    heightCm: number('heightCm'),
    weightKg: number('weightKg'),
    vitals: numbers(LIMITS.vitals),
    labs: numbers(LIMITS.labs),
  };
}

// Puts a patient object into the form (used by the sample patients).
export function fillPatientForm(form, patient) {
  form.reset();
  clearErrors(form);
  const values = { ...patient, ...patient.vitals, ...patient.labs };
  for (const key of Object.keys(NUMBER_FIELDS)) {
    form.elements[key].value = values[key] ?? '';
  }
  form.querySelectorAll(`input[name="sex"]`).forEach((radio) => {
    radio.checked = radio.value === patient.sex;
  });
  for (const group of ['symptoms', 'history']) {
    form.querySelectorAll(`input[data-group="${group}"]`).forEach((input) => {
      input.checked = (patient[group] ?? []).includes(input.value);
    });
  }
}

// ---------- live summary ----------

let shownKeys = new Set(); // facts already in the summary, so only new ones animate in

// Lists everything entered so far, in the order the form asks for it.
export function renderSummary(form, target) {
  const patient = readPatientForm(form);
  const facts = [];
  const add = (key, label, value) => facts.push({ key, label, value });
  const measured = (key, value) => {
    const [label, unit] = NUMBER_FIELDS[key];
    add(key, label, Number.isNaN(value) ? 'not a number' : `${value} ${unit}`);
  };

  if (patient.age !== null) measured('age', patient.age);
  if (patient.sex) add('sex', 'Sex', prettyName(patient.sex));
  if (patient.symptoms.length) add('symptoms', 'Symptoms', patient.symptoms.map(prettyName).join(', '));
  for (const group of [patient.vitals, patient.labs]) {
    for (const [key, value] of Object.entries(group)) if (value !== null) measured(key, value);
  }
  for (const key of ['symptomDays', 'heightCm', 'weightKg']) {
    if (patient[key] !== null) measured(key, patient[key]);
  }
  if (patient.history.length) add('history', 'History', patient.history.map(prettyName).join(', '));

  if (facts.length === 0) {
    target.replaceChildren(element('li', 'empty', 'Nothing entered yet.'));
  } else {
    target.replaceChildren(...facts.map(({ key, label, value }) => {
      const item = element('li', shownKeys.has(key) ? '' : 'new');
      item.append(element('span', '', label), element('strong', '', value));
      return item;
    }));
  }
  shownKeys = new Set(facts.map((fact) => fact.key));
}

// ---------- showing errors ----------

// Shows the messages of P1's ValidationError next to the fields they belong to.
// Messages that belong to no field go to the box above the buttons.
export function showErrors(form, error) {
  clearErrors(form);
  const messages = error?.details?.length ? error.details : [error?.message ?? String(error)];
  const general = [];

  for (const message of messages) {
    const key = fieldFor(message);
    const target = key && form.querySelector(`[data-error-for="${key}"]`);
    if (!target) {
      general.push(message);
      continue;
    }
    // "temperature must be between 30 and 45" -> "Must be between 30 and 45"
    const text = message.startsWith(`${key} `) ? message.slice(key.length + 1) : message;
    target.textContent = capitalize(text);
    form.querySelector(`[data-field="${key}"]`)?.classList.add('invalid');
  }

  const box = form.querySelector('#form-errors');
  box.replaceChildren(...general.map((message) => element('li', '', capitalize(message))));
  box.hidden = general.length === 0;

  form.querySelector('.invalid, .error:not(:empty), #form-errors:not([hidden])')
    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export function clearErrors(form) {
  form.querySelectorAll('.error').forEach((text) => { text.textContent = ''; });
  form.querySelectorAll('.invalid').forEach((field) => field.classList.remove('invalid'));
  const box = form.querySelector('#form-errors');
  box.replaceChildren();
  box.hidden = true;
}

// Which field a message from the Patient model is about.
function fieldFor(message) {
  if (message.startsWith('systolic pressure')) return 'systolicBP';
  if (message.startsWith('pregnant')) return 'history';
  if (message.startsWith('Enter at least one symptom')) return 'symptoms';
  const first = message.split(' ')[0];
  if (first in NUMBER_FIELDS || ['sex', 'symptoms', 'history'].includes(first)) return first;
  return null;
}

// ---------- helpers ----------

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
