import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Film,
  Maximize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Video,
  X,
} from 'lucide-react';
import { MediaType } from '../types';
import { resolveMediaUrl } from '../utils/mediaStorage';

export interface MediaPlayerHandle {
  seekAndPlay: (timeSec: number) => void;
}

interface MediaPlayerProps {
  mediaType: MediaType;
  mediaUrl: string;
  durationSec: number;
  onActiveWordProgress?: (ratio: number | null) => void;
}

function extractYouTubeId(url: string): string | null {
  if (!url) return null;
  const patterns = [
    /youtube\.com\/watch\?v=([^&]+)/,
    /youtube\.com\/shorts\/([^?&/]+)/,
    /youtu\.be\/([^?&/]+)/,
    /youtube\.com\/embed\/([^?&/]+)/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m && m[1]) return m[1];
  }
  return null;
}

export const MediaPlayer = forwardRef<MediaPlayerHandle, MediaPlayerProps>(function MediaPlayer(
  { mediaType, mediaUrl, durationSec, onActiveWordProgress },
  ref
) {
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [resolvedUrl, setResolvedUrl] = useState<string>('');
  const [mediaLookupDone, setMediaLookupDone] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<0.75 | 1 | 1.25>(1);
  const [loopVideo, setLoopVideo] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalTime, setTotalTime] = useState(Math.max(3, durationSec || 5));
  const [isMiniMode, setIsMiniMode] = useState(false);
  const [miniDismissed, setMiniDismissed] = useState(false);
  const [anchorHeight, setAnchorHeight] = useState<number>(0);
  const [youtubeSeekState, setYoutubeSeekState] = useState<{
    startSec: number;
    nonce: number;
  } | null>(null);
  const [abRange, setAbRange] = useState<{ a: number | null; b: number | null }>({
    a: null,
    b: null,
  });

  const youtubeId = extractYouTubeId(mediaUrl);
  const hasUrl = Boolean(mediaUrl && mediaUrl.trim());
  const isVideoFile = hasUrl && !youtubeId && mediaType !== 'audio';

  useEffect(() => {
    let revokeFn: (() => void) | undefined;
    let cancelled = false;

    if (!mediaUrl) {
      setResolvedUrl('');
      setMediaLookupDone(true);
      return;
    }

    setMediaLookupDone(false);
    resolveMediaUrl(mediaUrl)
      .then(({ url, revoke }) => {
        if (cancelled) {
          revoke?.();
          return;
        }
        setResolvedUrl(url);
        setMediaLookupDone(true);
        revokeFn = revoke;
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedUrl('');
          setMediaLookupDone(true);
        }
      });

    return () => {
      cancelled = true;
      revokeFn?.();
    };
  }, [mediaUrl]);

  useEffect(() => {
    setTotalTime(Math.max(3, durationSec || 5));
    setIsPlaying(false);
    setCurrentTime(0);
    setIsMiniMode(false);
    setMiniDismissed(false);
    setYoutubeSeekState(null);
    setAbRange({ a: null, b: null });
  }, [mediaUrl, durationSec]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.playbackRate = speed;
  }, [speed]);

  // Switch cleanly between inline large player and floating mini popup on scroll
  useEffect(() => {
    if (!hasUrl) {
      setIsMiniMode(false);
      return;
    }

    const updateMiniState = () => {
      const anchorEl = anchorRef.current;
      if (!anchorEl) return;

      const rect = anchorEl.getBoundingClientRect();
      const scrollY = window.scrollY || window.pageYOffset || 0;

      // Return to large inline mode when scrolled back near the top of the page
      if (scrollY <= 80 || rect.top >= 72) {
        setIsMiniMode(false);
        setMiniDismissed(false);
        return;
      }

      // Enter mini-popup mode once the inline player scrolls past the top header
      if (rect.bottom < 88) {
        setIsMiniMode((prev) => {
          if (!prev && sectionRef.current) {
            setAnchorHeight(sectionRef.current.offsetHeight);
          }
          return true;
        });
      }
    };

    updateMiniState();
    window.addEventListener('scroll', updateMiniState, { passive: true });
    window.addEventListener('resize', updateMiniState, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateMiniState);
      window.removeEventListener('resize', updateMiniState);
    };
  }, [hasUrl]);

  useImperativeHandle(
    ref,
    () => ({
      seekAndPlay: (timeSec: number) => {
        // If user previously closed the mini popup while scrolled down, bring it back for playback
        setMiniDismissed(false);

        if (youtubeId) {
          setYoutubeSeekState({
            startSec: Math.max(0, Math.floor(timeSec)),
            nonce: Date.now(),
          });
          return;
        }

        const mediaEl = videoRef.current;
        if (!mediaEl) return;
        const maxDuration =
          Number.isFinite(mediaEl.duration) && mediaEl.duration > 0
            ? mediaEl.duration
            : totalTime;
        const clamped = Math.max(0, Math.min(maxDuration, timeSec));
        mediaEl.currentTime = clamped;
        setCurrentTime(clamped);
        mediaEl.playbackRate = speed;
        mediaEl
          .play()
          .then(() => setIsPlaying(true))
          .catch(() => setIsPlaying(false));
      },
    }),
    [youtubeId, totalTime, speed]
  );

  const handleTogglePlay = () => {
    const mediaEl = videoRef.current;
    if (!mediaEl) return;

    if (isPlaying) {
      mediaEl.pause();
      setIsPlaying(false);
    } else {
      mediaEl.playbackRate = speed;
      mediaEl
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handleMediaTimeUpdate = (el: HTMLMediaElement) => {
    const t = el.currentTime;
    setCurrentTime(t);
    if (el.duration && !Number.isNaN(el.duration)) {
      setTotalTime(el.duration);
      onActiveWordProgress?.(t / el.duration);
    }
    if (abRange.a !== null && abRange.b !== null && t >= abRange.b) {
      el.currentTime = abRange.a;
      if (!isPlaying) el.play().catch(() => {});
    }
  };

  const handleSeek = (nextSec: number) => {
    setCurrentTime(nextSec);
    if (videoRef.current) videoRef.current.currentTime = nextSec;
  };

  const handleMarkA = () => {
    setAbRange((prev) => ({
      a: prev.a !== null ? null : Number(currentTime.toFixed(1)),
      b: prev.a !== null ? null : prev.b,
    }));
  };

  const handleMarkB = () => {
    if (abRange.a === null) {
      setAbRange({ a: 0, b: Number(Math.max(1.5, currentTime).toFixed(1)) });
    } else if (abRange.b !== null) {
      setAbRange((prev) => ({ ...prev, b: null }));
    } else {
      const bVal = Math.max(abRange.a + 0.8, Number(currentTime.toFixed(1)));
      setAbRange({ a: abRange.a, b: Math.min(totalTime, bVal) });
    }
  };

  const formatTime = (sec: number) => {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem.toString().padStart(2, '0')}`;
  };

  // Empty video slot state (no uploaded clip yet)
  if (!hasUrl) {
    return (
      <section
        ref={sectionRef}
        aria-label="짧은 영상 플레이어"
        className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-6 flex flex-col sm:flex-row items-center justify-between gap-4"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-[var(--bg-mint-soft)] text-[var(--color-primary)] flex items-center justify-center shrink-0">
            <Video className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              짧은 영상 클립 공간
            </p>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              등록된 영상이 없습니다. 관리자 스튜디오에서 짧은 영상(MP4, 300MB 이하)이나 유튜브 쇼츠 링크를 업로드할 수 있습니다.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const youtubeEmbedSrc = youtubeId
    ? youtubeSeekState
      ? `https://www.youtube.com/embed/${youtubeId}?rel=0&start=${youtubeSeekState.startSec}&autoplay=1&v=${youtubeSeekState.nonce}`
      : `https://www.youtube.com/embed/${youtubeId}?rel=0`
    : '';

  const showFloatingMini = isMiniMode && !miniDismissed;

  return (
    <div
      ref={anchorRef}
      className="relative"
      style={isMiniMode && anchorHeight > 0 ? { minHeight: `${anchorHeight}px` } : undefined}
    >
      {/* Inline placeholder while video is docked in floating mini popup */}
      {isMiniMode && (
        <div
          style={anchorHeight > 0 ? { minHeight: `${anchorHeight}px` } : undefined}
          className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]/50 px-5 py-8 flex flex-col items-center justify-center gap-2 text-center"
        >
          <Film className="w-5 h-5 text-[var(--color-primary)]" />
          <p className="text-xs sm:text-sm font-semibold text-[var(--text-secondary)]">
            {miniDismissed
              ? '영상 팝업이 숨겨져 있습니다.'
              : '우측 하단 작은 팝업 화면으로 영상을 재생 중입니다.'}
          </p>
          {miniDismissed && (
            <button
              type="button"
              onClick={() => setMiniDismissed(false)}
              className="px-3 py-1.5 rounded-lg bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-xs font-semibold cursor-pointer"
            >
              작은 팝업 다시 열기
            </button>
          )}
        </div>
      )}

      {/* Single persistent player container (switches CSS between inline large & floating mini without unmounting video) */}
      <section
        ref={sectionRef}
        aria-label="짧은 영상 학습 플레이어"
        className={
          showFloatingMini
            ? 'fixed bottom-16 sm:bottom-5 right-3 sm:right-5 z-40 w-[240px] sm:w-[320px] rounded-xl border border-[var(--color-primary)]/40 bg-[var(--bg-surface)] overflow-hidden shadow-2xl transition-shadow'
            : isMiniMode && miniDismissed
            ? 'hidden'
            : 'rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden shadow-sm'
        }
      >
        {/* Top Bar (Video Only — no subtitles) */}
        <div
          className={
            showFloatingMini
              ? 'px-3 py-2 bg-[var(--bg-mint-soft)]/80 border-b border-[var(--border-hairline)] flex items-center justify-between gap-2'
              : 'px-4 sm:px-6 py-3 bg-[var(--bg-mint-soft)]/50 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3'
          }
        >
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)] truncate">
            <Film className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
            <span className="truncate">
              {showFloatingMini
                ? '미니 영상'
                : youtubeId
                ? '유튜브 / 쇼츠 영상'
                : '짧은 영상 클립'}
            </span>
          </div>

          {showFloatingMini && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                title="큰 화면으로 돌아가기"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--color-primary)] hover:border-[var(--color-primary)] cursor-pointer"
              >
                <Maximize2 className="w-3 h-3" />
                <span>큰 화면</span>
              </button>
              <button
                type="button"
                title="팝업 잠시 숨기기"
                aria-label="미니 영상 팝업 닫기"
                onClick={() => setMiniDismissed(true)}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Pure Video / YouTube Stage */}
        {youtubeId ? (
          <div className="bg-black aspect-video w-full">
            <iframe
              key={youtubeSeekState ? `${youtubeId}-${youtubeSeekState.nonce}` : youtubeId}
              src={youtubeEmbedSrc}
              title="태국어 학습 짧은 영상"
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : isVideoFile && resolvedUrl ? (
          <div
            className={
              showFloatingMini
                ? 'bg-black relative aspect-video w-full flex items-center justify-center'
                : 'bg-black relative aspect-video max-h-[440px] w-full flex items-center justify-center'
            }
          >
            <video
              ref={videoRef}
              src={resolvedUrl}
              playsInline
              loop={loopVideo}
              onClick={handleTogglePlay}
              onPlay={() => setIsPlaying(true)}
              onPause={() => setIsPlaying(false)}
              onTimeUpdate={(e) => handleMediaTimeUpdate(e.currentTarget)}
              onLoadedMetadata={(e) => {
                if (e.currentTarget.duration && !Number.isNaN(e.currentTarget.duration)) {
                  setTotalTime(e.currentTarget.duration);
                }
              }}
              onEnded={() => {
                if (!loopVideo) {
                  setIsPlaying(false);
                  onActiveWordProgress?.(null);
                }
              }}
              className="w-full h-full object-contain cursor-pointer"
            />
          </div>
        ) : isVideoFile && mediaLookupDone && mediaUrl.startsWith('idb://') ? (
          <div className="bg-[var(--bg-surface-alt)]/50 px-5 py-8 text-center space-y-1.5">
            <p className="text-sm font-bold text-[var(--text-primary)]">
              이 브라우저에 업로드된 영상 파일이 없습니다
            </p>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
              직접 업로드한 영상은 업로드한 브라우저에만 저장되므로 Netlify 등 다른 도메인에서는 자동으로 옮겨지지 않습니다. 관리자 스튜디오에서 유튜브/외부 MP4 링크를 입력하거나 이 페이지에서 영상을 다시 업로드해 주세요.
            </p>
          </div>
        ) : null}

        {/* Playback Controls for Uploaded / Direct Video */}
        {!youtubeId && resolvedUrl && (
          showFloatingMini ? (
            <div className="px-2.5 py-2 flex items-center gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? '일시정지' : '재생'}
                className="p-1.5 rounded-md bg-[var(--color-primary)] text-white hover:opacity-90 cursor-pointer shrink-0"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <input
                type="range"
                aria-label="미니 영상 재생 위치"
                min={0}
                max={totalTime}
                step={0.1}
                value={currentTime}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="flex-1 h-1 accent-[var(--color-primary)] cursor-pointer rounded-lg min-w-0"
              />
              <span className="text-[10px] font-mono tabular-nums text-[var(--text-muted)] shrink-0">
                {formatTime(currentTime)}
              </span>
            </div>
          ) : (
            <div className="p-4 sm:px-6 sm:py-4 space-y-3 border-t border-[var(--border-hairline)]">
              <div className="flex items-center gap-3">
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] w-9">
                  {formatTime(currentTime)}
                </span>
                <input
                  type="range"
                  aria-label="영상 재생 위치"
                  min={0}
                  max={totalTime}
                  step={0.1}
                  value={currentTime}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  className="flex-1 h-1.5 accent-[var(--color-primary)] cursor-pointer rounded-lg"
                />
                <span className="text-xs font-mono tabular-nums text-[var(--text-muted)] w-9 text-right">
                  {formatTime(totalTime)}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:opacity-90 cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>{isPlaying ? '일시정지' : '영상 재생'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSeek(0)}
                    title="처음으로"
                    aria-label="처음으로 되감기"
                    className="p-2 rounded-lg border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 bg-[var(--bg-surface-alt)] p-1 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setLoopVideo((prev) => !prev)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        loopVideo
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Repeat className="w-3.5 h-3.5" />
                      <span>반복 재생</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkA}
                      className={`px-2 py-1 rounded-md text-xs font-mono tabular-nums cursor-pointer ${
                        abRange.a !== null
                          ? 'bg-[var(--color-accent)] text-[#2F3438] font-semibold'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {abRange.a !== null ? `A ${abRange.a}s` : '구간 A'}
                    </button>
                    <button
                      type="button"
                      onClick={handleMarkB}
                      className={`px-2 py-1 rounded-md text-xs font-mono tabular-nums cursor-pointer ${
                        abRange.b !== null
                          ? 'bg-[var(--color-accent)] text-[#2F3438] font-semibold'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {abRange.b !== null ? `B ${abRange.b}s` : '구간 B'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1 bg-[var(--bg-surface-alt)] p-1 rounded-lg">
                    {([0.75, 1, 1.25] as const).map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setSpeed(rate)}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono tabular-nums cursor-pointer ${
                          speed === rate
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-semibold shadow-xs'
                            : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        {rate.toFixed(rate === 1 ? 1 : 2)}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )
        )}
      </section>
    </div>
  );
});
