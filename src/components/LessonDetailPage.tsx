import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Plus,
  Share2,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LessonPost } from '../types';
import { formatTimeline } from '../utils/timecode';
import { MediaPlayer, MediaPlayerHandle } from './MediaPlayer';
import { CategoryMotif, LessonThumbnail } from './ScrapbookArt';

interface LessonDetailPageProps {
  lesson: LessonPost;
  onBack: () => void;
  onSelectLesson: (slug: string) => void;
}

export function LessonDetailPage({
  lesson,
  onBack,
  onSelectLesson,
}: LessonDetailPageProps) {
  const {
    lessons,
    siteConfig,
    progress,
    incrementViews,
    toggleBookmarkLesson,
    toggleCompleteLesson,
    toggleSaveVocab,
    isVocabSaved,
    showToast,
    speakingKey,
    speakAiThai,
    stopAllAudio,
  } = useApp();

  const mediaPlayerRef = useRef<MediaPlayerHandle | null>(null);
  const [showKoreanPron, setShowKoreanPron] = useState(true);
  const [activeVocabId, setActiveVocabId] = useState<string | null>(null);
  const [activeTimelineKey, setActiveTimelineKey] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    setActiveTimelineKey(null);
    incrementViews(lesson.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);

  const publishedLessons = useMemo(
    () => lessons.filter((l) => l.status === 'published'),
    [lessons]
  );

  const currentIdx = publishedLessons.findIndex((l) => l.id === lesson.id);
  const prevLesson = currentIdx > 0 ? publishedLessons[currentIdx - 1] : null;
  const nextLesson =
    currentIdx >= 0 && currentIdx < publishedLessons.length - 1
      ? publishedLessons[currentIdx + 1]
      : null;

  const isBookmarked = progress.bookmarkedLessonIds.includes(lesson.id);
  const isCompleted = progress.completedLessonIds.includes(lesson.id);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}#lesson/${lesson.seo.slug || lesson.id}`
      : '';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('학습 링크가 클립보드에 복사되었습니다.');
      setShareOpen(false);
    } catch {
      showToast('링크 복사를 지원하지 않는 환경입니다.', 'info');
    }
  };

  const handleShareX = () => {
    const text = encodeURIComponent(
      `[태국어익히기] ${lesson.thaiSentence}\n"${lesson.koreanTranslation}" - ${lesson.sourceWork}`
    );
    const url = encodeURIComponent(shareUrl);
    const popupUrl = `https://twitter.com/intent/tweet?text=${text}&url=${url}`;
    const link = document.createElement('a');
    link.href = popupUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    setShareOpen(false);
  };

  const handleKakaoStyleShare = async () => {
    const cardCopy = `[태국어익히기 오늘의 학습]\n${lesson.category === 'drama' ? '🎬' : '🎵'} ${lesson.sourceWork} (${lesson.sceneOrSongGroup})\n🇹🇭 ${lesson.thaiSentence}\n🔊 [${lesson.koreanPronunciation}]\n🇰🇷 ${lesson.koreanTranslation}\n🔗 ${shareUrl}`;
    try {
      await navigator.clipboard.writeText(cardCopy);
      showToast('카카오톡 공유용 학습 카드 텍스트가 복사되었습니다!');
      setShareOpen(false);
    } catch {
      showToast('클립보드 복사를 진행할 수 없습니다.', 'info');
    }
  };

  const isDramaWithScript =
    lesson.category === 'drama' &&
    lesson.dialogueLines &&
    lesson.dialogueLines.length > 0;

  const isSongWithAlphabet =
    lesson.category === 'song' &&
    lesson.lyricStanzas &&
    lesson.lyricStanzas.length > 0;

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 pb-24 sm:pb-14 space-y-8">
      {/* Top Breadcrumb & Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{lesson.category === 'drama' ? '드라마 대사 게시판' : '노래 가사 게시판'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2 relative">
          <button
            type="button"
            onClick={() => toggleCompleteLesson(lesson.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              isCompleted
                ? 'bg-[var(--color-primary)] text-white'
                : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--color-primary)]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isCompleted ? '학습 완료됨' : '학습 완료 체크'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleBookmarkLesson(lesson.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              isBookmarked
                ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] border border-[var(--color-primary)]/40'
                : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:border-[var(--color-primary)]'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
            <span>{isBookmarked ? '북마크 저장됨' : '북마크'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShareOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>공유</span>
            </button>

            {shareOpen && (
              <div className="absolute right-0 mt-2 w-64 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-lg p-3 z-30 space-y-2">
                <p className="text-xs font-semibold text-[var(--text-primary)] px-1">
                  학습 카드 공유하기
                </p>
                <button
                  type="button"
                  onClick={handleKakaoStyleShare}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[#FEE500] text-[#191919] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 fill-current" />
                  <span>카카오톡 스타일 카드 복사</span>
                </button>
                <button
                  type="button"
                  onClick={handleShareX}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[var(--bg-surface-alt)] text-[var(--text-primary)] text-xs font-medium hover:bg-[var(--bg-mint-soft)] transition-colors cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                  <span>X (트위터)에 공유</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg bg-[var(--bg-surface-alt)] text-[var(--text-primary)] text-xs font-medium hover:bg-[var(--bg-mint-soft)] transition-colors cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  <span>페이지 링크 복사</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Article Header */}
      <header className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
            <CategoryMotif
              category={lesson.category}
              size={18}
              className="text-[var(--color-primary)]"
            />
            <span>{lesson.category === 'drama' ? '드라마 대사 · 회화 학습' : '노래 가사 · 알파벳 학습'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[var(--text-primary)]">{lesson.sourceWork}</span>
            {lesson.sceneOrSongGroup && (
              <>
                <span aria-hidden="true">·</span>
                <span>{lesson.sceneOrSongGroup}</span>
              </>
            )}
            {lesson.subSectionLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>{lesson.subSectionLabel}</span>
              </>
            )}
          </div>

          <h1
            className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-snug"
            style={{ textWrap: 'balance' }}
          >
            {lesson.title}
          </h1>

          {lesson.tags.length > 0 && (
            <p className="text-xs text-[var(--text-muted)]">
              {lesson.tags.map((t) => `#${t}`).join('  ')}
              <span aria-hidden="true" className="mx-2">·</span>
              <span className="tabular-nums">조회 {lesson.views.toLocaleString()}</span>
            </p>
          )}
        </div>

        <div className="md:col-span-5">
          <div className="relative rounded-xl bg-[var(--bg-surface)] p-2.5 border border-[var(--border-hairline)] shadow-xs">
            <div
              aria-hidden="true"
              className="washi-tape absolute -top-2 left-1/2 -translate-x-1/2 w-16 h-4 -rotate-2 rounded-xs z-10"
            />
            <div className="aspect-[16/10] rounded-lg overflow-hidden">
              <LessonThumbnail
                src={lesson.thumbnailUrl || siteConfig.defaultThumbnailUrl}
                alt={lesson.title}
                category={lesson.category}
                title={lesson.sourceWork}
                thaiPreview={lesson.thaiSentence}
              />
            </div>
          </div>
        </div>
      </header>

      {/* Part 1: Short Video Player (Video only, no subtitles) */}
      <MediaPlayer
        ref={mediaPlayerRef}
        mediaType={lesson.mediaType}
        mediaUrl={lesson.mediaUrl}
        durationSec={lesson.mediaDurationSec}
      />

      {/* ========================================================= */}
      {/* DRAMA SPECIALIZED VIEW: Multi-Line Word-Aligned Dialogue  */}
      {/* ========================================================= */}
      {isDramaWithScript && (
        <section aria-label="장면별 대사 단어 정렬 학습" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                장면 대사별 단어 &amp; 회화 학습
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                각 대사의 태국어 단어 블록이나 스피커 버튼을 눌러 발음과 구어체 어감을 익혀보세요.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowKoreanPron((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                showKoreanPron
                  ? 'bg-[var(--bg-mint-soft)] border-[var(--color-primary)]/40 text-[var(--color-primary)] font-semibold'
                  : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
              }`}
            >
              한글 발음 {showKoreanPron ? '표시' : '숨김'}
            </button>
          </div>

          <div className="space-y-4">
            {lesson.dialogueLines!.map((line) => {
              const hasTimeline =
                typeof line.startTimeSec === 'number' &&
                !Number.isNaN(line.startTimeSec) &&
                line.startTimeSec >= 0;
              const lineKey = `line-${line.id}`;
              const isLineActive = activeTimelineKey === lineKey;
              return (
              <div
                key={line.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4 shadow-xs"
              >
                {/* Line Top: Speaker + Full Translation + Timeline Video Play */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-hairline)]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-md bg-[#2F3438] text-white text-xs font-bold">
                      {line.speaker}
                    </span>
                    <p className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                      “{line.translation}”
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={!hasTimeline}
                    title={
                      hasTimeline
                        ? `영상 ${formatTimeline(line.startTimeSec)} 구간부터 재생`
                        : '설정된 영상 타임라인이 없습니다'
                    }
                    onClick={() => {
                      if (!hasTimeline) return;
                      if (!lesson.mediaUrl || !lesson.mediaUrl.trim()) {
                        showToast('이 게시물에 연결된 영상이 없습니다.', 'info');
                        return;
                      }
                      stopAllAudio();
                      setActiveTimelineKey(lineKey);
                      mediaPlayerRef.current?.seekAndPlay(line.startTimeSec!);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors shrink-0 ${
                      !hasTimeline
                        ? 'bg-neutral-200/80 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 border border-[var(--border-hairline)] cursor-not-allowed'
                        : isLineActive
                        ? 'bg-[var(--color-primary)] text-white cursor-pointer'
                        : 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] hover:opacity-85 cursor-pointer'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>
                      {hasTimeline
                        ? `대사 사운드 · ${formatTimeline(line.startTimeSec)}`
                        : '대사 사운드'}
                    </span>
                  </button>
                </div>

                {/* Interlinear Word-by-Word Alignment Grid */}
                <div className="flex flex-wrap items-stretch gap-2.5">
                  {line.wordTokens.map((token) => {
                    const tokenKey = `token-${line.id}-${token.id}`;
                    const isTokenSpeaking = speakingKey === tokenKey;
                    return (
                      <button
                        key={token.id}
                        type="button"
                        onClick={() =>
                          speakAiThai(
                            token.thai.replace(/['".!?]/g, ''),
                            'word',
                            tokenKey,
                            0.9
                          )
                        }
                        title="클릭해서 AI 단어 발음 듣기"
                        className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between min-w-[78px] group ${
                          isTokenSpeaking
                            ? 'bg-[var(--bg-mint-soft)] border-[var(--color-primary)]'
                            : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] hover:border-[var(--color-primary)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          {showKoreanPron ? (
                            <span className="text-[11px] font-medium text-[var(--color-primary)]">
                              {token.koreanPron}
                            </span>
                          ) : (
                            <span />
                          )}
                          {isTokenSpeaking ? (
                            <Loader2 className="w-3 h-3 animate-spin text-[var(--color-primary)] shrink-0" />
                          ) : (
                            <Volume2 className="w-3 h-3 text-[var(--text-muted)] group-hover:text-[var(--color-primary)] shrink-0" />
                          )}
                        </div>
                        <span className="font-thai text-lg sm:text-xl font-semibold text-[var(--text-primary)] my-0.5">
                          {token.thai}
                        </span>
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          {token.meaning}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Literal translation or line nuance notes */}
                {(line.literalTranslation || line.notes.length > 0) && (
                  <div className="pt-2.5 border-t border-[var(--border-hairline)] space-y-1 text-xs text-[var(--text-secondary)]">
                    {line.literalTranslation && (
                      <p>
                        <span className="font-semibold text-[var(--text-primary)] mr-1.5">
                          직역:
                        </span>
                        {line.literalTranslation}
                      </p>
                    )}
                    {line.notes.map((n, i) => (
                      <p key={i} className="text-[var(--text-secondary)]">
                        <span className="text-[var(--color-primary)] font-semibold mr-1">*</span>
                        {n}
                      </p>
                    ))}
                  </div>
                )}
              </div>
              );
            })}
          </div>

          {/* Reference Table (e.g. 태국어 1인칭 비교표) */}
          {lesson.referenceTable && (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 bg-[var(--bg-mint-soft)]/60 border-b border-[var(--border-hairline)]">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {lesson.referenceTable.title}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]/50 text-[var(--text-muted)]">
                      {lesson.referenceTable.columns.map((col, i) => (
                        <th key={i} className="py-2.5 px-4 font-semibold">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-hairline)]">
                    {lesson.referenceTable.rows.map((row, i) => (
                      <tr key={i} className="hover:bg-[var(--bg-surface-alt)]/30">
                        <td className="py-2.5 px-4 font-semibold text-[var(--color-primary)] whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-2.5 px-4 text-[var(--text-primary)]">{row.tone}</td>
                        <td className="py-2.5 px-4 text-[var(--text-secondary)]">{row.usage}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ========================================================= */}
      {/* SONG SPECIALIZED VIEW: Thai Alphabet Breakdown Matrix     */}
      {/* ========================================================= */}
      {isSongWithAlphabet && (
        <section aria-label="가사별 태국어 알파벳 분해 학습" className="space-y-6">
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              가사별 태국어 알파벳(자음·모음·성조) 분해표
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
              각 단어 셀을 클릭하면 발음을 들으며 자음·모음·성조 조합 원리를 익힐 수 있습니다.
            </p>
          </div>

          <div className="space-y-6">
            {lesson.lyricStanzas!.map((stanza, sIdx) => {
              const hasTimeline =
                typeof stanza.startTimeSec === 'number' &&
                !Number.isNaN(stanza.startTimeSec) &&
                stanza.startTimeSec >= 0;
              const stanzaKey = `stanza-${stanza.id}`;
              const isStanzaActive = activeTimelineKey === stanzaKey;
              return (
              <div
                key={stanza.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden shadow-xs"
              >
                {/* Stanza Header */}
                <div className="px-5 py-4 bg-[var(--bg-mint-soft)]/50 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-thai text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                      {stanza.thaiLine}
                    </p>
                    <p className="text-xs sm:text-sm text-[var(--color-primary)] font-medium mt-0.5">
                      [{stanza.koreanPronunciation}]
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!hasTimeline}
                    title={
                      hasTimeline
                        ? `영상 ${formatTimeline(stanza.startTimeSec)} 구간부터 재생`
                        : '설정된 영상 타임라인이 없습니다'
                    }
                    onClick={() => {
                      if (!hasTimeline) return;
                      if (!lesson.mediaUrl || !lesson.mediaUrl.trim()) {
                        showToast('이 게시물에 연결된 영상이 없습니다.', 'info');
                        return;
                      }
                      stopAllAudio();
                      setActiveTimelineKey(stanzaKey);
                      mediaPlayerRef.current?.seekAndPlay(stanza.startTimeSec!);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                      !hasTimeline
                        ? 'bg-neutral-200/80 dark:bg-neutral-800 text-neutral-400 dark:text-neutral-500 border border-[var(--border-hairline)] cursor-not-allowed'
                        : isStanzaActive
                        ? 'bg-[var(--color-primary)] text-white cursor-pointer'
                        : 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] hover:opacity-85 cursor-pointer border border-[var(--color-primary)]/30'
                    }`}
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>
                      {hasTimeline
                        ? `대사 사운드 · ${formatTimeline(stanza.startTimeSec)}`
                        : `${sIdx + 1}절 사운드`}
                    </span>
                  </button>
                </div>

                {/* Alphabet Breakdown Matrix Table */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-center min-w-[600px]">
                    <thead>
                      <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-surface-alt)]/40">
                        <th className="py-2.5 px-3 text-xs font-semibold text-[var(--text-muted)] w-20 text-left">
                          단어
                        </th>
                        {stanza.cells.map((cell) => {
                          const cellKey = `cell-${stanza.id}-${cell.id}`;
                          const isCellSpeaking = speakingKey === cellKey;
                          return (
                            <th key={cell.id} className="py-2.5 px-2.5 border-l border-[var(--border-hairline)]">
                              <button
                                type="button"
                                onClick={() => speakAiThai(cell.thaiWord, 'word', cellKey, 0.88)}
                                className={`w-full py-1 px-2 rounded-md transition-colors cursor-pointer group ${
                                  isCellSpeaking
                                    ? 'bg-[var(--bg-mint-soft)]'
                                    : 'hover:bg-[var(--bg-mint-soft)]'
                                }`}
                                title="클릭하여 AI 발음 듣기"
                              >
                                <span className="inline-flex items-center justify-center gap-1 font-thai text-xl font-bold text-[var(--text-primary)]">
                                  <span>{cell.thaiWord}</span>
                                  {isCellSpeaking ? (
                                    <Loader2 className="w-3 h-3 animate-spin text-[var(--color-primary)]" />
                                  ) : (
                                    <Volume2 className="w-3 h-3 text-[var(--text-muted)] opacity-60 group-hover:opacity-100 group-hover:text-[var(--color-primary)]" />
                                  )}
                                </span>
                                <span className="block text-xs font-semibold text-[var(--color-primary)] mt-0.5">
                                  {cell.koreanPron}
                                </span>
                              </button>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody className="text-xs divide-y divide-[var(--border-hairline)]">
                      <tr>
                        <th className="py-3 px-3 font-semibold text-[var(--text-muted)] bg-[var(--bg-surface-alt)]/30 text-left">
                          자음
                        </th>
                        {stanza.cells.map((cell) => (
                          <td
                            key={cell.id}
                            className="py-3 px-2.5 border-l border-[var(--border-hairline)] text-[var(--text-primary)] font-medium align-top"
                          >
                            {cell.consonants}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-3 px-3 font-semibold text-[var(--text-muted)] bg-[var(--bg-surface-alt)]/30 text-left">
                          모음·성조
                        </th>
                        {stanza.cells.map((cell) => (
                          <td
                            key={cell.id}
                            className="py-3 px-2.5 border-l border-[var(--border-hairline)] text-[var(--text-secondary)] align-top"
                          >
                            {cell.vowelsAndTones}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <th className="py-3 px-3 font-semibold text-[var(--text-muted)] bg-[var(--bg-surface-alt)]/30 text-left">
                          해석
                        </th>
                        {stanza.cells.map((cell) => (
                          <td
                            key={cell.id}
                            className="py-3 px-2.5 border-l border-[var(--border-hairline)] text-[var(--text-primary)] font-semibold align-top"
                          >
                            {cell.meaning}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Stanza Translation & Notes */}
                <div className="px-5 py-3.5 bg-[var(--bg-kraft)]/30 border-t border-[var(--border-hairline)] space-y-1.5">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    ▶ {stanza.translation}
                  </p>
                  {stanza.notes.map((n, i) => (
                    <p key={i} className="text-xs text-[var(--text-secondary)]">
                      {n}
                    </p>
                  ))}
                </div>
              </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Part 2: Korean Vocabulary Cards */}
      <section aria-label="핵심 단어 설명" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            핵심 어휘 카드 (내 단어장 저장)
          </h2>
          <span className="text-xs text-[var(--text-muted)] tabular-nums">
            총 {lesson.vocabList.length}개 단어
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {lesson.vocabList.map((vocab) => {
            const saved = isVocabSaved(vocab.id);
            const highlighted = activeVocabId === vocab.id;
            return (
              <div
                key={vocab.id}
                onClick={() => setActiveVocabId(vocab.id)}
                className={`rounded-xl border p-4 sm:p-5 transition-all space-y-3 ${
                  highlighted
                    ? 'bg-[var(--bg-mint-soft)]/70 border-[var(--color-primary)] shadow-sm'
                    : 'bg-[var(--bg-surface)] border-[var(--border-hairline)]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-thai text-2xl font-bold text-[var(--text-primary)]">
                        {vocab.thai}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">{vocab.pos}</span>
                    </div>
                    <p className="text-xs font-medium text-[var(--color-primary)] mt-0.5">
                      {vocab.koreanPronunciation} · {vocab.romanization}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`${vocab.thai} AI 발음 듣기`}
                      onClick={(e) => {
                        e.stopPropagation();
                        speakAiThai(vocab.thai, 'word', `vocab-${vocab.id}`, 0.9);
                      }}
                      className={`p-2 rounded-lg transition-colors cursor-pointer ${
                        speakingKey === `vocab-${vocab.id}`
                          ? 'text-[var(--color-primary)] bg-[var(--bg-mint-soft)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--bg-surface-alt)]'
                      }`}
                    >
                      {speakingKey === `vocab-${vocab.id}` ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Volume2 className="w-4 h-4" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSaveVocab(lesson, vocab);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        saved
                          ? 'bg-[var(--color-primary)] text-white'
                          : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {saved ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      <span>{saved ? '저장됨' : '단어장'}</span>
                    </button>
                  </div>
                </div>

                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  {vocab.meaning}
                </p>

                {vocab.exampleThai && (
                  <div className="pt-2.5 border-t border-[var(--border-hairline)] flex items-start justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <p className="font-thai text-sm text-[var(--text-primary)]">
                        {vocab.exampleThai}
                      </p>
                      <p className="text-[var(--text-secondary)]">{vocab.exampleKorean}</p>
                    </div>
                    <button
                      type="button"
                      aria-label="예문 AI 발음 듣기"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakAiThai(vocab.exampleThai, 'line', `v-ex-${vocab.id}`, 0.95);
                      }}
                      className={`p-1.5 rounded-md cursor-pointer shrink-0 transition-colors ${
                        speakingKey === `v-ex-${vocab.id}`
                          ? 'text-[var(--color-primary)] bg-[var(--bg-mint-soft)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--color-primary)]'
                      }`}
                    >
                      {speakingKey === `v-ex-${vocab.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Volume2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Part 4: Korean Sentence Translation */}
      <section
        aria-label="한국어 문장 번역"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-kraft)]/45 p-6 sm:p-8 space-y-4"
      >
        <h2 className="text-sm font-bold text-[var(--text-primary)]">
          한국어 문장 번역
        </h2>
        <blockquote className="space-y-3">
          <p className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] leading-snug">
            “{lesson.koreanTranslation}”
          </p>
          {lesson.literalTranslation && (
            <div className="pt-3 border-t border-[var(--border-hairline)] text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              <span className="font-semibold text-[var(--text-primary)] mr-2">직역 어순 이해:</span>
              <span>{lesson.literalTranslation}</span>
            </div>
          )}
        </blockquote>
      </section>

      {/* Part 5: Teacher's Grammar Notes */}
      <section aria-label="선생님의 핵심 문법 노트" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <CategoryMotif
            category="grammar"
            size={26}
            className="text-[var(--color-primary)]"
          />
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            선생님의 핵심 문법 · 발음 노트
          </h2>
        </div>

        <div className="space-y-4">
          {lesson.grammarNotes.map((note, idx) => (
            <article
              key={note.id}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-3 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  포인트 {idx + 1}. {note.title}
                </h3>
                {note.highlightToken && (
                  <span className="font-thai text-base font-semibold text-[var(--color-primary)] bg-[var(--bg-mint-soft)] px-2.5 py-0.5 rounded-md">
                    {note.highlightToken}
                  </span>
                )}
              </div>

              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {note.summary}
              </p>

              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {note.detail}
              </p>

              {note.exampleThai && (
                <div className="mt-2 p-3.5 rounded-lg bg-[var(--bg-surface-alt)] flex items-center justify-between gap-3">
                  <div>
                    <p className="font-thai text-base font-semibold text-[var(--text-primary)]">
                      {note.exampleThai}
                    </p>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                      {note.exampleKorean}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="문법 예문 AI 듣기"
                    onClick={() =>
                      speakAiThai(note.exampleThai, 'line', `g-ex-${note.id}`, 0.95)
                    }
                    className={`p-2 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                      speakingKey === `g-ex-${note.id}`
                        ? 'bg-[var(--bg-mint-soft)] border-[var(--color-primary)] text-[var(--color-primary)]'
                        : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--color-primary)] hover:opacity-80'
                    }`}
                  >
                    {speakingKey === `g-ex-${note.id}` ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      </section>

      {/* Previous / Next Lesson Navigation */}
      <nav
        aria-label="이전 및 다음 학습 이동"
        className="pt-6 border-t border-[var(--border-hairline)] grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        {prevLesson ? (
          <button
            type="button"
            onClick={() => onSelectLesson(prevLesson.seo.slug || prevLesson.id)}
            className="text-left p-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--color-primary)] transition-colors cursor-pointer"
          >
            <span className="text-xs text-[var(--text-muted)] flex items-center gap-1">
              <ArrowLeft className="w-3.5 h-3.5" /> 이전 학습
            </span>
            <p className="text-sm font-semibold text-[var(--text-primary)] mt-1 line-clamp-1">
              {prevLesson.title}
            </p>
            <p className="font-thai text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-1">
              {prevLesson.thaiSentence}
            </p>
          </button>
        ) : (
          <div />
        )}

        {nextLesson && (
          <button
            type="button"
            onClick={() => onSelectLesson(nextLesson.seo.slug || nextLesson.id)}
            className="text-left sm:text-right p-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] hover:border-[var(--color-primary)] transition-colors cursor-pointer"
          >
            <span className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1 sm:justify-end">
              다음 학습 <ArrowRight className="w-3.5 h-3.5" />
            </span>
            <p className="text-sm font-semibold text-[var(--text-primary)] mt-1 line-clamp-1">
              {nextLesson.title}
            </p>
            <p className="font-thai text-xs text-[var(--text-secondary)] mt-0.5 line-clamp-1">
              {nextLesson.thaiSentence}
            </p>
          </button>
        )}
      </nav>

      {/* Mobile Compact Bottom Learning Bar */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-md px-4 py-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => toggleBookmarkLesson(lesson.id)}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg border text-xs font-semibold ${
            isBookmarked
              ? 'bg-[var(--bg-mint-soft)] border-[var(--color-primary)] text-[var(--color-primary)]'
              : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
          }`}
        >
          <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
          <span>{isBookmarked ? '북마크 저장됨' : '북마크'}</span>
        </button>
        <button
          type="button"
          onClick={() => toggleCompleteLesson(lesson.id)}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg border text-xs font-semibold ${
            isCompleted
              ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-white'
              : 'border-[var(--border-hairline)] text-[var(--text-secondary)]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isCompleted ? '학습 완료됨' : '학습 완료 체크'}</span>
        </button>
      </div>
    </main>
  );
}
