import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ApplyInput, CreateStudyInput, StudyListQuery, UpdateStudyInput } from '@kkiri/schema';
import type { Response } from 'express';
import { CurrentUser, Public } from '../../../shared/presentation/decorators';
import { ZodPipe } from '../../../shared/presentation/zod.pipe';
import type { AuthUser } from '../../../shared/presentation/auth-user';
import { StudiesService } from '../application/studies.service';

@Controller('studies')
export class StudiesController {
  constructor(private readonly studies: StudiesService) {}

  @Public()
  @Get()
  list(@Query(new ZodPipe(StudyListQuery)) q: StudyListQuery) {
    return this.studies.list(q);
  }

  @Public()
  @Get('featured')
  featured() {
    return this.studies.featured();
  }

  @Public()
  @Get(':slug')
  async get(@Param('slug') slug: string, @Res({ passthrough: true }) res: Response) {
    const r = await this.studies.getBySlug(slug);
    if ('movedTo' in r) {
      res.status(301).setHeader('location', `/v1/studies/${r.movedTo}`);
      return { slug: r.movedTo };
    }
    return r.study;
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodPipe(CreateStudyInput)) body: CreateStudyInput,
  ) {
    return this.studies.create(user.id, body);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(UpdateStudyInput)) body: UpdateStudyInput,
  ) {
    return this.studies.update(user.id, id, body);
  }

  @Get(':id/members')
  members(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.studies.members(user.id, id);
  }

  @HttpCode(201)
  @Post(':id/applications')
  apply(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body(new ZodPipe(ApplyInput)) body: ApplyInput,
  ) {
    return this.studies.apply(user.id, id, body);
  }
}
