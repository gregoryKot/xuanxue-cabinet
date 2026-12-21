// Корень дерева: вход, охрана сессии и подстановка маршрутов кабинета.
// Экраны кабинета живут своим списком (cabinetRoutes.tsx) — здесь остаются
// публичные страницы и то, что оборачивает всё остальное.
// AuthProvider — единственный источник сессии для всего дерева (ErrorBoundary
// — здесь, а не в main.tsx: main.tsx остаётся тонкой точкой входа).
import { Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AnalyticsTracker } from '../analytics/AnalyticsTracker';
import { AuthProvider } from '../auth/AuthProvider';
import { RequireAuth } from '../auth/RequireAuth';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { SkeletonLines } from '../components/Skeleton';
import { VideoUploadGuards } from '../video-upload/VideoUploadGuards';
import { AppShell } from './AppShell';
import { cabinetRoutes } from './cabinetRoutes';
import { FirstScreenPrefetch } from './FirstScreenPrefetch';
import { lazyRoute } from './lazyRoute';
import { ROUTE_MODULES } from './routeModules';

const LoginScreen = lazyRoute(ROUTE_MODULES.login.load);
const EmailLoginCallbackScreen = lazyRoute(ROUTE_MODULES.emailLogin.load);
const GoogleLoginCallbackScreen = lazyRoute(ROUTE_MODULES.googleLogin.load);
const TelegramLoginCallbackScreen = lazyRoute(ROUTE_MODULES.telegramLogin.load);
const NativeLoginScreen = lazyRoute(ROUTE_MODULES.nativeLogin.load);
const JoinScreen = lazyRoute(ROUTE_MODULES.join.load);
const PrivacyScreen = lazyRoute(ROUTE_MODULES.privacy.load);
const PublicRecordingScreen = lazyRoute(ROUTE_MODULES.publicRecording.load);
const AccessibilityScreen = lazyRoute(ROUTE_MODULES.accessibility.load);
const WelcomeScreen = lazyRoute(ROUTE_MODULES.welcome.load);
const EmailConfirmScreen = lazyRoute(ROUTE_MODULES.emailConfirm.load);
const WikiResumeScreen = lazyRoute(ROUTE_MODULES.wikiResume.load);
const LogoutScreen = lazyRoute(ROUTE_MODULES.logout.load);

const routeFallback = (
  <main style={{ padding: 24 }}>
    <SkeletonLines widths={['60%', '80%', '40%']} />
  </main>
);

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        {/* Снаружи Suspense нарочно (см. комментарий-«почему» в
            FirstScreenPrefetch.tsx): под Suspense эффекты не запускаются, пока
            чанк экрана не пришёл — то есть ровно после него, а не параллельно. */}
        <FirstScreenPrefetch />
        <AnalyticsTracker />
        <VideoUploadGuards />
        <Suspense fallback={routeFallback}>
          <Routes>
            <Route path={ROUTE_MODULES.login.path} element={<LoginScreen />} />
            {/* Ссылка из письма входа (ADR-0029) — публичный маршрут, как
                /login: страница сама решает по токену, что показать. */}
            <Route
              path={ROUTE_MODULES.emailLogin.path}
              element={<EmailLoginCallbackScreen />}
            />
            {/* Возврат из Google (ADR-0145) — как /login/email выше:
                страница сама решает по code/state/error, что показать. */}
            <Route
              path={ROUTE_MODULES.googleLogin.path}
              element={<GoogleLoginCallbackScreen />}
            />
            {/* Возврат из Telegram (ADR-0187) — там же и по той же причине. */}
            <Route
              path={ROUTE_MODULES.telegramLogin.path}
              element={<TelegramLoginCallbackScreen />}
            />
            {/* Вход для приложения Daychi (ADR-0181) — публичный маршрут:
                гость входит здесь же, вошедшего экран сам уводит в Daychi. */}
            <Route
              path={ROUTE_MODULES.nativeLogin.path}
              element={<NativeLoginScreen />}
            />
            {/* Ссылка-приглашение школы (ADR-0030) — публичный маршрут: до
                входа проверяет код сама (useJoinByInvite.ts), внутрь
                RequireAuth не идёт — гостю ещё нечего показывать из кабинета. */}
            <Route path={ROUTE_MODULES.join.path} element={<JoinScreen />} />
            {/* Политика конфиденциальности (ADR-0145) — публичный маршрут,
                вне RequireAuth: доступна и без сессии (Google её проверяет,
                ссылка внизу экрана входа), и вошедшему, без редиректа в обе
                стороны. */}
            <Route path={ROUTE_MODULES.privacy.path} element={<PrivacyScreen />} />
            {/* Заявление о доступности (ADR-0158) — там же и по той же
                причине: правила требуют держать его в заметном месте сайта
                для всех, не только для вошедших. */}
            <Route
              path={ROUTE_MODULES.accessibility.path}
              element={<AccessibilityScreen />}
            />
            {/* Запись занятия по ссылке без входа (ADR-0204) — публичный
                маршрут, вне RequireAuth и AppShell: ученик открывает ссылку
                из чата, ничего не вводя, и меню кабинета ему не нужно; вошедшему
                тот же экран, без редиректа в обе стороны. */}
            <Route
              path={ROUTE_MODULES.publicRecording.path}
              element={<PublicRecordingScreen />}
            />
            {/* Подтверждение почты (ADR-0059) — публичный маршрут, вне
                RequireAuth: экран не требует сессии и не выдаёт её, письмо
                открывают не обязательно там, где вошли в кабинет. */}
            <Route
              path={ROUTE_MODULES.emailConfirm.path}
              element={<EmailConfirmScreen />}
            />
            {/* Общая сессия с wiki (ADR-0183) — публичные маршруты: мост к
                серверному входу из wiki и страница выхода, открытая и гостю, и
                вошедшему без редиректов. */}
            <Route path={ROUTE_MODULES.wikiResume.path} element={<WikiResumeScreen />} />
            <Route path={ROUTE_MODULES.logout.path} element={<LogoutScreen />} />
            <Route element={<RequireAuth />}>
              {/* Внутри RequireAuth (без сессии спрашивать имя не у кого), но
                  снаружи AppShell (ADR-0044): оболочка кабинета вокруг этого
                  экрана показала бы меню и разделы раньше, чем человек
                  назвался. RequireAuth сам уводит сюда, пока me.needsProfile. */}
              <Route path={ROUTE_MODULES.welcome.path} element={<WelcomeScreen />} />
              <Route element={<AppShell />}>{cabinetRoutes}</Route>
            </Route>
            {/* Неизвестный путь — на главную, а не белый экран 404. */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </ErrorBoundary>
  );
}
