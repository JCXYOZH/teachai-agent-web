import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CHAT_MAX_MESSAGE_CHARS, TeacherChat } from '@/components/classroom/teacher-chat';
import { ApiError } from '@/lib/api/client';
import type { ChatMessage, ChatReply, ChatThread } from '@/lib/api/types';

const chatApi = vi.hoisted(() => ({
  getCourseChat: vi.fn(),
  sendCourseChatMessage: vi.fn(),
  streamCourseChatMessage: vi.fn(),
  generateChatMessageAudio: vi.fn(),
  clearCourseChat: vi.fn(),
}));

const clipboard = vi.hoisted(() => ({ copyText: vi.fn() }));
const toast = vi.hoisted(() =>
  Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }),
);

vi.mock('@/lib/api/chat', () => chatApi);
vi.mock('@/lib/utils/clipboard', () => clipboard);
vi.mock('sonner', () => ({ toast }));

const audioPlay = vi.fn(async () => undefined);
const audioInstances: FakeAudio[] = [];

class FakeAudio {
  src = '';
  muted = false;
  preload = '';
  currentTime = 0;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play = vi.fn(async () => audioPlay());
  pause = vi.fn();

  constructor() {
    audioInstances.push(this);
  }
}

function message(overrides: Partial<ChatMessage>): ChatMessage {
  return {
    id: 'message-1',
    role: 'user',
    content: 'QUESTION',
    audio_media_id: null,
    stage_id: 'stage-1',
    stage_title: '极限与连续',
    stage_index: 2,
    scene_id: 'scene-2',
    scene_title: '检查理解',
    provider_id: null,
    model_name: null,
    created_at: '2026-11-09T02:00:00Z',
    ...overrides,
  };
}

function thread(messages: ChatMessage[], remaining = 198): ChatThread {
  return {
    course_id: 'course-1',
    session_id: messages.length ? 'session-1' : null,
    messages,
    daily_limit: 200,
    daily_used: 200 - remaining,
    remaining_today: remaining,
  };
}

/** The thread the server returns once `reply` has been stored. */
function threadAfter(reply: ChatReply): ChatThread {
  return thread([reply.question, reply.reply], reply.remaining_today);
}

function renderChat(
  overrides: Partial<ComponentProps<typeof TeacherChat>> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const loadAudio = vi.fn(async () => 'blob:chat-audio');
  return {
    client,
    loadAudio,
    ...render(
      <QueryClientProvider client={client}>
        <TeacherChat
          courseId='course-1'
          stageId='stage-1'
          stageTitle='极限与连续'
          sceneId='scene-2'
          sceneTitle='检查理解'
          loadAudio={loadAudio}
          open
          onClose={() => {}}
          {...overrides}
        />
      </QueryClientProvider>,
    ),
  };
}

beforeEach(() => {
  chatApi.getCourseChat.mockReset();
  chatApi.streamCourseChatMessage.mockReset();
  chatApi.generateChatMessageAudio.mockReset();
  chatApi.generateChatMessageAudio.mockResolvedValue({
    message_id: 'a1',
    media_id: 'audio-1',
    content_url: '/api/v1/media/audio-1/content',
    format: 'mp3',
    mime_type: 'audio/mpeg',
    size_bytes: 10,
    duration_ms: 1000,
    voice: 'zh-CN-XiaoxiaoNeural',
    created: true,
  });
  chatApi.clearCourseChat.mockReset();
  clipboard.copyText.mockReset();
  clipboard.copyText.mockResolvedValue(true);
  toast.success.mockReset();
  toast.error.mockReset();
  audioPlay.mockReset();
  audioPlay.mockResolvedValue(undefined);
  audioInstances.length = 0;
  vi.stubGlobal('Audio', FakeAudio);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('TeacherChat', () => {
  it('renders the stored conversation with the server scene label', async () => {
    chatApi.getCourseChat.mockResolvedValue(
      thread([
        message({ id: 'm1', role: 'user', content: '什么是极限？' }),
        message({
          id: 'm2',
          role: 'assistant',
          content: '极限描述的是趋近过程。',
          provider_id: 'llama-local',
          model_name: 'Qwen3.6-35B-A3B',
        }),
      ]),
    );

    renderChat();

    expect(await screen.findByText('极限描述的是趋近过程。')).toBeInTheDocument();
    expect(screen.getByText('第 2 幕 · 极限与连续')).toBeInTheDocument();
    expect(screen.getByText('今日剩余 198 / 200 次')).toBeInTheDocument();
  });

  it('sends the current scene context and appends the reply', async () => {
    const reply: ChatReply = {
      course_id: 'course-1',
      session_id: 'session-1',
      question: message({ id: 'q1', role: 'user', content: '为什么取趋近？' }),
      reply: message({
        id: 'a1',
        role: 'assistant',
        content: '因为极限关注的是靠近目标时的趋势。',
        provider_id: 'llama-local',
        model_name: 'Qwen3.6-35B-A3B',
      }),
      daily_limit: 200,
      daily_used: 1,
      remaining_today: 199,
    };
    chatApi.getCourseChat
      .mockResolvedValueOnce(thread([]))
      .mockResolvedValueOnce(threadAfter(reply));
    chatApi.streamCourseChatMessage.mockResolvedValue(reply);

    renderChat();
    await screen.findByText('还没有提问。');

    const input = screen.getByLabelText('向老师提问');
    await userEvent.type(input, '为什么取趋近？');
    await userEvent.click(screen.getByRole('button', { name: /发送/ }));

    await waitFor(() => {
      expect(chatApi.streamCourseChatMessage).toHaveBeenCalledWith('course-1', {
        message: '为什么取趋近？',
        stage_id: 'stage-1',
        scene_id: 'scene-2',
        include_materials: false,
      },
      expect.objectContaining({ onDelta: expect.any(Function) }),
      );
    });
    expect(
      await screen.findByText('因为极限关注的是靠近目标时的趋势。'),
    ).toBeInTheDocument();
    expect(screen.getByText('今日剩余 199 / 200 次')).toBeInTheDocument();
    expect(input).toHaveValue('');
  });

  it('clears the draft immediately and shows the thinking state', async () => {
    const reply: ChatReply = {
      course_id: 'course-1',
      session_id: 'session-1',
      question: message({ id: 'q1', role: 'user', content: '先清空我' }),
      reply: message({ id: 'a1', role: 'assistant', content: 'THINKING-DONE' }),
      daily_limit: 200,
      daily_used: 1,
      remaining_today: 199,
    };
    chatApi.getCourseChat
      .mockResolvedValueOnce(thread([]))
      .mockResolvedValueOnce(threadAfter(reply));
    let resolveSend: (value: ChatReply) => void = () => {};
    chatApi.streamCourseChatMessage.mockReturnValue(
      new Promise<ChatReply>((resolve) => {
        resolveSend = resolve;
      }),
    );

    renderChat();
    await screen.findByText('还没有提问。');

    const input = screen.getByLabelText('向老师提问');
    await userEvent.type(input, '先清空我');
    await userEvent.click(screen.getByRole('button', { name: /发送/ }));

    expect(input).toHaveValue('');
    expect(screen.getByText('老师正在思考…')).toBeInTheDocument();
    expect(screen.getAllByText('先清空我').length).toBeGreaterThan(0);

    await act(async () => {
      resolveSend(reply);
    });

    expect(await screen.findByText('THINKING-DONE')).toBeInTheDocument();
    expect(screen.queryByText('老师正在思考…')).not.toBeInTheDocument();
    expect(screen.getAllByText('先清空我')).toHaveLength(1);
  });

  it('renders streamed deltas before the reply completes', async () => {
    let finish: (value: ChatReply) => void = () => {};
    let emit: (text: string) => void = () => {};
    chatApi.streamCourseChatMessage.mockImplementation(
      (
        _courseId: string,
        _payload: unknown,
        handlers: { onDelta?: (text: string) => void },
      ) =>
        new Promise<ChatReply>((resolve) => {
          finish = resolve;
          emit = (text) => handlers.onDelta?.(text);
        }),
    );
    const reply: ChatReply = {
      course_id: 'course-1',
      session_id: 'session-1',
      question: message({ id: 'q1', role: 'user', content: 'STREAM-PREVIEW' }),
      reply: message({ id: 'a1', role: 'assistant', content: 'FINAL-ANSWER' }),
      daily_limit: 200,
      daily_used: 1,
      remaining_today: 199,
    };
    chatApi.getCourseChat
      .mockResolvedValueOnce(thread([]))
      .mockResolvedValueOnce(threadAfter(reply));

    renderChat();
    const input = await screen.findByRole('textbox');
    await userEvent.type(input, 'STREAM-PREVIEW{enter}');
    await waitFor(() => {
      expect(chatApi.streamCourseChatMessage).toHaveBeenCalledTimes(1);
    });

    await act(async () => {
      emit('PARTIAL-ANSWER');
    });
    expect(await screen.findByText('PARTIAL-ANSWER')).toBeInTheDocument();

    await act(async () => {
      finish(reply);
    });

    expect(await screen.findByText('FINAL-ANSWER')).toBeInTheDocument();
    expect(screen.queryByText('PARTIAL-ANSWER')).not.toBeInTheDocument();
  });

  it('renders assistant markdown instead of raw markup', async () => {
    chatApi.getCourseChat.mockResolvedValue(
      thread([
        message({
          id: 'm1',
          role: 'assistant',
          content: '**核心**：极限\n\n- 第一点\n- 第二点\n\n`f(x)` 的极限',
        }),
      ]),
    );

    renderChat();

    const strong = await screen.findByText('核心');
    expect(strong.tagName).toBe('STRONG');
    expect(screen.getByText('第一点').tagName).toBe('LI');
    expect(screen.getByText('f(x)').tagName).toBe('CODE');
    expect(screen.queryByText('**核心**：极限')).not.toBeInTheDocument();
  });

  it('shows the stage caption once per stage group', async () => {
    chatApi.getCourseChat.mockResolvedValue(
      thread([
        message({ id: 'u1', role: 'user', content: '问题一' }),
        message({ id: 'a1', role: 'assistant', content: '回答一' }),
        message({ id: 'u2', role: 'user', content: '问题二' }),
        message({ id: 'a2', role: 'assistant', content: '回答二' }),
        message({
          id: 'a3',
          role: 'assistant',
          content: '回答三',
          stage_index: 3,
          stage_title: '导数',
        }),
      ]),
    );

    renderChat();

    await screen.findByText('回答一');
    expect(screen.getAllByText('第 2 幕 · 极限与连续')).toHaveLength(1);
    expect(screen.getAllByText('第 3 幕 · 导数')).toHaveLength(1);
  });

  it('sends on Enter and keeps newlines for Shift+Enter', async () => {
    const reply: ChatReply = {
      course_id: 'course-1',
      session_id: 'session-1',
      question: message({ id: 'q1', role: 'user', content: '第一行' }),
      reply: message({ id: 'a1', role: 'assistant', content: 'ENTERED' }),
      daily_limit: 200,
      daily_used: 1,
      remaining_today: 199,
    };
    chatApi.getCourseChat
      .mockResolvedValueOnce(thread([]))
      .mockResolvedValueOnce(threadAfter(reply));
    chatApi.streamCourseChatMessage.mockResolvedValue(reply);

    renderChat();
    await screen.findByText('还没有提问。');

    const input = screen.getByLabelText('向老师提问');
    await userEvent.type(input, '第一行{enter}');

    await waitFor(() => {
      expect(chatApi.streamCourseChatMessage).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText('ENTERED')).toBeInTheDocument();
  });

  it('surfaces the daily limit error and keeps the draft', async () => {
    chatApi.getCourseChat.mockResolvedValue(thread([]));
    chatApi.streamCourseChatMessage.mockRejectedValue(
      new ApiError(429, 'CHAT_DAILY_LIMIT_REACHED', 'Daily teacher question limit reached'),
    );

    renderChat();
    await screen.findByText('还没有提问。');

    const input = screen.getByLabelText('向老师提问');
    await userEvent.type(input, '还能问吗？');
    await userEvent.click(screen.getByRole('button', { name: /发送/ }));

    expect(
      await screen.findByText('今日提问次数已用完，明天再来问老师吧。'),
    ).toBeInTheDocument();
    expect(input).toHaveValue('还能问吗？');
  });

  it('clears the whole conversation after confirmation', async () => {
    chatApi.getCourseChat
      .mockResolvedValueOnce(thread([message({ id: 'm1', content: 'OLD-MESSAGE' })]))
      .mockResolvedValueOnce(thread([]));
    chatApi.clearCourseChat.mockResolvedValue(undefined);

    renderChat();
    await screen.findByText('OLD-MESSAGE');

    await userEvent.click(screen.getByRole('button', { name: /清空对话/ }));
    await userEvent.click(screen.getByRole('button', { name: '确认清空' }));

    await waitFor(() => {
      expect(chatApi.clearCourseChat).toHaveBeenCalledWith('course-1');
    });
    expect(await screen.findByText('还没有提问。')).toBeInTheDocument();
    expect(screen.queryByText('OLD-MESSAGE')).not.toBeInTheDocument();
    // The stored thread is refetched so a snapshot requested before the clear cannot
    // bring the messages back.
    await waitFor(() => {
      expect(chatApi.getCourseChat).toHaveBeenCalledTimes(2);
    });
  });

  it('counts characters and blocks sending past the limit', async () => {
    chatApi.getCourseChat.mockResolvedValue(thread([]));

    renderChat();
    await screen.findByText('还没有提问。');

    const input = screen.getByLabelText('向老师提问');

    fireEvent.change(input, { target: { value: 'a'.repeat(CHAT_MAX_MESSAGE_CHARS + 1) } });

    expect(
      screen.getByText(`${CHAT_MAX_MESSAGE_CHARS + 1} / ${CHAT_MAX_MESSAGE_CHARS} 字`),
    ).toBeInTheDocument();
    expect(screen.getByText(/已超出 1 字/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /发送/ })).toBeDisabled();

    fireEvent.change(input, { target: { value: 'a'.repeat(20) } });

    expect(screen.getByText(`20 / ${CHAT_MAX_MESSAGE_CHARS} 字`)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /发送/ })).not.toBeDisabled();
  });

  it('does not let a slow thread snapshot overwrite the appended reply', async () => {
    const oldMessage = message({ id: 'm1', content: 'OLD-MESSAGE' });
    const reply: ChatReply = {
      course_id: 'course-1',
      session_id: 'session-1',
      question: message({ id: 'q1', role: 'user', content: '为什么取趋近？' }),
      reply: message({ id: 'a1', role: 'assistant', content: 'APPENDED-REPLY' }),
      daily_limit: 200,
      daily_used: 1,
      remaining_today: 199,
    };
    let resolveSlowThread: (value: ChatThread) => void = () => {};
    chatApi.getCourseChat.mockImplementationOnce(
      () =>
        new Promise<ChatThread>((resolve) => {
          resolveSlowThread = resolve;
        }),
    );
    // The refetch after the reply lands a little later than the local change.
    chatApi.getCourseChat.mockImplementationOnce(
      () =>
        new Promise<ChatThread>((resolve) => {
          setTimeout(() => resolve(thread([oldMessage, reply.question, reply.reply], 199)), 5);
        }),
    );
    let resolveStream: (value: ChatReply) => void = () => {};
    chatApi.streamCourseChatMessage.mockImplementationOnce(
      () =>
        new Promise<ChatReply>((resolve) => {
          resolveStream = resolve;
        }),
    );

    renderChat();
    await waitFor(() => {
      expect(chatApi.getCourseChat).toHaveBeenCalledTimes(1);
    });
    // The thread is still loading when the user asks a question.
    await userEvent.type(screen.getByLabelText('向老师提问'), '为什么取趋近？{Enter}');
    await screen.findByText('老师正在思考…');

    await act(async () => {
      resolveStream(reply);
    });
    expect(await screen.findByText('APPENDED-REPLY')).toBeInTheDocument();
    await waitFor(() => {
      expect(chatApi.getCourseChat).toHaveBeenCalledTimes(2);
    });

    // The snapshot requested before the reply existed arrives afterwards.
    await act(async () => {
      resolveSlowThread(thread([oldMessage], 197));
    });
    expect(screen.getByText('APPENDED-REPLY')).toBeInTheDocument();
    expect(screen.getByText('今日剩余 199 / 200 次')).toBeInTheDocument();

    // The refreshed snapshot contains both the history and the new exchange.
    expect(await screen.findByText('OLD-MESSAGE')).toBeInTheDocument();
    expect(screen.getByText('APPENDED-REPLY')).toBeInTheDocument();
    expect(screen.getAllByText('为什么取趋近？')).toHaveLength(1);
  });

  it('ignores a thread snapshot that was fetched before the last local change', async () => {
    const oldMessage = message({ id: 'm1', content: 'OLD-MESSAGE' });
    const reply: ChatReply = {
      course_id: 'course-1',
      session_id: 'session-1',
      question: message({ id: 'q1', role: 'user', content: '为什么取趋近？' }),
      reply: message({ id: 'a1', role: 'assistant', content: 'APPENDED-REPLY' }),
      daily_limit: 200,
      daily_used: 1,
      remaining_today: 199,
    };
    chatApi.getCourseChat.mockImplementation(() => new Promise<ChatThread>(() => {}));
    chatApi.streamCourseChatMessage.mockResolvedValue(reply);

    const { client } = renderChat();
    await userEvent.type(screen.getByLabelText('向老师提问'), '为什么取趋近？{Enter}');
    expect(await screen.findByText('APPENDED-REPLY')).toBeInTheDocument();

    // A snapshot whose fetch predates the appended reply reaches the component only
    // now; applying it would drop the exchange the user just had.
    await act(async () => {
      client.setQueryData(['course-chat', 'course-1'], thread([oldMessage], 197), {
        updatedAt: Date.now() - 1000,
      });
    });
    expect(screen.getByText('APPENDED-REPLY')).toBeInTheDocument();
    expect(screen.queryByText('OLD-MESSAGE')).not.toBeInTheDocument();
    expect(screen.getByText('今日剩余 199 / 200 次')).toBeInTheDocument();

    // A snapshot fetched after the change is applied as usual (the whole test runs
    // within one millisecond, so the fetch time is made explicit).
    await act(async () => {
      client.setQueryData(
        ['course-chat', 'course-1'],
        thread([oldMessage, reply.question, reply.reply], 199),
        { updatedAt: Date.now() + 1000 },
      );
    });
    expect(screen.getByText('OLD-MESSAGE')).toBeInTheDocument();
    expect(screen.getByText('APPENDED-REPLY')).toBeInTheDocument();
    expect(screen.getAllByText('为什么取趋近？')).toHaveLength(1);
  });

  it('copies an assistant answer', async () => {
    chatApi.getCourseChat.mockResolvedValue(
      thread([
        message({
          id: 'a1',
          role: 'assistant',
          content: '可复制的教师回答',
        }),
      ]),
    );

    renderChat();
    await screen.findByText('可复制的教师回答');
    await userEvent.click(screen.getByRole('button', { name: '复制回答' }));

    expect(clipboard.copyText).toHaveBeenCalledWith('可复制的教师回答');
    expect(toast.success).toHaveBeenCalledWith('已复制回答');
  });

  it('refreshes a stored assistant answer before playback', async () => {
    chatApi.getCourseChat.mockResolvedValue(
      thread([
        message({
          id: 'a1',
          role: 'assistant',
          content: '需要朗读的教师回答',
          audio_media_id: 'stale-media-id',
        }),
      ]),
    );

    const { loadAudio } = renderChat();
    await screen.findByText('需要朗读的教师回答');
    await userEvent.click(screen.getByRole('button', { name: '播放语音' }));

    await waitFor(() => {
      expect(chatApi.generateChatMessageAudio).toHaveBeenCalledWith('course-1', 'a1');
      expect(loadAudio).toHaveBeenCalledWith('audio-1');
      expect(screen.getByRole('button', { name: '停止播放' })).toBeInTheDocument();
    });

    await userEvent.click(screen.getByRole('button', { name: '停止播放' }));
    expect(screen.getByRole('button', { name: '播放语音' })).toBeInTheDocument();
    expect(audioInstances.some((audio) => audio.pause.mock.calls.length > 0)).toBe(true);
  });

  it('automatically plays a newly completed answer', async () => {
    const reply: ChatReply = {
      course_id: 'course-1',
      session_id: 'session-1',
      question: message({ id: 'q1', role: 'user', content: '自动播放' }),
      reply: message({ id: 'a1', role: 'assistant', content: '新回答' }),
      daily_limit: 200,
      daily_used: 1,
      remaining_today: 199,
    };
    chatApi.getCourseChat
      .mockResolvedValueOnce(thread([]))
      .mockResolvedValueOnce(threadAfter(reply));
    chatApi.streamCourseChatMessage.mockResolvedValue(reply);

    const { loadAudio } = renderChat();
    await screen.findByText('还没有提问。');
    await userEvent.type(screen.getByLabelText('向老师提问'), '自动播放{enter}');

    await waitFor(() => {
      expect(chatApi.generateChatMessageAudio).toHaveBeenCalledWith('course-1', 'a1');
      expect(loadAudio).toHaveBeenCalledWith('audio-1');
      expect(screen.getByRole('button', { name: '停止播放' })).toBeInTheDocument();
    });
  });

  it('offers a manual play fallback when autoplay is blocked', async () => {
    audioPlay.mockRejectedValue(new DOMException('blocked', 'NotAllowedError'));
    const reply: ChatReply = {
      course_id: 'course-1',
      session_id: 'session-1',
      question: message({ id: 'q1', role: 'user', content: '阻止播放' }),
      reply: message({ id: 'a1', role: 'assistant', content: '被阻止的回答' }),
      daily_limit: 200,
      daily_used: 1,
      remaining_today: 199,
    };
    chatApi.getCourseChat
      .mockResolvedValueOnce(thread([]))
      .mockResolvedValueOnce(threadAfter(reply));
    chatApi.streamCourseChatMessage.mockResolvedValue(reply);

    renderChat();
    await screen.findByText('还没有提问。');
    await userEvent.type(screen.getByLabelText('向老师提问'), '阻止播放{enter}');

    expect(
      await screen.findByRole('button', { name: '点击播放语音' }),
    ).toBeInTheDocument();
    expect(screen.getByText('浏览器阻止了自动播放，请点击播放。')).toBeInTheDocument();
  });

  it('does not load anything while closed', () => {
    renderChat({ open: false });

    expect(chatApi.getCourseChat).not.toHaveBeenCalled();
  });
});
