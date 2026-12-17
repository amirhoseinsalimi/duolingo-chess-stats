/// <reference types="chrome" />
export const pagesPerPause = 5;
export const pauseSeconds = 5;

export async function readSlowSync(): Promise<boolean> {
  const { slowSync } = await chrome.storage.local.get('slowSync');
  return slowSync !== false;
}

export function saveSlowSync(slowSync: boolean) {
  return chrome.storage.local.set({ slowSync });
}
