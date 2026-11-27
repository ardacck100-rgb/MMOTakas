import { useCallback, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '@/api/client';
import { CaptchaModal } from '@/components/CaptchaModal';

interface CaptchaConfig {
  captcha: { enabled: boolean; provider: 'none' | 'turnstile' | 'hcaptcha'; siteKey: string };
}

/**
 * Sunucu 428 CAPTCHA_REQUIRED döndürdüğünde CAPTCHA'yı açar, token alınınca isteği tekrarlar.
 * Kullanım: const { run, modal } = useCaptcha(); await run((token) => api(..., { body: { ..., captchaToken: token } }))
 */
export function useCaptcha() {
  const cfg = useQuery({ queryKey: ['auth-config'], queryFn: () => api<CaptchaConfig>('/auth/config'), staleTime: 3_600_000 });
  const [visible, setVisible] = useState(false);
  const resolver = useRef<((t: string | null) => void) | null>(null);

  const ask = () =>
    new Promise<string | null>((resolve) => {
      resolver.current = resolve;
      setVisible(true);
    });

  const run = useCallback(async <T,>(fn: (token?: string) => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'CAPTCHA_REQUIRED' && cfg.data?.captcha.enabled) {
        const token = await ask();
        if (!token) throw e;
        return fn(token);
      }
      throw e;
    }
  }, [cfg.data]);

  const c = cfg.data?.captcha;
  const modal =
    c?.enabled && c.provider !== 'none' ? (
      <CaptchaModal
        visible={visible}
        provider={c.provider}
        siteKey={c.siteKey}
        onToken={(tk) => {
          setVisible(false);
          resolver.current?.(tk);
        }}
        onClose={() => {
          setVisible(false);
          resolver.current?.(null);
        }}
      />
    ) : null;

  return { run, modal };
}
