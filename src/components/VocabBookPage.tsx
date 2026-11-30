import React, { useState } from 'react';
import { Bookmark, CheckCircle2, Eye, EyeOff, Loader2, Trash2, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CategoryMotif, LessonThumbnail } from './ScrapbookArt';

interface VocabBookPageProps {
  onSelectLesson: (slug: string) => void;
  onGoHome: () => void;
}

export function VocabBookPage({ onSelectLesson, onGoHome }: VocabBookPageProps) {
  const {
    lessons,
    progress,
    toggleBookmarkLesson,
    removeSavedVocab,
    siteConfig,
    speakAiThai,
    speakingKey,
  } = useApp();
  const [activeTab, setActiveTab] = useState<'vocab' | 'bookmarks'>('vocab');
  const [hideMeaning, setHideMeaning] = useState(false);
  const [revealedIds, setRevealedIds] = useState<string[]>([]);

  const bookmarkedLessons = lessons.filter((l) =>
    progress.bookmarkedLessonIds.includes(l.id)
  );

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header Summary */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--color-primary)]">나만의 학습 아카이브</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            내 단어장 및 북마크 노트
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            저장한 태국어 핵심 단어와 북마크한 드라마·노래 문장을 복습해 보세요.
          </p>
        </div>

        <div className="flex items-center gap-6 text-sm tabular-nums">
          <div>
            <span className="text-xs text-[var(--text-muted)] block">저장한 단어</span>
            <span className="text-xl font-bold text-[var(--text-primary)]">
              {progress.savedVocab.length}개
            </span>
          </div>
          <div>
            <span className="text-xs text-[var(--text-muted)] block">북마크 학습</span>
            <span className="text-xl font-bold text-[var(--text-primary)]">
              {bookmarkedLessons.length}개
            </span>
          </div>
          <div>
            <span className="text-xs text-[var(--text-muted)] block">완료한 학습</span>
            <span className="text-xl font-bold text-[var(--color-primary)]">
              {progress.completedLessonIds.length}개
            </span>
          </div>
        </div>
      </div>

      {/* Tabs + Study Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-hairline)]">
          <button
            type="button"
            onClick={() => setActiveTab('vocab')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'vocab'
                ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] font-semibold shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            내 단어장 ({progress.savedVocab.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('bookmarks')}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
              activeTab === 'bookmarks'
                ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] font-semibold shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            북마크한 문장 ({bookmarkedLessons.length})
          </button>
        </div>

        {activeTab === 'vocab' && progress.savedVocab.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setHideMeaning((prev) => !prev);
              setRevealedIds([]);
            }}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              hideMeaning
                ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-hairline)]'
            }`}
          >
            {hideMeaning ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideMeaning ? '뜻 모두 보이기' : '암기 테스트 (뜻 가리기)'}</span>
          </button>
        )}
      </div>

      {/* Saved Vocabulary Cards */}
      {activeTab === 'vocab' && (
        <>
          {progress.savedVocab.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-12 text-center space-y-3">
              <p className="text-base font-semibold text-[var(--text-primary)]">
                아직 단어장에 저장된 단어가 없습니다.
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                학습 상세 페이지의 어휘 카드에서 &apos;단어장에 담기&apos; 버튼을 누르면 이곳에 모아집니다.
              </p>
              <button
                type="button"
                onClick={onGoHome}
                className="mt-2 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium cursor-pointer"
              >
                학습 문장 둘러보기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {progress.savedVocab.map((item) => {
                const isMeaningHidden = hideMeaning && !revealedIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 flex flex-col justify-between gap-4 shadow-xs"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-xs text-[var(--text-muted)]">{item.pos}</span>
                          <h3 className="font-thai text-2xl font-bold text-[var(--text-primary)]">
                            {item.thai}
                          </h3>
                          <p className="text-xs text-[var(--color-primary)] font-medium">
                            {item.koreanPronunciation} · {item.romanization}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`${item.thai} AI 발음 듣기`}
                            onClick={() =>
                              speakAiThai(item.thai, 'word', `vocabbook-${item.id}`, 0.9)
                            }
                            className={`p-2 rounded-lg cursor-pointer transition-colors ${
                              speakingKey === `vocabbook-${item.id}`
                                ? 'text-[var(--color-primary)] bg-[var(--bg-mint-soft)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--bg-surface-alt)]'
                            }`}
                          >
                            {speakingKey === `vocabbook-${item.id}` ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Volume2 className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label="단어장에서 삭제"
                            onClick={() => removeSavedVocab(item.id)}
                            className="p-2 rounded-lg text-[var(--text-muted)] hover:text-red-600 hover:bg-[var(--bg-surface-alt)] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isMeaningHidden ? (
                        <button
                          type="button"
                          onClick={() => toggleReveal(item.id)}
                          className="w-full py-3 rounded-lg bg-[var(--bg-surface-alt)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          클릭해서 한국어 뜻 확인하기
                        </button>
                      ) : (
                        <div className="space-y-1.5 pt-1">
                          <p className="text-base font-semibold text-[var(--text-primary)]">
                            {item.meaning}
                          </p>
                          {item.exampleThai && (
                            <div className="pt-2 border-t border-[var(--border-hairline)] text-xs space-y-0.5">
                              <p className="font-thai text-sm text-[var(--text-primary)]">
                                {item.exampleThai}
                              </p>
                              <p className="text-[var(--text-secondary)]">{item.exampleKorean}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const target = lessons.find((l) => l.id === item.lessonId);
                        if (target) onSelectLesson(target.seo.slug || target.id);
                      }}
                      className="text-left text-xs text-[var(--text-muted)] hover:text-[var(--color-primary)] truncate pt-2 border-t border-[var(--border-hairline)] cursor-pointer"
                    >
                      출처: {item.lessonTitle} →
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Bookmarked Lessons */}
      {activeTab === 'bookmarks' && (
        <>
          {bookmarkedLessons.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-12 text-center space-y-3">
              <p className="text-base font-semibold text-[var(--text-primary)]">
                북마크한 학습 문장이 없습니다.
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                마음에 드는 드라마 대사나 노래 가사를 북마크해 나만의 복습 리스트를 만들어 보세요.
              </p>
              <button
                type="button"
                onClick={onGoHome}
                className="mt-2 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium cursor-pointer"
              >
                학습 문장 둘러보기
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {bookmarkedLessons.map((lesson) => {
                const isCompleted = progress.completedLessonIds.includes(lesson.id);
                return (
                  <article
                    key={lesson.id}
                    onClick={() => onSelectLesson(lesson.seo.slug || lesson.id)}
                    className="scrapbook-card rounded-xl p-3.5 flex flex-col gap-3 cursor-pointer"
                  >
                    <div className="aspect-[4/3] rounded-lg overflow-hidden border border-[var(--border-hairline)]">
                      <LessonThumbnail
                        src={lesson.thumbnailUrl || siteConfig.defaultThumbnailUrl}
                        alt={lesson.title}
                        category={lesson.category}
                        title={lesson.sourceWork}
                        thaiPreview={lesson.thaiSentence}
                      />
                    </div>
                    <div className="space-y-1.5 px-1">
                      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                        <div className="flex items-center gap-1.5">
                          <CategoryMotif
                            category={lesson.category}
                            size={15}
                            className="text-[var(--color-primary)]"
                          />
                          <span>{lesson.category === 'drama' ? '드라마 대사' : '노래 가사'}</span>
                          {lesson.sceneOrSongGroup && (
                            <>
                              <span>·</span>
                              <span className="truncate">{lesson.sceneOrSongGroup}</span>
                            </>
                          )}
                        </div>
                        {isCompleted && (
                          <span className="inline-flex items-center gap-1 text-[var(--color-primary)] font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>완료</span>
                          </span>
                        )}
                      </div>
                      <p className="font-thai text-lg font-semibold text-[var(--text-primary)]">
                        {lesson.thaiSentence}
                      </p>
                      <p className="text-sm text-[var(--text-secondary)]">
                        {lesson.koreanTranslation}
                      </p>
                    </div>
                    <div className="pt-2 border-t border-[var(--border-hairline)] flex items-center justify-between px-1">
                      <span className="text-xs text-[var(--text-muted)] truncate">
                        {lesson.sourceWork}
                      </span>
                      <button
                        type="button"
                        aria-label="북마크 해제"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleBookmarkLesson(lesson.id);
                        }}
                        className="p-1.5 rounded-lg text-[var(--color-primary)] bg-[var(--bg-mint-soft)] cursor-pointer"
                      >
                        <Bookmark className="w-4 h-4 fill-current" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </main>
  );
}
