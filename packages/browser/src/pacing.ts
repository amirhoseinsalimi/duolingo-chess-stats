import { extensionApi } from './api';
export const pagesPerPause = 5;
export const pauseSeconds = 5;

export async function readSlowSync(): Promise<boolean> {
  const { slowSync } = await extensionApi().storage.local.get('slowSync');
  return slowSync !== false;
}

export function saveSlowSync(slowSync: boolean) {
  return extensionApi().storage.local.set({ slowSync });
}
