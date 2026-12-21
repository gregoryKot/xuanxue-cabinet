// Контроллер только прокидывает человека из сессии и параметры в сервисы: владение и
// роли проверяет e2e (recording-uploads-pending.e2e-spec.ts) на настоящем гварде.
import { Test } from '@nestjs/testing';
import { LessonVideoPendingService } from '../lesson-videos/lesson-video-pending.service';
import type { UserLean } from '../users/users.service';
import { LessonRecordingUploadsController } from './lesson-recording-uploads.controller';
import { LessonRecordingUploadsService } from './lesson-recording-uploads.service';

const USER = { id: 'u1' } as UserLean;

describe('LessonRecordingUploadsController', () => {
  async function build(pending: Partial<LessonVideoPendingService>) {
    const module = await Test.createTestingModule({
      controllers: [LessonRecordingUploadsController],
      providers: [
        { provide: LessonRecordingUploadsService, useValue: {} },
        { provide: LessonVideoPendingService, useValue: pending },
      ],
    }).compile();
    return module.get(LessonRecordingUploadsController);
  }

  it('listPending отдаёт запрос сервису от имени человека из сессии', async () => {
    const list = jest.fn().mockResolvedValue([]);
    const controller = await build({ list });
    const query = { lessonId: 'l1', limit: 5 };

    await expect(controller.listPending(query, USER)).resolves.toEqual([]);

    expect(list).toHaveBeenCalledWith('u1', query);
  });

  it('cancel отменяет загрузку по id от имени человека из сессии', async () => {
    const cancel = jest.fn().mockResolvedValue(undefined);
    const controller = await build({ cancel });

    await controller.cancel('v1', USER);

    expect(cancel).toHaveBeenCalledWith('v1', 'u1', expect.anything());
  });
});
