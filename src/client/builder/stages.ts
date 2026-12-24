import { exportStage, importStage } from '../../core/ops/stage';
import type { Stage } from '../../core/ops/stage';

/** The stages in this browser, each kept as the file that an export would give. */
const PREFIX = 'five-nines-stage:';

export interface SavedStage {
  id: string;
  stage: Stage;
}

export function listStages(): SavedStage[] {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .sort()
      .flatMap((key) => {
        const id = key.slice(PREFIX.length);
        const stage = loadStage(id);
        return stage ? [{ id, stage }] : [];
      });
  } catch {
    return [];
  }
}

export function loadStage(id: string): Stage | null {
  try {
    const read = importStage(localStorage.getItem(PREFIX + id) ?? '');
    return 'stage' in read ? read.stage : null;
  } catch {
    return null;
  }
}

/** Returns whether the browser accepted to store it. */
export function saveStage(id: string, stage: Stage): boolean {
  try {
    localStorage.setItem(PREFIX + id, exportStage(stage));
    return true;
  } catch {
    return false;
  }
}

export function deleteStage(id: string): void {
  localStorage.removeItem(PREFIX + id);
}

/** Sorts by age, so the list keeps its order. */
export function newId(): string {
  return Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
}
