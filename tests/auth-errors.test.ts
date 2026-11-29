import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api/client';
import {
  cooldownLabel,
  messageForError,
  rateLimitScope,
  retryAfterSeconds,
} from '@/lib/utils/auth-errors';

describe('auth error helpers', () => {
  it('maps rate limit errors for both channels to friendly messages', () => {
    expect(
      messageForError(new ApiError(429, 'SMS_SEND_RATE_LIMITED', 'Too many SMS')),
    ).toBe('发送太频繁，请稍后再试。');
    expect(
      messageForError(new ApiError(429, 'EMAIL_SEND_RATE_LIMITED', 'Too many email')),
    ).toBe('发送太频繁，请稍后再试。');
  });

  it('explains which window was hit when the server reports a scope', () => {
    expect(
      messageForError(
        new ApiError(429, 'EMAIL_SEND_RATE_LIMITED', 'Too many', {
          retry_after: 3600,
          scope: 'target',
        }),
      ),
    ).toBe('该邮箱 1 小时内收到的验证码已达上限，请倒计时结束后再试。');
    expect(
      messageForError(
        new ApiError(429, 'SMS_SEND_RATE_LIMITED', 'Too many', {
          retry_after: 45,
          scope: 'ip_minute',
        }),
      ),
    ).toBe('当前网络发送验证码过于频繁，请倒计时结束后再试。');
    expect(
      messageForError(
        new ApiError(429, 'SMS_SEND_RATE_LIMITED', 'Too many', {
          retry_after: 3600,
          scope: 'ip_hour',
        }),
      ),
    ).toBe(
      '当前网络 1 小时内发送的验证码过多（校园网/公司网络共享出口），可更换网络或稍后再试。',
    );
  });

  it('keeps the generic message when the scope is missing or unknown', () => {
    expect(rateLimitScope(undefined)).toBeNull();
    expect(rateLimitScope({ scope: 'galaxy' })).toBeNull();
    expect(
      messageForError(
        new ApiError(429, 'SMS_SEND_RATE_LIMITED', 'Too many', { scope: 'galaxy' }),
      ),
    ).toBe('发送太频繁，请稍后再试。');
  });

  it('falls back to the server message for unknown codes', () => {
    expect(messageForError(new ApiError(400, 'SOMETHING_NEW', 'Raw message'))).toBe(
      'Raw message',
    );
  });

  it('reads the retry_after hint and defaults to one minute', () => {
    expect(retryAfterSeconds({ retry_after: 42.2 })).toBe(43);
    expect(retryAfterSeconds({ retry_after: 0 })).toBe(60);
    expect(retryAfterSeconds(undefined)).toBe(60);
  });

  it('formats the cooldown in seconds up to one minute and in minutes beyond', () => {
    expect(cooldownLabel(42)).toBe('42 秒后重发');
    expect(cooldownLabel(60)).toBe('60 秒后重发');
    expect(cooldownLabel(61)).toBe('2 分钟后重发');
    expect(cooldownLabel(3600)).toBe('60 分钟后重发');
  });
});
