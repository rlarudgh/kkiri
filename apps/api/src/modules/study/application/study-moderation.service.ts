import { Inject, Injectable } from '@nestjs/common';
import type { StudyStatus } from '@kkiri/schema';
import { UnitOfWork } from '../../../shared/application/unit-of-work';
import { CLOCK, type Clock } from '../../../shared/domain/clock';
import { notFound } from '../../../shared/domain/domain-error';
import { StudyRepository } from '../domain/study.repository';
import { StudyCache } from './ports/study-cache';

/**
 * Admin actions on studies. The caller (the admin context) has already authorized the admin;
 * no study membership is involved. Archiving hides the study from every public page and
 * holds it there: the owner cannot change the status back until an admin does.
 */
@Injectable()
export class StudyModeration {
  constructor(
    private readonly studies: StudyRepository,
    private readonly cache: StudyCache,
    private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async setStatus(studyId: string, status: StudyStatus): Promise<void> {
    const study = await this.studies.findById(studyId);
    if (!study) throw notFound('Study');
    study.moderate(status, this.clock.now());
    const saved = await this.uow.run(() => this.studies.save(study));
    await this.cache.invalidate(saved.slug);
  }
}
