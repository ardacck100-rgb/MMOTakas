import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Hassas veri (refresh token) için güvenli depolama.
 * Android'de Keystore destekli EncryptedSharedPreferences; web sürümünde sessionStorage'a düşer.
 */
export const secureStorage = {
  async get(key: string) {
    if (Platform.OS === 'web') return globalThis.sessionStorage?.getItem(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  async set(key: string, value: string) {
    if (Platform.OS === 'web') return globalThis.sessionStorage?.setItem(key, value);
    return SecureStore.setItemAsync(key, value, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK });
  },
  async remove(key: string) {
    if (Platform.OS === 'web') return globalThis.sessionStorage?.removeItem(key);
    return SecureStore.deleteItemAsync(key);
  },
};
