import Constants from 'expo-constants';

/** API adresi: EXPO_PUBLIC_API_URL > app.json extra.apiUrl > emülatör varsayılanı */
export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  (Constants.expoConfig?.extra?.apiUrl as string | undefined) ||
  'http://10.0.2.2:4000'
).replace(/\/$/, '');
