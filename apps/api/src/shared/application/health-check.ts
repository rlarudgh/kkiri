/** Readiness of the process's dependencies, for deploy health checks. */
export abstract class HealthCheck {
  abstract ready(): Promise<boolean>;
}
