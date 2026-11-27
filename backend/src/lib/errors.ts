export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const badRequest = (message = 'Geçersiz istek', details?: unknown) =>
  new AppError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Oturum açmanız gerekiyor') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'Bu işlem için yetkiniz yok') => new AppError(403, 'FORBIDDEN', message);
export const notFound = (what = 'Kayıt') => new AppError(404, 'NOT_FOUND', `${what} bulunamadı`);
export const conflict = (message: string) => new AppError(409, 'CONFLICT', message);
export const tooMany = (message = 'Çok fazla istek. Lütfen biraz bekleyin.') =>
  new AppError(429, 'TOO_MANY_REQUESTS', message);
export const captchaRequired = () =>
  new AppError(428, 'CAPTCHA_REQUIRED', 'Lütfen robot olmadığınızı doğrulayın');
