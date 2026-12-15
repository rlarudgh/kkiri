import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { EnvError, parseEnv } from './env';

const Schema = z.object({ PORT: z.coerce.number().int(), URL: z.url() });

describe('parseEnv', () => {
  it('returns parsed values', () => {
    expect(parseEnv(Schema, { PORT: '4000', URL: 'https://kkiri.dev' })).toEqual({
      PORT: 4000,
      URL: 'https://kkiri.dev',
    });
  });

  it('lists every invalid variable', () => {
    try {
      parseEnv(Schema, { PORT: 'x' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(EnvError);
      expect((e as EnvError).issues).toHaveLength(2);
    }
  });
});
