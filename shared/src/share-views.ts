// Сколько раз по ссылке запускали просмотр записи (ADR-0204) — число для
// учителя на странице занятия. Считается первый запуск воспроизведения, а не
// открытие страницы: открыть ссылку и не нажать «играть» просмотром не
// называется. Пустая база — честное «пока не смотрели», не «0 раз».
import { pluralRu, type PluralForms } from './plural-ru';

const TIMES_FORMS: PluralForms = { one: 'раз', few: 'раза', many: 'раз', other: 'раза' };

export function formatShareViews(views: number | undefined): string {
  if (views === undefined || !Number.isInteger(views) || views <= 0) {
    return 'По ссылке пока не смотрели';
  }
  return `По ссылке смотрели ${views} ${pluralRu(views, TIMES_FORMS)}`;
}
