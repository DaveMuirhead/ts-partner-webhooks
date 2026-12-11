# Overview

This is a learning project to refresh on TypeScript and its tool chain.

The objective is a simple Node + TypeScript service (without production surrounds) that receives webhook events from property-management partners (think Yardi or Entrata), validates them, acknowledges with 202, and processes them in the background with retries.

The stack:

* fastify
* zod
* typescript
* tsx
* vitest
* @types/node

and maybe I'll swap out an in-memory event store with

* prisma
* postgresql

