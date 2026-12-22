import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Res,
} from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { PartnerEventSchema } from "../domain/events";
import { PartnerSchema } from "../domain/partners";
import { toIssues } from "../http/validation";
import type { EnqueueFn } from "../processing/enqueue";
import { DuplicateEventError } from "../storage/errors";
import type { EventStore, StoredEvent } from "../storage/eventStore";
import { ENQUEUE, EVENT_STORE } from "./tokens";

@Controller("webhooks")
export class WebhooksController {
  constructor(
    @Inject(EVENT_STORE) private readonly store: EventStore,
    @Inject(ENQUEUE) private readonly enqueue: EnqueueFn,
  ) {}

  @Post(":partner")
  @HttpCode(202)
  async receive(
    @Param("partner") partnerParam: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const partnerResult = PartnerSchema.safeParse(partnerParam);
    if (!partnerResult.success) {
      throw new NotFoundException({
        error: "unknown_partner",
        partner: partnerParam,
      });
    }

    const bodyResult = PartnerEventSchema.safeParse(body);
    if (!bodyResult.success) {
      throw new BadRequestException({
        error: "invalid_event",
        issues: toIssues(bodyResult.error),
      });
    }

    const stored: StoredEvent = {
      eventId: bodyResult.data.eventId,
      partner: partnerResult.data,
      partnerEvent: bodyResult.data,
      status: "received",
      attempts: 0,
      receivedAt: new Date(),
    };

    try {
      await this.store.save(stored);
    } catch (err) {
      if (err instanceof DuplicateEventError) {
        reply.status(200);
        return { eventId: stored.eventId, duplicate: true };
      }
      throw err;
    }

    this.enqueue(stored.eventId);
    return { eventId: stored.eventId };
  }
}
