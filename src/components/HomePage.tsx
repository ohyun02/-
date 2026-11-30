import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Loader2,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LessonCategory, LessonPost } from '../types';
import { CategoryMotif, LessonThumbnail, StarSticker, TornPaperEdge } from './ScrapbookArt';

interface HomePageProps {
  initialCategory?: 'all' | LessonCategory;
  onSelectLesson: (slug: string) => void;
}

export function HomePage({ initialCategory = 'all', onSelectLesson }: HomePageProps) {
  const { lessons, siteConfig, progress, toggleBookmarkLesson, speakAiThai, speakingKey } = useApp();
  const [categoryFilter, setCategoryFilter] = useState<'all' | LessonCategory>(initialCategory);
  const [selectedDrama, setSelectedDrama] = useState<string>('all');
  const [selectedScene, setSelectedScene] = useState<string>('all');
  const [selectedSong, setSelectedSong] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    setCategoryFilter(initialCategory);
    setSelectedScene('all');
  }, [initialCategory]);

  const publishedLessons = useMemo(
    () => lessons.filter((l) => l.status === 'published'),
    [lessons]
  );

  const featuredLesson = useMemo(
    () => publishedLessons.find((l) => l.isFeatured) || publishedLessons[0],
    [publishedLessons]
  );

  // Drama Board hierarchy: Drama Series -> Scene/Episode
  const dramaSeriesList = useMemo(() => {
    const names = new Set<string>();
    publishedLessons
      .filter((l) => l.category === 'drama')
      .forEach((l) => {
        if (l.sourceWork) names.add(l.sourceWork);
      });
    return Array.from(names);
  }, [publishedLessons]);

  const dramaScenesList = useMemo(() => {
    const scenes = new Set<string>();
    publishedLessons
      .filter(
        (l) =>
          l.category === 'drama' &&
          (selectedDrama === 'all' || l.sourceWork === selectedDrama)
      )
      .forEach((l) => {
        if (l.sceneOrSongGroup) scenes.add(l.sceneOrSongGroup);
      });
    return Array.from(scenes);
  }, [publishedLessons, selectedDrama]);

  // Song Board hierarchy: Song (Artist - Song Title)
  const songList = useMemo(() => {
    const map = new Map<string, string>();
    publishedLessons
      .filter((l) => l.category === 'song')
      .forEach((l) => {
        const key = `${l.sourceWork}::${l.sceneOrSongGroup}`;
        const label = l.sceneOrSongGroup
          ? `${l.sourceWork} — ${l.sceneOrSongGroup}`
          : l.sourceWork;
        map.set(key, label);
      });
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [publishedLessons]);

  const matchesSearch = (lesson: LessonPost, q: string) => {
    if (!q) return true;
    const searchable = [
      lesson.title,
      lesson.sourceWork,
      lesson.sceneOrSongGroup,
      lesson.subSectionLabel || '',
      lesson.thaiSentence,
      lesson.koreanTranslation,
      lesson.koreanPronunciation,
      ...lesson.tags,
      ...lesson.vocabList.map((v) => `${v.thai} ${v.meaning}`),
    ]
      .join(' ')
      .toLowerCase();
    return searchable.includes(q);
  };

  const filteredDramaLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedLessons.filter((lesson) => {
      if (lesson.category !== 'drama') return false;
      if (selectedDrama !== 'all' && lesson.sourceWork !== selectedDrama) return false;
      if (selectedScene !== 'all' && lesson.sceneOrSongGroup !== selectedScene) return false;
      return matchesSearch(lesson, q);
    });
  }, [publishedLessons, selectedDrama, selectedScene, searchQuery]);

  const filteredSongLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publishedLessons.filter((lesson) => {
      if (lesson.category !== 'song') return false;
      if (selectedSong !== 'all') {
        const key = `${lesson.sourceWork}::${lesson.sceneOrSongGroup}`;
        if (key !== selectedSong) return false;
      }
      return matchesSearch(lesson, q);
    });
  }, [publishedLessons, selectedSong, searchQuery]);

  const handleCardOpen = (lesson: LessonPost) => {
    onSelectLesson(lesson.seo.slug || lesson.id);
  };

  const renderLessonCard = (lesson: LessonPost, idx: number) => {
    const isBookmarked = progress.bookmarkedLessonIds.includes(lesson.id);
    const isCompleted = progress.completedLessonIds.includes(lesson.id);

    return (
      <article
        key={lesson.id}
        onClick={() => handleCardOpen(lesson)}
        className="scrapbook-card group relative rounded-xl p-3.5 flex flex-col cursor-pointer"
      >
        <div
          aria-hidden="true"
          className={`washi-tape absolute -top-2 left-1/2 -translate-x-1/2 w-16 h-4 rounded-xs z-10 ${
            idx % 2 === 0 ? '-rotate-2' : 'rotate-2'
          }`}
        />

        <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-[var(--bg-surface-alt)] border border-[var(--border-hairline)]">
          <LessonThumbnail
            src={lesson.thumbnailUrl || siteConfig.defaultThumbnailUrl}
            alt={`${lesson.title} - ${lesson.sourceWork}`}
            category={lesson.category}
            title={lesson.sourceWork}
            thaiPreview={lesson.thaiSentence}
            className="group-hover:scale-[1.03] transition-transform duration-300"
          />
        </div>

        <div className="pt-3.5 pb-1 px-1 flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            {/* Clean Unboxed Metadata Line */}
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <div className="flex items-center gap-1.5 min-w-0 truncate">
                <CategoryMotif
                  category={lesson.category}
                  size={16}
                  className="text-[var(--color-primary)] shrink-0"
                />
                <span className="font-medium text-[var(--color-primary)] shrink-0">
                  {lesson.sourceWork}
                </span>
                {lesson.sceneOrSongGroup && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{lesson.sceneOrSongGroup}</span>
                  </>
                )}
              </div>
              {isCompleted && (
                <span className="inline-flex items-center gap-1 text-[var(--color-primary)] font-medium shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>완료</span>
                </span>
              )}
            </div>

            <h3 className="text-sm font-bold text-[var(--text-primary)] leading-snug line-clamp-1">
              {lesson.subSectionLabel || lesson.title}
            </h3>

            <p className="font-thai text-lg font-semibold text-[var(--text-primary)] leading-snug line-clamp-2">
              {lesson.thaiSentence}
            </p>

            <p className="text-xs sm:text-sm font-medium text-[var(--text-secondary)] line-clamp-2">
              {lesson.koreanTranslation}
            </p>
          </div>

          <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--text-muted)] tabular-nums">
              {lesson.category === 'drama'
                ? `대사 ${lesson.dialogueLines?.length || 1}줄 · 단어 ${lesson.vocabList.length}개`
                : `가사 ${lesson.lyricStanzas?.length || 1}절 · 자음/모음 분해`}
            </span>

            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="AI 태국어 발음 미리 듣기"
                title="AI 발음 듣기"
                onClick={(e) => {
                  e.stopPropagation();
                  speakAiThai(lesson.thaiSentence, 'line', `home-card-${lesson.id}`, 0.95);
                }}
                className={`p-2 rounded-lg transition-colors cursor-pointer ${
                  speakingKey === `home-card-${lesson.id}`
                    ? 'text-[var(--color-primary)] bg-[var(--bg-mint-soft)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--bg-surface-alt)]'
                }`}
              >
                {speakingKey === `home-card-${lesson.id}` ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                aria-label={isBookmarked ? '북마크 해제' : '북마크 저장'}
                title={isBookmarked ? '북마크 해제' : '북마크 저장'}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleBookmarkLesson(lesson.id);
                }}
                className={`p-2 rounded-lg transition-colors cursor-pointer ${
                  isBookmarked
                    ? 'text-[var(--color-primary)] bg-[var(--bg-mint-soft)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--color-primary)] hover:bg-[var(--bg-surface-alt)]'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <main>
      {/* Hero Section */}
      <section className="relative bg-[var(--bg-mint-soft)]/70 border-b border-[var(--border-hairline)] overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 sm:pt-14 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="text-xs font-medium tracking-wide text-[var(--color-primary)]">
                  {siteConfig.slogan}
                </p>
                <h1
                  className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.24] text-[var(--text-primary)] whitespace-pre-line"
                  style={{ textWrap: 'balance' }}
                >
                  {siteConfig.heroTitle}
                </h1>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
                  {siteConfig.heroSubtitle}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {featuredLesson && (
                  <button
                    type="button"
                    onClick={() => handleCardOpen(featuredLesson)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{siteConfig.heroFeaturedLabel}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('drama');
                    document.getElementById('lesson-feed')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CategoryMotif category="drama" size={18} className="text-[var(--color-primary)]" />
                  <span>드라마 대사 · 회화</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('song');
                    document.getElementById('lesson-feed')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm font-medium text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <CategoryMotif category="song" size={18} className="text-[var(--color-primary)]" />
                  <span>노래 가사 · 알파벳</span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-6 relative flex flex-col">
              <div className="relative flex-1 rounded-xl bg-[var(--bg-surface)] p-3 border border-[var(--border-hairline)] shadow-md">
                <div
                  aria-hidden="true"
                  className="washi-tape absolute -top-2.5 left-8 w-20 h-5 -rotate-3 rounded-xs z-10"
                />
                <div
                  aria-hidden="true"
                  className="washi-tape absolute -top-2 right-10 w-16 h-5 rotate-6 rounded-xs z-10"
                />

                <div className="relative h-64 sm:h-72 lg:h-full min-h-[260px] rounded-lg overflow-hidden bg-[var(--bg-kraft)]">
                  <img
                    src={siteConfig.heroImageUrl || '/src/assets/images/hero_scrapbook_collage_1796039580842.jpg'}
                    alt="태국 드라마와 음악 스크랩북 콜라주"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

                  {featuredLesson && (
                    <div className="absolute bottom-4 left-4 right-4 text-white">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs text-white/85 mb-1">
                            <StarSticker className="w-4 h-4" />
                            <span>
                              {siteConfig.heroFeaturedLabel} · {featuredLesson.sourceWork} ({featuredLesson.sceneOrSongGroup})
                            </span>
                          </div>
                          <p className="font-thai text-lg sm:text-xl font-semibold truncate">
                            {featuredLesson.thaiSentence}
                          </p>
                          <p className="text-xs sm:text-sm text-white/90 truncate mt-0.5">
                            {featuredLesson.koreanTranslation}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label="오늘의 문장 AI 발음 듣기"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakAiThai(
                              featuredLesson.thaiSentence,
                              'line',
                              'home-hero-featured',
                              0.95
                            );
                          }}
                          className="p-2.5 rounded-full bg-white/20 hover:bg-white/30 text-white backdrop-blur-xs transition-colors shrink-0 cursor-pointer"
                        >
                          {speakingKey === 'home-hero-featured' ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        <TornPaperEdge position="bottom" fillColor="var(--bg-canvas)" />
      </section>

      {/* Main Boards Container */}
      <section id="lesson-feed" className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-12 space-y-10">
        {/* Top Board Switcher & Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-[var(--border-hairline)]">
          <div
            role="tablist"
            aria-label="게시판 선택"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--bg-surface-alt)] border border-[var(--border-hairline)]"
          >
            {[
              { id: 'all', label: '전체 게시판' },
              { id: 'drama', label: '드라마 대사 (단어·회화)' },
              { id: 'song', label: '노래 가사 (태국어 알파벳)' },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={categoryFilter === tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id as 'all' | LessonCategory)}
                className={`px-3.5 py-1.5 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === tab.id
                    ? 'bg-[var(--bg-surface)] text-[var(--color-primary)] font-semibold shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="태국어, 단어 뜻, 드라마/노래명 검색..."
              className="w-full pl-10 pr-9 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--color-primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="검색어 지우기"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* ======================================================= */}
        {/* BOARD 1: [드라마 대사] (단어 · 문장 · 회화 학습 중심)     */}
        {/* ======================================================= */}
        {(categoryFilter === 'all' || categoryFilter === 'drama') && (
          <section aria-label="드라마 대사 게시판" className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-primary)]">
                  <CategoryMotif category="drama" size={18} />
                  <span>단어 · 문장 · 구어체 회화 집중</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                  드라마 대사 게시판
                </h2>
              </div>

              <span className="text-xs sm:text-sm text-[var(--text-muted)] tabular-nums">
                {filteredDramaLessons.length}개의 장면 노트
              </span>
            </div>

            {/* Drama Series & Scene Filters */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">
                  드라마별:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDrama('all');
                    setSelectedScene('all');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    selectedDrama === 'all'
                      ? 'bg-[var(--color-primary)] text-white font-semibold'
                      : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  전체 드라마
                </button>
                {dramaSeriesList.map((drama) => (
                  <button
                    key={drama}
                    type="button"
                    onClick={() => {
                      setSelectedDrama(drama);
                      setSelectedScene('all');
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                      selectedDrama === drama
                        ? 'bg-[var(--color-primary)] text-white font-semibold'
                        : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {drama}
                  </button>
                ))}
              </div>

              {dramaScenesList.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border-hairline)]">
                  <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">
                    에피소드·장면별:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedScene('all')}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      selectedScene === 'all'
                        ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    전체 장면
                  </button>
                  {dramaScenesList.map((scene) => (
                    <button
                      key={scene}
                      type="button"
                      onClick={() => setSelectedScene(scene)}
                      className={`px-3 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                        selectedScene === scene
                          ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {scene}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {filteredDramaLessons.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  조건에 맞는 드라마 장면이 없습니다.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDrama('all');
                    setSelectedScene('all');
                    setSearchQuery('');
                  }}
                  className="text-xs text-[var(--color-primary)] underline cursor-pointer"
                >
                  필터 초기화
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {filteredDramaLessons.map((lesson, idx) => renderLessonCard(lesson, idx))}
              </div>
            )}
          </section>
        )}

        {/* Divider when showing both boards */}
        {categoryFilter === 'all' && (
          <hr className="border-t border-[var(--border-hairline)]" />
        )}

        {/* ======================================================= */}
        {/* BOARD 2: [노래 가사] (태국어 알파벳 학습 중심)           */}
        {/* ======================================================= */}
        {(categoryFilter === 'all' || categoryFilter === 'song') && (
          <section aria-label="노래 가사 게시판" className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-primary)]">
                  <CategoryMotif category="song" size={18} />
                  <span>자음 · 모음 · 성조 알파벳 분해 집중</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
                  노래 가사 게시판
                </h2>
              </div>

              <span className="text-xs sm:text-sm text-[var(--text-muted)] tabular-nums">
                {filteredSongLessons.length}개의 알파벳 악보 노트
              </span>
            </div>

            {/* Song Selector */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[var(--text-muted)] mr-1">
                노래별:
              </span>
              <button
                type="button"
                onClick={() => setSelectedSong('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  selectedSong === 'all'
                    ? 'bg-[var(--color-primary)] text-white font-semibold'
                    : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                전체 노래
              </button>
              {songList.map((song) => (
                <button
                  key={song.key}
                  type="button"
                  onClick={() => setSelectedSong(song.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    selectedSong === song.key
                      ? 'bg-[var(--color-primary)] text-white font-semibold'
                      : 'bg-[var(--bg-surface-alt)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {song.label}
                </button>
              ))}
            </div>

            {filteredSongLessons.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  조건에 맞는 노래 가사가 없습니다.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSong('all');
                    setSearchQuery('');
                  }}
                  className="text-xs text-[var(--color-primary)] underline cursor-pointer"
                >
                  필터 초기화
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {filteredSongLessons.map((lesson, idx) => renderLessonCard(lesson, idx))}
              </div>
            )}
          </section>
        )}
      </section>
    </main>
  );
}
