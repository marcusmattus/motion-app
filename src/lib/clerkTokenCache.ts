// src/lib/clerkTokenCache.ts
// Secure token cache for Clerk, backed by expo-secure-store so sessions persist
// across app launches. Falls back to an in-memory cache on web.

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export interface TokenCache {
  getToken: (key: string) => Promise<string | null | undefined>;
  saveToken: (key: string, token: string) => Promise<void>;
  clearToken?: (key: string) => void;
}

const memory = new Map<string, string>();

export const tokenCache: TokenCache = {
  async getToken(key) {
    try {
      if (Platform.OS === 'web') return memory.get(key) ?? null;
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  },
  async saveToken(key, token) {
    try {
      if (Platform.OS === 'web') {
        memory.set(key, token);
        return;
      }
      await SecureStore.setItemAsync(key, token);
    } catch {
      // ignore write failures (e.g. keychain unavailable)
    }
  },
};
