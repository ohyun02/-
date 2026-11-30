import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { DEFAULT_LESSONS, DEFAULT_SITE_CONFIG, THEME_PRESETS } from '../data/defaultData';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  DialogueLine,
  LessonPost,
  SiteConfig,
  UserProgressState,
  VocabItem,
} from '../types';
import { playAiThaiSpeech, stopAiSpeech } from '../utils/aiTts';
import {
  deleteLessonFromFirestore,
  extractLessonFromFirestoreDoc,
  extractSiteConfigFromFirestoreDoc,
  getFirebaseFriendlyErrorMessage,
  LessonFirestoreMeta,
  pushAllToFirestore,
  sanitizeDocumentId,
  saveLessonToFirestore,
  saveSiteSettingsToFirestore,
  saveUserProgressToFirestore,
} from '../utils/firestoreSync';
import { playUploadedAudio, stopUploadedAudio } from '../utils/mediaStorage';

const STORAGE_KEYS = {
  LESSONS: 'taegugeo_lessons_v2',
  CONFIG: 'taegugeo_config_v2',
  PROGRESS: 'taegugeo_progress_v2',
  LOCAL_DIRTY_AT: 'taegugeo_local_dirty_at',
  APPLIED_SYNC_AT: 'taegugeo_applied_sync_at',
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
  devSyncAvailable: boolean;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  syncNowToProject: () => Promise<boolean>;
  importBackupData: (payload: { lessons: LessonPost[]; siteConfig: SiteConfig }) => Promise<void>;
  firebaseUser: User | null;
  authReady: boolean;
  isFirebaseAdmin: boolean;
  cloudConnected: boolean;
  cloudLessonsCount: number;
  cloudSyncing: boolean;
  signInWithGoogle: () => Promise<boolean>;
  signOutGoogle: () => Promise<void>;
  uploadLocalDataToFirebase: () => Promise<boolean>;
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
  const [devSyncAvailable, setDevSyncAvailable] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [cloudConnected, setCloudConnected] = useState(false);
  const [cloudLessonsCount, setCloudLessonsCount] = useState(0);
  const [cloudSyncing, setCloudSyncing] = useState(false);

  const lessonsRef = useRef(lessons);
  lessonsRef.current = lessons;
  const siteConfigRef = useRef(siteConfig);
  siteConfigRef.current = siteConfig;
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const devSyncAvailableRef = useRef(false);
  devSyncAvailableRef.current = devSyncAvailable;
  const isFirebaseAdminRef = useRef(false);
  isFirebaseAdminRef.current = isFirebaseAdmin;
  const firebaseUserRef = useRef<User | null>(null);
  firebaseUserRef.current = firebaseUser;
  const lessonMetaMapRef = useRef<Map<string, LessonFirestoreMeta>>(new Map());
  const autoSeededRef = useRef(false);
  const syncTimerRef = useRef<number | null>(null);
  const cloudConfigTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, type: ToastMessage['type'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const pushToProjectFile = useCallback(
    async (nextLessons: LessonPost[], nextConfig: SiteConfig): Promise<boolean> => {
      try {
        setIsSyncing(true);
        const syncedAt = new Date().toISOString();
        const res = await fetch('/api/dev/sync-data', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lessons: nextLessons,
            siteConfig: nextConfig,
            syncedAt,
          }),
        });
        if (!res.ok) return false;
        const payload = (await res.json()) as { ok?: boolean; syncedAt?: string };
        if (payload.ok) {
          const finalTime = payload.syncedAt || syncedAt;
          setLastSyncedAt(finalTime);
          try {
            localStorage.setItem(STORAGE_KEYS.APPLIED_SYNC_AT, String(Date.parse(finalTime) || Date.now()));
          } catch {
            // Ignore storage errors
          }
          return true;
        }
        return false;
      } catch {
        return false;
      } finally {
        setIsSyncing(false);
      }
    },
    []
  );

  const scheduleProjectSync = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LOCAL_DIRTY_AT, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
    if (!devSyncAvailableRef.current) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void pushToProjectFile(lessonsRef.current, siteConfigRef.current);
    }, 350);
  }, [pushToProjectFile]);

  const syncNowToProject = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    return pushToProjectFile(lessonsRef.current, siteConfigRef.current);
  }, [pushToProjectFile]);

  // Hydrate from bundled /site-data.json on static deployments (e.g. Netlify) & auto-sync in AI Studio dev server
  useEffect(() => {
    let cancelled = false;
    const hasSavedLocal =
      localStorage.getItem(STORAGE_KEYS.LESSONS) !== null ||
      localStorage.getItem(STORAGE_KEYS.CONFIG) !== null;
    const dirtyAt = Number(localStorage.getItem(STORAGE_KEYS.LOCAL_DIRTY_AT) || '0');
    const appliedAt = Number(localStorage.getItem(STORAGE_KEYS.APPLIED_SYNC_AT) || '0');

    (async () => {
      interface SiteDataPayload {
        syncedAt?: string;
        lessons?: LessonPost[];
        siteConfig?: SiteConfig;
      }
      let siteData: SiteDataPayload | null = null;

      try {
        const res = await fetch('/site-data.json', { cache: 'no-store' });
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.includes('application/json')) {
          siteData = (await res.json()) as SiteDataPayload;
        }
      } catch {
        // No bundled site-data.json yet
      }

      let devAvailable = false;
      try {
        const statusRes = await fetch('/api/dev/sync-status', { cache: 'no-store' });
        const ct = statusRes.headers.get('content-type') || '';
        if (statusRes.ok && ct.includes('application/json')) {
          const statusJson = (await statusRes.json()) as {
            available?: boolean;
            syncedAt?: string | null;
          };
          devAvailable = Boolean(statusJson.available);
          if (!cancelled && statusJson.syncedAt) {
            setLastSyncedAt(statusJson.syncedAt);
          }
        }
      } catch {
        devAvailable = false;
      }

      if (cancelled) return;
      devSyncAvailableRef.current = devAvailable;
      setDevSyncAvailable(devAvailable);

      const fileTime = siteData?.syncedAt ? Date.parse(siteData.syncedAt) || 0 : 0;

      if (
        siteData &&
        Array.isArray(siteData.lessons) &&
        siteData.siteConfig &&
        ((!hasSavedLocal && !devAvailable) ||
          (!hasSavedLocal && devAvailable) ||
          (fileTime > appliedAt && fileTime > dirtyAt))
      ) {
        const nextLessons = !localStorage.getItem(FLIRTING_PATCH_KEY)
          ? applyFlirtingTablePatch(siteData.lessons)
          : siteData.lessons;
        setLessons(nextLessons);
        setSiteConfig(siteData.siteConfig);
        setLastSyncedAt(siteData.syncedAt || null);
        try {
          localStorage.setItem(STORAGE_KEYS.APPLIED_SYNC_AT, String(fileTime || Date.now()));
          localStorage.setItem(FLIRTING_PATCH_KEY, '1');
        } catch {
          // Ignore storage errors
        }
        return;
      }

      // If running inside AI Studio dev server and local edits exist that aren't in public/site-data.json yet, push them now
      if (devAvailable && hasSavedLocal && (!siteData || dirtyAt >= fileTime)) {
        await pushToProjectFile(lessonsRef.current, siteConfigRef.current);
      }
    })();

    return () => {
      cancelled = true;
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [pushToProjectFile]);

  // Firebase Auth state & Admin verification
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      firebaseUserRef.current = user;
      setFirebaseUser(user);

      if (!user || !user.emailVerified) {
        isFirebaseAdminRef.current = false;
        setIsFirebaseAdmin(false);
        setAuthReady(true);
        return;
      }

      if (user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        isFirebaseAdminRef.current = true;
        setIsFirebaseAdmin(true);
        setAuthReady(true);
        return;
      }

      try {
        const adminSnap = await getDoc(doc(db, 'admins', user.uid));
        const ok = adminSnap.exists();
        isFirebaseAdminRef.current = ok;
        setIsFirebaseAdmin(ok);
      } catch {
        isFirebaseAdminRef.current = false;
        setIsFirebaseAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, []);

  const uploadLocalDataToFirebase = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseAdminRef.current) {
      showToast('관리자 Google 계정으로 로그인해야 Firebase에 저장할 수 있습니다.', 'error');
      return false;
    }
    try {
      setCloudSyncing(true);
      const count = await pushAllToFirestore(
        lessonsRef.current,
        siteConfigRef.current,
        lessonMetaMapRef.current
      );
      showToast(`게시물 ${count}개와 사이트 설정을 Firebase 클라우드에 저장했습니다.`);
      return true;
    } catch (err) {
      showToast(getFirebaseFriendlyErrorMessage(err), 'error');
      return false;
    } finally {
      setCloudSyncing(false);
    }
  }, [showToast]);

  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Google 계정으로 로그인되었습니다.');
      return true;
    } catch (err) {
      showToast(getFirebaseFriendlyErrorMessage(err), 'error');
      return false;
    }
  }, [showToast]);

  const signOutGoogle = useCallback(async (): Promise<void> => {
    try {
      await signOut(auth);
      showToast('Google 로그아웃되었습니다.', 'info');
    } catch (err) {
      showToast(getFirebaseFriendlyErrorMessage(err), 'error');
    }
  }, [showToast]);

  // Real-time Firestore listener: lessons & settings/site
  useEffect(() => {
    if (!authReady) return;

    const lessonsRefQuery = isFirebaseAdmin
      ? collection(db, 'lessons')
      : query(collection(db, 'lessons'), where('status', '==', 'published'));

    const unsubLessons = onSnapshot(
      lessonsRefQuery,
      (snapshot) => {
        setCloudConnected(true);
        setCloudLessonsCount(snapshot.size);

        if (snapshot.empty) {
          if (isFirebaseAdmin && !autoSeededRef.current && lessonsRef.current.length > 0) {
            autoSeededRef.current = true;
            void (async () => {
              try {
                setCloudSyncing(true);
                await pushAllToFirestore(
                  lessonsRef.current,
                  siteConfigRef.current,
                  lessonMetaMapRef.current
                );
                showToast('기존 학습 게시물과 설정을 Firebase 클라우드에 자동 동기화했습니다.');
              } catch (err) {
                showToast(getFirebaseFriendlyErrorMessage(err), 'error');
              } finally {
                setCloudSyncing(false);
              }
            })();
          }
          return;
        }

        const nextMeta = new Map<string, LessonFirestoreMeta>();
        const remoteLessons: LessonPost[] = [];
        snapshot.forEach((docSnap) => {
          const { lesson, meta } = extractLessonFromFirestoreDoc(
            docSnap.id,
            docSnap.data() as Record<string, unknown>
          );
          if (meta) {
            nextMeta.set(sanitizeDocumentId(lesson.id), meta);
          }
          remoteLessons.push(lesson);
        });
        lessonMetaMapRef.current = nextMeta;

        remoteLessons.sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        lessonsRef.current = remoteLessons;
        setLessons(remoteLessons);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'lessons');
      }
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'site'),
      (docSnap) => {
        setCloudConnected(true);
        if (docSnap.exists()) {
          const remoteConfig = extractSiteConfigFromFirestoreDoc(
            docSnap.data() as Record<string, unknown>,
            DEFAULT_SITE_CONFIG
          );
          siteConfigRef.current = remoteConfig;
          setSiteConfig(remoteConfig);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/site');
      }
    );

    return () => {
      unsubLessons();
      unsubSettings();
    };
  }, [authReady, isFirebaseAdmin, showToast]);

  // Real-time Firestore listener: signed-in learner userProgress
  useEffect(() => {
    if (!authReady || !firebaseUser?.emailVerified) return;

    const uid = sanitizeDocumentId(firebaseUser.uid);
    const unsubProgress = onSnapshot(
      doc(db, 'userProgress', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<UserProgressState>;
          const merged: UserProgressState = {
            bookmarkedLessonIds: Array.isArray(data.bookmarkedLessonIds)
              ? data.bookmarkedLessonIds
              : [],
            completedLessonIds: Array.isArray(data.completedLessonIds)
              ? data.completedLessonIds
              : [],
            savedVocab: Array.isArray(data.savedVocab) ? data.savedVocab : [],
          };
          progressRef.current = merged;
          setProgress(merged);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `userProgress/${uid}`);
      }
    );

    return () => unsubProgress();
  }, [authReady, firebaseUser]);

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
      const normalized = { ...lesson, id: sanitizeDocumentId(lesson.id) };
      setLessons((prev) => {
        const next = [normalized, ...prev];
        lessonsRef.current = next;
        return next;
      });
      scheduleProjectSync();
      if (isFirebaseAdminRef.current) {
        void (async () => {
          try {
            setCloudSyncing(true);
            await saveLessonToFirestore(normalized);
            showToast('새 학습 게시물이 Firebase 클라우드에 저장되었습니다.');
          } catch (err) {
            showToast(getFirebaseFriendlyErrorMessage(err), 'error');
          } finally {
            setCloudSyncing(false);
          }
        })();
      } else {
        showToast('새 학습 게시물이 등록되었습니다.');
      }
    },
    [scheduleProjectSync, showToast]
  );

  const updateLesson = useCallback(
    (lesson: LessonPost) => {
      const safeId = sanitizeDocumentId(lesson.id);
      const normalized = { ...lesson, id: safeId };
      setLessons((prev) => {
        const next = prev.map((item) => (item.id === lesson.id ? normalized : item));
        lessonsRef.current = next;
        return next;
      });
      scheduleProjectSync();
      if (isFirebaseAdminRef.current) {
        void (async () => {
          try {
            setCloudSyncing(true);
            await saveLessonToFirestore(normalized, lessonMetaMapRef.current.get(safeId));
            showToast('학습 게시물이 Firebase 클라우드에 저장되었습니다.');
          } catch (err) {
            showToast(getFirebaseFriendlyErrorMessage(err), 'error');
          } finally {
            setCloudSyncing(false);
          }
        })();
      } else {
        showToast('학습 게시물이 저장되었습니다.');
      }
    },
    [scheduleProjectSync, showToast]
  );

  const deleteLesson = useCallback(
    (id: string) => {
      setLessons((prev) => {
        const next = prev.filter((item) => item.id !== id);
        lessonsRef.current = next;
        return next;
      });
      scheduleProjectSync();
      if (isFirebaseAdminRef.current) {
        void (async () => {
          try {
            setCloudSyncing(true);
            await deleteLessonFromFirestore(id);
            showToast('게시물이 Firebase 클라우드에서 삭제되었습니다.', 'info');
          } catch (err) {
            showToast(getFirebaseFriendlyErrorMessage(err), 'error');
          } finally {
            setCloudSyncing(false);
          }
        })();
      } else {
        showToast('게시물이 삭제되었습니다.', 'info');
      }
    },
    [scheduleProjectSync, showToast]
  );

  const togglePublishStatus = useCallback(
    (id: string) => {
      const existing = lessonsRef.current.find((item) => item.id === id);
      const updatedTarget: LessonPost | null = existing
        ? {
            ...existing,
            status: (existing.status === 'published' ? 'draft' : 'published') as LessonPost['status'],
            updatedAt: new Date().toISOString(),
          }
        : null;

      setLessons((prev) => {
        const next = prev.map((item) =>
          item.id === id && updatedTarget ? updatedTarget : item
        );
        lessonsRef.current = next;
        return next;
      });
      scheduleProjectSync();
      if (isFirebaseAdminRef.current && updatedTarget) {
        const targetToSave = updatedTarget;
        const safeId = sanitizeDocumentId(targetToSave.id);
        void (async () => {
          try {
            setCloudSyncing(true);
            await saveLessonToFirestore(targetToSave, lessonMetaMapRef.current.get(safeId));
            showToast('게시 상태가 Firebase 클라우드에 반영되었습니다.');
          } catch (err) {
            showToast(getFirebaseFriendlyErrorMessage(err), 'error');
          } finally {
            setCloudSyncing(false);
          }
        })();
      } else {
        showToast('게시 상태가 변경되었습니다.');
      }
    },
    [scheduleProjectSync, showToast]
  );

  const incrementViews = useCallback((id: string) => {
    setLessons((prev) =>
      prev.map((item) => (item.id === id ? { ...item, views: item.views + 1 } : item))
    );
  }, []);

  const scheduleCloudSettingsSync = useCallback(() => {
    if (!isFirebaseAdminRef.current) return;
    if (cloudConfigTimerRef.current !== null) {
      window.clearTimeout(cloudConfigTimerRef.current);
    }
    cloudConfigTimerRef.current = window.setTimeout(() => {
      cloudConfigTimerRef.current = null;
      void (async () => {
        try {
          setCloudSyncing(true);
          await saveSiteSettingsToFirestore(siteConfigRef.current);
        } catch (err) {
          showToast(getFirebaseFriendlyErrorMessage(err), 'error');
        } finally {
          setCloudSyncing(false);
        }
      })();
    }, 550);
  }, [showToast]);

  const updateSiteConfig = useCallback(
    (updater: Partial<SiteConfig> | ((prev: SiteConfig) => SiteConfig)) => {
      setSiteConfig((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        siteConfigRef.current = next;
        return next;
      });
      scheduleProjectSync();
      scheduleCloudSettingsSync();
    },
    [scheduleCloudSettingsSync, scheduleProjectSync]
  );

  const resetSiteConfig = useCallback(() => {
    siteConfigRef.current = DEFAULT_SITE_CONFIG;
    setSiteConfig(DEFAULT_SITE_CONFIG);
    scheduleProjectSync();
    if (isFirebaseAdminRef.current) {
      void saveSiteSettingsToFirestore(DEFAULT_SITE_CONFIG).catch((err) => {
        showToast(getFirebaseFriendlyErrorMessage(err), 'error');
      });
    }
    showToast('디자인 및 사이트 설정이 기본값으로 초기화되었습니다.', 'info');
  }, [scheduleProjectSync, showToast]);

  const importBackupData = useCallback(
    async (payload: { lessons: LessonPost[]; siteConfig: SiteConfig }) => {
      lessonsRef.current = payload.lessons;
      siteConfigRef.current = payload.siteConfig;
      setLessons(payload.lessons);
      setSiteConfig(payload.siteConfig);
      try {
        localStorage.setItem(STORAGE_KEYS.LOCAL_DIRTY_AT, String(Date.now()));
      } catch {
        // Ignore storage errors
      }
      if (devSyncAvailableRef.current) {
        await pushToProjectFile(payload.lessons, payload.siteConfig);
      }
      if (isFirebaseAdminRef.current) {
        try {
          setCloudSyncing(true);
          await pushAllToFirestore(payload.lessons, payload.siteConfig, lessonMetaMapRef.current);
          showToast('백업 데이터를 불러와 Firebase 클라우드에도 반영했습니다.');
          return;
        } catch (err) {
          showToast(getFirebaseFriendlyErrorMessage(err), 'error');
          return;
        } finally {
          setCloudSyncing(false);
        }
      }
      showToast('백업 데이터를 성공적으로 불러왔습니다.');
    },
    [pushToProjectFile, showToast]
  );

  const persistProgressToCloud = useCallback((nextProgress: UserProgressState) => {
    const user = firebaseUserRef.current;
    if (!user || !user.emailVerified) return;
    void saveUserProgressToFirestore(user.uid, nextProgress).catch(() => {
      // Ignore background progress sync error if user signed out
    });
  }, []);

  const toggleBookmarkLesson = useCallback(
    (id: string) => {
      const exists = progressRef.current.bookmarkedLessonIds.includes(id);
      const nextProgress: UserProgressState = {
        ...progressRef.current,
        bookmarkedLessonIds: exists
          ? progressRef.current.bookmarkedLessonIds.filter((item) => item !== id)
          : [id, ...progressRef.current.bookmarkedLessonIds],
      };
      progressRef.current = nextProgress;
      setProgress(nextProgress);
      persistProgressToCloud(nextProgress);
      setLessons((prev) =>
        prev.map((lesson) => {
          if (lesson.id !== id) return lesson;
          return {
            ...lesson,
            bookmarksCount: Math.max(0, lesson.bookmarksCount + (exists ? -1 : 1)),
          };
        })
      );
      showToast(
        exists ? '북마크에서 해제되었습니다.' : '내 학습 북마크에 저장되었습니다.'
      );
    },
    [persistProgressToCloud, showToast]
  );

  const toggleCompleteLesson = useCallback(
    (id: string) => {
      const wasCompleted = progressRef.current.completedLessonIds.includes(id);
      const nextProgress: UserProgressState = {
        ...progressRef.current,
        completedLessonIds: wasCompleted
          ? progressRef.current.completedLessonIds.filter((item) => item !== id)
          : [...progressRef.current.completedLessonIds, id],
      };
      progressRef.current = nextProgress;
      setProgress(nextProgress);
      persistProgressToCloud(nextProgress);
      showToast(wasCompleted ? '학습 완료 체크를 해제했습니다.' : '학습을 완료했어요! 멋집니다.');
    },
    [persistProgressToCloud, showToast]
  );

  const toggleSaveVocab = useCallback(
    (lesson: LessonPost, vocab: VocabItem) => {
      const exists = progressRef.current.savedVocab.some((v) => v.id === vocab.id);
      const nextProgress: UserProgressState = exists
        ? {
            ...progressRef.current,
            savedVocab: progressRef.current.savedVocab.filter((v) => v.id !== vocab.id),
          }
        : {
            ...progressRef.current,
            savedVocab: [
              {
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
              },
              ...progressRef.current.savedVocab,
            ],
          };
      progressRef.current = nextProgress;
      setProgress(nextProgress);
      persistProgressToCloud(nextProgress);
      showToast(exists ? '단어장에서 제거했습니다.' : `'${vocab.thai}' 단어를 내 단어장에 담았습니다.`);
    },
    [persistProgressToCloud, showToast]
  );

  const removeSavedVocab = useCallback(
    (vocabId: string) => {
      const nextProgress: UserProgressState = {
        ...progressRef.current,
        savedVocab: progressRef.current.savedVocab.filter((v) => v.id !== vocabId),
      };
      progressRef.current = nextProgress;
      setProgress(nextProgress);
      persistProgressToCloud(nextProgress);
      showToast('단어장에서 삭제했습니다.', 'info');
    },
    [persistProgressToCloud, showToast]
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
        devSyncAvailable,
        lastSyncedAt,
        isSyncing,
        syncNowToProject,
        importBackupData,
        firebaseUser,
        authReady,
        isFirebaseAdmin,
        cloudConnected,
        cloudLessonsCount,
        cloudSyncing,
        signInWithGoogle,
        signOutGoogle,
        uploadLocalDataToFirebase,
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
