// Тело POST /lesson-videos/:id/share-link (ADR-0204): занятие, со страницы которого
// открывают ссылку. Рантайм-проверка id — декоратор, не тип.
import { IsMongoId } from 'class-validator';
import type { ApiRouteBody } from '@xuanxue/shared';

export class OpenShareLinkDto implements ApiRouteBody<'POST /lesson-videos/:id/share-link'> {
  @IsMongoId()
  lessonId!: string;
}
