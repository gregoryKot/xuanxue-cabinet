// Резолвер маршрута по адресу — вынесен из routeModules.ts (файл-храповик:
// после таблицы `prefetch` строк стало больше, чем «весит» само сопоставление
// пути с записью таблицы, CLAUDE.md «Храповики»). Импорт только в одну
// сторону: этот файл читает таблицу из routeModules.ts, а не наоборот
// (import-x/no-cycle) — саму таблицу должно быть можно прочитать, не завозя
// резолвер.
import { ROUTE_MODULES, segmentsOf, type RouteModule } from './routeModules';
import { BOARD_PATH } from './screenAccess';

// Роль ушла из ROOT_REDIRECT_PATH в rootPathFor (screenAccess.ts) — этот
// резолвер по-прежнему без роли, ему нужен только один опорный путь для
// «/» (сегментов нет). Импорт BOARD_PATH, а не второй литерал: свой литерал
// здесь и в screenAccess.ts разъехались бы при следующей правке корня, и
// prefetchFirstScreen.ts (matchRoute('/') — canSeeRoute(штат, '/') истинна)
// грел бы данные не того экрана (ADR-0138). С ADR-0174 корень у штата и
// ученика один — «Доска».
const EMPTY_PATH_FALLBACK = BOARD_PATH;

function matchesPattern(pattern: string, pathname: string): boolean {
  const patternSegments = segmentsOf(pattern);
  const pathSegments = segmentsOf(pathname);
  if (patternSegments.length !== pathSegments.length) return false;
  // Сегмент-параметр (`:attemptId`) совпадает с любым непустым значением.
  // Статические сегменты — без учёта регистра, как у react-router: он открывает
  // `/R/<токен>`, и если бы мы его «не узнали», запись экрана на маршруте с
  // секретом в адресе осталась бы разрешённой (analyticsPrivacy.ts).
  return patternSegments.every(
    (segment, index) =>
      segment.startsWith(':') ||
      segment.toLowerCase() === pathSegments[index]?.toLowerCase(),
  );
}

/**
 * Запись таблицы для этого адреса — чанк экрана (`.load`) и что для него
 * предзагрузить (`.prefetch`). `null` — адрес не наш (App.tsx уведёт такой
 * на главную, предзагружать нечего).
 */
export function matchRoute(pathname: string): RouteModule | null {
  const target = segmentsOf(pathname).length === 0 ? EMPTY_PATH_FALLBACK : pathname;
  return (
    Object.values(ROUTE_MODULES).find((route) => matchesPattern(route.path, target)) ??
    null
  );
}
