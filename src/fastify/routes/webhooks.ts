import type { FastifyPluginAsync } from "fastify";
import { PartnerEventSchema } from "../../domain/events";
import { PartnerSchema } from "../../domain/partners";
import type { EnqueueFn } from "../../processing/enqueue";
import { DuplicateEventError } from "../../storage/errors";
import type { EventStore, StoredEvent } from "../../storage/eventStore";
import { toIssues } from "../../http/validation";

type WebhookRoutesOptions = {
  store: EventStore;
  enqueue: EnqueueFn;
};

export const webhookRoutes: FastifyPluginAsync<WebhookRoutesOptions> = async (
  app,
  opts,
) => {
  app.post<{ Params: { partner: string } }>(
    "/:partner",
    async (request, reply) => {
      const partnerResult = PartnerSchema.safeParse(request.params.partner);
      if (!partnerResult.success) {
        return reply.code(404).send({
          error: "unknown_partner",
          partner: request.params.partner,
        });
      }

      const partnerEventResult = PartnerEventSchema.safeParse(request.body);
      if (!partnerEventResult.success) {
        return reply.code(400).send({
          error: "invalid_event",
          issues: toIssues(partnerEventResult.error),
        });
      }

      const eventId = partnerEventResult.data.eventId;
      const partnerEvent = partnerEventResult.data;

      const stored: StoredEvent = {
        eventId,
        partner: partnerResult.data,
        partnerEvent: partnerEvent,
        status: "received",
        attempts: 0,
        receivedAt: new Date(),
      };
      try {
        await opts.store.save(stored);
      } catch (err) {
        if (err instanceof DuplicateEventError) {
          return reply.code(200).send({
            eventId: eventId,
            duplicate: true,
          });
        }
        throw err;
      }

      opts.enqueue(eventId);

      return reply.code(202).send({ eventId });
    },
  );
};
