'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils/cn';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'md' | 'lg';
}

// 与浏览器 Tab 顺序一致的可聚焦元素；[hidden] 与 tabindex=-1 的元素在下面再过滤。
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'button:not([disabled])',
  'iframe',
  'object',
  'embed',
  'audio[controls]',
  'video[controls]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function getFocusableElements(panel: HTMLElement): HTMLElement[] {
  return Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (element) => element.tabIndex >= 0 && !element.closest('[hidden]'),
  );
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: DialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  // 键盘处理器挂在 document 上，用 ref 取最新的 onClose，避免 onClose 引用变化时重跑焦点逻辑。
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const panel = panelRef.current;
    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) {
        return;
      }
      const focusable = getFocusableElements(panel);
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      const outsidePanel = !(current instanceof HTMLElement) || !panel.contains(current);
      if (event.shiftKey && (outsidePanel || current === first || current === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outsidePanel || current === last || current === panel)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    // 打开后把焦点移进对话框；内容已自行聚焦（autoFocus 等）时不抢占。
    if (panel && !panel.contains(document.activeElement)) {
      panel.focus({ preventScroll: true });
    }
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused && previouslyFocused.isConnected) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
  }, [open]);

  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      className='fixed inset-0 z-[80] flex items-end justify-center bg-ink/55 p-0 backdrop-blur-sm sm:items-center sm:p-6'
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role='dialog'
        aria-modal='true'
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          'relative max-h-[92vh] w-full overflow-y-auto border border-ink/15 bg-paper shadow-stage outline-none',
          'animate-rise rounded-t-[12px] p-6 sm:rounded-none sm:p-7',
          size === 'lg' ? 'sm:max-w-3xl' : 'sm:max-w-xl',
        )}
      >
        <div className='pointer-events-none absolute inset-0 bg-paper-grid bg-grid-32 opacity-20' />
        <div className='relative flex items-start justify-between gap-6'>
          <div>
            <p className='eyebrow'>TeachAI / Workspace</p>
            <h2
              id={titleId}
              className='mt-3 font-display text-2xl font-medium tracking-[-0.03em] text-ink sm:text-[1.75rem]'
            >
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className='mt-2 max-w-lg text-sm leading-6 text-ink/45'>
                {description}
              </p>
            ) : null}
          </div>
          <button
            type='button'
            onClick={onClose}
            className='flex h-9 w-9 shrink-0 items-center justify-center border border-ink/10 text-ink/40 transition-colors hover:border-ink/25 hover:text-ink'
            aria-label='关闭'
          >
            <X className='h-4 w-4' />
          </button>
        </div>
        <div className='relative mt-7'>{children}</div>
        {footer ? (
          <div className='relative mt-7 flex flex-col-reverse gap-3 border-t border-ink/10 pt-5 sm:flex-row sm:justify-end'>
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
