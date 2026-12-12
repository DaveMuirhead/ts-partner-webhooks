/**
 * Exhaustiveness check for a switch (or if/else chain) over a union.
 * Fails to compile if a case is missing; throws at runtime if an
 * unexpected value gets through anyway.
 */
export function assertNever(value: never) : never {
    throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}