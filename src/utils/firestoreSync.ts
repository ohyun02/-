import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { LessonPost, SiteConfig, UserProgressState } from '../types';

export interface LessonFirestoreMeta {
  authorUid: string;
  serverCreatedAt: Timestamp;
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const MAX_FIRESTORE_PAYLOAD_BYTES = 950_000;

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Timestamp)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function sanitizeDocumentId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned && VALID_ID_REGEX.test(cleaned) ? cleaned : `doc-${Date.now()}`;
}

function assertPayloadUnder1MB(obj: unknown, label: string): void {
  const bytes = new Blob([JSON.stringify(obj)]).size;
  if (bytes > MAX_FIRESTORE_PAYLOAD_BYTES) {
    throw new Error(
      `${label} 크기가 Firestore 문서 제한(1MB)을 초과했습니다. 썸네일이나 이미지를 더 작게 조절해 주세요.`
    );
  }
}

export function buildLessonPayload(
  lesson: LessonPost,
  existingMeta?: LessonFirestoreMeta
): Record<string, unknown> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('관리자 Google 로그인이 필요합니다.');
  }

  const safeId = sanitizeDocumentId(lesson.id);
  const safeTitle = clampString(lesson.title, 200, '제목 없음') || '제목 없음';

  const base: Record<string, unknown> = {
    id: safeId,
    title: safeTitle,
    category: lesson.category === 'song' ? 'song' : 'drama',
    sourceWork: clampString(lesson.sourceWork, 200),
    sceneOrSongGroup: clampString(lesson.sceneOrSongGroup, 200),
    status: lesson.status === 'draft' ? 'draft' : 'published',
    thumbnailUrl: clampString(lesson.thumbnailUrl, 800_000),
    mediaType: ['tts', 'audio', 'video', 'youtube'].includes(lesson.mediaType)
      ? lesson.mediaType
      : 'video',
    mediaUrl: clampString(lesson.mediaUrl, 2000),
    mediaDurationSec: Math.min(86400, Math.max(0, Number(lesson.mediaDurationSec) || 0)),
    thaiSentence: clampString(lesson.thaiSentence, 2000),
    koreanPronunciation: clampString(lesson.koreanPronunciation, 2000),
    romanization: clampString(lesson.romanization, 2000),
    wordSegments: stripUndefined((lesson.wordSegments || []).slice(0, 100)),
    vocabList: stripUndefined((lesson.vocabList || []).slice(0, 100)),
    koreanTranslation: clampString(lesson.koreanTranslation, 2000),
    literalTranslation: clampString(lesson.literalTranslation, 2000),
    grammarNotes: stripUndefined((lesson.grammarNotes || []).slice(0, 100)),
    tags: (lesson.tags || []).slice(0, 20).map((t) => clampString(t, 60)),
    createdAt: clampString(lesson.createdAt, 64, new Date().toISOString()),
    updatedAt: clampString(lesson.updatedAt, 64, new Date().toISOString()),
    views: Math.max(0, Number(lesson.views) || 0),
    bookmarksCount: Math.max(0, Number(lesson.bookmarksCount) || 0),
    seo: {
      metaTitle: clampString(lesson.seo?.metaTitle, 200),
      metaDescription: clampString(lesson.seo?.metaDescription, 500),
      keywords: clampString(lesson.seo?.keywords, 500),
      slug: clampString(lesson.seo?.slug, 200),
      ogImage: clampString(lesson.seo?.ogImage, 800_000),
    },
    authorUid: existingMeta?.authorUid || uid,
    serverCreatedAt: existingMeta?.serverCreatedAt || serverTimestamp(),
    serverUpdatedAt: serverTimestamp(),
  };

  if (typeof lesson.subSectionLabel === 'string' && lesson.subSectionLabel.trim()) {
    base.subSectionLabel = clampString(lesson.subSectionLabel, 200);
  }
  if (Array.isArray(lesson.dialogueLines)) {
    base.dialogueLines = stripUndefined(lesson.dialogueLines.slice(0, 300));
  }
  if (lesson.referenceTable && typeof lesson.referenceTable === 'object') {
    base.referenceTable = stripUndefined(lesson.referenceTable);
  }
  if (Array.isArray(lesson.lyricStanzas)) {
    base.lyricStanzas = stripUndefined(lesson.lyricStanzas.slice(0, 300));
  }
  if (typeof lesson.isFeatured === 'boolean') {
    base.isFeatured = lesson.isFeatured;
  }

  assertPayloadUnder1MB(
    { ...base, serverCreatedAt: 'ts', serverUpdatedAt: 'ts' },
    `게시물 '${safeTitle}'`
  );
  return base;
}

export async function saveLessonToFirestore(
  lesson: LessonPost,
  existingMeta?: LessonFirestoreMeta
): Promise<void> {
  const safeId = sanitizeDocumentId(lesson.id);
  const path = `lessons/${safeId}`;
  const payload = buildLessonPayload({ ...lesson, id: safeId }, existingMeta);

  try {
    if (existingMeta) {
      const updatePayload = { ...payload };
      delete updatePayload.id;
      delete updatePayload.createdAt;
      delete updatePayload.authorUid;
      delete updatePayload.serverCreatedAt;
      await updateDoc(doc(db, 'lessons', safeId), updatePayload);
    } else {
      await setDoc(doc(db, 'lessons', safeId), payload);
    }
  } catch (error) {
    handleFirestoreError(error, existingMeta ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteLessonFromFirestore(lessonId: string): Promise<void> {
  const safeId = sanitizeDocumentId(lessonId);
  const path = `lessons/${safeId}`;
  try {
    await deleteDoc(doc(db, 'lessons', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSiteSettingsToFirestore(config: SiteConfig): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('관리자 Google 로그인이 필요합니다.');
  }

  const payload = {
    brandName: clampString(config.brandName, 100, '태국어익히기') || '태국어익히기',
    slogan: clampString(config.slogan, 300),
    heroTitle: clampString(config.heroTitle, 300),
    heroSubtitle: clampString(config.heroSubtitle, 1000),
    heroFeaturedLabel: clampString(config.heroFeaturedLabel, 100),
    heroImageUrl: clampString(config.heroImageUrl, 700_000),
    defaultThumbnailUrl: clampString(config.defaultThumbnailUrl, 700_000),
    footerCopyright: clampString(config.footerCopyright, 300),
    themePreset: ['mint-scrapbook', 'cream-grid', 'charcoal-night'].includes(config.themePreset)
      ? config.themePreset
      : 'mint-scrapbook',
    primaryColor: clampString(config.primaryColor, 32, '#1E7E79'),
    accentColor: clampString(config.accentColor, 32, '#F5D76E'),
    backgroundTexture: ['grid', 'canvas', 'plain'].includes(config.backgroundTexture)
      ? config.backgroundTexture
      : 'grid',
    fontStyle: ['modern', 'editorial'].includes(config.fontStyle) ? config.fontStyle : 'modern',
    thaiFontSizePx: Math.min(64, Math.max(18, Number(config.thaiFontSizePx) || 34)),
    globalSeo: {
      siteName: clampString(config.globalSeo?.siteName, 100),
      defaultMetaTitle: clampString(config.globalSeo?.defaultMetaTitle, 200),
      defaultMetaDescription: clampString(config.globalSeo?.defaultMetaDescription, 500),
      defaultKeywords: clampString(config.globalSeo?.defaultKeywords, 500),
      defaultOgImage: clampString(config.globalSeo?.defaultOgImage, 700_000),
    },
    socialLinks: stripUndefined((config.socialLinks || []).slice(0, 10)),
    updatedByUid: uid,
    serverUpdatedAt: serverTimestamp(),
  };

  assertPayloadUnder1MB({ ...payload, serverUpdatedAt: 'ts' }, '사이트 설정');

  try {
    await setDoc(doc(db, 'settings', 'site'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/site');
  }
}

export async function saveUserProgressToFirestore(
  userId: string,
  progress: UserProgressState
): Promise<void> {
  const safeUid = sanitizeDocumentId(userId);
  const path = `userProgress/${safeUid}`;
  const payload = {
    userId: safeUid,
    bookmarkedLessonIds: (progress.bookmarkedLessonIds || [])
      .slice(0, 500)
      .map((id) => clampString(id, 128)),
    completedLessonIds: (progress.completedLessonIds || [])
      .slice(0, 500)
      .map((id) => clampString(id, 128)),
    savedVocab: stripUndefined((progress.savedVocab || []).slice(0, 1000)),
    serverUpdatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'userProgress', safeUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function pushAllToFirestore(
  lessons: LessonPost[],
  siteConfig: SiteConfig,
  metaMap: Map<string, LessonFirestoreMeta>
): Promise<number> {
  let count = 0;
  for (const lesson of lessons) {
    const safeId = sanitizeDocumentId(lesson.id);
    await saveLessonToFirestore({ ...lesson, id: safeId }, metaMap.get(safeId));
    count++;
  }
  await saveSiteSettingsToFirestore(siteConfig);
  return count;
}

export function extractLessonFromFirestoreDoc(
  docId: string,
  raw: Record<string, unknown>
): { lesson: LessonPost; meta?: LessonFirestoreMeta } {
  const lesson: LessonPost = {
    id: typeof raw.id === 'string' ? raw.id : docId,
    title: typeof raw.title === 'string' ? raw.title : '',
    category: raw.category === 'song' ? 'song' : 'drama',
    sourceWork: typeof raw.sourceWork === 'string' ? raw.sourceWork : '',
    sceneOrSongGroup: typeof raw.sceneOrSongGroup === 'string' ? raw.sceneOrSongGroup : '',
    subSectionLabel: typeof raw.subSectionLabel === 'string' ? raw.subSectionLabel : undefined,
    status: raw.status === 'draft' ? 'draft' : 'published',
    thumbnailUrl: typeof raw.thumbnailUrl === 'string' ? raw.thumbnailUrl : '',
    mediaType:
      raw.mediaType === 'tts' ||
      raw.mediaType === 'audio' ||
      raw.mediaType === 'video' ||
      raw.mediaType === 'youtube'
        ? raw.mediaType
        : 'video',
    mediaUrl: typeof raw.mediaUrl === 'string' ? raw.mediaUrl : '',
    mediaDurationSec: typeof raw.mediaDurationSec === 'number' ? raw.mediaDurationSec : 0,
    thaiSentence: typeof raw.thaiSentence === 'string' ? raw.thaiSentence : '',
    koreanPronunciation:
      typeof raw.koreanPronunciation === 'string' ? raw.koreanPronunciation : '',
    romanization: typeof raw.romanization === 'string' ? raw.romanization : '',
    wordSegments: Array.isArray(raw.wordSegments) ? (raw.wordSegments as LessonPost['wordSegments']) : [],
    vocabList: Array.isArray(raw.vocabList) ? (raw.vocabList as LessonPost['vocabList']) : [],
    koreanTranslation: typeof raw.koreanTranslation === 'string' ? raw.koreanTranslation : '',
    literalTranslation: typeof raw.literalTranslation === 'string' ? raw.literalTranslation : '',
    grammarNotes: Array.isArray(raw.grammarNotes) ? (raw.grammarNotes as LessonPost['grammarNotes']) : [],
    dialogueLines: Array.isArray(raw.dialogueLines)
      ? (raw.dialogueLines as LessonPost['dialogueLines'])
      : undefined,
    referenceTable:
      raw.referenceTable && typeof raw.referenceTable === 'object'
        ? (raw.referenceTable as LessonPost['referenceTable'])
        : undefined,
    lyricStanzas: Array.isArray(raw.lyricStanzas)
      ? (raw.lyricStanzas as LessonPost['lyricStanzas'])
      : undefined,
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    views: typeof raw.views === 'number' ? raw.views : 0,
    bookmarksCount: typeof raw.bookmarksCount === 'number' ? raw.bookmarksCount : 0,
    isFeatured: typeof raw.isFeatured === 'boolean' ? raw.isFeatured : undefined,
    seo: (raw.seo && typeof raw.seo === 'object'
      ? raw.seo
      : {
          metaTitle: '',
          metaDescription: '',
          keywords: '',
          slug: docId,
          ogImage: '',
        }) as LessonPost['seo'],
  };

  const meta: LessonFirestoreMeta | undefined =
    typeof raw.authorUid === 'string' && raw.serverCreatedAt instanceof Timestamp
      ? {
          authorUid: raw.authorUid,
          serverCreatedAt: raw.serverCreatedAt,
        }
      : undefined;

  return { lesson, meta };
}

export function extractSiteConfigFromFirestoreDoc(
  raw: Record<string, unknown>,
  fallback: SiteConfig
): SiteConfig {
  return {
    brandName: typeof raw.brandName === 'string' ? raw.brandName : fallback.brandName,
    slogan: typeof raw.slogan === 'string' ? raw.slogan : fallback.slogan,
    heroTitle: typeof raw.heroTitle === 'string' ? raw.heroTitle : fallback.heroTitle,
    heroSubtitle: typeof raw.heroSubtitle === 'string' ? raw.heroSubtitle : fallback.heroSubtitle,
    heroFeaturedLabel:
      typeof raw.heroFeaturedLabel === 'string'
        ? raw.heroFeaturedLabel
        : fallback.heroFeaturedLabel,
    heroImageUrl:
      typeof raw.heroImageUrl === 'string' ? raw.heroImageUrl : fallback.heroImageUrl,
    defaultThumbnailUrl:
      typeof raw.defaultThumbnailUrl === 'string'
        ? raw.defaultThumbnailUrl
        : fallback.defaultThumbnailUrl,
    footerCopyright:
      typeof raw.footerCopyright === 'string' ? raw.footerCopyright : fallback.footerCopyright,
    themePreset:
      raw.themePreset === 'mint-scrapbook' ||
      raw.themePreset === 'cream-grid' ||
      raw.themePreset === 'charcoal-night'
        ? raw.themePreset
        : fallback.themePreset,
    primaryColor:
      typeof raw.primaryColor === 'string' ? raw.primaryColor : fallback.primaryColor,
    accentColor: typeof raw.accentColor === 'string' ? raw.accentColor : fallback.accentColor,
    backgroundTexture:
      raw.backgroundTexture === 'grid' ||
      raw.backgroundTexture === 'canvas' ||
      raw.backgroundTexture === 'plain'
        ? raw.backgroundTexture
        : fallback.backgroundTexture,
    fontStyle:
      raw.fontStyle === 'modern' || raw.fontStyle === 'editorial'
        ? raw.fontStyle
        : fallback.fontStyle,
    thaiFontSizePx:
      typeof raw.thaiFontSizePx === 'number' ? raw.thaiFontSizePx : fallback.thaiFontSizePx,
    globalSeo:
      raw.globalSeo && typeof raw.globalSeo === 'object'
        ? (raw.globalSeo as SiteConfig['globalSeo'])
        : fallback.globalSeo,
    socialLinks: Array.isArray(raw.socialLinks)
      ? (raw.socialLinks as SiteConfig['socialLinks'])
      : fallback.socialLinks,
  };
}

export function compressImageFileToDataUrl(
  file: File,
  maxDim = 1200,
  quality = 0.82
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('이미지 캔버스를 생성할 수 없습니다.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('이미지를 불러올 수 없습니다.'));
    };
    img.src = objectUrl;
  });
}

export function getFirebaseFriendlyErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return '오늘의 Firebase 무료 사용량 한도를 초과했습니다. 내일 한도가 초기화됩니다.';
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('Missing or insufficient permissions')) {
    return '권한이 없습니다. 관리자 Google 계정(ohyun9302@gmail.com)으로 로그인되어 있는지 확인해 주세요.';
  }
  if (raw.includes('auth/unauthorized-domain')) {
    return '현재 도메인이 Firebase 인증 허용 도메인에 등록되지 않았습니다. Firebase Console > Authentication > Settings > Authorized domains에 현재 도메인을 추가해 주세요.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return '로그인 창이 닫혔습니다. 다시 시도해 주세요.';
  }
  return raw;
}

export { collection };
