# ts-partner-webhooks

A learning project to get hands-on with TypeScript, its tool chain and some common libraries/frameworks: a small Node + TypeScript service, without production surrounds, that receives webhook events from property-management partners (think Yardi or Entrata), validates them, acknowledges with 202, and processes them in the background with retries.

## Stack

### Phase 1

Basic async webhook processor with an in-memory event store. ✅

| Package | Role |
| --- | --- |
| fastify | HTTP server |
| zod | Runtime validation at trust boundaries, and the source of the TypeScript types |
| pino | Structured JSON logging, shared by Fastify and the worker |
| typescript | Type checking only (`noEmit`); `tsx` runs the code |
| tsx | Runs `.ts` directly, with watch mode for development |
| vitest | Tests, including fake timers for retry and backoff |
| prettier | Formatting |

### Phase 2
 Prisma + PostgreSQL behind the existing `EventStore` interface. ✅
 
### Phase 3
 A NestJS version of the HTTP layer over the same shared core ✅

## Project layout

```
src/
  domain/       business types and rules; no framework, no I/O
  storage/      EventStore contract + in-memory implementation
  processing/   processEvent, risk score client, timeout, worker, error types
  routes/       Fastify plugins (webhooks, events) + validation error mapping
  utils/        assertNever, logger type, errorMessage
  app.ts        buildApp(deps): wires routes; no port, so tests use app.inject
  server.ts     composition root: creates logger, store, worker, app; listens; graceful shutdown
samples/        example payloads, shared by tests and curl
test/           mirrors src/; helpers.ts holds sample loaders and factories
```

## Sample Payloads

There are a set of sample payloads in ./samples that are used heavily in the tests, and can be used to exercise the app manually:

| Sample | Description |
| ------ | ----------- |
| animal-added.json | An animal.added partner event with a rabbit (which is species 'other') |
| dog-added.json | An animal.added partner event with a household pet (a dog) |
| moved-in.json | A resident.moved_in partner event with a mixed collection of pets |
| moved-out.json | A resident.moved_out partner event |

## Running

Start the Postgres database (partner_webhooks):

```bash
docker compose up -d
docker compose ps        # STATUS should say "healthy" after a few seconds
```

Note: a database called `partner_webhooks_test` for use by `prismaEventStore.test.ts` will automatically be created. See `./docker/postgres-init/01-test-db.sql`.

Start the app:
```bash
npm install
npm run check         # type check + all tests
npm run dev           # runs `npm run dev:fastify`
npm run dev:fastify   # start the service with the Fastify HTTP layer (watch mode, port 3000)
npm run dev:nest      # start the service with the NestJS HTTP layer
```

Post one of the event payload samples:

```bash
curl -i -X POST localhost:3000/webhooks/yardi \
  -H 'content-type: application/json' --data @samples/moved-in.json
```

You should see **202 Accepted** response like this:
```
HTTP/1.1 202 Accepted
content-type: application/json; charset=utf-8
content-length: 22
Date: Fri, 18 Dec 2026 17:13:13 GMT
Connection: keep-alive
Keep-Alive: timeout=72

{"eventId":"evt_1001"}
```

Then post the same payload again. You should see a **200 OK** response like this:
```
HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
content-length: 39
Date: Fri, 18 Dec 2026 17:13:15 GMT
Connection: keep-alive
Keep-Alive: timeout=72

{"eventId":"evt_1001","duplicate":true}
```

Now, retrieve the previously posted event:

```bash
curl -s localhost:3000/events/evt_1001
```

You should receive a **200 OK** response like this:
```
HTTP/1.1 200 OK
content-type: application/json; charset=utf-8
content-length: 380
Date: Fri, 18 Dec 2026 17:16:35 GMT
Connection: keep-alive
Keep-Alive: timeout=72

{"eventId":"evt_1001","partner":"yardi","status":"done","attempts":1,"receivedAt":"2026-12-18T17:13:13.652Z","outcomes":[{"kind":"scored","name":"Biscuit","score":3,"monthlyFee":{"amountCents":5000,"currency":"USD"}},{"kind":"scored","name":"Miso","score":5,"monthlyFee":{"amountCents":0,"currency":"USD"}},{"kind":"sent_to_review","name":"Juniper","reason":"assistance_animal"}]}
```
Note the `outcomes` element of the JSON response object. It contains the assessment outcome for each of the animals in the posted event payload.

## API

### Receive Partner Events
```
POST /webhooks/:partner
```

#### Possible Responses
* `202 { eventId }` accepted and queued
* `200 { eventId, duplicate: true }` already received
* `400 { error: "invalid_event", issues: [{ path, code, message }] }`
* `404 { error: "unknown_partner" }`

Every event uses one envelope: `eventId`, `type`, `occurredAt` (ISO 8601, UTC) and a `data` object whose shape depends on `type`.

Supported types: `resident.moved_in`, `animal.added`, `resident.moved_out`.

### Look Up Events
```
GET /events/:id
```

#### Possible Responses
* `200 { eventId, partner, status, attempts, lastError, receivedAt, outcomes }`
* `404 { error: "unknown_event" }`

### Check Health
```
GET /health
```

#### Possible Responses
* `200 { status: "ok" }`


## Event Processing Flow

1. The webhook route handler sits at a trust boundary, so its job is to
   * validate the partner (URL) is a known partner
   * use Zod to validate the event in the body of the request to ensure it matches one of the supported event shapes
   * enforce idempotency (detect duplicate events by eventId and acknowledge them without reprocessing)
   * save the event with a `received` status to the `EventStore`
   * call the `enqueue` operation which usually will be the `enqueue` function of the async event processing worker (see `worker.ts`)
   * returns HTTP status 202 Accepted
2. The worker, if in `running` mode, then
   * pulls an enqueued event ID off its queue
   * loads the event from the `EventStore`
   * updates the event with a `processing` status and incremented `attempts` counter in the `EventStore`
   * and then runs `processEvent`
3. The `processEvent` function assesses each animal in the event using a scoring function that is injected when the worker is created (defaults to `riskScoreClient.ts` which simulates a sometimes-flaky 3rd party service)
   * assistance animals and unsupported species are tagged for human review
   * household pets are scored by the risk service and assigned a monthly fee
4. Based on the outcomes of the animal assessments, the event is then dispositioned
   * If the assessments were all successful, the event is saved, with the outcomes and a status of `done` to the `EventStore`
   * If any of the assessments ran into a transient (retryable) error, the event is marked as `retrying` and is re-enqueued after a delay (full-jitter exponential backoff). After a configurable max number of retries, an event will be marked as `failed` and its ID added to the dead letter list.
   * If any of the assessments runs into a permanent (non-retryable) error, the pet is marked `sent_to_review` and the event still ends `done`. 
   * Finally if there are unexpected errors then the event is marked as `failed` and dead-lettered.

Events that are marked `done` but have an animal assessment of `sent_to_review` leaves the pet awaiting a human decision. This reflects the difference between the technical lifecycle of the event (i.e., did it finish processing?), versus the business workflow (i.e., is the pet approved?) which may require an entirely new process with its own lifecycle.

## Decisions

- Webhook endpoint acknowledges fast and processing occurs in the background.
- Webhook receipt is idempotent by `eventId`. A duplicate webhook returns 200 and is not queued again.
- `EventStore` is an interface defined in `eventStore.ts` along with the `StoredEvent` and `EventStatus` types it depends on. All methods are async even for both the in-memory store.
- Dependencies like the store and the enqueue function are passed in, not imported. That allows tests to substitute alternate implementations without resorting to mocking. This approach also promotes loose coupling among components. For example, the webhook route doesn't even know about the async worker - it just receives a well-defined `enqueue` function at creation and knows to call that function.
- Validation occurs at trust boundaries. Basically, anything entering the program from outside gets checked once, at the point of entry. Inside of the trust boundary, types can be trusted. Zod schemas are the single source of truth and types are obtained via `z.infer` so that the schema and type cannot drift. In this project, there are a couple of trust boundaries:
  - HTTP requests (partner name in URL, request body)
  - Database (when reading data, Zod validates partner, the event JSON, the outcomes JSON)
  - Configuration in server.ts (PORT, DATABASE_URL)
  - If there were a real, 3rd party risk scoring (or other) service(s) then responses from those services would also need to be validated
- It is common for partners to add new/extra fields to their event payloads over time. We probably wouldn't want our integrations to suddenly break because of that, so I used Zod's `object` schema constructor rather than `strictObject`. There are cases where `strictObject` would be the better choice, such as when validating configuration, or when you control both the API endpoint and the API client.
- Discriminated unions are used everywhere with `assertNever` in each `switch` so adding a variant becomes a compile error at every place that must handle it.
- I made a number of compiler settings more strict for learning purposes: `strict`, `noUncheckedIndexedAccess`, `noImplicitReturns`, `noUnusedLocals`, `verbatimModuleSyntax`
- I modeled weight and money as Whole Values and provided conversion functions. If there was a need to do more complicated money math, like proration or discounts, I'd probably reach for Dinero.js.
- My understanding is that HUD's Fair Housing guidance would not allow an assistance animal to be subjected to scoring and fees, so the types around animals work with the risk scoring service to ensure the compiler simply precludes that possibility.
- Review reasons are a closed set with a code that automation can key on and detail meant for a human reviewer.
- Having both `occurredAt` and `receivedAt` timestamps on the stored events would support detection of late or out-of-order delivery.
- The call to the risk scoring service (which is presumed to be a 3rd party or otherwise external system), is wrapped in `withTimeout` and passes an `AbortSignal` into the call, which allows a hung request to be cancelled.
- The retry mechanism uses capped, full-jitter exponential backoff so retries spread out instead of arriving in waves.
- `Promise.allSettled` is used instead of `Promise.all` in the animal assessment so that there's an opportunity to look at the results for each animal and decide if any of the results require retrying or failing the entire batch. Vendor rejections are handled per animal in assessAnimal, so an animal.added and a move-in treat the same pet the same way.
- Added a small hierarchy of error types rooted in the abstract `ProcessingError` and extended by `TransientError` and `PermanentError`. These two concrete error types drive the whole retry design.
- Hooked SIGTERM and SIGINT for graceful shutdown. Shutdown closes the HTTP server first so no new events are accepted, then stops the worker, which finishes the in-flight event and cancels pending retries.
- Tests go through public interfaces only. Randomness is injected, fake timers are used to test retries and factories are used to create test data.
- Prisma exceptions are converted into application exceptions (DuplicateEventError, EventNotFoundError)

## Fastify vs NestJS Comparison
* TL;DR
  * Plain Fastify wins for small services and fast startup
  * NestJS’s opinionated application architecture and consistent programming model pays off with larger dev teams and/or many modules.
* NestJS has first-party integrations beyond HTTP (WebSockets, GraphQL, microservices over Kafka/NATS/gRPC, and a new @nestjs/ai module) along with lots of support for various aspects of security, etc. But, as important as its breadth is the fact that guards, pipes and DI work the same way across all of them. Fastify has plugins for some of these, but each has its own conventions, and Fastify itself is HTTP only.
* Wiring dependencies
  * Fastify: built by hand in server.ts (the composition root) and passed to route plugins as options. It's explicit, and plain function calls are easy to follow.
  * NestJS: a dependency-injection container. Providers are declared in a module, and NestJS creates them in dependency order. Interfaces like EventStore need symbol tokens and useFactory, since TypeScript erases them at runtime.
* The shared core didn't change. domain/, storage/, processing/ and reporting/ are identical under both frameworks; only the HTTP layer differs.
* Learning curve
  * NestJS brings decorators, modules, providers, tokens and lifecycle hooks, more concepts to learn up front, in exchange for a consistent structure across a large codebase.
  * Fastify is closer to plain TypeScript, with the whatever structure you choose.
* Errors and status codes
  * Fastify: the handler sets the status and returns the body (reply.code(404).send(...)).
  * NestJS: the handler throws built-in exceptions (NotFoundException), and the framework turns them into responses.

## Testing

General approach to testing:
- tests use public interfaces only (enqueue/stop, app.inject, the store interface), so internals can change without breaking them
- randomness and time are controlled: injected random functions, and Vitest fake timers for backoff
- dependencies are injected rather than mocked at the module level
- factories build test data (pet, makeStoredEvent, sampleEvent)
- every "it stopped" test moves the clock further and checks that nothing else happened

By layer, what has tests:

| Layer | How |
| :--- | :--- |
Schemas | * Each sample parses <br> * Table-driven invalid cases change one field of a good sample and assert the error's path and code, so a test can't pass by failing for the wrong reason. <br> * Whole value conversion
Domain Rules | * Score bands at every boundary (including a kilogram case) <br> * The fee table <br> * A type-level test (@ts-expect-error) proving an assistance animal can't be passed to scoring.
Store | * Copy isolation: changing a returned event, or one already saved, can't alter what's stored.
Routes | * app.inject with no real port: 202, duplicate, 400 with issue paths, unknown partner and event <br> * a recording enqueue proves only new, valid events get queued.
Processing | * Injected scoring: instant, failing and partially failing functions <br> * A vi.fn proving review cases never call the vendor.
Worker | * Fake timers: success, retry then success, the retry limit, a missing event, and stopping (including cancelling a pending retry).


## Known limitations

| Limitation here | Production approach |
| --- | --- |
| In-memory queue; pending work is lost on restart | A durable queue (SQS with a dead-letter queue), or a periodic sweep that re-enqueues events stuck in `received`/`retrying` |
| Check-then-save duplicate detection can race | A unique constraint on `eventId`; treat the constraint violation as "duplicate" |
| No authentication on webhooks | Verify each partner's HMAC signature |
| Dead letters are an in-memory list | Persisted, with tooling to inspect and replay |
| Single worker, one event at a time | Concurrency limit, or several workers sharing a queue |
| Logs only | Tracing and metrics (e.g. Datadog), including latency of the risk service |
| Partners in schema | Partners are a fixed enum; in production, partner accounts would be data in a table (slug, secret, active flag), each mapped to a code-level integration with its own adapter |
| A partner sending metric or differently shaped payloads | A per-partner adapter at the boundary that converts to the canonical event shape |
