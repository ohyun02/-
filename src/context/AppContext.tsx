import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_LESSONS, DEFAULT_SITE_CONFIG, THEME_PRESETS } from '../data/defaultData';
import {
  DialogueLine,
  LessonPost,
  SavedVocabItem,
  SiteConfig,
  UserProgressState,
  VocabItem,
} from '../types';
import { playAiThaiSpeech, stopAiSpeech } from '../utils/aiTts';
import { playUploadedAudio, stopUploadedAudio } from '../utils/mediaStorage';

const STORAGE_KEYS = {
  LESSONS: 'taegugeo_lessons_v2',
  CONFIG: 'taegugeo_config_v2',
  PROGRESS: 'taegugeo_progress_v2',
};

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'info' | 'error';
}

interface AppContextValue {
  lessons: LessonPost[];
  siteConfig: SiteConfig;
  progress: UserProgressState;
  toasts: ToastMessage[];
  showToast: (text: string, type?: ToastMessage['type']) => void;
  addLesson: (lesson: LessonPost) => void;
  updateLesson: (lesson: LessonPost) => void;
  deleteLesson: (id: string) => void;
  togglePublishStatus: (id: string) => void;
  incrementViews: (id: string) => void;
  updateSiteConfig: (updater: Partial<SiteConfig> | ((prev: SiteConfig) => SiteConfig)) => void;
  resetSiteConfig: () => void;
  toggleBookmarkLesson: (id: string) => void;
  toggleCompleteLesson: (id: string) => void;
  toggleSaveVocab: (lesson: LessonPost, vocab: VocabItem) => void;
  removeSavedVocab: (vocabId: string) => void;
  isVocabSaved: (vocabId: string) => boolean;
  speakingKey: string | null;
  speakAiThai: (
    text: string,
    mode?: 'line' | 'word',
    keyId?: string,
    rate?: number
  ) => Promise<void>;
  playLineAudio: (audioUrl: string, keyId: string) => Promise<void>;
  stopAllAudio: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function safeLoad<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const FLIRTING_PATCH_KEY = 'taegugeo_patch_flirting_table_v1';

function applyFlirtingTablePatch(list: LessonPost[]): LessonPost[] {
  const targetIdx = list.findIndex((l) => l.title.includes('내가 너한테 플러팅해도 될까'));
  const resolvedIdx =
    targetIdx >= 0 ? targetIdx : list.findIndex((l) => l.id === 'dwy-ep1-scene2');
  if (resolvedIdx < 0) return list;

  const target = list[resolvedIdx];
  const existing = target.dialogueLines || [];
  if (existing.some((d) => d.thaiSentence.includes('มนตร์สะกด'))) {
    return list;
  }

  const insertAt = Math.min(10, existing.length);
  const alreadyHasCharmLine = existing
    .slice(0, insertAt)
    .some((d) => d.thaiSentence.includes('รู้ปะ'));

  const appendedLines: DialogueLine[] = [
    ...(alreadyHasCharmLine
      ? []
      : [
          {
            id: 'dl-img-charm',
            speaker: 'Duang',
            thaiSentence: 'เธอ โคตร มีเสน่ห์ เลย รู้ปะ?',
            koreanPronunciation: '터 콧 미 사네 르이 루 빠?',
            wordTokens: [
              { id: 't1', thai: 'เธอ', koreanPron: '터', meaning: '너' },
              { id: 't2', thai: 'โคตร', koreanPron: '콧', meaning: '완전 (속어)' },
              { id: 't3', thai: 'มีเสน่ห์', koreanPron: '미 사네', meaning: '매력이 있다' },
              { id: 't4', thai: 'เลย', koreanPron: '르이', meaning: '완전' },
              { id: 't5', thai: 'รู้ปะ?', koreanPron: '루 빠?', meaning: '알아?' },
            ],
            translation: '너 진짜 엄청 매력 있는 거 알아?',
            notes: [
              '콧 : 완전, 엄청, 개~ (강조 속어)',
              'รู้ปะ = รู้(루: 알다) + หรือเปล่า(르 쁠라오: ~인가 아닌가)의 축약',
            ],
          },
        ]),
    {
      id: 'dl-img-spell',
      speaker: 'Duang',
      thaiSentence: 'ด้วง เหมือน ถูก มนตร์สะกด',
      koreanPronunciation: '두앙 므안 툭 몬 사곳',
      wordTokens: [
        { id: 't1', thai: 'ด้วง', koreanPron: '두앙', meaning: '두앙' },
        { id: 't2', thai: 'เหมือน', koreanPron: '므안', meaning: '~같다' },
        { id: 't3', thai: 'ถูก', koreanPron: '툭', meaning: '~을 당하다 (수동을 만듦)' },
        { id: 't4', thai: 'มนตร์สะกด', koreanPron: '몬 사곳', meaning: '최면' },
      ],
      translation: '두앙은 마치 최면에 걸린 것 같아',
      notes: ['몬: 주문·마법 + 사곳: 최면을 걸다'],
    },
    {
      id: 'dl-img-voice',
      speaker: 'Duang',
      thaiSentence: 'เพราะว่า เสียง ของ เธอ',
      koreanPronunciation: '프러와 씨앙 컹 터',
      wordTokens: [
        { id: 't1', thai: 'เพราะว่า', koreanPron: '프러와', meaning: '왜냐하면' },
        { id: 't2', thai: 'เสียง', koreanPron: '씨앙', meaning: '목소리' },
        { id: 't3', thai: 'ของ', koreanPron: '컹', meaning: '~의 (소유격)' },
        { id: 't4', thai: 'เธอ', koreanPron: '터', meaning: '너' },
      ],
      translation: '네 목소리 때문에',
      notes: [],
    },
    {
      id: 'dl-img-flirt',
      speaker: 'Qin',
      thaiSentence: 'งั้นก็ จีบ ให้ ติด ละกัน',
      koreanPronunciation: '응안 꺼 찝 하이 띳 라 깐',
      wordTokens: [
        { id: 't1', thai: 'งั้นก็', koreanPron: '응안 꺼', meaning: '그렇다면, 그럼' },
        { id: 't2', thai: 'จีบ', koreanPron: '찝', meaning: '꼬시다' },
        { id: 't3', thai: 'ให้', koreanPron: '하이', meaning: '~하게 (결과·바람)' },
        { id: 't4', thai: 'ติด', koreanPron: '띳', meaning: '붙다, 걸리다' },
        { id: 't5', thai: 'ละกัน', koreanPron: '라 깐', meaning: '~하자 (제안·타협)' },
      ],
      translation: '그럼 꼬셔서 넘어가게 만들어봐.',
      notes: [
        '띳: (회화에서) 플러팅 등이 성공하다, 넘어가다',
        '찝 하이 띳: 꼬셔서 확실히 마음을 얻다',
        '라깐: 마지못해 허락하거나 판을 깔아줄 때 쓰는 꼬리말',
      ],
    },
  ];

  const nextDialogueLines = [...existing];
  nextDialogueLines.splice(insertAt, 0, ...appendedLines);

  const updated = [...list];
  updated[resolvedIdx] = {
    ...target,
    dialogueLines: nextDialogueLines,
    updatedAt: new Date().toISOString(),
  };
  return updated;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lessons, setLessons] = useState<LessonPost[]>(() => {
    const loaded = safeLoad<LessonPost[]>(STORAGE_KEYS.LESSONS, DEFAULT_LESSONS);
    try {
      if (!localStorage.getItem(FLIRTING_PATCH_KEY)) {
        const patched = applyFlirtingTablePatch(loaded);
        localStorage.setItem(FLIRTING_PATCH_KEY, '1');
        return patched;
      }
    } catch {
      // Ignore storage errors
    }
    return loaded;
  });
  const [siteConfig, setSiteConfig] = useState<SiteConfig>(() =>
    safeLoad<SiteConfig>(STORAGE_KEYS.CONFIG, DEFAULT_SITE_CONFIG)
  );
  const [progress, setProgress] = useState<UserProgressState>(() =>
    safeLoad<UserProgressState>(STORAGE_KEYS.PROGRESS, {
      bookmarkedLessonIds: ['dwy-ep1-scene1'],
      completedLessonIds: [],
      savedVocab: [],
    })
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [speakingKey, setSpeakingKey] = useState<string | null>(null);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LESSONS, JSON.stringify(lessons));
    } catch {
      // Ignore storage quota errors
    }
  }, [lessons]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(siteConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [siteConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(progress));
    } catch {
      // Ignore storage quota errors
    }
  }, [progress]);

  // Apply theme CSS variables and dark class in real time
  useEffect(() => {
    const root = document.documentElement;
    const preset = THEME_PRESETS[siteConfig.themePreset];
    if (preset?.isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    root.style.setProperty('--color-primary', siteConfig.primaryColor);
    root.style.setProperty('--color-primary-hover', siteConfig.primaryColor);
    root.style.setProperty('--color-accent', siteConfig.accentColor);
    root.style.setProperty('--thai-size', `${siteConfig.thaiFontSizePx}px`);

    if (siteConfig.fontStyle === 'editorial') {
      root.style.setProperty(
        '--font-ui',
        '"Noto Serif KR", "Pretendard", Georgia, serif'
      );
    } else {
      root.style.setProperty(
        '--font-ui',
        '"Pretendard", "Noto Sans KR", -apple-system, BlinkMacSystemFont, sans-serif'
      );
    }

    if (siteConfig.themePreset === 'cream-grid') {
      root.style.setProperty('--bg-canvas', '#F6F1E7');
      root.style.setProperty('--bg-surface', '#FFFDF8');
      root.style.setProperty('--bg-surface-alt', '#EFE8D8');
    } else if (siteConfig.themePreset === 'charcoal-night') {
      root.style.removeProperty('--bg-canvas');
      root.style.removeProperty('--bg-surface');
      root.style.removeProperty('--bg-surface-alt');
    } else {
      root.style.setProperty('--bg-canvas', '#FAF8F4');
      root.style.setProperty('--bg-surface', '#FFFFFF');
      root.style.setProperty('--bg-surface-alt', '#F3EFE6');
    }
  }, [siteConfig]);

  const addLesson = useCallback(
    (lesson: LessonPost) => {
      setLessons((prev) => [lesson, ...prev]);
      showToast('새 학습 게시물이 등록되었습니다.');
    },
    [showToast]
  );

  const updateLesson = useCallback(
    (lesson: LessonPost) => {
      setLessons((prev) => prev.map((item) => (item.id === lesson.id ? lesson : item)));
      showToast('학습 게시물이 저장되었습니다.');
    },
    [showToast]
  );

  const deleteLesson = useCallback(
    (id: string) => {
      setLessons((prev) => prev.filter((item) => item.id !== id));
      showToast('게시물이 삭제되었습니다.', 'info');
    },
    [showToast]
  );

  const togglePublishStatus = useCallback(
    (id: string) => {
      setLessons((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                status: item.status === 'published' ? 'draft' : 'published',
                updatedAt: new Date().toISOString(),
              }
            : item
        )
      );
      showToast('게시 상태가 변경되었습니다.');
    },
    [showToast]
  );

  const incrementViews = useCallback((id: string) => {
    setLessons((prev) =>
      prev.map((item) => (item.id === id ? { ...item, views: item.views + 1 } : item))
    );
  }, []);

  const updateSiteConfig = useCallback(
    (updater: Partial<SiteConfig> | ((prev: SiteConfig) => SiteConfig)) => {
      setSiteConfig((prev) => (typeof updater === 'function' ? updater(prev) : { ...prev, ...updater }));
    },
    []
  );

  const resetSiteConfig = useCallback(() => {
    setSiteConfig(DEFAULT_SITE_CONFIG);
    showToast('디자인 및 사이트 설정이 기본값으로 초기화되었습니다.', 'info');
  }, [showToast]);

  const toggleBookmarkLesson = useCallback(
    (id: string) => {
      setProgress((prev) => {
        const exists = prev.bookmarkedLessonIds.includes(id);
        const nextIds = exists
          ? prev.bookmarkedLessonIds.filter((item) => item !== id)
          : [id, ...prev.bookmarkedLessonIds];
        return { ...prev, bookmarkedLessonIds: nextIds };
      });
      setLessons((prev) =>
        prev.map((lesson) => {
          if (lesson.id !== id) return lesson;
          const isCurrentlyBookmarked = progress.bookmarkedLessonIds.includes(id);
          return {
            ...lesson,
            bookmarksCount: Math.max(0, lesson.bookmarksCount + (isCurrentlyBookmarked ? -1 : 1)),
          };
        })
      );
      showToast(
        progress.bookmarkedLessonIds.includes(id)
          ? '북마크에서 해제되었습니다.'
          : '내 학습 북마크에 저장되었습니다.'
      );
    },
    [progress.bookmarkedLessonIds, showToast]
  );

  const toggleCompleteLesson = useCallback(
    (id: string) => {
      const wasCompleted = progress.completedLessonIds.includes(id);
      setProgress((prev) => ({
        ...prev,
        completedLessonIds: wasCompleted
          ? prev.completedLessonIds.filter((item) => item !== id)
          : [...prev.completedLessonIds, id],
      }));
      showToast(wasCompleted ? '학습 완료 체크를 해제했습니다.' : '학습을 완료했어요! 멋집니다.');
    },
    [progress.completedLessonIds, showToast]
  );

  const toggleSaveVocab = useCallback(
    (lesson: LessonPost, vocab: VocabItem) => {
      setProgress((prev) => {
        const exists = prev.savedVocab.some((v) => v.id === vocab.id);
        if (exists) {
          return {
            ...prev,
            savedVocab: prev.savedVocab.filter((v) => v.id !== vocab.id),
          };
        }
        const entry: SavedVocabItem = {
          id: vocab.id,
          lessonId: lesson.id,
          lessonTitle: lesson.title,
          thai: vocab.thai,
          pos: vocab.pos,
          koreanPronunciation: vocab.koreanPronunciation,
          romanization: vocab.romanization,
          meaning: vocab.meaning,
          exampleThai: vocab.exampleThai,
          exampleKorean: vocab.exampleKorean,
          savedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          savedVocab: [entry, ...prev.savedVocab],
        };
      });
      const alreadySaved = progress.savedVocab.some((v) => v.id === vocab.id);
      showToast(alreadySaved ? '단어장에서 제거했습니다.' : `'${vocab.thai}' 단어를 내 단어장에 담았습니다.`);
    },
    [progress.savedVocab, showToast]
  );

  const removeSavedVocab = useCallback(
    (vocabId: string) => {
      setProgress((prev) => ({
        ...prev,
        savedVocab: prev.savedVocab.filter((v) => v.id !== vocabId),
      }));
      showToast('단어장에서 삭제했습니다.', 'info');
    },
    [showToast]
  );

  const isVocabSaved = useCallback(
    (vocabId: string) => progress.savedVocab.some((v) => v.id === vocabId),
    [progress.savedVocab]
  );

  const speakAiThai = useCallback(
    async (
      text: string,
      mode: 'line' | 'word' = 'line',
      keyId?: string,
      rate = 1.0
    ) => {
      const targetKey = keyId || `${mode}:${text}`;
      stopUploadedAudio();
      if (speakingKey === targetKey) {
        stopAiSpeech();
        setSpeakingKey(null);
        return;
      }
      await playAiThaiSpeech(text, {
        mode,
        rate,
        onStart: () => setSpeakingKey(targetKey),
        onEnd: () => setSpeakingKey((prev) => (prev === targetKey ? null : prev)),
        onError: (msg) => showToast(msg, 'error'),
      });
    },
    [speakingKey, showToast]
  );

  const playLineAudio = useCallback(
    async (audioUrl: string, keyId: string) => {
      if (!audioUrl) return;
      stopAiSpeech();
      if (speakingKey === keyId) {
        stopUploadedAudio();
        setSpeakingKey(null);
        return;
      }
      await playUploadedAudio(audioUrl, {
        onStart: () => setSpeakingKey(keyId),
        onEnd: () => setSpeakingKey((prev) => (prev === keyId ? null : prev)),
        onError: (msg) => showToast(msg, 'error'),
      });
    },
    [speakingKey, showToast]
  );

  const stopAllAudio = useCallback(() => {
    stopAiSpeech();
    stopUploadedAudio();
    setSpeakingKey(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        lessons,
        siteConfig,
        progress,
        toasts,
        showToast,
        addLesson,
        updateLesson,
        deleteLesson,
        togglePublishStatus,
        incrementViews,
        updateSiteConfig,
        resetSiteConfig,
        toggleBookmarkLesson,
        toggleCompleteLesson,
        toggleSaveVocab,
        removeSavedVocab,
        isVocabSaved,
        speakingKey,
        speakAiThai,
        playLineAudio,
        stopAllAudio,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
