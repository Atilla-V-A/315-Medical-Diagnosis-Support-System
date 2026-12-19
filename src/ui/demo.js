// Overview chalkboard (P3): replays, in a loop, what happened in a real run of the app
// for the example patient. It only shows; it does not use the real Blackboard.
const TURNS = [
  { round: 1, expert: 'Cardiology',   hypothesis: ['Heart attack', '50%'] },
  { round: 1, expert: 'Respiratory' },
  { round: 1, expert: 'Neurology' },
  { round: 1, expert: 'Infection',    finding: 'High fever', hypothesis: ['Pneumonia', '40%'] },
  { round: 1, expert: 'Lab Analysis', finding: 'Elevated troponin' },
  { round: 2, expert: 'Cardiology',   hypothesis: ['Heart attack', '80%'] },
  { round: 2, expert: 'Respiratory' },
  { round: 2, expert: 'Neurology' },
  { round: 2, expert: 'Infection' },
  { round: 2, expert: 'Lab Analysis' },
  { round: 3, done: true },
];
const TURN_MS = 1400;

export function startDemo() {
  startHeartRate();
  const turn = document.getElementById('demo-turn');
  if (!turn) return;
  const findings = document.getElementById('demo-findings');
  const hypotheses = document.getElementById('demo-hypotheses');
  const experts = [...document.querySelectorAll('#demo-experts li')];

  // Without motion, show the finished board once.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    TURNS.forEach((t) => write(t, findings, hypotheses));
    turn.textContent = 'Finished in round 3: nothing new to add';
    return;
  }

  let index = 0;
  const tick = () => {
    if (index === 0) {
      findings.replaceChildren();
      hypotheses.replaceChildren();
    }
    const t = TURNS[index];
    experts.forEach((li) => li.classList.toggle('active', li.textContent === t.expert));
    if (t.done) {
      turn.textContent = 'Round 3 · nothing new, so the controller stops';
    } else {
      const wrote = t.finding || t.hypothesis;
      turn.textContent = `Round ${t.round} · ${t.expert}${wrote ? ' writes' : ' has nothing to add'}`;
      write(t, findings, hypotheses);
    }
    index = (index + 1) % TURNS.length;
    setTimeout(tick, t.done ? TURN_MS * 3 : TURN_MS);
  };
  tick();
}

// Writes one turn on the board. A new opinion on the same diagnosis replaces the old line.
function write(t, findings, hypotheses) {
  if (t.finding) findings.append(line(`${t.finding}`, t.expert));
  if (t.hypothesis) {
    const [name, value] = t.hypothesis;
    const old = [...hypotheses.children].find((li) => li.dataset.name === name);
    const li = line(name, t.expert, value);
    li.dataset.name = name;
    if (old) {
      li.classList.add('changed');
      old.replaceWith(li);
    } else {
      hypotheses.append(li);
    }
  }
}

function line(text, expert, value) {
  const li = document.createElement('li');
  li.append(text);
  if (value) {
    const b = document.createElement('b');
    b.textContent = ` ${value}`;
    li.append(b);
  }
  const who = document.createElement('small');
  who.textContent = `written by ${expert}`;
  li.append(who);
  return li;
}

// The heart rate on the overview monitor moves a little, like a real one.
function startHeartRate() {
  const hr = document.getElementById('demo-hr');
  if (!hr || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  setInterval(() => { hr.textContent = 110 + Math.round(Math.random() * 4); }, 1500);
}
