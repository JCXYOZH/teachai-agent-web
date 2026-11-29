import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Dialog } from '@/components/ui/dialog';

function Harness({ autoFocus = false }: { autoFocus?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type='button' onClick={() => setOpen(true)}>
        打开设置
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title='供应商设置'
        description='配置模型参数'
      >
        <input aria-label='名称' autoFocus={autoFocus} />
        <button type='button'>中间</button>
        <button type='button'>保存</button>
      </Dialog>
    </>
  );
}

describe('Dialog focus management', () => {
  it('moves focus into the dialog, cycles Tab inside it and restores focus on close', async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const trigger = screen.getByRole('button', { name: '打开设置' });
    await user.click(trigger);
    expect(screen.getByRole('dialog')).toHaveFocus();

    const closeButton = screen.getByRole('button', { name: '关闭' });
    const nameInput = screen.getByRole('textbox', { name: '名称' });
    const middleButton = screen.getByRole('button', { name: '中间' });
    const saveButton = screen.getByRole('button', { name: '保存' });

    await user.tab();
    expect(closeButton).toHaveFocus();
    await user.tab();
    expect(nameInput).toHaveFocus();
    await user.tab();
    expect(middleButton).toHaveFocus();
    await user.tab();
    expect(saveButton).toHaveFocus();

    // Tab 在末尾回绕到第一个，Shift+Tab 在开头回绕到最后一个。
    await user.tab();
    expect(closeButton).toHaveFocus();
    await user.tab({ shift: true });
    expect(saveButton).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('leaves an autofocused field alone', async () => {
    const user = userEvent.setup();
    render(<Harness autoFocus />);

    await user.click(screen.getByRole('button', { name: '打开设置' }));

    expect(screen.getByRole('textbox', { name: '名称' })).toHaveFocus();
  });
});
