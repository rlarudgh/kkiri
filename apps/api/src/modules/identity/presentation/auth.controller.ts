import { Body, Controller, Get, HttpCode, Inject, Post, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { ENV, type Env } from '../../../shared/config/env';
import { CurrentUser, Public, RateLimit } from '../../../shared/presentation/decorators';
import { ZodPipe } from '../../../shared/presentation/zod.pipe';
import { AuthService } from '../application/auth.service';
import { SESSION_TTL_SEC } from '../application/ports/auth-session.store';
import type { AuthUser } from '../../../shared/presentation/auth-user';
import { SESSION_COOKIE } from './session-cookie';
import { readBearer } from './token';

const StartQuery = z.object({
  next: z.string().max(500).optional(),
  client: z.enum(['web', 'mobile', 'admin']).default('web'),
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
const WebSessionQuery = z.object({ next: z.string().max(500).optional() });
const DevLoginBody = z.object({
  username: z.string().regex(/^[a-zA-Z0-9-]{1,39}$/),
  client: z.enum(['web', 'admin']).default('web'),
});

const AUTH_LIMIT = { limit: 20, windowSec: 60, by: 'ip' } as const;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Starts GitHub OAuth. Web passes ?next=, mobile passes client=mobile and a PKCE challenge. */
  @Public()
  @RateLimit(AUTH_LIMIT)
  @Get('github')
  async start(@Query(new ZodPipe(StartQuery)) q: z.infer<typeof StartQuery>, @Res() res: Response) {
    const url = await this.auth.startGithubLogin({
      next: q.next,
      client: q.client,
      codeChallenge: q.code_challenge,
      platform: q.platform,
    });
    res.redirect(302, url);
  }

  @Public()
  @RateLimit(AUTH_LIMIT)
  @Get('github/callback')
  async callback(
    @Query(new ZodPipe(CallbackQuery)) q: z.infer<typeof CallbackQuery>,
    @Res() res: Response,
  ) {
    const result = await this.auth.completeGithubLogin(q.code, q.state);
    const back = {
      web: `${this.env.WEB_ORIGIN}/login`,
      mobile: 'kkiri://auth/callback',
      admin: `${this.env.ADMIN_ORIGIN}/auth/callback`,
    }[result.client];
    if ('denied' in result) {
      res.redirect(302, `${back}?error=${result.denied}`);
      return;
    }
    if ('oneTimeCode' in result) {
      res.redirect(302, `${back}?code=${encodeURIComponent(result.oneTimeCode)}`);
      return;
    }
    this.setCookie(res, result.token);
    res.redirect(302, `${this.env.WEB_ORIGIN}${result.next}`);
  }

  @Public()
  @RateLimit(AUTH_LIMIT)
  @HttpCode(200)
  @Post('mobile/exchange')
  async exchange(@Body(new ZodPipe(ExchangeBody)) body: z.infer<typeof ExchangeBody>) {
    return { token: await this.auth.exchangeMobileCode(body.code, body.codeVerifier) };
  }

  /**
   * The app shell (webview) loads this as a POST carrying its bearer token, so the token never
   * appears in a URL; the API sets the same token as the web cookie (ADR-0006). `next` is a
   * query parameter: it is not secret and needs no body parser.
   */
  @RateLimit(AUTH_LIMIT)
  @Post('web-session')
  webSession(
    @CurrentUser() user: AuthUser,
    @Query(new ZodPipe(WebSessionQuery)) query: z.infer<typeof WebSessionQuery>,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { token, location } = this.auth.webSession(
      user,
      readBearer(req.header('authorization')),
      query.next,
    );
    this.setCookie(res, token);
    res.redirect(302, location);
  }

  @HttpCode(204)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthUser,
    @Query('all') all: string | undefined,
    @Res() res: Response,
  ) {
    await this.auth.logout(user.id, user.sessionKey, all === 'true');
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
    const { user, token } = await this.auth.devLogin(body.username, body.client === 'admin');
    // Admin sessions never become a web cookie; the admin console keeps them server-side.
    if (body.client === 'web' && req.header('x-kkiri-client') !== 'server')
      this.setCookie(res, token);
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
