import { ValidationError } from "../errors.js";

//Facts experts share with eachother through the blackboard
//One expert writes a finding, others react to it
export const FINDING_IDS = Object.freeze([
  'elevated-troponin',
  'inflammation',
  'low-oxygen',
  'high-fever'
]);

export class Finding {
  /**
   * 
   * @param {object} data // filled by expert
   * @param {string} data.source // name of the expert
   * @param {string} data.id // one of FINDING_IDS 
   * @param {string} data.detail // longer explaination
   * @param {object} meta //filled by blackboard
   * @param {string} meta.createdAt //time it was written
   */
  constructor(data, {createdAt}) {
    const errors = Finding.validate(data);
    if (errors.length > 0 ){
      throw new ValidationError('Invalid finding', errors);
    }

  this.id = data.id;
  this.source = data.source.trim();
  this.detail = data.detail.trim();
  this.createdAt = createdAt;
  Object.freeze(this);
  }
//returns a list of problems, if empty means the finding was valid
static validate(data) {
  if (data === null || typeof data !== 'object') {
    return ['Finding must be an object'];
  }
  const errors = [];
  if(!FINDING_IDS.includes(data.id)) {
    errors.push(`finding id must be one of: ${FINDING_IDS.join(', ')}`);
  }
  if (!isNonEmptyString(data.source)) errors.push('source (expert name) is required');
  
  if (!isNonEmptyString(data.detail)) errors.push('detail is required');
 
 
  return errors;
}
}

export function isNonEmptyString(value){
  return typeof value === 'string' && value.trim().length > 0;
}