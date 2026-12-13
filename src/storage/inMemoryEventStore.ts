import type { EventStore, MutableEventFields, StoredEvent } from "./eventStore";
import { EventNotFoundError } from "./errors";

export class InMemoryEventStore implements EventStore {
  /**
   * could use 'readonly #events' instead to enforce at runtime
   * but sounds like if you're using NestJS then 'private readonly'
   * is a lot more prevalent
   */
  private readonly events = new Map<string, StoredEvent>();

  async save(stored: StoredEvent): Promise<void> {
    // store a deep copy so that mutations of the argument don't affect the stored object
    const copy = structuredClone(stored);
    this.events.set(stored.eventId, copy);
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
