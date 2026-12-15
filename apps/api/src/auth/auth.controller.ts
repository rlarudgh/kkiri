import { Body, Controller, Get, HttpCode, Inject, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../common/app-error';
import { CurrentUser, Public, RateLimit } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { ENV, type Env } from '../config/env';
import { type AuthUser, SESSION_COOKIE } from './auth-user';
import { AuthService } from './auth.service';
import { GithubClient } from './github.client';
import { SESSION_TTL_SEC, SessionStore } from './session.store';

const StartQuery = z.object({
  next: z.string().max(500).optional(),
  client: z.enum(['web', 'mobile']).default('web'),
  code_challenge: z
    .string()
    .regex(/^[\w-]{43}$/)
    .optional(),
  platform: z.enum(['ios', 'android']).optional(),
});
const CallbackQuery = z.object({
  code: z.string().min(1).max(200),
  state: z.string().min(1).max(100),
});
const ExchangeBody = z.object({
  code: z.string().min(1).max(100),
  codeVerifier: z.string().min(43).max(128),
});
const DevLoginBody = z.object({ username: z.string().regex(/^[a-zA-Z0-9-]{1,39}$/) });

const AUTH_LIMIT = { limit: 20, windowSec: 60, by: 'ip' } as const;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly github: GithubClient,
    private readonly sessions: SessionStore,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Starts GitHub OAuth. Web passes ?next=, mobile passes client=mobile and a PKCE challenge. */
  @Public()
  @RateLimit(AUTH_LIMIT)
  @Get('github')
  async start(@Query(new ZodPipe(StartQuery)) q: z.infer<typeof StartQuery>, @Res() res: Response) {
    const state = await this.auth.createState({
      next: q.next,
      client: q.client,
      codeChallenge: q.code_challenge,
      platform: q.platform,
    });
    res.redirect(302, this.github.authorizeUrl(state));
  }

  @Public()
  @RateLimit(AUTH_LIMIT)
  @Get('github/callback')
  async callback(
    @Query(new ZodPipe(CallbackQuery)) q: z.infer<typeof CallbackQuery>,
    @Res() res: Response,
  ) {
    const state = await this.auth.consumeState(q.state);
    const profile = await this.github.fetchProfile(q.code);
    const user = await this.auth.upsertGithubUser(profile);

    if (state.client === 'mobile') {
      const token = await this.auth.issueSession(user.id, state.platform ?? 'ios');
      const code = await this.auth.createMobileCode(token, state.codeChallenge!);
      res.redirect(302, `kkiri://auth/callback?code=${encodeURIComponent(code)}`);
      return;
    }
    const token = await this.auth.issueSession(user.id, 'web');
    this.setCookie(res, token);
    res.redirect(302, `${this.env.WEB_ORIGIN}${state.next}`);
  }

  @Public()
  @RateLimit(AUTH_LIMIT)
  @HttpCode(200)
  @Post('mobile/exchange')
  async exchange(@Body(new ZodPipe(ExchangeBody)) body: z.infer<typeof ExchangeBody>) {
    const token = await this.auth.exchangeMobileCode(body.code, body.codeVerifier);
    return { token };
  }

  @HttpCode(204)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Query('all') all: string | undefined,
    @Res() res: Response,
  ) {
    if (all === 'true') await this.sessions.destroyAll(user.id);
    else await this.sessions.destroy(user.sessionKey, user.id);
    res.clearCookie(SESSION_COOKIE, { domain: this.env.COOKIE_DOMAIN, path: '/' });
    res.status(204).end();
  }

  /** Local/E2E login without GitHub. Registered for every env but refuses unless DEV_LOGIN=true. */
  @Public()
  @HttpCode(200)
  @Post('dev-login')
  async devLogin(
    @Body(new ZodPipe(DevLoginBody)) body: z.infer<typeof DevLoginBody>,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!this.env.DEV_LOGIN) throw new AppError('NOT_FOUND');
    const user = await this.auth.devLogin(body.username);
    const token = await this.auth.issueSession(user.id, 'web');
    if (req.header('x-kkiri-client') !== 'server') this.setCookie(res, token);
    return { token, userId: user.id };
  }

  private setCookie(res: Response, token: string) {
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: this.env.NODE_ENV === 'production',
      sameSite: 'lax',
      domain: this.env.COOKIE_DOMAIN,
      path: '/',
      maxAge: SESSION_TTL_SEC * 1000,
    });
  }
}
