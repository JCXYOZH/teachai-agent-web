import { describe, expect, it } from 'vitest';

import { buildContentSecurityPolicy } from '@/lib/security/content-security-policy.mjs';

const PRODUCTION = { apiBaseUrl: '/api/v1', dev: false };

describe('buildContentSecurityPolicy', () => {
  it('blocks third-party scripts, framing and plugin content in production', () => {
    const policy = buildContentSecurityPolicy(PRODUCTION);

    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("script-src 'self' 'unsafe-inline'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
    expect(policy).toContain("form-action 'self'");
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it('keeps blob and data resources available for media, images and sandboxed widgets', () => {
    const policy = buildContentSecurityPolicy(PRODUCTION);

    expect(policy).toContain("img-src 'self' blob: data:");
    expect(policy).toContain("media-src 'self' blob: data:");
    expect(policy).toContain("font-src 'self' data:");
    // about: 让 srcdoc iframe 初始化，同时不放行任何外部 frame。
    expect(policy).toContain("frame-src 'self' about:");
  });

  it('limits connect-src to the same origin when the API is same-origin', () => {
    const policy = buildContentSecurityPolicy(PRODUCTION);

    expect(policy).toContain("connect-src 'self'");
    expect(policy).not.toMatch(/connect-src[^;]*https?:/);
  });

  it('allows the configured cross-origin API host', () => {
    const policy = buildContentSecurityPolicy({
      apiBaseUrl: 'https://api.teachai.example.com/api/v1',
      dev: false,
    });

    expect(policy).toContain("connect-src 'self' https://api.teachai.example.com");
    expect(policy).not.toContain('ws:');
  });

  it('widens connect-src to the scheme when the API host is only known at runtime', () => {
    // 前端会把 localhost / 127.0.0.1 替换为页面主机名；未配置时回退到 http://${hostname}:8000。
    expect(
      buildContentSecurityPolicy({ apiBaseUrl: 'http://localhost:8000/api/v1', dev: false }),
    ).toContain("connect-src 'self' http:");
    expect(buildContentSecurityPolicy({ apiBaseUrl: undefined, dev: false })).toContain(
      "connect-src 'self' http:",
    );
  });

  it('adds development-only relaxations for webpack eval and HMR', () => {
    const policy = buildContentSecurityPolicy({ apiBaseUrl: '/api/v1', dev: true });

    expect(policy).toContain("'unsafe-eval'");
    expect(policy).toContain('ws:');
    expect(policy).toContain('wss:');
  });
});
