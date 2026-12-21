// Один шаг тика «видео-сироты» на все виды видео (ADR-0180): сумма убранного,
// и сбой одного вида не оставляет другой необслуженным. Сами уборщики проверены
// своими спеками против Mongo — здесь только склейка, на фейках.
import { DateTime } from 'luxon';
import type { ExamVideoSweepService } from '../exam-videos/exam-video-sweep.service';
import type { LessonVideoSweepService } from '../lesson-videos/lesson-video-sweep.service';
import type { RecordingBindSweepService } from '../lessons/recording-bind-sweep.service';
import { VideoOrphansSweepService } from './video-orphans-sweep.service';

const NOW = DateTime.utc(2026, 10, 10, 12, 0, 0);

function build(
  exam: jest.Mock,
  lesson: jest.Mock,
  bind: jest.Mock = jest.fn().mockResolvedValue({ bound: 0, detached: 0 }),
): VideoOrphansSweepService {
  return new VideoOrphansSweepService(
    { removeOrphans: exam } as unknown as ExamVideoSweepService,
    { removeOrphans: lesson } as unknown as LessonVideoSweepService,
    { bindReady: bind } as unknown as RecordingBindSweepService,
  );
}

describe('VideoOrphansSweepService', () => {
  it('складывает убранное по видео вопросов и по записям занятий', async () => {
    const exam = jest.fn().mockResolvedValue({ removed: 2 });
    const lesson = jest.fn().mockResolvedValue({ removed: 3 });

    await expect(build(exam, lesson).removeOrphans(NOW)).resolves.toEqual({ removed: 5 });
    expect(exam).toHaveBeenCalledWith(NOW);
    expect(lesson).toHaveBeenCalledWith(NOW);
  });

  it('упал вид вопросов — записи занятий всё равно убраны, ошибка поднимается наверх', async () => {
    const exam = jest.fn().mockRejectedValue(new Error('mongo упал'));
    const lesson = jest.fn().mockResolvedValue({ removed: 1 });

    await expect(build(exam, lesson).removeOrphans(NOW)).rejects.toThrow('mongo упал');
    expect(lesson).toHaveBeenCalledTimes(1);
  });

  it('упал вид записей занятий — вопросы всё равно убраны', async () => {
    const exam = jest.fn().mockResolvedValue({ removed: 4 });
    const lesson = jest.fn().mockRejectedValue(new Error('r2 упал'));

    await expect(build(exam, lesson).removeOrphans(NOW)).rejects.toThrow('r2 упал');
    expect(exam).toHaveBeenCalledTimes(1);
  });

  it('привязка идёт раньше уборки записей занятий (ADR-0208)', async () => {
    const order: string[] = [];
    const bind = jest.fn().mockImplementation(() => {
      order.push('bind');
      return Promise.resolve({ bound: 1, detached: 0 });
    });
    const lesson = jest.fn().mockImplementation(() => {
      order.push('sweep');
      return Promise.resolve({ removed: 0 });
    });

    await build(jest.fn().mockResolvedValue({ removed: 0 }), lesson, bind).removeOrphans(
      NOW,
    );

    expect(order).toEqual(['bind', 'sweep']);
    expect(bind).toHaveBeenCalledWith(NOW);
  });

  it('привязка упала — записи занятий не убираем, вопросы убраны, ошибка наверх', async () => {
    const exam = jest.fn().mockResolvedValue({ removed: 2 });
    const lesson = jest.fn().mockResolvedValue({ removed: 3 });
    const bind = jest.fn().mockRejectedValue(new Error('привязка упала'));

    await expect(build(exam, lesson, bind).removeOrphans(NOW)).rejects.toThrow(
      'привязка упала',
    );
    expect(lesson).not.toHaveBeenCalled();
    expect(exam).toHaveBeenCalledTimes(1);
  });
});
