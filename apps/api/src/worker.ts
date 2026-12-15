import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { LOGGER, PinoNestLogger } from "./infra/logger";
import { WorkerModule } from "./jobs/worker.module";

async function main() {
  const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
  app.useLogger(new PinoNestLogger(app.get(LOGGER)));
  app.enableShutdownHooks();
}

void main();
