//Incorect data values entered
export class ValidationError extends Error{
  constructor(message, details = []){
    super(message);
    this.name = 'ValidationError';
    this.details = details;
  }
}

//Timing is wrong - adding a finding before a patient exists/ diagnosis ended
export class BlackboardError extends Error{
  constructor(message){
    super(message);
    this.name  = 'BlackboardError';
  }
}