export class DuplicateEventError extends Error {
  constructor(readonly eventId: string) {
    super(`Event already exists: ${eventId}`);
    this.name = "DuplicateEventError";
  }
}

export class EventNotFoundError extends Error {
  constructor(readonly eventId: string) {
    super(`Event not found: ${eventId}`);
    this.name = "EventNotFoundError";
  }
}
