import { DuplicateEventError, EventNotFoundError } from "./errors";
import type { EventStore, MutableEventFields, StoredEvent } from "./eventStore";

export class InMemoryEventStore implements EventStore {
  /**
   * could use 'readonly #events' instead to enforce at runtime
   * but sounds like if you're using NestJS then 'private readonly'
   * is a lot more prevalent
   */
  private readonly events = new Map<string, StoredEvent>();

  async save(stored: StoredEvent): Promise<void> {
    if (this.events.has(stored.eventId)) {
      throw new DuplicateEventError(stored.eventId);
    }
    this.events.set(stored.eventId, structuredClone(stored));
  }

  async get(eventId: string): Promise<StoredEvent | undefined> {
    const value = this.events.get(eventId);
    return value ? structuredClone(value) : undefined;
  }

  async exists(eventId: string): Promise<boolean> {
    return this.events.has(eventId);
  }

  async update(eventId: string, changes: MutableEventFields): Promise<void> {
    const existing = this.events.get(eventId);
    if (existing === undefined) {
      throw new EventNotFoundError(eventId);
    }
    const updated: StoredEvent = { ...existing, ...changes };
    this.events.set(eventId, updated);
  }
}
