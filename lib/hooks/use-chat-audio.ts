'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { generateChatMessageAudio } from '@/lib/api/chat';
import { downloadMediaBlob } from '@/lib/api/media';
import type { MediaObjectUrlLoader } from '@/lib/hooks/use-media-object-url-cache';

const SILENT_WAV =
  'data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';

function isAutoplayBlocked(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'name' in error &&
      (error as { name?: unknown }).name === 'NotAllowedError',
  );
}

export function useChatAudio({
  courseId,
  enabled,
  loadAudio,
}: {
  courseId: string;
  enabled: boolean;
  loadAudio?: MediaObjectUrlLoader;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const resolvedMediaIdsRef = useRef(new Map<string, string>());
  const generationRef = useRef(0);
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [loadingMessageId, setLoadingMessageId] = useState<string | null>(null);
  const [errorMessageId, setErrorMessageId] = useState<string | null>(null);
  const [blockedMessageId, setBlockedMessageId] = useState<string | null>(null);

  const ensureAudio = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.preload = 'auto';
      audioRef.current = audio;
    }
    return audioRef.current;
  }, []);

  const releaseObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    generationRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Some test doubles and older browsers expose a read-only currentTime.
      }
    }
    setActiveMessageId(null);
    setLoadingMessageId(null);
    setErrorMessageId(null);
    setBlockedMessageId(null);
    releaseObjectUrl();
  }, [releaseObjectUrl]);

  const prime = useCallback(async () => {
    if (!enabled) {
      return;
    }
    const audio = ensureAudio();
    try {
      audio.muted = true;
      audio.src = SILENT_WAV;
      await audio.play();
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore unsupported seek.
      }
    } catch {
      // The real play attempt will surface the browser's autoplay decision.
    } finally {
      audio.muted = false;
    }
  }, [enabled, ensureAudio]);

  const resolveUrl = useCallback(
    async (mediaId: string) => {
      if (loadAudio) {
        return loadAudio(mediaId);
      }
      const blob = await downloadMediaBlob(mediaId);
      releaseObjectUrl();
      const url = URL.createObjectURL(blob);
      objectUrlRef.current = url;
      return url;
    },
    [loadAudio, releaseObjectUrl],
  );

  const play = useCallback(
    async (messageId: string) => {
      if (!enabled) {
        return;
      }
      const requestGeneration = ++generationRef.current;
      setErrorMessageId(null);
      setBlockedMessageId(null);
      setLoadingMessageId(messageId);
      const audio = ensureAudio();
      audio.pause();
      setActiveMessageId(null);

      let mediaId = resolvedMediaIdsRef.current.get(messageId);
      try {
        if (!mediaId) {
          // The idempotent endpoint also verifies that the stored media file still
          // exists and rebuilds it when database metadata outlives the file.
          const generated = await generateChatMessageAudio(courseId, messageId);
          mediaId = generated.media_id;
          resolvedMediaIdsRef.current.set(messageId, mediaId);
        }
        if (requestGeneration !== generationRef.current || !enabled) {
          return;
        }
        const url = await resolveUrl(mediaId);
        if (!url || requestGeneration !== generationRef.current || !enabled) {
          throw new Error('audio url unavailable');
        }
        audio.onended = () => {
          if (requestGeneration === generationRef.current) {
            setActiveMessageId(null);
          }
        };
        audio.onerror = () => {
          if (requestGeneration === generationRef.current) {
            setLoadingMessageId(null);
            setActiveMessageId(null);
            setErrorMessageId(messageId);
          }
        };
        audio.src = url;
        try {
          audio.currentTime = 0;
        } catch {
          // Ignore unsupported seek.
        }
        await audio.play();
        if (requestGeneration === generationRef.current) {
          setLoadingMessageId(null);
          setActiveMessageId(messageId);
        }
      } catch (error) {
        if (requestGeneration !== generationRef.current) {
          return;
        }
        setLoadingMessageId(null);
        setActiveMessageId(null);
        if (isAutoplayBlocked(error)) {
          setBlockedMessageId(messageId);
        } else {
          setErrorMessageId(messageId);
        }
      }
    },
    [courseId, enabled, ensureAudio, resolveUrl],
  );

  useEffect(() => {
    if (!enabled) {
      stop();
    }
  }, [enabled, stop]);

  useEffect(
    () => () => {
      generationRef.current += 1;
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
      }
      releaseObjectUrl();
    },
    [releaseObjectUrl],
  );

  return {
    prime,
    play,
    stop,
    activeMessageId,
    loadingMessageId,
    errorMessageId,
    blockedMessageId,
  };
}
