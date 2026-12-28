// Маршруты загрузки записи занятия (ADR-0207) для общего загрузчика (video-upload/,
// ADR-0165): старт называет занятие, `complete` сам ставит запись в него и отдаёт
// занятие целиком — отдельного шага «добавить запись» нет. Части идут прежним
// `PUT /lesson-videos/:id/parts/:n`. Порядок шагов, повтор и отмена — в загрузчике;
// здесь «куда и с каким телом» и две оговорки: название и ссылка, которые учитель
// поменял во время загрузки, и выкат, на котором старый сервер ещё не знает адреса.
import type { LessonDto, VideoUploadDto } from '@xuanxue/shared';
import { apiRoute } from '../api/apiRoute';
import { ApiError } from '../api/http';
import type { VideoUploadTransport } from '../video-upload/videoUploadTypes';
import type { RecordingFields } from './recordingFormInput';

export const START_FAILED_MESSAGE = 'Не получилось начать загрузку. Попробуйте ещё раз.';
const NOT_FOUND_STATUS = 404;
// Старый экземпляр на выкате отвечает на новый адрес стандартным «Cannot POST …» (или
// страницей прокси без конверта). Это не «занятие не найдено»: говорим «попробуйте ещё
// раз», и тот же файл стартует, когда выкат закончится.
const MISSING_ROUTE = /^Cannot (GET|POST|PUT|DELETE) /;

function isMissingRoute(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    err.status === NOT_FOUND_STATUS &&
    (err.code === 'unknown' || MISSING_ROUTE.test(err.message))
  );
}

const sameFields = (a: RecordingFields, b: RecordingFields) =>
  a.title === b.title && a.url === b.url && a.holdPost === b.holdPost;

interface TransportEvents {
  /** Сервер назвал id загрузки. */
  onStarted?: (videoId: string) => void;
  /** `complete` отказал «ссылка занята» (409): повтор тот же отказ даст, файл встанет сам. */
  onLinkTaken?: () => void;
}

const CONFLICT_STATUS = 409;

/** `readFields` читает поля формы в момент вызова: учитель мог их поменять уже после старта. */
export function lessonVideoTransport(
  lessonId: string,
  readFields: () => RecordingFields,
  { onStarted, onLinkTaken }: TransportEvents = {},
): VideoUploadTransport<LessonDto> {
  // Что и с какими полями сервер принял при последнем успешном старте. Поля запоминаются
  // только после ответа: упавший повторный старт не должен выглядеть отправленным.
  let identity: { sizeBytes: number; fingerprint: string } | null = null;
  let sentFields: RecordingFields | null = null;

  const start: VideoUploadTransport<LessonDto>['start'] = async (input, request) => {
    const fields = readFields();
    identity = { sizeBytes: input.sizeBytes, fingerprint: input.fingerprint };
    let session: VideoUploadDto;
    try {
      session = await apiRoute('POST /recording-uploads', {
        body: { lessonId, ...input, ...fields },
        ...request,
      });
    } catch (err) {
      throw isMissingRoute(err)
        ? new ApiError(START_FAILED_MESSAGE, NOT_FOUND_STATUS, 'not_found')
        : err;
    }
    sentFields = fields;
    onStarted?.(session.id);
    return session;
  };

  return {
    start,
    uploadPart: (uploadId, partNumber, body, request) =>
      apiRoute('PUT /lesson-videos/:id/parts/:n', {
        params: { id: uploadId, n: String(partNumber) },
        body,
        ...request,
      }),
    complete: async (uploadId, input, request) => {
      // Сервер берёт название и ссылку из последнего старта той же загрузки: если поля
      // поменяли, повторный старт (он докачка, байты не идут) сообщает новые.
      if (identity && sentFields && !sameFields(sentFields, readFields())) {
        await start(identity, request);
      }
      try {
        return await apiRoute('POST /recording-uploads/:videoId/complete', {
          params: { videoId: uploadId },
          body: input,
          ...request,
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === CONFLICT_STATUS) onLinkTaken?.();
        throw err;
      }
    },
  };
}
