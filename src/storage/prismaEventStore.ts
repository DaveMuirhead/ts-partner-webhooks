import * as z from "zod";
import { PartnerEventSchema } from "../domain/events";
import { AnimalOutcomeSchema } from "../domain/outcomes";
import { PartnerSchema } from "../domain/partners";
import type { StoredEvent as StoredEventRow } from "../generated/prisma/client";
import { Prisma, type PrismaClient } from "../generated/prisma/client";
import type { EventStore, MutableEventFields, StoredEvent } from "./eventStore";
import { DuplicateEventError, EventNotFoundError } from "./errors";

const toRow = (stored: StoredEvent): Prisma.StoredEventCreateInput => {
  return {
    eventId: stored.eventId,
    partner: stored.partner,
    partnerEvent: stored.partnerEvent as Prisma.InputJsonValue,
    status: stored.status,
    attempts: stored.attempts,
    lastError: stored.lastError ?? null,
    outcomes: stored.outcomes
      ? (stored.outcomes as Prisma.InputJsonValue)
      : Prisma.DbNull,
    receivedAt: stored.receivedAt,
  };
};

const fromRow = (row: StoredEventRow): StoredEvent => {
  return {
    eventId: row.eventId,
    partner: PartnerSchema.parse(row.partner),
    partnerEvent: PartnerEventSchema.parse(row.partnerEvent),
    status: row.status,
    attempts: row.attempts,
    lastError: row.lastError ?? undefined,
    receivedAt: row.receivedAt,
    outcomes:
      row.outcomes === null
        ? undefined
        : z.array(AnimalOutcomeSchema).parse(row.outcomes),
  };
};

const toUpdate = (
  changes: MutableEventFields,
): Prisma.StoredEventUpdateInput => {
  const data: Prisma.StoredEventUpdateInput = {};

  if (changes.status !== undefined) data.status = changes.status;
  if (changes.attempts !== undefined) data.attempts = changes.attempts;
  if ("lastError" in changes) data.lastError = changes.lastError ?? null;
  if ("outcomes" in changes) {
    data.outcomes = changes.outcomes
      ? (changes.outcomes as Prisma.InputJsonValue)
      : Prisma.DbNull;
  }

  return data;
};

export class PrismaEventStore implements EventStore {
  constructor(private readonly prisma: PrismaClient) {}

  async save(stored: StoredEvent): Promise<void> {
    try {
      await this.prisma.storedEvent.create({
        data: toRow(stored),
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        throw new DuplicateEventError(stored.eventId);
      }
      throw err;
    }
  }

  async get(eventId: string): Promise<StoredEvent | undefined> {
    const row = await this.prisma.storedEvent.findUnique({
      where: { eventId: eventId },
    });
    return row ? fromRow(row) : undefined;
  }

  async exists(eventId: string): Promise<boolean> {
    return Boolean(
      await this.prisma.storedEvent.findUnique({
        where: { eventId: eventId },
        select: { eventId: true },
      }),
    );
  }

  async update(eventId: string, changes: MutableEventFields): Promise<void> {
    try {
      await this.prisma.storedEvent.update({
        where: { eventId: eventId },
        data: toUpdate(changes),
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2025"
      ) {
        throw new EventNotFoundError(eventId);
      }
      throw err;
    }
  }
}
