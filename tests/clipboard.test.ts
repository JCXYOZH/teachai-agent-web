import { afterEach, describe, expect, it, vi } from 'vitest';

import { copyText } from '@/lib/utils/clipboard';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('copyText', () => {
  it('uses the Clipboard API when available', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    await expect(copyText('教师回答')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('教师回答');
  });

  it('falls back to execCommand when Clipboard API is denied', async () => {
    const writeText = vi.fn(async () => {
      throw new Error('denied');
    });
    const execCommand = vi.fn(() => true);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    });

    await expect(copyText('备用复制')).resolves.toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
  });
});
