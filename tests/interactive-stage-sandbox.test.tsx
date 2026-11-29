import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { InteractiveStage } from '@/components/classroom/interactive-stage';
import type { ClassroomInteractiveContent } from '@/lib/api/types';

const frameTitle = '互动组件：接住掉落的方块。';

function makeContent(html: string): ClassroomInteractiveContent {
  return {
    type: 'interactive',
    widgetType: 'game',
    prompt: '接住掉落的方块。',
    html,
    frame: { viewportWidth: 1280, viewportHeight: 720 },
  };
}

const escaping = makeContent(
  '<html><body><script>location.href = "https://example.com"</script></body></html>',
);

describe('InteractiveStage sandbox escape guard', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('ignores the initial srcdoc load', () => {
    render(<InteractiveStage content={escaping} />);

    const frame = screen.getByTitle(frameTitle);
    fireEvent.load(frame);

    expect(screen.getByTitle(frameTitle)).toBe(frame);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('remounts the widget and explains when it navigates away from the sandbox', () => {
    vi.useFakeTimers();
    render(<InteractiveStage content={escaping} />);

    const before = screen.getByTitle(frameTitle);
    fireEvent.load(before);
    fireEvent.load(before);

    const after = screen.getByTitle(frameTitle);
    expect(after).not.toBe(before);
    expect(screen.getByRole('status')).toHaveTextContent('已自动重置');

    // 新 iframe 的首次 load 是正常的 srcdoc 加载，不会再次触发重置。
    fireEvent.load(after);
    expect(screen.getByTitle(frameTitle)).toBe(after);

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('remounts without a notice when the content itself changes', () => {
    const { rerender } = render(<InteractiveStage content={escaping} />);
    const before = screen.getByTitle(frameTitle);

    rerender(<InteractiveStage content={makeContent('<html><body><p>新组件</p></body></html>')} />);

    expect(screen.getByTitle(frameTitle)).not.toBe(before);
    fireEvent.load(screen.getByTitle(frameTitle));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('stops the widget after repeated escapes until the user resets it', async () => {
    render(<InteractiveStage content={escaping} />);

    for (let attempt = 0; attempt < 4; attempt += 1) {
      const frame = screen.getByTitle(frameTitle);
      fireEvent.load(frame);
      fireEvent.load(frame);
    }

    expect(screen.queryByTitle(frameTitle)).toBeNull();
    expect(screen.getByText('组件已停止运行')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('已停止运行');

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /重置组件/ }));

    expect(screen.getByTitle(frameTitle)).toBeInTheDocument();
    expect(screen.queryByText('组件已停止运行')).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });
});
