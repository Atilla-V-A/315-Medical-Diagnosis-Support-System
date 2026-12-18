import { ValidationError } from '../errors.js';
import { isNonEmptyString } from './Finding.js';

//possible diagnosis. All experts use the same ids so the controller can
//combine what different experts say about the same diagnosis
export const DIAGNOSES = Object.freeze([
  'heart-attack', 'arrhythmia', 'pneumonia', 'common-cold',
  'influenza', 'meningitis', 'migraine'
]);

export class Hypothesis {
  /**
   * @param {object} data // filled in by the expert
   * @param {string} data.diagnosis // one of DIAGNOSES
   * @param {number} data.confidence //between 0 and 1
   * @param {string} data.source // name of the expert
   * @param {string} data.reason // short explaination shown in the UI
   * @param {object} meta //filled in by the blackboard
   * @param {string} meta.updatedAt //time it was written or last changed
   */

  constructor (data, {updatedAt}) {
    const errors = Hypothesis.validate(data);
    if (errors.length > 0) {
      throw new ValidationError('Invalid hypothesis', errors);
    }

    this.diagnosis = data.diagnosis;
    this.confidence = data.confidence;
    this.source = data.source.trim();
    this.reason = data.reason.trim();
    this.updatedAt = updatedAt;
    Object.freeze(this);
  }

  //returns a list of problems; any empty list means the hypothesis is valid
  static validate(data){
    if (data === null || typeof data !== 'object') {
      return ['Hypothesis must be an object'];
    }
    const errors = [];
    if(!DIAGNOSES.includes(data.diagnosis)) {
      errors.push(`diagnosis must be one of: ${DIAGNOSES.join(', ')}`);
    }
    if (typeof data.confidence !== 'number' || Number.isNaN(data.confidence) ||
    data.confidence < 0 || data.confidence > 1) {
    errors.push(`confidence must be a number between 0 and 1`);
    }
    if (!isNonEmptyString(data.source)) errors.push('source (expert name) is required');
    if (!isNonEmptyString(data.reason)) errors.push('reason is required');
  
    return errors;
  }
}