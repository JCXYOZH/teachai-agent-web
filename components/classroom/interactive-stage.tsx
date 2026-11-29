'use client';

import { MousePointerClick, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type SyntheticEvent,
} from 'react';

import type { ClassroomInteractiveContent, ClassroomWidgetType } from '@/lib/api/types';
import { buildInteractiveDocument } from '@/lib/classroom/interactive-document';
import { cn } from '@/lib/utils/cn';

const widgetTypeLabels: Record<ClassroomWidgetType, string> = {
  simulation: '模拟实验',
  diagram: '结构图',
  code: '代码演练',
  game: '互动挑战',
  visualization3d: '立体可视化',
  'procedural-skill': '操作流程',
};

// 自动重置提示的停留时间，以及同一时间窗口内允许的自动重置次数。
const SANDBOX_NOTICE_MS = 5000;
const SANDBOX_RESET_WINDOW_MS = 10000;
const SANDBOX_RESET_LIMIT = 3;

/** 32 位 FNV-1a，只为让 iframe 的 key 对 srcDoc 内容变化敏感，不用于安全目的。 */
function hashSource(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

type SandboxNotice = 'reset' | 'stopped';

export function InteractiveStage({
  content,
  highlighted = false,
}: {
  content: ClassroomInteractiveContent;
  highlighted?: boolean;
}) {
  const [nonce, setNonce] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [notice, setNotice] = useState<SandboxNotice | null>(null);
  const noticeTimer = useRef<number | null>(null);
  const recentResets = useRef<number[]>([]);
  // 每个 iframe 元素（key 变化即重建）单独计数：首次 load 是 srcDoc 自身，之后的 load
  // 说明组件把自己导航到了别处（location.href / meta refresh）。CSP 对 frame 自导航的
  // 约束各浏览器不一致，这里兜底，保证页脚的「离线沙箱」声明始终成立。
  const loadCounts = useRef(new WeakMap<HTMLIFrameElement, number>());
  const html = typeof content.html === 'string' ? content.html : '';
  const source = useMemo(() => buildInteractiveDocument(html), [html]);
  const sourceKey = useMemo(() => hashSource(source), [source]);
  const widgetType = content.widgetType ?? 'simulation';
  const widgetLabel = widgetTypeLabels[widgetType] ?? '互动组件';

  useEffect(
    () => () => {
      if (noticeTimer.current !== null) {
        window.clearTimeout(noticeTimer.current);
      }
    },
    [],
  );

  const showNotice = useCallback((kind: SandboxNotice) => {
    setNotice(kind);
    if (noticeTimer.current !== null) {
      window.clearTimeout(noticeTimer.current);
    }
    noticeTimer.current = window.setTimeout(() => setNotice(null), SANDBOX_NOTICE_MS);
  }, []);

  const handleFrameLoad = useCallback(
    (event: SyntheticEvent<HTMLIFrameElement>) => {
      const frame = event.currentTarget;
      const loads = (loadCounts.current.get(frame) ?? 0) + 1;
      loadCounts.current.set(frame, loads);
      if (loads === 1) {
        return;
      }
      const now = Date.now();
      recentResets.current = recentResets.current.filter(
        (at) => now - at < SANDBOX_RESET_WINDOW_MS,
      );
      if (recentResets.current.length >= SANDBOX_RESET_LIMIT) {
        // 组件反复离开沙箱：卸载 iframe，直到教师手动重置。
        setStopped(true);
        showNotice('stopped');
        return;
      }
      recentResets.current.push(now);
      setNonce((value) => value + 1);
      showNotice('reset');
    },
    [showNotice],
  );

  const resetWidget = () => {
    recentResets.current = [];
    setStopped(false);
    setNotice(null);
    setNonce((value) => value + 1);
  };

  return (
    <div className='relative overflow-hidden border border-chalk/10 bg-[#0B1714]'>
      <div className='pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_88%_6%,rgba(217,88,61,0.12),transparent_36%),radial-gradient(circle_at_6%_94%,rgba(169,189,168,0.1),transparent_40%)]' />
      <div className='relative flex flex-wrap items-end justify-between gap-4 border-b border-chalk/10 p-4 sm:p-6'>
        <div className='min-w-0'>
          <p className='font-mono text-[0.52rem] uppercase tracking-[0.22em] text-sage/60'>
            Lab / {widgetLabel}
          </p>
          <h2 className='mt-2 flex items-center gap-2 font-display text-xl font-medium tracking-[-0.02em] text-chalk sm:text-2xl'>
            <MousePointerClick className='h-5 w-5 shrink-0 text-ember' strokeWidth={1.6} />
            <span className='min-w-0'>{content.prompt || '动手试一试'}</span>
          </h2>
        </div>
        <button
          type='button'
          onClick={resetWidget}
          className='inline-flex h-9 shrink-0 items-center gap-2 border border-chalk/15 px-3 font-mono text-[0.55rem] uppercase tracking-[0.14em] text-chalk/60 transition-colors hover:border-sage/40 hover:text-chalk'
        >
          <RotateCcw className='h-3.5 w-3.5' />
          重置组件
        </button>
      </div>

      {notice ? (
        <p
          role='status'
          className='border-b border-ember/30 bg-ember/10 px-4 py-2 font-mono text-[0.62rem] tracking-[0.08em] text-ember sm:px-6'
        >
          {notice === 'stopped'
            ? '组件反复尝试离开沙箱，已停止运行；点击「重置组件」可重新加载。'
            : '组件尝试离开沙箱，已自动重置。'}
        </p>
      ) : null}

      <div className='relative overflow-x-auto p-3 sm:p-4'>
        <div
          className={cn(
            'h-[720px] w-[1280px] shrink-0 overflow-hidden border border-chalk/10 bg-[#07110e] transition-shadow duration-500 md:h-auto md:aspect-video md:w-full',
            highlighted ? 'outline outline-2 outline-offset-4 outline-ember/70' : null,
          )}
        >
          {stopped ? (
            <div className='flex h-full w-full items-center justify-center font-mono text-xs text-chalk/50'>
              组件已停止运行
            </div>
          ) : (
            <iframe
              key={`${widgetType}-${nonce}-${sourceKey}`}
              title={`互动组件：${content.prompt || widgetLabel}`}
              srcDoc={source}
              sandbox='allow-scripts'
              referrerPolicy='no-referrer'
              loading='eager'
              onLoad={handleFrameLoad}
              className='h-full w-full border-0'
            />
          )}
        </div>
      </div>

      <div className='relative flex items-start gap-2 border-t border-chalk/10 px-4 py-3 text-[0.7rem] leading-6 text-chalk/35 sm:px-6'>
        <ShieldCheck className='mt-1 h-3.5 w-3.5 shrink-0 text-sage/60' strokeWidth={1.6} />
        <p>
          组件在隔离沙箱中离线运行，无法访问本站数据或发起网络请求。移动端可左右拖动查看完整画布。
        </p>
      </div>
    </div>
  );
}
