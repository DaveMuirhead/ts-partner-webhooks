import * as z from "zod";
import { buildApp } from "./app";
import { InMemoryEventStore } from "./storage/inMemoryEventStore";

const port = z.coerce.number().int().min(1).max(65535).default(3000).parse(process.env.PORT);
const store = new InMemoryEventStore();
const app = await buildApp({ store });

try {
  await app.listen({ port: port });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
