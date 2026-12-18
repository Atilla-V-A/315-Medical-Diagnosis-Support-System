import {Patient} from '../models/Patient.js';
import { Finding } from '../models/Finding.js';
import { Hypothesis } from '../models/Hypothesis.js';
import { BlackboardError, ValidationError } from '../errors.js';

// staus of the current diagnosis session
export const STATUS = Object.freeze({
  EMPTY: 'empty', // no patient yet
  IN_PROGRESS: 'in-progress', // patient stored, experts can contribute
  COMPLETE: 'complete' // controller stored final result
});

// The shared data space of the blackboard pattern
// Expert modules never call eachother, they only read the patient and existing findings and hypotheses, and write their own findings and hypothesis
// and write their own findings
export class Blackboard {
  #patient = null;
  #findings = [];
  #hypotheses = [];
  #conclusion = null;
  #status = STATUS.EMPTY;
  #version = 0; // goes up after every real change and never goes down
  #history = [];
  #listeners = new Set();
  #now;

  //@param {{now?: () => string }} [options] clock, replacable in tests
  constructor({ now = () => new Date().toISOString() } = {} ) {
    this.#now = now;
  }

  //  --------  writing  ------------
  // starts a new diagnosis test for given patient's data
  setPatient(data){
    const patient = new Patient(data); //throws ValidationError
    this.#clear();
    this.#patient = patient;
    this.#status = STATUS.IN_PROGRESS;
    this.#record('patient', 'User', 'Patient information stored');
    this.#notify('patient', patient);
    return patient;
  }

  // To add an expert's finding. 
  // Returns the stored finding, or null when a finding with the same id is already on the board
  addFinding(data) {
    this.#requireStatus(STATUS.IN_PROGRESS, 'add a finding');
    const finding = new Finding(data, { createdAt: this.#now() });
    if (this.hasFinding(finding.id)) return null;

    this.#findings.push(finding);
    this.#record('finding', finding.source, `Finding ${finding.id}: ${finding.detail}`);
    this.#notify('finding', finding);
    return finding;
  }


//Adds an expert's opinion about the diagnosis. If the same expert already has a
//hypothesis for that diagnosis, it is replaced, so anexpert can raise or lower
//its confidence when new findings appear. Returns null if nothing changed
  addHypothesis(data) {
    this.#requireStatus(STATUS.IN_PROGRESS,'add a hypothesis');
    const hypothesis = new Hypothesis(data, { updatedAt: this.#now() }); //throws ValidationError
    const index = this.#hypotheses.findIndex((h) => 
    h.source === hypothesis.source && h.diagnosis === hypothesis.diagnosis);
    const previous = index >= 0 ? this.#hypotheses[index]: null;

    if (previous && previous.confidence === hypothesis.confidence && previous.reason ===hypothesis.reason) {
      return null;
    }

    if (previous) {
      this.#hypotheses[index] = hypothesis;
      this.#record('hypothesis', hypothesis.source, 
        `${hypothesis.diagnosis} updated from ${previous.confidence} to ${hypothesis.confidence}: ${hypothesis.reason}`
      );
    } else {
      this.#hypotheses.push(hypothesis);
      this.#record('hypothesis', hypothesis.source, 
        `${hypothesis.diagnosis} ${hypothesis.confidence}: ${hypothesis.reason}`
      );
    }
    this.#notify('hypothesis', hypothesis);
    return hypothesis;
  }

    //Stores the final combined result and closes the session
  /**
   * @param {object} result
   * @param {string} result.summary //e.g. possible heart attack
   * @param {number} result.confidence //[0,1]
   * @param {string[]} [result.supportingFindingIds]
   */
  complete(result) {
    this.#requireStatus(STATUS.IN_PROGRESS, 'complete the diagnosis');

    const errors = [];
    if(typeof result?.summary !=='string' ||!result.summary.trim()) errors.push('summary is required');
    if (typeof result?.confidence !== 'number' || result.confidence < 0 || result.confidence > 1) {
      errors.push('confidence must be a number between 0 and 1');
    }
    const ids = result?.supportingFindingIds ?? [];
    const unknown = ids.filter((id) => !this.hasFinding(id));
    if (unknown.length > 0 ) errors.push(`unknown supporting findings: ${unknown.join(', ')}`);
    if (errors.length > 0) throw new ValidationError('Invalid conclusion', errors);

    this.#conclusion = Object.freeze({
      summary: result.summary.trim(),
      confidence: result.confidence,
      supportingFindingIds: Object.freeze([...ids]),
      completedAt: this.#now(),
    });
    this.#status = STATUS.COMPLETE;
    this.#record('completed', 'Controller', `Conclusion: ${this.#conclusion.summary}`);
    this.#notify('completed', this.#conclusion);
    return this.#conclusion;
  }

  //Emptying blackboard for a new patient
  reset(){
    this.#clear();
    this.#notify('reset', null);
  }

  //  -----------  reading  -------------
  getPatient(){return this.#patient;}
  getStatus() {return this.#status;}
  getVersion() {return this.#version;}
  getConclusion() { return this.#conclusion;}


  /**@param {{source?: string}} [filter] */
  getFindings({source} = {}) {
    return this.#findings.filter((f) => 
    (source === undefined || f.source === source ));
  }

   hasFinding(id) {
    return this.#findings.some((f) => f.id === id);
  }

  getFinding(id){
    return this.#findings.find((f) => f.id === id) ?? null;
  }

  //True if the given expert has already written at least one finding or hypothesis
  hasContribution(source) {
    return this.#findings.some((f) => f.source === source) || 
    this.#hypotheses.some((h) => h.source === source);
  }

  //Hypothesis, most confident first
  /**@param {{ source?: string, diagnosis?: string}} [filter] */
  getHypotheses({source, diagnosis} = {}) {
    return this.#hypotheses.filter((h) => (source === undefined || h.source === source) &&
            (diagnosis === undefined || h.diagnosis === diagnosis))
            .sort((a,b) => b.confidence - a.confidence);
  }

  //who wrote what, in order
  getHistory() {
    return this.#history.map((entry) => ({...entry}));
  }

  // a plain copy of everything
  snapshot() {
    return {
      status: this.#status,
      version: this.#version,
      patient: this.#patient,
      findings: [...this.#findings],
      hypotheses: this.getHypotheses(),
      conclusion: this.#conclusion,
      history: this.getHistory()
    };
  }

  //  -------------  change notifications  ------------
  /**
   * Calls `listener(event)` after every change.
   * event = {type, version, data}, type is one of:
   * 'patient', 'finding', 'hypothesis', 'completed', 'reset'
   * @returns {() => void} call it to unsubscribe
   */
  subscribe(listener) {
    if (typeof listener !== 'function') throw new BlackboardError('Listener must be a function');
    this.#listeners.add(listener);
    return ()=> this.#listeners.delete(listener);
  }
  //  -------------  internals  ----------------
  #clear() {
    this.#patient = null;
    this.#findings = [];
    this.#hypotheses = [];
    this.#conclusion = null;
    this.#status = STATUS.EMPTY;
    this.#history = [];
  }

  #requireStatus(expected, action) {
    if(this.#status !== expected) {
      const reason = this.#status === STATUS.EMPTY
        ? 'no patient has been entered'
        : 'the diagnosis is already complete';
      throw new BlackboardError(`Cannot ${action}: ${reason}`);
    }
  }

  #record(type, source, message) {
    this.#history.push(Object.freeze({
      seq: this.#history.length + 1, type, source, message, at: this.#now()}));
  }

  #notify(type, data){
    this.#version++;
    const event = Object.freeze({ type, version: this.#version, data});
    for (const listener of this.#listeners){
      try {
        listener(event);
      } catch (error) {// one faulty listener must not stop the others or corrupt the blackboard
        console.error('Blackboard listener failed:', error);
      }
    }
  }
}