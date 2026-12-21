// Сколько раз открыли ссылку на запись (ADR-0204) — число для учителя на
// странице занятия. Пустая база — честное «пока не открывали», не «0 раз».
import { pluralRu, type PluralForms } from './plural-ru';

const TIMES_FORMS: PluralForms = { one: 'раз', few: 'раза', many: 'раз', other: 'раза' };

export function formatShareViews(views: number | undefined): string {
  if (views === undefined || !Number.isInteger(views) || views <= 0) {
    return 'По ссылке пока не открывали';
  }
  return `По ссылке открыли ${views} ${pluralRu(views, TIMES_FORMS)}`;
}
