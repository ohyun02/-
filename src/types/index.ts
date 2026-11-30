export type LessonCategory = 'drama' | 'song';
export type MediaType = 'tts' | 'audio' | 'video' | 'youtube';
export type PublishStatus = 'published' | 'draft';

export interface VocabItem {
  id: string;
  thai: string;
  pos: string;
  koreanPronunciation: string;
  romanization: string;
  meaning: string;
  exampleThai: string;
  exampleKorean: string;
}

export interface GrammarNote {
  id: string;
  title: string;
  highlightToken: string;
  summary: string;
  detail: string;
  exampleThai: string;
  exampleKorean: string;
}

export interface WordSegment {
  id: string;
  text: string;
  vocabId?: string;
}

export interface DialogueWordToken {
  id: string;
  thai: string;
  koreanPron: string;
  meaning: string;
}

export interface DialogueLine {
  id: string;
  speaker: string;
  thaiSentence: string;
  koreanPronunciation: string;
  wordTokens: DialogueWordToken[];
  translation: string;
  literalTranslation?: string;
  notes: string[];
  audioUrl?: string;
  startTimeSec?: number;
}

export interface ReferenceTableRow {
  label: string;
  tone: string;
  usage: string;
}

export interface ReferenceTable {
  title: string;
  columns: [string, string, string];
  rows: ReferenceTableRow[];
}

export interface AlphabetWordCell {
  id: string;
  thaiWord: string;
  koreanPron: string;
  consonants: string;
  vowelsAndTones: string;
  meaning: string;
}

export interface SongLyricStanza {
  id: string;
  thaiLine: string;
  koreanPronunciation: string;
  translation: string;
  cells: AlphabetWordCell[];
  notes: string[];
  audioUrl?: string;
  startTimeSec?: number;
}

export interface LessonSEO {
  metaTitle: string;
  metaDescription: string;
  keywords: string;
  slug: string;
  ogImage: string;
}

export interface LessonPost {
  id: string;
  title: string;
  category: LessonCategory;
  /** 드라마 대사: 드라마 제목 (예: Duang With You) / 노래 가사: 가수명 (예: DEXX) */
  sourceWork: string;
  /** 드라마 대사: 장면·에피소드 구분 (예: ep 1 러이끄라통) / 노래 가사: 곡명 (예: Skinship) */
  sceneOrSongGroup: string;
  /** 장면 내 순서 또는 구분 태그 (예: Scene 1 · 첫 만남) */
  subSectionLabel?: string;
  status: PublishStatus;
  thumbnailUrl: string;
  mediaType: MediaType;
  mediaUrl: string;
  mediaDurationSec: number;
  /** 대표 태국어 문장 (목록 미리보기 및 오디오 기본 재생용) */
  thaiSentence: string;
  koreanPronunciation: string;
  romanization: string;
  wordSegments: WordSegment[];
  vocabList: VocabItem[];
  koreanTranslation: string;
  literalTranslation: string;
  grammarNotes: GrammarNote[];
  /** 드라마 대사용: 화자별 대사·단어 정렬 스크립트 */
  dialogueLines?: DialogueLine[];
  /** 드라마 대사용: 보충 학습 표 (예: 태국어 1인칭 비교) */
  referenceTable?: ReferenceTable;
  /** 노래 가사용: 태국어 알파벳(자음/모음/성조) 분해 학습 */
  lyricStanzas?: SongLyricStanza[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
  views: number;
  bookmarksCount: number;
  isFeatured?: boolean;
  seo: LessonSEO;
}

export type ThemePresetId = 'mint-scrapbook' | 'cream-grid' | 'charcoal-night';
export type BackgroundTexture = 'grid' | 'canvas' | 'plain';
export type FontStyle = 'modern' | 'editorial';

export interface SocialLinkItem {
  id: string;
  platform: 'instagram' | 'youtube' | 'x' | 'blog';
  label: string;
  url: string;
  enabled: boolean;
  showInHeader: boolean;
  showInFooter: boolean;
}

export interface GlobalSEOConfig {
  siteName: string;
  defaultMetaTitle: string;
  defaultMetaDescription: string;
  defaultKeywords: string;
  defaultOgImage: string;
}

export interface SiteConfig {
  brandName: string;
  slogan: string;
  heroTitle: string;
  heroSubtitle: string;
  heroFeaturedLabel: string;
  heroImageUrl: string;
  defaultThumbnailUrl: string;
  footerCopyright: string;
  themePreset: ThemePresetId;
  primaryColor: string;
  accentColor: string;
  backgroundTexture: BackgroundTexture;
  fontStyle: FontStyle;
  thaiFontSizePx: number;
  globalSeo: GlobalSEOConfig;
  socialLinks: SocialLinkItem[];
}

export interface SavedVocabItem {
  id: string;
  lessonId: string;
  lessonTitle: string;
  thai: string;
  pos: string;
  koreanPronunciation: string;
  romanization: string;
  meaning: string;
  exampleThai: string;
  exampleKorean: string;
  savedAt: string;
}

export interface UserProgressState {
  bookmarkedLessonIds: string[];
  completedLessonIds: string[];
  savedVocab: SavedVocabItem[];
}
