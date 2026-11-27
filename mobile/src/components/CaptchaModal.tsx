import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Button } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { colors } from '@/theme';

/**
 * CAPTCHA (Cloudflare Turnstile / hCaptcha) — sunucu CAPTCHA_REQUIRED döndürdüğünde açılır.
 * Widget bir WebView içinde çalışır ve token'ı postMessage ile uygulamaya iletir.
 */
export function CaptchaModal({ visible, provider, siteKey, onToken, onClose }: { visible: boolean; provider: 'turnstile' | 'hcaptcha'; siteKey: string; onToken: (t: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const script =
    provider === 'turnstile'
      ? `<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script><div class="cf-turnstile" data-sitekey="${siteKey}" data-theme="dark" data-callback="done"></div>`
      : `<script src="https://js.hcaptcha.com/1/api.js" async defer></script><div class="h-captcha" data-sitekey="${siteKey}" data-theme="dark" data-callback="done"></div>`;
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;display:flex;align-items:center;justify-content:center;height:100vh;background:#11142A}</style></head><body>${script}<script>function done(t){window.ReactNativeWebView.postMessage(t)}</script></body></html>`;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{t('auth.captchaTitle')}</Text>
          {Platform.OS === 'web' ? (
            <Text style={{ color: colors.textMuted }}>CAPTCHA web sürümünde sayfa içinde gösterilir.</Text>
          ) : (
            <WebView
              source={{ html, baseUrl: 'https://mmotakas.app' }}
              style={{ height: 160, backgroundColor: 'transparent' }}
              onMessage={(e) => onToken(e.nativeEvent.data)}
              originWhitelist={['https://*']}
              javaScriptEnabled
            />
          )}
          <Button onPress={onClose}>{t('common.cancel')}</Button>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 24 },
  card: { backgroundColor: colors.bg2, borderRadius: 20, padding: 20, gap: 12, borderWidth: 1, borderColor: colors.glassBorder },
  title: { color: colors.text, fontWeight: '800', fontSize: 16, textAlign: 'center' },
});
