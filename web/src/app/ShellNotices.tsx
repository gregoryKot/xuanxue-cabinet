// Плашки оболочки над содержимым: «кабинет обновился», «поставьте на телефон» и
// «запись загружается» (ADR-0205). Идут в потоке над <main>, не поверх экрана. Каждая
// подписана на своё сама, поэтому оболочка от их событий не перерисовывается.
import { InstallAppCard } from '../install/InstallAppCard';
import { UploadBanner } from '../video-upload/UploadBanner';
import { NewVersionBanner } from './NewVersionBanner';

export function ShellNotices() {
  return (
    <>
      <NewVersionBanner />
      <InstallAppCard />
      <UploadBanner />
    </>
  );
}
