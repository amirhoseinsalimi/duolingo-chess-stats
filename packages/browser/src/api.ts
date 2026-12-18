/// <reference types="chrome" />

// Firefox's browser namespace provides promises. Its chrome alias expects callbacks.
export function extensionApi(): typeof chrome {
  return (globalThis as typeof globalThis & { browser?: typeof chrome }).browser ?? chrome;
}
