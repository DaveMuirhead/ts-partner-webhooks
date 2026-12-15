import type { FastifyPluginAsync } from "fastify";
import type { EventStore, StoredEvent } from "../storage/eventStore";
import { PartnerSchema } from "../domain/partners";
import { toIssues } from "./validation";
import { PartnerEventSchema } from "../domain/events";

type WebhookRoutesOptions = { store: EventStore };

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
      // TODO: check then save race condition if multiple webhooks arrive for same eventId simultaneously
      if (await opts.store.exists(eventId)) {
        return reply.code(200).send({
          eventId: eventId,
          duplicate: true,
        });
      }

      const stored: StoredEvent = {
        eventId,
        partner: partnerResult.data,
        event: partnerEventResult.data,
        status: "received",
        attempts: 0,
        receivedAt: new Date(),
      };
      await opts.store.save(stored);

      // 5. reply.code(202) and return { eventId }
      return reply.code(202).send({
        eventId: eventId,
      });
    },
  );
};
