import { ApiError, ApiNetworkError } from '@/lib/api/client';

export type RateLimitScope = 'target' | 'ip_minute' | 'ip_hour';

const RATE_LIMIT_CODES = new Set(['SMS_SEND_RATE_LIMITED', 'EMAIL_SEND_RATE_LIMITED']);

export function messageForError(error: unknown): string {
  if (error instanceof ApiNetworkError) {
    return error.message;
  }
  if (error instanceof ApiError) {
    if (RATE_LIMIT_CODES.has(error.code)) {
      return rateLimitMessage(error);
    }
    const messages: Record<string, string> = {
      INVALID_CREDENTIALS: '手机号/邮箱或密码不正确，请重新输入。',
      EMAIL_ALREADY_REGISTERED: '这个邮箱已经注册，可以直接登录。',
      PHONE_ALREADY_REGISTERED: '这个手机号已经注册，可以直接登录。',
      EMAIL_VERIFICATION_NOT_FOUND: '请先点击“发送验证码”，再提交注册。',
      PHONE_VERIFICATION_NOT_FOUND: '请先点击“发送验证码”，再提交注册。',
      VERIFICATION_CODE_EXPIRED: '验证码已过期，请重新发送。',
      INVALID_VERIFICATION_CODE: '验证码不正确，请检查后重试。',
      VERIFICATION_ATTEMPTS_EXCEEDED: '尝试次数过多，请重新发送验证码。',
      VERIFICATION_RESEND_TOO_SOON: '发送太频繁，请稍后再试。',
      EMAIL_DELIVERY_UNAVAILABLE: '验证邮件暂时无法发送，请稍后再试。',
      SMS_DELIVERY_UNAVAILABLE: '验证短信暂时无法发送，请稍后再试。',
      REGISTRATION_ALREADY_PENDING: '验证码刚刚已发送，请稍候再试。',
      VALIDATION_ERROR: '请检查填写内容后重试。',
      CSRF_INVALID: '会话校验失败，请刷新页面后重试。',
      INVALID_REFRESH_TOKEN: '会话已过期，请重新登录。',
    };
    return messages[error.code] ?? error.message;
  }
  return '暂时无法完成请求，请稍后再试。';
}

function rateLimitMessage(error: ApiError): string {
  const target = error.code === 'EMAIL_SEND_RATE_LIMITED' ? '该邮箱' : '该手机号';
  switch (rateLimitScope(error.details)) {
    case 'target':
      return `${target} 1 小时内收到的验证码已达上限，请倒计时结束后再试。`;
    case 'ip_minute':
      return '当前网络发送验证码过于频繁，请倒计时结束后再试。';
    case 'ip_hour':
      return '当前网络 1 小时内发送的验证码过多（校园网/公司网络共享出口），可更换网络或稍后再试。';
    default:
      return '发送太频繁，请稍后再试。';
  }
}

export function retryAfterSeconds(details: unknown): number {
  if (details && typeof details === 'object' && 'retry_after' in details) {
    const value = (details as { retry_after?: unknown }).retry_after;
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return Math.ceil(value);
    }
  }
  return 60;
}

/** 429 发送限流时服务端标明命中的窗口；旧版后端没有该字段时返回 null。 */
export function rateLimitScope(details: unknown): RateLimitScope | null {
  if (details && typeof details === 'object' && 'scope' in details) {
    const value = (details as { scope?: unknown }).scope;
    if (value === 'target' || value === 'ip_minute' || value === 'ip_hour') {
      return value;
    }
  }
  return null;
}

export function cooldownLabel(seconds: number): string {
  if (seconds > 60) {
    return `${Math.ceil(seconds / 60)} 分钟后重发`;
  }
  return `${seconds} 秒后重发`;
}
