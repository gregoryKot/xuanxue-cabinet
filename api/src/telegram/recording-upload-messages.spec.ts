import {
  lessonCabinetLink,
  recordingStalledMessage,
  recordingUploadedMessage,
} from './recording-upload-messages';

const LABEL = 'Тайцзи, вт 19:00';
const LINK = 'https://xuanxue.su/planning/abc';

describe('recordingUploadedMessage', () => {
  it('занятие началось — ученики уже видят запись', () => {
    expect(recordingUploadedMessage(LABEL, false)).toBe(
      'Запись «Тайцзи, вт 19:00» загружена. Ученики уже видят её в «Записях занятий».',
    );
  });

  it('занятие впереди — увидят, когда оно начнётся', () => {
    expect(recordingUploadedMessage(LABEL, true)).toBe(
      'Запись «Тайцзи, вт 19:00» загружена. Ученики увидят её в «Записях занятий», когда занятие начнётся.',
    );
  });
});

describe('recordingStalledMessage', () => {
  it('говорит процент, что делать, и даёт ссылку на занятие', () => {
    expect(recordingStalledMessage(LABEL, 62, LINK)).toBe(
      'Загрузка записи «Тайцзи, вт 19:00» остановилась на 62 %. ' +
        'Откройте занятие и выберите тот же файл — продолжим с этого места.\n\n' +
        `Открыть занятие: ${LINK}`,
    );
  });

  it('без адреса кабинета — без строки про ссылку, не «undefined»', () => {
    const text = recordingStalledMessage(LABEL, 0, undefined);

    expect(text).toBe(
      'Загрузка записи «Тайцзи, вт 19:00» остановилась на 0 %. ' +
        'Откройте занятие и выберите тот же файл — продолжим с этого места.',
    );
  });
});

describe('lessonCabinetLink', () => {
  it('собирает адрес редактора занятия', () => {
    expect(lessonCabinetLink('https://xuanxue.su', 'abc')).toBe(LINK);
  });

  it('нет PUBLIC_URL — нет ссылки', () => {
    expect(lessonCabinetLink(undefined, 'abc')).toBeUndefined();
  });
});
