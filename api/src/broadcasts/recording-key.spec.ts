// Чистая логика, без Mongo и DI (CLAUDE.md «Тесты»): ключ рассылки записи и
// признак «только файл в кабинете» (ADR-0180, ADR-0212).
import { cabinetFileOnlyId, recordingKeyOf } from './recording-key';

const VIDEO_ID = '507f1f77bcf86cd799439011';

describe('recordingKeyOf', () => {
  it('файл в кабинете главнее ссылки и file_id: одна запись — один пост', () => {
    expect(
      recordingKeyOf({
        title: 'Запись',
        url: 'https://youtu.be/abc',
        telegramFileId: 'file-1',
        videoId: VIDEO_ID,
      }),
    ).toBe(VIDEO_ID);
  });

  it('запись без videoId (все записи до ADR-0180) — ключ прежний: url, затем file_id', () => {
    expect(recordingKeyOf({ title: 'a', url: 'https://youtu.be/abc' })).toBe(
      'https://youtu.be/abc',
    );
    expect(recordingKeyOf({ title: 'a', telegramFileId: 'file-1' })).toBe('file-1');
  });
});

describe('cabinetFileOnlyId', () => {
  it('только файл в кабинете — его id: в пост пойдёт наша ссылка (ADR-0212)', () => {
    expect(cabinetFileOnlyId({ title: 'Запись', videoId: VIDEO_ID })).toBe(VIDEO_ID);
  });

  it('есть внешняя ссылка или file_id — свой источник, наша ссылка не нужна', () => {
    expect(
      cabinetFileOnlyId({ title: 'a', videoId: VIDEO_ID, url: 'https://youtu.be/a' }),
    ).toBeUndefined();
    expect(
      cabinetFileOnlyId({ title: 'a', videoId: VIDEO_ID, telegramFileId: 'f' }),
    ).toBeUndefined();
  });

  it('запись без файла в кабинете — тоже не наш случай', () => {
    expect(cabinetFileOnlyId({ title: 'a', url: 'https://youtu.be/a' })).toBeUndefined();
  });
});
