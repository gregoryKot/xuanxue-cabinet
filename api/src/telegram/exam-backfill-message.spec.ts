// Чистая логика, без Mongo и DI (CLAUDE.md «Тесты»).
import { examBackfillMessage } from './exam-backfill-message';

const PUBLIC_URL = 'https://xuanxue.su';

describe('examBackfillMessage', () => {
  it('одна работа — единственное число, итог и ссылка на кабинет', () => {
    const text = examBackfillMessage(
      [{ examTitle: 'Третья форма', outcome: 'passed' }],
      0,
      PUBLIC_URL,
    );

    expect(text).toBe(
      [
        'Пока бот не был подключён, учитель проверил вашу работу:',
        '«Третья форма» — Экзамен сдан.',
        '',
        `Кабинет: ${PUBLIC_URL}`,
      ].join('\n'),
    );
  });

  it('несколько работ — одно сообщение, по строке на работу', () => {
    const text = examBackfillMessage(
      [
        { examTitle: 'Первая форма', outcome: 'failed' },
        { examTitle: 'Вторая форма', outcome: 'needs_work' },
      ],
      0,
      undefined,
    );

    expect(text).toBe(
      [
        'Пока бот не был подключён, учитель проверил ваши работы:',
        '«Первая форма» — Экзамен не сдан.',
        '«Вторая форма» — Нужно доработать.',
      ].join('\n'),
    );
  });

  it('не поместилось в список — «И ещё N», множественное число даже при одной в списке', () => {
    const text = examBackfillMessage(
      [{ examTitle: 'Первая форма', outcome: 'passed' }],
      5,
      PUBLIC_URL,
    );

    expect(text).toContain('учитель проверил ваши работы:');
    expect(text).toContain('И ещё 5.');
    expect(text.endsWith(`Кабинет: ${PUBLIC_URL}`)).toBe(true);
  });

  it('без PUBLIC_URL ссылки нет, без названия — только итог', () => {
    const text = examBackfillMessage(
      [{ examTitle: undefined, outcome: 'passed' }],
      0,
      undefined,
    );

    expect(text).toBe(
      'Пока бот не был подключён, учитель проверил вашу работу:\nЭкзамен сдан.',
    );
  });
});
