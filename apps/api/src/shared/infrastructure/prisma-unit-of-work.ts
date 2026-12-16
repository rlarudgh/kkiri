import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { UnitOfWork } from '../application/unit-of-work';
import { PrismaService } from './prisma.service';

const current = new AsyncLocalStorage<Prisma.TransactionClient>();

/** Runs work in one interactive Prisma transaction, exposed to repositories via PrismaDb. */
@Injectable()
export class PrismaUnitOfWork extends UnitOfWork {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  run<T>(work: () => Promise<T>): Promise<T> {
    if (current.getStore()) return work();
    return this.prisma.$transaction((tx) => current.run(tx, work));
  }
}

/** What repositories query through: the active transaction if any, else the shared client. */
@Injectable()
export class PrismaDb {
  constructor(private readonly prisma: PrismaService) {}

  get client(): Prisma.TransactionClient {
    return current.getStore() ?? this.prisma;
  }
}

/** True for a Prisma unique-constraint violation (P2002). */
export const isUniqueViolation = (e: unknown): boolean =>
  e instanceof Error && 'code' in e && (e as { code: unknown }).code === 'P2002';
