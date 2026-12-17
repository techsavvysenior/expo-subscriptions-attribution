import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Small key-value store for app preferences (session count, consent
 * explainer state, sent event ids). Nothing secret is kept here; SecureStore
 * is used on native because it survives app updates and needs no extra module.
 */
export interface KeyValueStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export function createMemoryStore(
  seed: Record<string, string> = {},
): KeyValueStore & { dump(): Record<string, string> } {
  const data = new Map(Object.entries(seed));
  return {
    async get(key) {
      return data.get(key) ?? null;
    },
    async set(key, value) {
      data.set(key, value);
    },
    dump: () => Object.fromEntries(data),
  };
}

function createWebStore(): KeyValueStore {
  // localStorage throws in some sandboxed iframes and private modes.
  const memory = createMemoryStore();
  return {
    async get(key) {
      try {
        return globalThis.localStorage?.getItem(key) ?? null;
      } catch {
        return memory.get(key);
      }
    },
    async set(key, value) {
      try {
        globalThis.localStorage?.setItem(key, value);
      } catch {
        await memory.set(key, value);
      }
    },
  };
}

export function createDeviceStore(): KeyValueStore {
  if (Platform.OS === 'web') return createWebStore();
  return {
    get: (key) => SecureStore.getItemAsync(key),
    set: (key, value) => SecureStore.setItemAsync(key, value),
  };
}

export async function getJson<T>(store: KeyValueStore, key: string, fallback: T): Promise<T> {
  const raw = await store.get(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function setJson(store: KeyValueStore, key: string, value: unknown): Promise<void> {
  return store.set(key, JSON.stringify(value));
}
