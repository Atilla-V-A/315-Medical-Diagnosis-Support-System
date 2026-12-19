// Draws the Diagnosis page (P3): status, expert log and results.
// It only reads from the Controller and the Blackboard, it never changes them.
import { prettyName } from './form.js';

const STOP_REASONS = {
  'no-change': 'no expert had anything new to add',
  'max-rounds': 'the round limit was reached',
};

export function render(view, controller, blackboard) {
  // With no patient on the board there is nothing to show, even if an older run exists.
  const active = blackboard.getPatient() !== null;
  renderStatus(view.status, controller, blackboard);
  renderLog(view.log, active ? controller.getLog() : []);
  renderResults(view.results, active ? controller.getResults() : []);
}

function renderStatus(target, controller, blackboard) {
  const { round, finished, stopReason } = controller.getStatus();
  if (!blackboard.getPatient()) {
    target.dataset.state = 'idle';
    target.textContent = 'No patient yet. Enter the data on the Patient page first.';
  } else if (finished) {
    target.dataset.state = 'done';
    target.textContent = `Finished in round ${round}: ${STOP_REASONS[stopReason]}.`;
  } else {
    target.dataset.state = 'running';
    target.textContent = `Round ${round}, step ${controller.getLog().length}. Press Next step to continue.`;
  }
}

function renderLog(target, log) {
  if (log.length === 0) {
    target.replaceChildren(element('li', 'empty', 'No expert has contributed yet.'));
    return;
  }
  target.replaceChildren(...log.map((entry) => {
    const item = element('li', entry.status === 'error' ? 'log-error' : '');
    item.append(
      element('span', 'log-round', `Round ${entry.round}`),
      element('strong', '', entry.expert),
      element('span', '', entry.status === 'error'
        ? `failed: ${entry.message}`
        : describeChanges(entry.changes)),
    );
    return item;
  }));
}

// Blackboard events -> "added finding Elevated troponin, Heart attack 80%"
function describeChanges(changes) {
  const parts = changes.map(({ type, data }) => {
    if (type === 'finding') return `added finding ${prettyName(data.id)}`;
    if (type === 'hypothesis') return `${prettyName(data.diagnosis)} ${percent(data.confidence)}`;
    return type;
  });
  return parts.length ? parts.join(', ') : 'nothing new';
}

function renderResults(target, results) {
  if (results.length === 0) {
    target.replaceChildren(element('li', 'empty', 'No diagnosis yet.'));
    return;
  }
  target.replaceChildren(...results.map((result) => {
    const item = element('li', `result ${confidenceLevel(result.confidence)}`);
    const track = element('span', 'bar-track');
    const bar = element('span', 'bar');
    bar.style.width = percent(result.confidence);
    track.append(bar);
    item.append(
      element('span', 'result-name', prettyName(result.diagnosis)),
      element('span', 'result-value', percent(result.confidence)),
      track,
      element('small', 'result-sources', result.supporters
        .map((s) => `${s.source} ${percent(s.confidence)}: ${s.reason}`)
        .join(' · ')),
    );
    return item;
  }));
}

// Only for the colour of the bar; the Controller decides nothing based on it.
function confidenceLevel(value) {
  if (value >= 0.7) return 'high';
  if (value >= 0.4) return 'medium';
  return 'low';
}

function percent(value) {
  return `${Math.round(value * 100)}%`;
}

function element(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
