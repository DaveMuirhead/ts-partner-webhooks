import {
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
} from "@nestjs/common";
import type { EventStore } from "../storage/eventStore";
import { EVENT_STORE } from "./tokens";

@Controller("events")
export class EventsController {
  constructor(@Inject(EVENT_STORE) private readonly store: EventStore) {}

  @Get(":id")
  async getEvent(@Param("id") id: string) {
    const found = await this.store.get(id);
    if (found === undefined) {
      throw new NotFoundException({
        error: "unknown_event",
        eventId: id,
      });
    }
    return {
      eventId: found.eventId,
      partner: found.partner,
      status: found.status,
      attempts: found.attempts,
      lastError: found.lastError,
      receivedAt: found.receivedAt.toISOString(),
      outcomes: found.outcomes,
    };
  }
}
