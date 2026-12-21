import { describe, expect, it } from 'vitest';
import { matchRoute } from './routeMatch';
import { ROUTE_MODULES } from './routeModules';

const routes = Object.values(ROUTE_MODULES);

/** Загрузчик чанка для этого адреса — `null`, если адрес не наш. */
function loaderAt(pathname: string) {
  return matchRoute(pathname)?.load ?? null;
}

describe('matchRoute', () => {
  it('простой адрес раздела — загрузчик его экрана', () => {
    expect(loaderAt('/exams')).toBe(ROUTE_MODULES.exams.load);
    expect(loaderAt('/exams/new')).toBe(ROUTE_MODULES.examNew.load);
    expect(loaderAt('/exams/652f00000000000000000001')).toBe(
      ROUTE_MODULES.examEditor.load,
    );
    expect(loaderAt('/exams/652f00000000000000000001/preview')).toBe(
      ROUTE_MODULES.examPreview.load,
    );
    expect(loaderAt('/exam-items')).toBe(ROUTE_MODULES.examItems.load);
    expect(loaderAt('/exam-items/new')).toBe(ROUTE_MODULES.examItemNew.load);
    expect(loaderAt('/exam-items/652f00000000000000000002')).toBe(
      ROUTE_MODULES.examItemEditor.load,
    );
    expect(loaderAt('/people')).toBe(ROUTE_MODULES.people.load);
    expect(loaderAt('/payments')).toBe(ROUTE_MODULES.payments.load);
    expect(loaderAt('/welcome')).toBe(ROUTE_MODULES.welcome.load);
    expect(loaderAt('/notifications')).toBe(ROUTE_MODULES.notifications.load);
    expect(loaderAt('/notifications/settings')).toBe(
      ROUTE_MODULES.notificationSettings.load,
    );
    expect(loaderAt('/install')).toBe(ROUTE_MODULES.install.load);
    expect(loaderAt('/board')).toBe(ROUTE_MODULES.board.load);
    expect(loaderAt('/tasks')).toBe(ROUTE_MODULES.tasks.load);
    expect(loaderAt('/lessons')).toBe(ROUTE_MODULES.studentLessons.load);
    expect(loaderAt('/archive')).toBe(ROUTE_MODULES.archive.load);
    expect(loaderAt('/library')).toBe(ROUTE_MODULES.library.load);
    expect(loaderAt('/email/confirm')).toBe(ROUTE_MODULES.emailConfirm.load);
    // Старый адрес — редирект в cabinetRoutes, своего экрана нет (ADR-0198).
    expect(loaderAt('/planning')).toBeNull();
    expect(loaderAt('/planning/new')).toBe(ROUTE_MODULES.lessonNew.load);
    expect(loaderAt('/planning/week-topic/2026-11-08')).toBe(
      ROUTE_MODULES.weekTopic.load,
    );
    expect(loaderAt('/planning/652f00000000000000000003')).toBe(
      ROUTE_MODULES.lessonEditor.load,
    );
    expect(loaderAt('/schedule')).toBe(ROUTE_MODULES.schedule.load);
    expect(loaderAt('/schedule/rules')).toBe(ROUTE_MODULES.weekRules.load);
    expect(loaderAt('/schedule/new')).toBe(ROUTE_MODULES.classNew.load);
    expect(loaderAt('/schedule/652f00000000000000000004')).toBe(
      ROUTE_MODULES.classEditor.load,
    );
    expect(loaderAt('/materials')).toBe(ROUTE_MODULES.materials.load);
    expect(loaderAt('/materials/new')).toBe(ROUTE_MODULES.materialNew.load);
    expect(loaderAt('/materials/tags')).toBe(ROUTE_MODULES.materialsTags.load);
    expect(loaderAt('/materials/652f00000000000000000008')).toBe(
      ROUTE_MODULES.materialEditor.load,
    );
    expect(loaderAt('/events/new')).toBe(ROUTE_MODULES.eventNew.load);
    expect(loaderAt('/events/652f00000000000000000009')).toBe(
      ROUTE_MODULES.eventEditor.load,
    );
  });

  // Публичный маршрут подтверждения почты (ADR-0059) — вошедшему он не нужен,
  // поэтому `warm: false`. Проверяем и сам загрузчик: опечатка в пути модуля
  // иначе всплыла бы только в браузере, пустым экраном под Suspense (тот же
  // довод, что у канала ниже).
  it('подтверждение почты — свой чанк, в фоне не греется (ADR-0059)', async () => {
    expect(ROUTE_MODULES.emailConfirm.warm).toBe(false);
    await expect(ROUTE_MODULES.emailConfirm.load()).resolves.toHaveProperty('default');
  });

  // Вход для Daychi (ADR-0181) — свой чанк, не экран входа кабинета: адрес
  // `/login/native` не должен провалиться в `/login`.
  it('вход для Daychi — свой чанк, в фоне не греется (ADR-0181)', async () => {
    expect(loaderAt('/login/native')).toBe(ROUTE_MODULES.nativeLogin.load);
    expect(ROUTE_MODULES.nativeLogin.warm).toBe(false);
    await expect(ROUTE_MODULES.nativeLogin.load()).resolves.toHaveProperty('default');
  });

  // Центр уведомлений (ADR-0063) — свой чанк, греется в фоне, как «Профиль».
  // Загрузчик зовём по-настоящему: опечатка в пути модуля иначе всплыла бы
  // только в браузере, пустым экраном под Suspense.
  it('экран «Уведомления» — свой чанк, греется в фоне (ADR-0063)', async () => {
    expect(ROUTE_MODULES.notifications.warm).toBe(true);
    await expect(ROUTE_MODULES.notifications.load()).resolves.toHaveProperty('default');
  });

  // «Настройки уведомлений» (ADR-0162) — свой чанк, греется в фоне, как лента,
  // из которой на него ведут. Загрузчик зовём по-настоящему: опечатка в пути
  // модуля иначе всплыла бы только в браузере.
  it('экран «Настройки уведомлений» — свой чанк, греется в фоне (ADR-0162)', async () => {
    expect(ROUTE_MODULES.notificationSettings.warm).toBe(true);
    await expect(ROUTE_MODULES.notificationSettings.load()).resolves.toHaveProperty(
      'default',
    );
  });

  // Инструкция установки (docs/PWA.md) — свой чанк, греется в фоне, как
  // «Профиль»/«Уведомления» выше.
  it('экран «Приложение на телефоне» — свой чанк, греется в фоне', async () => {
    expect(ROUTE_MODULES.install.warm).toBe(true);
    await expect(ROUTE_MODULES.install.load()).resolves.toHaveProperty('default');
  });

  it('страница материала — один чанк на «новый» и на правку (ADR-0033)', async () => {
    expect(ROUTE_MODULES.materialNew.load).toBe(ROUTE_MODULES.materialEditor.load);
    await expect(ROUTE_MODULES.materialNew.load()).resolves.toHaveProperty('default');
    await expect(ROUTE_MODULES.materials.load()).resolves.toHaveProperty('default');
  });

  // Экран тега (ADR-0075) — свой чанк, отдельный от редактора материала:
  // «/materials/tags» не должен провалиться в materialEditor (:materialId
  // совпал бы со строкой «tags»), если бы запись стояла после него.
  it('«/materials/tags» — свой чанк, не редактор материала', async () => {
    expect(ROUTE_MODULES.materialsTags.load).not.toBe(ROUTE_MODULES.materialEditor.load);
    await expect(ROUTE_MODULES.materialsTags.load()).resolves.toHaveProperty('default');
  });

  // ADR-0177: «/events/new» объявлен раньше «/events/:eventId» — иначе :eventId
  // совпал бы со строкой «new»; чанк один на создание и правку.
  it('страница события — один чанк на «новое» и на правку (ADR-0177)', async () => {
    expect(ROUTE_MODULES.eventNew.load).toBe(ROUTE_MODULES.eventEditor.load);
    await expect(ROUTE_MODULES.eventNew.load()).resolves.toHaveProperty('default');
  });

  // ADR-0197: страница темы недели стоит раньше «/planning/:lessonId»
  // (weekTopicRouteModules.ts) и греет тот же список, что экран «Расписание».
  it('страница темы недели — свой чанк, prefetch списка занятий и классов', async () => {
    await expect(ROUTE_MODULES.weekTopic.load()).resolves.toHaveProperty('default');
    expect(ROUTE_MODULES.weekTopic.prefetch()).toEqual(
      ROUTE_MODULES.schedule.prefetch().slice(0, 2),
    );
  });

  it('страница канала — один чанк на «новый» и на правку (ADR-0033)', async () => {
    expect(loaderAt('/channels')).toBe(ROUTE_MODULES.channels.load);
    expect(loaderAt('/channels/new')).toBe(ROUTE_MODULES.channelNew.load);
    expect(loaderAt('/channels/652f00000000000000000003')).toBe(
      ROUTE_MODULES.channelEditor.load,
    );
    expect(ROUTE_MODULES.channelNew.load).toBe(ROUTE_MODULES.channelEditor.load);
    // Загрузчик и правда приводит экран: опечатка в пути модуля иначе всплыла
    // бы только в браузере, пустым экраном под Suspense.
    await expect(ROUTE_MODULES.channelNew.load()).resolves.toHaveProperty('default');
  });

  it('предпросмотр экзамена — свой чанк, редактор и предпросмотр не путаются', async () => {
    expect(loaderAt('/exams/652f00000000000000000001')).toBe(
      ROUTE_MODULES.examEditor.load,
    );
    expect(loaderAt('/exams/652f00000000000000000001/preview')).toBe(
      ROUTE_MODULES.examPreview.load,
    );
    await expect(ROUTE_MODULES.examPreview.load()).resolves.toHaveProperty('default');
  });

  // «Школа» (ADR-0176) — свой чанк, а не часть «Шаблонов»: с «Шаблонов»
  // настройки школы переехали, и /school не должен проваливаться в соседний экран.
  it('«/school» — свой чанк, греется в фоне, не «Шаблоны» (ADR-0176)', async () => {
    expect(loaderAt('/school')).toBe(ROUTE_MODULES.school.load);
    expect(ROUTE_MODULES.school.load).not.toBe(ROUTE_MODULES.templates.load);
    expect(ROUTE_MODULES.school.warm).toBe(true);
    await expect(ROUTE_MODULES.school.load()).resolves.toHaveProperty('default');
  });

  it('«/archive» — свой чанк, загрузчик и правда приводит экран', async () => {
    expect(loaderAt('/archive')).toBe(ROUTE_MODULES.archive.load);
    await expect(ROUTE_MODULES.archive.load()).resolves.toHaveProperty('default');
  });

  it('«/library» — свой чанк, загрузчик и правда приводит экран', async () => {
    expect(loaderAt('/library')).toBe(ROUTE_MODULES.library.load);
    await expect(ROUTE_MODULES.library.load()).resolves.toHaveProperty('default');
  });

  it('новая рассылка — свой адрес, у журнала свой (ADR-0033)', async () => {
    expect(loaderAt('/broadcasts')).toBe(ROUTE_MODULES.broadcasts.load);
    expect(loaderAt('/broadcasts/new')).toBe(ROUTE_MODULES.broadcastNew.load);
    await expect(ROUTE_MODULES.broadcastNew.load()).resolves.toHaveProperty('default');
  });

  it('адрес с параметром — экран, у которого маршрут с :параметром', () => {
    expect(loaderAt('/grading/abc')).toBe(ROUTE_MODULES.attemptReview.load);
    expect(loaderAt('/attempts/652f00000000000000000001')).toBe(
      ROUTE_MODULES.attempt.load,
    );
    expect(loaderAt('/join/ABC123')).toBe(ROUTE_MODULES.join.load);
  });

  it('раздел и его подэкран не путаются: /grading — очередь, /grading/:id — разбор', () => {
    expect(loaderAt('/grading')).toBe(ROUTE_MODULES.grading.load);
    expect(loaderAt('/grading/abc/extra')).toBeNull();
  });

  // Роль ушла в rootPathFor (screenAccess.ts, screenAccess.test.ts) — этот
  // резолвер по-прежнему без роли, «/» (сегментов нет) сопоставляется с
  // BOARD_PATH как единственным опорным путём для чанка/prefetch — с
  // 2026-10-06 это «Главная», не «Экзамены» (ADR-0174, заменяет ADR-0138). Гейт
  // от повторного расхождения EMPTY_PATH_FALLBACK (routeMatch.ts) и
  // rootPathFor (screenAccess.ts).
  it('корень (сегментов нет) — чанк «Главной»', () => {
    expect(loaderAt('/')).toBe(ROUTE_MODULES.board.load);
  });

  it('хвостовой слеш не мешает', () => {
    expect(loaderAt('/exams/')).toBe(ROUTE_MODULES.exams.load);
  });

  it('неизвестный адрес — null, грузить заранее нечего', () => {
    expect(loaderAt('/nonexistent')).toBeNull();
    expect(loaderAt('/exams/extra/deep')).toBeNull();
  });
});

describe('ROUTE_MODULES', () => {
  it('экраны входа не греются в фоне — вошедшему они не нужны', () => {
    const notWarmed = routes.filter((route) => !route.warm).map((route) => route.path);
    // «/dev/errors» не греется по другой причине (routeModules.ts): чужая роль там не бывает.
    expect(notWarmed.sort()).toEqual([
      '/accessibility',
      '/dev/errors',
      '/email/confirm',
      '/join/:code',
      '/login',
      '/login/email',
      '/login/google',
      '/login/native',
      '/login/telegram',
      '/logout',
      '/privacy',
      '/r/:token',
      '/welcome',
      '/wiki',
    ]);
  });

  it('у каждого экрана свой путь — иначе первый перекрывает второй', () => {
    const paths = routes.map((route) => route.path);
    expect(new Set(paths).size).toBe(paths.length);
  });
});
