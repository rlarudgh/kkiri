import { Injectable } from '@nestjs/common';
import { RedisService } from '../../../shared/infrastructure/redis.service';
import {
  LoginFlowStore,
  type MobileCode,
  type OAuthState,
} from '../application/ports/login-flow.store';

const stateKey = (s: string) => `auth:state:${s}`;
const mobileCodeKey = (c: string) => `auth:mcode:${c}`;

/** GETDEL makes each value single-use, rejecting replays. */
@Injectable()
export class RedisLoginFlowStore extends LoginFlowStore {
  constructor(private readonly redis: RedisService) {
    super();
  }

  async saveState(state: string, value: OAuthState, ttlSec: number): Promise<void> {
    await this.redis.set(stateKey(state), JSON.stringify(value), 'EX', ttlSec);
  }

  async takeState(state: string): Promise<OAuthState | null> {
    const raw = await this.redis.getdel(stateKey(state));
    return raw ? (JSON.parse(raw) as OAuthState) : null;
  }

  async saveMobileCode(code: string, value: MobileCode, ttlSec: number): Promise<void> {
    await this.redis.set(mobileCodeKey(code), JSON.stringify(value), 'EX', ttlSec);
  }

  async takeMobileCode(code: string): Promise<MobileCode | null> {
    const raw = await this.redis.getdel(mobileCodeKey(code));
    return raw ? (JSON.parse(raw) as MobileCode) : null;
  }
}
