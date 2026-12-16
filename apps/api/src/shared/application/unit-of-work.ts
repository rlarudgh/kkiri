/**
 * Transaction boundary for one use case. Repositories called inside `run` share the same
 * database transaction; side effects (socket emits, queue jobs) belong after it resolves.
 * Nested calls join the outer transaction.
 */
export abstract class UnitOfWork {
  abstract run<T>(work: () => Promise<T>): Promise<T>;
}
