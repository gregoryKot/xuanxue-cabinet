import { describe, expect, it } from 'vitest';
import type { BannerVideoUpload } from './videoUploadBannerSource';
import { describeUploadBanner } from './uploadBannerText';
import { IDLE_VIDEO_UPLOAD_STATE, type VideoUploadState } from './videoUploadState';

function item(
  key: string,
  state: Partial<VideoUploadState>,
  extra: Partial<BannerVideoUpload> = {},
): BannerVideoUpload {
  return {
    key,
    label: 'Тайцзи, вт 19:00',
    returnTo: `/planning/${key}`,
    isResultWaiting: false,
    state: {
      ...IDLE_VIDEO_UPLOAD_STATE,
      phase: 'uploading',
      totalBytes: 1000,
      confirmedBytes: 400,
      inFlightBytes: 20,
      ...state,
    },
    ...extra,
  };
}

const text = (view: ReturnType<typeof describeUploadBanner>) =>
  `${view?.lead}${view?.label ?? ''}${view?.tail}`;

describe('describeUploadBanner', () => {
  it('нет загрузок — плашки нет', () => {
    expect(describeUploadBanner([], '/schedule')).toBeNull();
  });

  it('идёт: подпись занятия и тот же процент, что на экране занятия', () => {
    const view = describeUploadBanner([item('l1', { peakPercent: 30 })], '/schedule');

    expect(text(view)).toBe('Запись «Тайцзи, вт 19:00» загружается — **42 %**');
    expect(view).toMatchObject({
      label: 'Тайцзи, вт 19:00',
      percent: 42,
      to: '/planning/l1',
      valueText: 'Запись «Тайцзи, вт 19:00» загружается — 42 %',
      announcement: 'Загружено 25 %',
      resumeKeys: [],
      openLabel: null,
    });
  });

  it('четверть пройдена — скринридеру объявляется ровно она', () => {
    const view = describeUploadBanner([item('l1', { peakPercent: 51 })], '/schedule');

    expect(view?.announcement).toBe('Загружено 50 %');
  });

  it('пауза: «продолжим сами» и кнопка возобновления нужной загрузки', () => {
    const view = describeUploadBanner([item('l1', { phase: 'waiting' })], '/schedule');

    expect(text(view)).toBe('Связь пропала — продолжим сами, как только она вернётся');
    expect(view).toMatchObject({
      resumeKeys: ['l1'],
      resumeLabel: 'Продолжить сейчас',
      announcement: 'Связь пропала, загрузка продолжится сама',
    });
  });

  it('сбой: процент принятых байт и ссылка на занятие', () => {
    const view = describeUploadBanner(
      [item('l1', { phase: 'failed', confirmedBytes: 620 })],
      '/schedule',
    );

    expect(text(view)).toBe('Загрузка записи остановилась на **62 %**');
    expect(view).toMatchObject({
      openLabel: 'Открыть занятие',
      resumeKeys: [],
      dismissKey: 'l1',
      dismissLabel: 'Убрать',
      announcement: 'Загрузка записи остановилась',
    });
  });

  it('готово, итог ждёт экран занятия', () => {
    const view = describeUploadBanner(
      [item('l1', { phase: 'done', confirmedBytes: 1000 }, { isResultWaiting: true })],
      '/schedule',
    );

    expect(text(view)).toBe('Запись загружена — осталось **добавить её в занятие**');
    expect(view).toMatchObject({
      percent: 100,
      openLabel: 'Открыть занятие',
      announcement: 'Запись загружена',
    });
  });

  it('на странице этой загрузки плашки нет', () => {
    expect(describeUploadBanner([item('l1', {})], '/planning/l1')).toBeNull();
  });

  it('две идущие: одна строка со склонением и средним процентом по байтам', () => {
    const view = describeUploadBanner(
      [
        item('l1', {
          totalBytes: 1000,
          confirmedBytes: 500,
          inFlightBytes: 0,
          peakPercent: 30,
        }),
        item('l2', {
          totalBytes: 3000,
          confirmedBytes: 0,
          inFlightBytes: 0,
          peakPercent: 5,
        }),
      ],
      '/schedule',
    );

    expect(text(view)).toBe('Загружаются **2 записи** — **12 %**');
    expect(view).toMatchObject({
      percent: 12,
      to: '/planning/l1',
      announcement: 'Загружено 25 %',
    });
  });

  it('пять идущих — «записей»; страница одной из них не считается', () => {
    const five = ['a', 'b', 'c', 'd', 'e'].map((key) => item(key, {}));

    expect(text(describeUploadBanner(five, '/schedule'))).toContain('**5 записей**');
    expect(text(describeUploadBanner(five, '/planning/a'))).toContain('**4 записи**');
  });

  it('сбой важнее идущей; затем «добавьте в занятие»', () => {
    const running = item('r', {});
    const failed = item('f', { phase: 'failed', confirmedBytes: 100 });
    const ready = item('w', { phase: 'done' }, { isResultWaiting: true });

    expect(describeUploadBanner([running, ready, failed], '/x')?.to).toBe('/planning/f');
    expect(describeUploadBanner([running, ready], '/x')?.to).toBe('/planning/w');
  });

  it('все идущие стоят без связи — пауза и кнопка на все; одна идёт — общий текст', () => {
    const a = item('a', { phase: 'waiting' });
    const b = item('b', { phase: 'waiting' });

    const paused = describeUploadBanner([a, b], '/schedule');
    expect(text(paused)).toBe('Связь пропала — продолжим сами, как только она вернётся');
    expect(paused?.resumeKeys).toEqual(['a', 'b']);

    const mixed = describeUploadBanner([a, item('c', {})], '/schedule');
    expect(text(mixed)).toContain('**2 записи**');
    expect(mixed?.resumeKeys).toEqual([]);
  });

  it('у «готово» есть «Убрать» для своей записи', () => {
    const ready = item('w', { phase: 'done' }, { isResultWaiting: true });

    expect(describeUploadBanner([ready], '/x')).toMatchObject({ dismissKey: 'w' });
  });
});
