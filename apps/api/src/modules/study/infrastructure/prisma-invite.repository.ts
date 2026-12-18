import { randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Invite as InviteRow } from '../../../generated/prisma/client';
import { isUniqueViolation, PrismaDb } from '../../../shared/infrastructure/prisma-unit-of-work';
import { Invite } from '../domain/invite';
import { InviteRepository } from '../domain/invite.repository';

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const CODE_LENGTH = 8;
const MAX_ATTEMPTS = 3;

/** 8 base62 characters from a CSPRNG (~47 bits): not guessable by enumeration. */
const newCode = () =>
  Array.from({ length: CODE_LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

const toInvite = (r: InviteRow) =>
  Invite.restore({
    code: r.code,
    studyId: r.studyId,
    expiresAt: r.expiresAt,
    createdAt: r.createdAt,
  });

@Injectable()
export class PrismaInviteRepository extends InviteRepository {
  constructor(private readonly db: PrismaDb) {
    super();
  }

  async find(code: string): Promise<Invite | null> {
    const row = await this.db.client.invite.findUnique({ where: { code } });
    return row ? toInvite(row) : null;
  }

  async create(studyId: string, expiresAt: Date | null, now: Date): Promise<Invite> {
    for (let attempt = 1; ; attempt++) {
      try {
        return toInvite(
          await this.db.client.invite.create({
            data: { code: newCode(), studyId, expiresAt, createdAt: now },
          }),
        );
      } catch (e) {
        // A code collision is astronomically rare; retry with a fresh code.
        if (!isUniqueViolation(e) || attempt >= MAX_ATTEMPTS) throw e;
      }
    }
  }

  async delete(code: string): Promise<void> {
    await this.db.client.invite.deleteMany({ where: { code } });
  }
}
