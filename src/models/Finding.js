import { ValidationError } from "../errors.js";

export const FINDING_TYPES = Object.freeze(['observation', 'hypothesis', 'recommendation']);

export class Finding {
  constructor(data, {id, createdAt}) {
    const errors = Finding.validate(data);
    if (errors.length > 0 ){
      throw new ValidationError('Invalid finding', errors);
    }

  this.id = id;
  this.source = data.source.trim();
  this.type = data.type;
  this.label = data.label.trim();
  this.confidence = data.confidence;
  this.details = data.details?.trim() ?? '';
  this.basedOn = Object.freeze([...(data.basedOn ?? [])]);
  this.createdAt = createdAt;
  Object.freeze(this);
  }

static validate(data) {
  if (data === null || typeof data !== 'object') {
    return ['Finding must be an object'];
  }
  const errors = [];
  if (!isNonEmptyString(data.source)) errors.push('source (expert name) is required');
  if (!FINDING_TYPES.includes(data.type)) {
    errors.push(`type must be one of: ${FINDING_TYPES.join(', ')}`);
  }
  if (!isNonEmptyString(data.label)) errors.push('label is required');
  if (typeof data.confidence !== 'number' || Number.isNaN(data.confidence) || data.confidence < 0 || data.confidence > 1) {
    errors.push('confidence must be a number between 0 and 1');
  }
  if (data.details !== undefined && typeof data.details !== 'string') {
    errors.push('details must be text');
  }
  if (data.basedOn !== undefined && !(Array.isArray(data.basedOn) && data.basedOn.every((id) => typeof id === 'string'))) {
    errors.push('basedOn must be a list of finding ids');
  }
  return errors;
}
}

function isNonEmptyString(value){
  return typeof value === 'string' && value.trim().length > 0;
}