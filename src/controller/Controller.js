// The Controller of the blackboard pattern (P3, see docs/INTERFACES.md, section 4).
// It decides which expert runs next and when to stop. It contains no medical rules:
// all medical knowledge lives in the experts, all data lives on the blackboard.
export class Controller {
  #blackboard;
  #experts;
  #maxRounds;

  #started = false;
  #finished = false;
  #stopReason = null;     // "no-change" | "max-rounds"
  #round = 0;
  #nextIndex = 0;         // which expert gets the next turn in this round
  #roundStartVersion = 0; // blackboard version when the round began
  #log = [];
  #events = [];           // blackboard events caused by the current expert

  constructor(blackboard, experts, { maxRounds = 10 } = {}) {
    if (!blackboard) throw new Error('Controller needs a blackboard');
    if (!Array.isArray(experts) || experts.length === 0) {
      throw new Error('Controller needs at least one expert');
    }
    if (!Number.isInteger(maxRounds) || maxRounds < 1) {
      throw new Error('maxRounds must be a whole number of at least 1');
    }
    this.#blackboard = blackboard;
    this.#experts = [...experts];
    this.#maxRounds = maxRounds;

    // Remember every change, so each log entry can say what its expert wrote.
    blackboard.subscribe((event) => this.#events.push(event));
  }

  // Starts a new diagnosis. setPatient checks the data and throws a
  // ValidationError if it is wrong; then nothing here changes either.
  start(patient) {
    this.#blackboard.setPatient(patient);
    this.#started = true;
    this.#finished = false;
    this.#stopReason = null;
    this.#round = 1;
    this.#nextIndex = 0;
    this.#roundStartVersion = this.#blackboard.getVersion();
    this.#log = [];
  }

  // Runs the next expert that has something to add, then pauses.
  // Returns that expert's log entry, or null when the diagnosis is finished.
  step() {
    if (!this.#started) throw new Error('Call start(patient) before step()');

    while (!this.#finished) {
      if (this.#nextIndex === this.#experts.length) {
        this.#endRound();
        continue;
      }
      const expert = this.#experts[this.#nextIndex];
      this.#nextIndex++;

      const entry = this.#activate(expert);
      if (entry) {
        this.#log.push(entry);
        return entry;
      }
    }
    return null;
  }

  // Runs all remaining steps and returns the final results.
  run() {
    while (this.step() !== null) {
      // each step already did its work
    }
    return this.getResults();
  }

  // Combines what all experts said about the same diagnosis:
  // combined = 1 - (1 - c1) * (1 - c2) * ...
  getResults() {
    const byDiagnosis = new Map();

    for (const h of this.#blackboard.getHypotheses()) {
      if (!byDiagnosis.has(h.diagnosis)) {
        byDiagnosis.set(h.diagnosis, { diagnosis: h.diagnosis, doubt: 1, supporters: [] });
      }
      const result = byDiagnosis.get(h.diagnosis);
      result.doubt *= 1 - h.confidence;
      result.supporters.push({ source: h.source, confidence: h.confidence, reason: h.reason });
    }

    return [...byDiagnosis.values()]
      .map(({ diagnosis, doubt, supporters }) => ({
        diagnosis,
        confidence: Math.round((1 - doubt) * 1000) / 1000,
        supporters,
      }))
      .sort((a, b) => b.confidence - a.confidence);
  }

  getLog() {
    return this.#log.map((entry) => ({ ...entry }));
  }

  getStatus() {
    return {
      started: this.#started,
      finished: this.#finished,
      round: this.#round,
      stopReason: this.#stopReason,
    };
  }

  // Gives one expert its turn. Returns a log entry, or null if it had nothing to add.
  // An expert that throws is logged, and the others still get their turn.
  #activate(expert) {
    this.#events = [];
    const name = expert?.name ?? 'Unknown expert';
    try {
      if (!expert.canContribute(this.#blackboard)) return null;
      expert.contribute(this.#blackboard);
      return { round: this.#round, expert: name, status: 'contributed', changes: [...this.#events] };
    } catch (error) {
      return {
        round: this.#round,
        expert: name,
        status: 'error',
        message: error?.message ?? String(error),
        changes: [...this.#events],
      };
    }
  }

  // Called after every expert had its turn in this round.
  #endRound() {
    if (this.#blackboard.getVersion() === this.#roundStartVersion) {
      this.#finish('no-change');
    } else if (this.#round >= this.#maxRounds) {
      this.#finish('max-rounds');
    } else {
      this.#round++;
      this.#nextIndex = 0;
      this.#roundStartVersion = this.#blackboard.getVersion();
    }
  }

  #finish(reason) {
    this.#finished = true;
    this.#stopReason = reason;

    // Store the top diagnosis on the blackboard, if the blackboard supports it.
    const [top] = this.getResults();
    if (top && typeof this.#blackboard.complete === 'function') {
      this.#blackboard.complete({
        summary: top.diagnosis,
        confidence: top.confidence,
        supportingFindingIds: this.#blackboard.getFindings().map((f) => f.id),
      });
    }
  }
}
