// Подпись и адрес занятия для плашки загрузки записи (video-upload/UploadBanner.tsx):
// название — как в «Планировании» (classDisplayName) и как в заголовке страницы
// занятия (formatDateTime), своего форматтера нет.
import { classDisplayName, type ClassDto, type LessonDto } from '@xuanxue/shared';
import { formatDateTime } from '../lib/formatDate';

export function lessonUploadLabel(
  lesson: Pick<LessonDto, 'classId' | 'startsAt'>,
  classes: Pick<ClassDto, 'id' | 'title' | 'groupLabel'>[],
): string {
  const when = formatDateTime(lesson.startsAt);
  const cls = classes.find((item) => item.id === lesson.classId);
  return cls ? `${classDisplayName(cls)}, ${when}` : when;
}

/** Страница занятия: маршрут `/planning/:lessonId` (app/routeModules.ts). */
export function lessonPagePath(lessonId: string): string {
  return `/planning/${lessonId}`;
}
