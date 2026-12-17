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
    this.#changed();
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
  this.#changed();
  return finding;
  }

  //Stores the final combined result and closes the session
  /**
   * @param {object} result
   * @param {string} result.summary //e.g. possible heart attack
   * @param {number} result.confidence //[0,1]
   * @param {string[]} [result.supportingFindingsId]
   */
  complete(result) {
    this.#requireStatus(STATUS.IN_PROGRESS, 'complete the diagnosis');

    const errors = [];
    if(typeof result?.summary !=='string' ||!result.summary.trim()) errors.push('summary is required');
    if (typeof result?.confidence !== 'number' || result.confidence < 0 || result.confidence > 1) {
      errors.push('confidence must be a number between 0 and 1');
    }
    const ids = result?.supportingFindingsIds ?? [];
    const unknown = ids.filter((id) => !this.getFinding(id));
    if (unknown.length > 0 ) errors.push(`unknown supporting findings: ${unknown.join(', ')}`);
    if (errors.length > 0) throw new ValidationError('Invalid conclusion', errors);

    this.#conclusion = Object.freeze({
      summary: result.summary.trim(),
      confidence: result.confidence,
      supportingFindingsIds: Object.freeze([...ids]),
      completedAt: this.#now(),
    });
    this.#status = STATUS.COMPLETE;
    this.#changed();
    return this.#conclusion;
  }

  //Emptying blackboard for a new patient
  reset(){
    this.#clear();
    this.#changed();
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

  //  -------------  internals  ----------------
  #clear() {
    this.#patient = null;
    this.#findings = [];
    this.#conclusion = null;
    this.#status = STATUS.EMPTY;
    this.#nextId = 1;
  }

  #requireStatus(expected, action) {
    if(this.#status !== expected) {
      const reason = this.#status === STATUS.EMPTY
        ? 'no patient has been entered'
        : 'the diagnosis is already complete';
      throw new BlackboardError(`Cannot ${action}: ${reason}`);
    }
  }

  #changed() {
    this.#version++;
  }
}