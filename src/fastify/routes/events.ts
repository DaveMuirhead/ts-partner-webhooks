import type { FastifyPluginAsync } from "fastify";
import type { EventStore } from "../../storage/eventStore";

type EventRoutesOptions = {
  store: EventStore;
};

export const eventRoutes: FastifyPluginAsync<EventRoutesOptions> = async (
  app,
  opts,
) => {
  app.get<{ Params: { id: string } }>("/:id", async (request, reply) => {
    const found = await opts.store.get(request.params.id);
    if (found === undefined) {
      return reply.code(404).send({
        error: "unknown_event",
        eventId: request.params.id,
      });
    }
    return reply.code(200).send({
      eventId: found.eventId,
      partner: found.partner,
      status: found.status,
      attempts: found.attempts,
      lastError: found.lastError,
      receivedAt: found.receivedAt.toISOString(),
      outcomes: found.outcomes,
    });
  });
};
