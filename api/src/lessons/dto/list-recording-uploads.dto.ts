// Query GET /recording-uploads (ADR-0209): фильтр по занятию и лимит списка.
import { IsMongoId, IsOptional } from 'class-validator';
import type { ApiRouteQuery } from '@xuanxue/shared';
import { ListLimit } from '../../common/validation';

export class ListRecordingUploadsDto implements ApiRouteQuery<'GET /recording-uploads'> {
  @IsOptional()
  @IsMongoId()
  lessonId?: string;

  @ListLimit()
  limit?: number;
}
