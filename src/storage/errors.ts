export class EventNotFoundError extends Error {
  constructor(readonly eventId: string) {
    super(`Event not found: ${eventId}`);
    this.name = "EventNotFoundError";
  }
}
