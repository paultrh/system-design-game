import { t } from '../../core/shared/i18n';
import { download } from '../ui/download';
import { exportSave, importSave } from '../ui/storage';

const FILE_NAME = 'system-design-game-progress.json';

/** Hands the player a file with everything they achieved. */
export function downloadProgress(): void {
  download(FILE_NAME, exportSave());
}

/** Adds the progress in a file to what this browser has, and says how it went. */
export async function restoreProgress(file: File): Promise<string> {
  try {
    return importSave(await file.text())
      ? t('Progress imported. Your best results were kept.')
      : t('Progress read, but this browser refuses to store it.');
  } catch {
    return t('This file is not a progress file of this game.');
  }
}
