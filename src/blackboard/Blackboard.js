import {Patient} from '../models/Patient.js';
import { Finding } from '../models/Finding.js';
import { BlackboardError, ValidationError } from '../errors.js';

// staus of the current diagnosis session
export const STATUS = Object.freeze({
  EMPTY: 'empty', // no patient yet
  IN_PROGRESS: 'in-progress', // patient stored, experts can contribute
  COMPLETE: 'complete' // controller stored final result
});

// The shared data space of the blackboard pattern
//Expert modules never call eachother, they only read the patient and existing findings 
// and write their own findings
export class Blackboard {
  #patient = null;
  #findings = [];
  #conclusion = null;
  #status = STATUS.EMPTY;
  #version = 0; // goes up after every change
  #nextId = 1;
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
    this.#record('patient-set', 'User', 'Patient information stored');
    this.#notify('patient-set', {patient});
    return patient;
  }

  // To add an expert's finding. 
  // Returns the stored finding, or null when the same expert already wrote the same finding (no new information)
  addFinding(data) {
    this.#requireStatus(STATUS.IN_PROGRESS, 'add a finding');

    const errors = Finding.validate(data);
    const unknown = (data?.basedOn ?? []).filter((id) => !this.getFinding(id));
    if (unknown.length > 0) errors.push(`basedOn refers to unknown findings: ${unknown.join(', ')}`);
    if (errors.length > 0) throw new ValidationError('Invalid finding', errors);

    const duplicate = this.#findings.some((f) => f.source === data.source.trim() &&
  f.type === data.type && f.label === data.label.trim());
  if (duplicate) return null;

  const finding = new Finding(data, {id : `F${this.#nextId++}`, createdAt: this.#now()});
  this.#findings.push(finding);
  this.#record('finding-added', finding.source, `${finding.type}: ${finding.label}`);
  this.#notify('finding-added', {finding});
  return finding;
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
    const unknown = ids.filter((id) => !this.getFinding(id));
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
    this.#notify('completed', {conclusion: this.#conclusion});
    return this.#conclusion;
  }

  //Emptying blackboard for a new patient
  reset(){
    this.#clear();
    this.#notify('reset', {});
  }

  //  -----------  reading  -------------
  getPatient(){return this.#patient;}
  getStatus() {return this.#status;}
  getVersion() {return this.#version;}
  getConclusion() { return this.#conclusion;}

  /**@param {{source?: string, type?: string}} [filter] */
  getFindings({source, type} = {}) {
    return this.#findings.filter((f) => 
    (source === undefined || f.source === source ) && (type === undefined || f.type === type));
  }

  getFinding(id){
    return this.#findings.find((f) => f.id === id) ?? null;
  }

  //True if the given expert has already written at least one finding
  hasContribution(source) {
    return this.#findings.some((f) => f.source === source);
  }

  //Hypothesis, most confident first
  getHypotheses() {
    return this.getFindings({ type: 'hypothesis'}).sort((a,b) => b.confidence - a.confidence);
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
      conclusion: this.#conclusion,
      history: this.getHistory()
    };
  }

  //  -------------  change notifications  ------------
  /**
   * Calls `listener(event)` after every change.
   * event = {type, version, data}, type is one of:
   * 'patient-set', 'finding-added', 'completed', 'reset'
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
    this.#conclusion = null;
    this.#status = STATUS.EMPTY;
    this.#nextId = 1;
    this.#history = []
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