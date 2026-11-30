import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Clock,
  Copy,
  Crop,
  Eye,
  Film,
  GripVertical,
  Loader2,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import { GENERATED_GALLERY_IMAGES } from '../../data/defaultData';
import { useApp } from '../../context/AppContext';
import {
  AlphabetWordCell,
  DialogueLine,
  GrammarNote,
  LessonCategory,
  LessonPost,
  MediaType,
  PublishStatus,
  SongLyricStanza,
  VocabItem,
} from '../../types';
import { resolveMediaUrl, saveVideoFile } from '../../utils/mediaStorage';
import { formatTimeline, parseTimelineInput } from '../../utils/timecode';
import { LessonThumbnail } from '../ScrapbookArt';
import { ThumbnailCropModal } from './ThumbnailCropModal';

function TimelineInput({
  value,
  onChange,
}: {
  value?: number;
  onChange: (sec: number | undefined) => void;
}) {
  const [text, setText] = useState(() => (value !== undefined ? formatTimeline(value) : ''));

  useEffect(() => {
    setText(value !== undefined ? formatTimeline(value) : '');
  }, [value]);

  const commit = () => {
    const trimmed = text.trim();
    if (!trimmed) {
      onChange(undefined);
      setText('');
      return;
    }
    const parsed = parseTimelineInput(trimmed);
    if (parsed !== undefined) {
      onChange(parsed);
      setText(formatTimeline(parsed));
    } else {
      setText(value !== undefined ? formatTimeline(value) : '');
    }
  };

  return (
    <input
      type="text"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
      placeholder="예: 0:12"
      aria-label="대사 사운드 영상 타임라인"
      className="w-24 px-2 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-mono text-center tabular-nums focus:border-[var(--color-primary)] focus:outline-none"
    />
  );
}

interface LessonEditorProps {
  initialLesson: LessonPost | null;
  onCancel: () => void;
  onSaved: () => void;
}

function createEmptyLesson(defaultThumb: string): LessonPost {
  const now = new Date().toISOString();
  const id = `lesson-${Date.now()}`;
  return {
    id,
    title: '',
    category: 'drama',
    sourceWork: 'Duang With You',
    sceneOrSongGroup: 'ep 1 러이끄라통',
    subSectionLabel: '',
    status: 'published',
    thumbnailUrl: defaultThumb,
    mediaType: 'video',
    mediaUrl: '',
    mediaDurationSec: 15,
    thaiSentence: '',
    koreanPronunciation: '',
    romanization: '',
    wordSegments: [],
    vocabList: [
      {
        id: `v-${Date.now()}`,
        thai: '',
        pos: '명사',
        koreanPronunciation: '',
        romanization: '',
        meaning: '',
        exampleThai: '',
        exampleKorean: '',
      },
    ],
    koreanTranslation: '',
    literalTranslation: '',
    dialogueLines: [],
    lyricStanzas: [],
    grammarNotes: [
      {
        id: `g-${Date.now()}`,
        title: '',
        highlightToken: '',
        summary: '',
        detail: '',
        exampleThai: '',
        exampleKorean: '',
      },
    ],
    tags: [],
    createdAt: now,
    updatedAt: now,
    views: 0,
    bookmarksCount: 0,
    isFeatured: false,
    seo: {
      metaTitle: '',
      metaDescription: '',
      keywords: '',
      slug: `thai-lesson-${Date.now().toString().slice(-5)}`,
      ogImage: defaultThumb,
    },
  };
}

export function LessonEditor({ initialLesson, onCancel, onSaved }: LessonEditorProps) {
  const {
    siteConfig,
    addLesson,
    updateLesson,
    showToast,
    speakAiThai,
    speakingKey,
  } = useApp();
  const isEditing = Boolean(initialLesson);

  const [form, setForm] = useState<LessonPost>(() =>
    initialLesson
      ? JSON.parse(JSON.stringify(initialLesson))
      : createEmptyLesson(siteConfig.defaultThumbnailUrl)
  );
  const [tagsInput, setTagsInput] = useState(() =>
    initialLesson ? initialLesson.tags.join(', ') : 'DuangWithYou, 회화'
  );
  const [showPreview, setShowPreview] = useState(false);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const [previewVideoUrl, setPreviewVideoUrl] = useState('');
  const [previewTimeSec, setPreviewTimeSec] = useState(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState(false);
  const [cropModalSrc, setCropModalSrc] = useState<string | null>(null);
  const lineCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const [draggedLineIdx, setDraggedLineIdx] = useState<number | null>(null);
  const [dragOverLineIdx, setDragOverLineIdx] = useState<number | null>(null);

  const isYouTubeUrl = (url: string) =>
    /youtube\.com\/(watch\?v=|shorts\/|embed\/)|youtu\.be\//.test(url);

  useEffect(() => {
    let revokeFn: (() => void) | undefined;
    let cancelled = false;
    if (!form.mediaUrl || isYouTubeUrl(form.mediaUrl)) {
      setPreviewVideoUrl('');
      return;
    }
    resolveMediaUrl(form.mediaUrl)
      .then(({ url, revoke }) => {
        if (cancelled) {
          revoke?.();
          return;
        }
        setPreviewVideoUrl(url);
        revokeFn = revoke;
      })
      .catch(() => {
        if (!cancelled) setPreviewVideoUrl('');
      });

    return () => {
      cancelled = true;
      revokeFn?.();
    };
  }, [form.mediaUrl]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('JPG, PNG, WebP 등 이미지 파일만 업로드할 수 있습니다.', 'error');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      showToast('원본 이미지는 15MB 이하만 불러올 수 있습니다.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropModalSrc(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/')) {
      showToast('MP4, WebM 등 짧은 영상 파일만 업로드할 수 있습니다.', 'error');
      return;
    }
    if (file.size > 300 * 1024 * 1024) {
      showToast('짧은 영상 파일은 300MB 이하만 업로드할 수 있습니다.', 'error');
      return;
    }

    setIsUploadingVideo(true);
    try {
      const idbUrl = await saveVideoFile(file);

      // Probe video duration if readable by browser
      let detectedDuration = form.mediaDurationSec;
      try {
        const tempUrl = URL.createObjectURL(file);
        detectedDuration = await new Promise<number>((resolve) => {
          const v = document.createElement('video');
          v.preload = 'metadata';
          v.onloadedmetadata = () => {
            const d = Number.isFinite(v.duration) ? Math.max(2, Math.round(v.duration)) : form.mediaDurationSec;
            URL.revokeObjectURL(tempUrl);
            resolve(d);
          };
          v.onerror = () => {
            URL.revokeObjectURL(tempUrl);
            resolve(form.mediaDurationSec);
          };
          v.src = tempUrl;
        });
      } catch {
        // Fallback to existing duration
      }

      setForm((prev) => ({
        ...prev,
        mediaType: 'video',
        mediaUrl: idbUrl,
        mediaDurationSec: detectedDuration,
      }));
      showToast('짧은 영상이 업로드되었습니다.');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'QuotaExceededError') {
        showToast('브라우저 저장 용량이 부족합니다. 더 작은 영상 파일을 사용해 주세요.', 'error');
      } else {
        showToast('영상 저장 중 오류가 발생했습니다.', 'error');
      }
    } finally {
      setIsUploadingVideo(false);
    }
  };

  const captureCurrentVideoTime = (): number | null => {
    const vid = previewVideoRef.current;
    if (!vid || !previewVideoUrl) {
      showToast(
        '오른쪽 미리보기 영상에서 재생 위치를 맞추거나 시간(예: 0:12)을 직접 입력해 주세요.',
        'info'
      );
      return null;
    }
    return Math.round(vid.currentTime * 10) / 10;
  };

  const previewVideoAtTimeline = (sec: number) => {
    const vid = previewVideoRef.current;
    if (!vid || !previewVideoUrl) {
      showToast('미리보기 가능한 영상 파일이 연결되어 있지 않습니다.', 'info');
      return;
    }
    vid.currentTime = Math.max(0, sec);
    vid.play().catch(() => {});
  };

  // Vocab List Actions
  const addVocab = () => {
    const newItem: VocabItem = {
      id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      thai: '',
      pos: '명사',
      koreanPronunciation: '',
      romanization: '',
      meaning: '',
      exampleThai: '',
      exampleKorean: '',
    };
    setForm((prev) => ({ ...prev, vocabList: [...prev.vocabList, newItem] }));
  };

  const updateVocab = (idx: number, patch: Partial<VocabItem>) => {
    setForm((prev) => {
      const next = [...prev.vocabList];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, vocabList: next };
    });
  };

  const moveVocab = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= form.vocabList.length) return;
    setForm((prev) => {
      const next = [...prev.vocabList];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...prev, vocabList: next };
    });
  };

  const removeVocab = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      vocabList: prev.vocabList.filter((_, i) => i !== idx),
    }));
  };

  // Drama Dialogue Line Actions
  const addDialogueLine = () => {
    const newLine: DialogueLine = {
      id: `dl-${Date.now()}`,
      speaker: 'Duang',
      thaiSentence: '',
      koreanPronunciation: '',
      wordTokens: [{ id: `wt-${Date.now()}`, thai: '', koreanPron: '', meaning: '' }],
      translation: '',
      notes: [],
    };
    setForm((prev) => ({
      ...prev,
      dialogueLines: [...(prev.dialogueLines || []), newLine],
    }));
  };

  const updateDialogueLine = (idx: number, patch: Partial<DialogueLine>) => {
    setForm((prev) => {
      const next = [...(prev.dialogueLines || [])];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, dialogueLines: next };
    });
  };

  const removeDialogueLine = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      dialogueLines: (prev.dialogueLines || []).filter((_, i) => i !== idx),
    }));
  };

  const duplicateDialogueLine = (idx: number) => {
    const lines = form.dialogueLines || [];
    const source = lines[idx];
    if (!source) return;
    const stamp = Date.now();
    const rand = Math.random().toString(36).slice(2, 5);
    const cloned: DialogueLine = {
      ...source,
      id: `dl-${stamp}-${rand}`,
      notes: [...source.notes],
      wordTokens: source.wordTokens.map((tok, tIdx) => ({
        ...tok,
        id: `wt-${stamp}-${tIdx}-${Math.random().toString(36).slice(2, 4)}`,
      })),
    };
    setForm((prev) => {
      const next = [...(prev.dialogueLines || [])];
      next.splice(idx + 1, 0, cloned);
      return { ...prev, dialogueLines: next };
    });
    showToast(`대사 #${idx + 1} 항목이 바로 아래에 복제되었습니다.`);
  };

  const reorderDialogueLines = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setForm((prev) => {
      const next = [...(prev.dialogueLines || [])];
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= next.length ||
        toIdx >= next.length
      ) {
        return prev;
      }
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, dialogueLines: next };
    });
  };

  const handleLineDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    idx: number,
    lineId: string
  ) => {
    setDraggedLineIdx(idx);
    setDragOverLineIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
    const cardEl = lineCardRefs.current[lineId];
    if (cardEl && e.dataTransfer.setDragImage) {
      e.dataTransfer.setDragImage(cardEl, 24, 24);
    }
  };

  const handleLineDragOver = (e: React.DragEvent<HTMLDivElement>, idx: number) => {
    if (draggedLineIdx === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverLineIdx !== idx) {
      setDragOverLineIdx(idx);
    }
  };

  const handleLineDrop = (e: React.DragEvent<HTMLDivElement>, targetIdx: number) => {
    e.preventDefault();
    if (draggedLineIdx !== null && draggedLineIdx !== targetIdx) {
      reorderDialogueLines(draggedLineIdx, targetIdx);
      showToast(`대사 순서가 #${targetIdx + 1} 위치로 변경되었습니다.`);
    }
    setDraggedLineIdx(null);
    setDragOverLineIdx(null);
  };

  const handleLineDragEnd = () => {
    setDraggedLineIdx(null);
    setDragOverLineIdx(null);
  };

  const splitThaiSentenceIntoWords = (sentence: string): string[] => {
    const trimmed = sentence.trim();
    if (!trimmed) return [];
    const bySpaces = trimmed.split(/\s+/).filter(Boolean);
    if (bySpaces.length > 1) return bySpaces;

    // Use Intl.Segmenter for Thai script without spaces when available
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      try {
        const segmenter = new Intl.Segmenter('th', { granularity: 'word' });
        const words: string[] = [];
        for (const seg of segmenter.segment(trimmed)) {
          const w = seg.segment.trim();
          if (w && seg.isWordLike) {
            words.push(w);
          }
        }
        if (words.length > 0) return words;
      } catch {
        // Fallback below
      }
    }
    return bySpaces;
  };

  const autoSplitLineTokens = (lineIdx: number) => {
    const line = (form.dialogueLines || [])[lineIdx];
    if (!line || !line.thaiSentence.trim()) {
      showToast('먼저 태국어 대사 원문을 입력해 주세요.', 'info');
      return;
    }
    const words = splitThaiSentenceIntoWords(line.thaiSentence);
    const existingMap = new Map(
      line.wordTokens.map((t) => [t.thai.trim(), t])
    );
    const nextTokens = words.map((word, wIdx) => {
      const prev = existingMap.get(word);
      return (
        prev || {
          id: `wt-${Date.now()}-${wIdx}`,
          thai: word,
          koreanPron: '',
          meaning: '',
        }
      );
    });
    updateDialogueLine(lineIdx, { wordTokens: nextTokens });
    showToast(`${nextTokens.length}개의 단어로 분리했습니다. 각 단어별로 AI 발음을 들을 수 있습니다.`);
  };

  const addTokenToDialogueLine = (lineIdx: number) => {
    const line = (form.dialogueLines || [])[lineIdx];
    if (!line) return;
    const nextTokens = [
      ...line.wordTokens,
      {
        id: `wt-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
        thai: '',
        koreanPron: '',
        meaning: '',
      },
    ];
    updateDialogueLine(lineIdx, { wordTokens: nextTokens });
  };

  // Song Stanza Alphabet Actions
  const addLyricStanza = () => {
    const newStanza: SongLyricStanza = {
      id: `st-${Date.now()}`,
      thaiLine: '',
      koreanPronunciation: '',
      translation: '',
      notes: [],
      cells: [
        {
          id: `cell-${Date.now()}`,
          thaiWord: '',
          koreanPron: '',
          consonants: '',
          vowelsAndTones: '',
          meaning: '',
        },
      ],
    };
    setForm((prev) => ({
      ...prev,
      lyricStanzas: [...(prev.lyricStanzas || []), newStanza],
    }));
  };

  const updateLyricStanza = (idx: number, patch: Partial<SongLyricStanza>) => {
    setForm((prev) => {
      const next = [...(prev.lyricStanzas || [])];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, lyricStanzas: next };
    });
  };

  const removeLyricStanza = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      lyricStanzas: (prev.lyricStanzas || []).filter((_, i) => i !== idx),
    }));
  };

  const addCellToStanza = (stanzaIdx: number) => {
    const newCell: AlphabetWordCell = {
      id: `cell-${Date.now()}-${Math.random().toString(36).slice(2, 4)}`,
      thaiWord: '',
      koreanPron: '',
      consonants: '',
      vowelsAndTones: '',
      meaning: '',
    };
    setForm((prev) => {
      const next = [...(prev.lyricStanzas || [])];
      next[stanzaIdx] = {
        ...next[stanzaIdx],
        cells: [...next[stanzaIdx].cells, newCell],
      };
      return { ...prev, lyricStanzas: next };
    });
  };

  // Grammar Block Actions
  const addGrammar = () => {
    const newNote: GrammarNote = {
      id: `g-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: '',
      highlightToken: '',
      summary: '',
      detail: '',
      exampleThai: '',
      exampleKorean: '',
    };
    setForm((prev) => ({ ...prev, grammarNotes: [...prev.grammarNotes, newNote] }));
  };

  const updateGrammar = (idx: number, patch: Partial<GrammarNote>) => {
    setForm((prev) => {
      const next = [...prev.grammarNotes];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, grammarNotes: next };
    });
  };

  const removeGrammar = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      grammarNotes: prev.grammarNotes.filter((_, i) => i !== idx),
    }));
  };

  const handleSave = (publishStatus?: PublishStatus) => {
    if (!form.title.trim()) {
      showToast('게시물 제목은 필수 입력 항목입니다.', 'error');
      return;
    }

    const cleanedVocab = form.vocabList.filter((v) => v.thai.trim() && v.meaning.trim());
    const cleanedGrammar = form.grammarNotes.filter((g) => g.title.trim() || g.detail.trim());

    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const cleanedDialogueLines = (form.dialogueLines || []).map((line) => ({
      ...line,
      wordTokens: line.wordTokens.filter((t) => t.thai.trim()),
    }));

    const fallbackThai =
      form.thaiSentence.trim() ||
      cleanedDialogueLines[0]?.thaiSentence?.trim() ||
      form.lyricStanzas?.[0]?.thaiLine?.trim() ||
      cleanedVocab[0]?.thai?.trim() ||
      '';
    const fallbackPron =
      form.koreanPronunciation.trim() ||
      cleanedDialogueLines[0]?.koreanPronunciation?.trim() ||
      form.lyricStanzas?.[0]?.koreanPronunciation?.trim() ||
      cleanedVocab[0]?.koreanPronunciation?.trim() ||
      '';
    const fallbackTranslation =
      form.koreanTranslation.trim() ||
      cleanedDialogueLines[0]?.translation?.trim() ||
      form.lyricStanzas?.[0]?.translation?.trim() ||
      '';

    const finalLesson: LessonPost = {
      ...form,
      thaiSentence: fallbackThai,
      koreanPronunciation: fallbackPron,
      koreanTranslation: fallbackTranslation,
      status: publishStatus ?? form.status,
      vocabList: cleanedVocab,
      grammarNotes: cleanedGrammar,
      dialogueLines: cleanedDialogueLines,
      wordSegments: [],
      tags: parsedTags,
      updatedAt: new Date().toISOString(),
      seo: {
        ...form.seo,
        metaTitle: form.seo.metaTitle || `${form.title} | ${siteConfig.brandName}`,
        metaDescription:
          form.seo.metaDescription ||
          `${fallbackThai || form.title}${fallbackTranslation ? ` (${fallbackTranslation})` : ''} — ${form.sourceWork} 태국어 학습 노트`,
        slug:
          form.seo.slug.trim() ||
          `lesson-${Date.now().toString().slice(-6)}`,
      },
    };

    if (isEditing) {
      updateLesson(finalLesson);
    } else {
      addLesson(finalLesson);
    }
    onSaved();
  };

  return (
    <div className="space-y-6">
      {/* Editor Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>목록으로</span>
          </button>
          <span className="text-[var(--border-hairline)]">|</span>
          <h2 className="text-lg font-bold text-[var(--text-primary)]">
            {isEditing ? '학습 게시물 수정' : '새 학습 게시물 작성'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
              showPreview
                ? 'bg-[var(--bg-mint-soft)] border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>{showPreview ? '에디터로 돌아가기' : '실시간 미리보기'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave('draft')}
            className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            임시저장
          </button>

          <button
            type="button"
            onClick={() => handleSave('published')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>저장 및 공개</span>
          </button>
        </div>
      </div>

      {showPreview ? (
        /* Live Preview Canvas */
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-6 sm:p-8 space-y-6">
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pb-3 border-b border-[var(--border-hairline)]">
            <span>
              미리보기 · {form.category === 'drama' ? '드라마 대사' : '노래 가사'} · {form.sourceWork} ·{' '}
              {form.sceneOrSongGroup}
            </span>
            <span>상태: {form.status === 'published' ? '공개' : '임시저장'}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-7 space-y-2">
              <h3 className="text-2xl font-bold text-[var(--text-primary)]">
                {form.title || '제목을 입력해 주세요'}
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">
                {form.subSectionLabel || form.sceneOrSongGroup}
              </p>
            </div>
            <div className="md:col-span-5 aspect-[4/3] rounded-lg overflow-hidden border border-[var(--border-hairline)]">
              <LessonThumbnail
                src={form.thumbnailUrl || siteConfig.defaultThumbnailUrl}
                alt={form.title || '미리보기'}
                category={form.category}
                title={form.sourceWork || '태국어익히기'}
                thaiPreview={
                  form.dialogueLines?.[0]?.thaiSentence ||
                  form.lyricStanzas?.[0]?.thaiLine ||
                  form.thaiSentence
                }
              />
            </div>
          </div>

          <div className="rounded-xl bg-[var(--bg-kraft)]/45 border border-[var(--border-hairline)] p-5">
            <p className="text-xs font-semibold text-[var(--text-muted)] mb-1">한국어 번역</p>
            <p className="text-lg font-bold text-[var(--text-primary)]">
              “{form.koreanTranslation || '한국어 번역이 여기에 표시됩니다'}”
            </p>
          </div>
        </div>
      ) : (
        /* Editor Form */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-6">
            {/* Section 1: Board & Hierarchy Info */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                1. 게시판 구분 및 작품·장면 정보
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    게시판 선택
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, category: e.target.value as LessonCategory }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm font-medium"
                  >
                    <option value="drama">드라마 대사 (단어·문장·회화 중심)</option>
                    <option value="song">노래 가사 (태국어 알파벳 학습 중심)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    {form.category === 'drama' ? '드라마 제목' : '가수 / 아티스트명'}
                  </label>
                  <input
                    type="text"
                    value={form.sourceWork}
                    onChange={(e) => setForm((p) => ({ ...p, sourceWork: e.target.value }))}
                    placeholder={form.category === 'drama' ? '예: Duang With You' : '예: DEXX'}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    {form.category === 'drama' ? '에피소드 / 장면 그룹' : '노래 제목'}
                  </label>
                  <input
                    type="text"
                    value={form.sceneOrSongGroup}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, sceneOrSongGroup: e.target.value }))
                    }
                    placeholder={
                      form.category === 'drama' ? '예: ep 1 러이끄라통' : '예: Skinship'
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    {form.category === 'drama' ? '세부 장면 소제목' : '파트 구분 (선택)'}
                  </label>
                  <input
                    type="text"
                    value={form.subSectionLabel || ''}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, subSectionLabel: e.target.value }))
                    }
                    placeholder={
                      form.category === 'drama'
                        ? '예: 장면 1 · 러이끄라통 첫 만남'
                        : '예: 알파벳 집중 · 1절 핵심 가사'
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  게시물 제목 *
                </label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="예: ep 1 러이끄라통 — 첫 만남과 이름 오해"
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  태그 (쉼표로 구분)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                />
              </div>
            </section>

            {/* Category-Specific Builder: Drama Dialogue Lines OR Song Alphabet Matrix */}
            {form.category === 'drama' ? (
              <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      2. 드라마 대사별 회화 스크립트 ({form.dialogueLines?.length || 0}줄)
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      화자별 대사와 단어 정렬 구성을 추가하면 학습 페이지에 표 형태로 정리됩니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addDialogueLine}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>대사 추가</span>
                  </button>
                </div>

                {(form.dialogueLines || []).map((line, lIdx) => {
                  const hasTimeline =
                    typeof line.startTimeSec === 'number' &&
                    !Number.isNaN(line.startTimeSec) &&
                    line.startTimeSec >= 0;
                  const isDragging = draggedLineIdx === lIdx;
                  const isDropTarget =
                    draggedLineIdx !== null &&
                    dragOverLineIdx === lIdx &&
                    draggedLineIdx !== lIdx;
                  return (
                    <div
                      key={line.id}
                      ref={(el) => {
                        lineCardRefs.current[line.id] = el;
                      }}
                      onDragOver={(e) => handleLineDragOver(e, lIdx)}
                      onDrop={(e) => handleLineDrop(e, lIdx)}
                      className={`p-4 rounded-lg border transition-all space-y-3 ${
                        isDragging
                          ? 'opacity-50 border-dashed border-[var(--color-primary)] bg-[var(--bg-canvas)]'
                          : isDropTarget
                          ? 'border-[var(--color-primary)] ring-2 ring-[var(--color-primary)]/30 bg-[var(--bg-mint-soft)]/25'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div
                          draggable
                          onDragStart={(e) => handleLineDragStart(e, lIdx, line.id)}
                          onDragEnd={handleLineDragEnd}
                          title="여기를 잡고 드래그해서 대사 순서를 바꿀 수 있습니다"
                          className="inline-flex items-center gap-1.5 px-2 py-1 -ml-1 rounded-md text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-grab active:cursor-grabbing select-none"
                        >
                          <GripVertical className="w-4 h-4 text-[var(--color-primary)]" />
                          <span>대사 #{lIdx + 1}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                            <Clock className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                            <span className="text-xs font-semibold text-[var(--text-secondary)]">
                              대사 사운드
                            </span>
                            <TimelineInput
                              value={line.startTimeSec}
                              onChange={(sec) =>
                                updateDialogueLine(lIdx, { startTimeSec: sec })
                              }
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const captured = captureCurrentVideoTime();
                                if (captured !== null) {
                                  updateDialogueLine(lIdx, { startTimeSec: captured });
                                  showToast(
                                    `대사 #${lIdx + 1} 대사 사운드가 ${formatTimeline(captured)}로 찍혔습니다.`
                                  );
                                }
                              }}
                              className="px-2 py-1 rounded bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-[11px] font-semibold hover:opacity-85 cursor-pointer"
                            >
                              현재 위치 찍기
                            </button>
                          </div>

                          {hasTimeline ? (
                            <>
                              <button
                                type="button"
                                onClick={() => previewVideoAtTimeline(line.startTimeSec!)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-xs font-semibold hover:opacity-85 cursor-pointer"
                              >
                                <Play className="w-3 h-3" />
                                <span>구간 확인</span>
                              </button>
                              <button
                                type="button"
                                title="타임라인 초기화"
                                onClick={() =>
                                  updateDialogueLine(lIdx, { startTimeSec: undefined })
                                }
                                className="px-2 py-1 rounded-md text-xs text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                              >
                                초기화
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              미설정 (버튼 비활성)
                            </span>
                          )}

                          <button
                            type="button"
                            title="이 대사 항목 복제"
                            onClick={() => duplicateDialogueLine(lIdx)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>복제</span>
                          </button>

                          <button
                            type="button"
                            title="대사 삭제"
                            onClick={() => removeDialogueLine(lIdx)}
                            className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          placeholder="화자 (예: Duang)"
                          value={line.speaker}
                          onChange={(e) => updateDialogueLine(lIdx, { speaker: e.target.value })}
                          className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold"
                        />
                        <input
                          type="text"
                          placeholder="태국어 대사 원문 입력"
                          value={line.thaiSentence}
                          onChange={(e) => updateDialogueLine(lIdx, { thaiSentence: e.target.value })}
                          className="sm:col-span-2 px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-thai text-base"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="한글 발음"
                          value={line.koreanPronunciation}
                          onChange={(e) =>
                            updateDialogueLine(lIdx, { koreanPronunciation: e.target.value })
                          }
                          className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                        />
                        <input
                          type="text"
                          placeholder="대사 한국어 해석"
                          value={line.translation}
                          onChange={(e) => updateDialogueLine(lIdx, { translation: e.target.value })}
                          className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                        />
                      </div>

                      {/* Word-by-word clickable tokens */}
                      <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">
                            단어별 클릭 발음 ({line.wordTokens.length}개)
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => autoSplitLineTokens(lIdx)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--color-primary)] hover:border-[var(--color-primary)] cursor-pointer"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>문장에서 단어 자동 분리</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => addTokenToDialogueLine(lIdx)}
                              className="text-xs font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
                            >
                              + 단어 추가
                            </button>
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          {line.wordTokens.map((tok, tIdx) => {
                            const tokKey = `editor-tok-${line.id}-${tok.id}`;
                            const isTokSpeaking = speakingKey === tokKey;
                            return (
                              <div
                                key={tok.id}
                                className="grid grid-cols-12 gap-1.5 items-center bg-[var(--bg-surface)] p-1.5 rounded-md border border-[var(--border-hairline)]"
                              >
                                <input
                                  type="text"
                                  placeholder="태국어 단어"
                                  value={tok.thai}
                                  onChange={(e) => {
                                    const nextTokens = [...line.wordTokens];
                                    nextTokens[tIdx] = { ...tok, thai: e.target.value };
                                    updateDialogueLine(lIdx, { wordTokens: nextTokens });
                                  }}
                                  className="col-span-4 px-2 py-1 rounded border border-[var(--border-hairline)] font-thai text-sm"
                                />
                                <input
                                  type="text"
                                  placeholder="한글 발음"
                                  value={tok.koreanPron}
                                  onChange={(e) => {
                                    const nextTokens = [...line.wordTokens];
                                    nextTokens[tIdx] = { ...tok, koreanPron: e.target.value };
                                    updateDialogueLine(lIdx, { wordTokens: nextTokens });
                                  }}
                                  className="col-span-3 px-2 py-1 rounded border border-[var(--border-hairline)] text-xs"
                                />
                                <input
                                  type="text"
                                  placeholder="뜻"
                                  value={tok.meaning}
                                  onChange={(e) => {
                                    const nextTokens = [...line.wordTokens];
                                    nextTokens[tIdx] = { ...tok, meaning: e.target.value };
                                    updateDialogueLine(lIdx, { wordTokens: nextTokens });
                                  }}
                                  className="col-span-3 px-2 py-1 rounded border border-[var(--border-hairline)] text-xs"
                                />
                                <div className="col-span-2 flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    title="단어만 AI 발음 듣기"
                                    onClick={() =>
                                      speakAiThai(
                                        tok.thai.replace(/['".!?]/g, ''),
                                        'word',
                                        tokKey,
                                        0.9
                                      )
                                    }
                                    className="p-1.5 rounded text-[var(--color-primary)] hover:bg-[var(--bg-mint-soft)] cursor-pointer"
                                  >
                                    {isTokSpeaking ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Volume2 className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    title="단어 삭제"
                                    onClick={() => {
                                      const nextTokens = line.wordTokens.filter((_, i) => i !== tIdx);
                                      updateDialogueLine(lIdx, { wordTokens: nextTokens });
                                    }}
                                    className="p-1.5 rounded text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <input
                        type="text"
                        placeholder="어미/뉘앙스 노트 (쉼표로 구분)"
                        value={line.notes.join(', ')}
                        onChange={(e) =>
                          updateDialogueLine(lIdx, {
                            notes: e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                      />
                    </div>
                  );
                })}
              </section>
            ) : (
              <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      2. 노래 가사 알파벳 분해표 ({form.lyricStanzas?.length || 0}절)
                    </h3>
                    <p className="text-xs text-[var(--text-muted)]">
                      가사 한 줄마다 단어별 자음·모음·성조·해석을 입력해 알파벳 학습표를 구성하세요.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addLyricStanza}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>가사 줄 추가</span>
                  </button>
                </div>

                {(form.lyricStanzas || []).map((stanza, sIdx) => {
                  const hasTimeline =
                    typeof stanza.startTimeSec === 'number' &&
                    !Number.isNaN(stanza.startTimeSec) &&
                    stanza.startTimeSec >= 0;
                  return (
                    <div
                      key={stanza.id}
                      className="p-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-muted)]">
                          가사 #{sIdx + 1}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)]">
                            <Clock className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                            <span className="text-xs font-semibold text-[var(--text-secondary)]">
                              대사 사운드
                            </span>
                            <TimelineInput
                              value={stanza.startTimeSec}
                              onChange={(sec) =>
                                updateLyricStanza(sIdx, { startTimeSec: sec })
                              }
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const captured = captureCurrentVideoTime();
                                if (captured !== null) {
                                  updateLyricStanza(sIdx, { startTimeSec: captured });
                                  showToast(
                                    `가사 #${sIdx + 1} 사운드 타임라인이 ${formatTimeline(captured)}로 찍혔습니다.`
                                  );
                                }
                              }}
                              className="px-2 py-1 rounded bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-[11px] font-semibold hover:opacity-85 cursor-pointer"
                            >
                              현재 위치 찍기
                            </button>
                          </div>
                          {hasTimeline ? (
                            <>
                              <button
                                type="button"
                                onClick={() => previewVideoAtTimeline(stanza.startTimeSec!)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--bg-mint-soft)] text-xs text-[var(--color-primary)] font-semibold cursor-pointer"
                              >
                                <Play className="w-3 h-3" />
                                <span>구간 확인</span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateLyricStanza(sIdx, { startTimeSec: undefined })
                                }
                                className="text-xs text-red-600 hover:underline cursor-pointer"
                              >
                                초기화
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              타임라인 미설정
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => addCellToStanza(sIdx)}
                            className="text-xs text-[var(--color-primary)] font-semibold cursor-pointer"
                          >
                            + 단어 칸 추가
                          </button>
                          <button
                            type="button"
                            onClick={() => removeLyricStanza(sIdx)}
                            className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="태국어 가사 한 줄"
                          value={stanza.thaiLine}
                          onChange={(e) => updateLyricStanza(sIdx, { thaiLine: e.target.value })}
                          className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-thai text-base"
                        />
                        <input
                          type="text"
                          placeholder="한글 발음"
                          value={stanza.koreanPronunciation}
                          onChange={(e) =>
                            updateLyricStanza(sIdx, { koreanPronunciation: e.target.value })
                          }
                          className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                        />
                      </div>
                      <input
                        type="text"
                        placeholder="가사 한국어 해석"
                        value={stanza.translation}
                        onChange={(e) => updateLyricStanza(sIdx, { translation: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                      />

                      {/* Per-word alphabet cells */}
                      <div className="space-y-2 pt-2">
                        {stanza.cells.map((cell, cIdx) => {
                          const cellKey = `editor-cell-${stanza.id}-${cell.id}`;
                          return (
                            <div
                              key={cell.id}
                              className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-2 rounded-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] items-center"
                            >
                              <input
                                type="text"
                                placeholder="단어"
                                value={cell.thaiWord}
                                onChange={(e) => {
                                  const nextCells = [...stanza.cells];
                                  nextCells[cIdx] = { ...cell, thaiWord: e.target.value };
                                  updateLyricStanza(sIdx, { cells: nextCells });
                                }}
                                className="px-2 py-1 rounded border border-[var(--border-hairline)] font-thai text-sm"
                              />
                              <input
                                type="text"
                                placeholder="발음"
                                value={cell.koreanPron}
                                onChange={(e) => {
                                  const nextCells = [...stanza.cells];
                                  nextCells[cIdx] = { ...cell, koreanPron: e.target.value };
                                  updateLyricStanza(sIdx, { cells: nextCells });
                                }}
                                className="px-2 py-1 rounded border border-[var(--border-hairline)] text-xs"
                              />
                              <input
                                type="text"
                                placeholder="자음 (예: ธ 터 통)"
                                value={cell.consonants}
                                onChange={(e) => {
                                  const nextCells = [...stanza.cells];
                                  nextCells[cIdx] = { ...cell, consonants: e.target.value };
                                  updateLyricStanza(sIdx, { cells: nextCells });
                                }}
                                className="px-2 py-1 rounded border border-[var(--border-hairline)] text-xs"
                              />
                              <input
                                type="text"
                                placeholder="모음·성조"
                                value={cell.vowelsAndTones}
                                onChange={(e) => {
                                  const nextCells = [...stanza.cells];
                                  nextCells[cIdx] = { ...cell, vowelsAndTones: e.target.value };
                                  updateLyricStanza(sIdx, { cells: nextCells });
                                }}
                                className="px-2 py-1 rounded border border-[var(--border-hairline)] text-xs"
                              />
                              <input
                                type="text"
                                placeholder="뜻"
                                value={cell.meaning}
                                onChange={(e) => {
                                  const nextCells = [...stanza.cells];
                                  nextCells[cIdx] = { ...cell, meaning: e.target.value };
                                  updateLyricStanza(sIdx, { cells: nextCells });
                                }}
                                className="px-2 py-1 rounded border border-[var(--border-hairline)] text-xs"
                              />
                              <div className="flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  title="단어 AI 발음 듣기"
                                  onClick={() =>
                                    speakAiThai(cell.thaiWord, 'word', cellKey, 0.88)
                                  }
                                  className="p-1.5 rounded text-[var(--color-primary)] hover:bg-[var(--bg-mint-soft)] cursor-pointer"
                                >
                                  {speakingKey === cellKey ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Volume2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  title="단어 칸 삭제"
                                  onClick={() => {
                                    const nextCells = stanza.cells.filter((_, i) => i !== cIdx);
                                    updateLyricStanza(sIdx, { cells: nextCells });
                                  }}
                                  className="p-1.5 rounded text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Section 3: Dynamic Vocabulary Builder */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  3. 핵심 단어 카드 빌더 ({form.vocabList.length}개)
                </h3>
                <button
                  type="button"
                  onClick={addVocab}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>단어 추가</span>
                </button>
              </div>

              <div className="space-y-3">
                {form.vocabList.map((vocab, idx) => (
                  <div
                    key={vocab.id}
                    className="p-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                        단어 #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveVocab(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveVocab(idx, 1)}
                          disabled={idx === form.vocabList.length - 1}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeVocab(idx)}
                          className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        placeholder="태국어 단어"
                        value={vocab.thai}
                        onChange={(e) => updateVocab(idx, { thai: e.target.value })}
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-thai text-base"
                      />
                      <input
                        type="text"
                        placeholder="품사 / 자음모음"
                        value={vocab.pos}
                        onChange={(e) => updateVocab(idx, { pos: e.target.value })}
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                      />
                      <input
                        type="text"
                        placeholder="한글 발음"
                        value={vocab.koreanPronunciation}
                        onChange={(e) =>
                          updateVocab(idx, { koreanPronunciation: e.target.value })
                        }
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                      />
                      <input
                        type="text"
                        placeholder="로마자 발음"
                        value={vocab.romanization}
                        onChange={(e) => updateVocab(idx, { romanization: e.target.value })}
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-mono"
                      />
                    </div>

                    <input
                      type="text"
                      placeholder="한국어 뜻"
                      value={vocab.meaning}
                      onChange={(e) => updateVocab(idx, { meaning: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="예문 (태국어)"
                        value={vocab.exampleThai}
                        onChange={(e) => updateVocab(idx, { exampleThai: e.target.value })}
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-thai text-sm"
                      />
                      <input
                        type="text"
                        placeholder="예문 뜻 (한국어)"
                        value={vocab.exampleKorean}
                        onChange={(e) => updateVocab(idx, { exampleKorean: e.target.value })}
                        className="px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 4: Translation & Grammar Notes */}
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                4. 한국어 번역 &amp; 핵심 문법·발음 노트
              </h3>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  자연스러운 한국어 번역 (선택)
                </label>
                <input
                  type="text"
                  value={form.koreanTranslation}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, koreanTranslation: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  직역 구조 설명 (선택)
                </label>
                <input
                  type="text"
                  value={form.literalTranslation}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, literalTranslation: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                />
              </div>

              <div className="pt-2 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    문법·발음 포인트 블록 ({form.grammarNotes.length}개)
                  </span>
                  <button
                    type="button"
                    onClick={addGrammar}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>노트 추가</span>
                  </button>
                </div>

                {form.grammarNotes.map((note, idx) => (
                  <div
                    key={note.id}
                    className="p-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--text-muted)]">
                        포인트 #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeGrammar(idx)}
                        className="p-1 text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        placeholder="포인트 제목"
                        value={note.title}
                        onChange={(e) => updateGrammar(idx, { title: e.target.value })}
                        className="sm:col-span-2 px-3 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm"
                      />
                      <input
                        type="text"
                        placeholder="핵심 표현"
                        value={note.highlightToken}
                        onChange={(e) => updateGrammar(idx, { highlightToken: e.target.value })}
                        className="px-3 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-thai text-base"
                      />
                    </div>

                    <input
                      type="text"
                      placeholder="한 줄 요약"
                      value={note.summary}
                      onChange={(e) => updateGrammar(idx, { summary: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium"
                    />

                    <textarea
                      rows={3}
                      placeholder="상세 설명을 작성하세요..."
                      value={note.detail}
                      onChange={(e) => updateGrammar(idx, { detail: e.target.value })}
                      className="w-full px-3 py-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="예문 (태국어)"
                        value={note.exampleThai}
                        onChange={(e) => updateGrammar(idx, { exampleThai: e.target.value })}
                        className="px-3 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] font-thai text-sm"
                      />
                      <input
                        type="text"
                        placeholder="예문 해석 (한국어)"
                        value={note.exampleKorean}
                        onChange={(e) => updateGrammar(idx, { exampleKorean: e.target.value })}
                        className="px-3 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: Thumbnail & Media Settings */}
          <div className="lg:col-span-4 space-y-6">
            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">썸네일 이미지</h3>

              <div className="aspect-[4/3] rounded-lg overflow-hidden border border-[var(--border-hairline)]">
                <LessonThumbnail
                  src={form.thumbnailUrl || siteConfig.defaultThumbnailUrl}
                  alt="썸네일 미리보기"
                  category={form.category}
                  title={form.sourceWork || '미리보기'}
                  thaiPreview={form.thaiSentence}
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  이미지 URL 입력
                </label>
                <input
                  type="text"
                  value={form.thumbnailUrl}
                  onChange={(e) => setForm((p) => ({ ...p, thumbnailUrl: e.target.value }))}
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] text-xs font-medium cursor-pointer hover:border-[var(--color-primary)]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>이미지 파일 업로드</span>
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
                {form.thumbnailUrl && (
                  <button
                    type="button"
                    onClick={() => setCropModalSrc(form.thumbnailUrl)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--color-primary)]/40 bg-[var(--bg-mint-soft)] text-xs font-semibold text-[var(--color-primary)] hover:opacity-85 cursor-pointer"
                  >
                    <Crop className="w-3.5 h-3.5" />
                    <span>크기·위치 편집</span>
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs text-[var(--text-muted)]">스튜디오 기본 이미지 선택</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {GENERATED_GALLERY_IMAGES.map((img) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          thumbnailUrl: img.url,
                          seo: { ...p.seo, ogImage: img.url },
                        }))
                      }
                      className={`aspect-[4/3] rounded-md overflow-hidden border-2 cursor-pointer ${
                        form.thumbnailUrl === img.url
                          ? 'border-[var(--color-primary)]'
                          : 'border-transparent'
                      }`}
                    >
                      <img src={img.url} alt={img.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Film className="w-4 h-4 text-[var(--color-primary)]" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  짧은 영상 업로드 / 링크
                </h3>
              </div>

              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                학습 페이지 상단에 자막 없는 순수 영상(드라마 클립·뮤직비디오 쇼츠)을 올릴 수 있습니다. 미리보기 영상에서 재생 위치를 맞춘 뒤 각 대사의 <strong>현재 위치 찍기</strong> 버튼을 누르면 타임라인이 바로 입력됩니다.
              </p>

              <label
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-dashed border-[var(--color-primary)]/50 bg-[var(--bg-mint-soft)]/50 text-xs font-semibold text-[var(--color-primary)] cursor-pointer hover:bg-[var(--bg-mint-soft)] transition-colors ${
                  isUploadingVideo ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                {isUploadingVideo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )}
                <span>
                  {isUploadingVideo
                    ? '짧은 영상 저장 중...'
                    : '짧은 영상 파일 업로드 (MP4 / WebM, 300MB 이하)'}
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/*"
                  onChange={handleVideoUpload}
                  className="hidden"
                />
              </label>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  또는 영상 URL / 유튜브 쇼츠 링크 입력
                </label>
                <input
                  type="text"
                  value={form.mediaUrl.startsWith('idb://') ? '' : form.mediaUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    const nextType: MediaType = isYouTubeUrl(val) ? 'youtube' : 'video';
                    setForm((p) => ({ ...p, mediaUrl: val, mediaType: nextType }));
                  }}
                  placeholder={
                    form.mediaUrl.startsWith('idb://')
                      ? '업로드된 짧은 영상 파일이 연결되어 있습니다'
                      : 'https://youtube.com/shorts/... 또는 .mp4 링크'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs"
                />
              </div>

              {form.mediaUrl && (
                <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2.5 space-y-2">
                  {previewVideoUrl && !isYouTubeUrl(form.mediaUrl) ? (
                    <>
                      <video
                        ref={previewVideoRef}
                        src={previewVideoUrl}
                        controls
                        playsInline
                        onTimeUpdate={(e) => setPreviewTimeSec(e.currentTarget.currentTime)}
                        className="w-full aspect-video rounded bg-black object-contain"
                      />
                      <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] px-1">
                        <span>현재 영상 타임라인</span>
                        <span className="font-mono font-bold text-[var(--color-primary)] tabular-nums">
                          {formatTimeline(previewTimeSec)} ({previewTimeSec.toFixed(1)}초)
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-[var(--color-primary)] font-medium truncate px-1">
                      연결된 영상: {form.mediaUrl.startsWith('idb://') ? '업로드된 짧은 영상 클립' : form.mediaUrl}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setForm((p) => ({ ...p, mediaUrl: '', mediaType: 'video' }))
                    }
                    className="inline-flex items-center gap-1 text-xs text-red-600 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>첨부된 영상 삭제</span>
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  영상 재생 길이 (초)
                </label>
                <input
                  type="number"
                  min={2}
                  max={600}
                  value={form.mediaDurationSec}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, mediaDurationSec: Number(e.target.value) || 15 }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm tabular-nums"
                />
              </div>

              <label className="flex items-center gap-2 pt-2 border-t border-[var(--border-hairline)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(form.isFeatured)}
                  onChange={(e) => setForm((p) => ({ ...p, isFeatured: e.target.checked }))}
                  className="accent-[var(--color-primary)] w-4 h-4"
                />
                <span className="text-xs font-medium text-[var(--text-primary)]">
                  홈 화면 &apos;오늘의 추천 학습&apos;으로 고정하기
                </span>
              </label>
            </section>
          </div>
        </div>
      )}

      {cropModalSrc && (
        <ThumbnailCropModal
          imageSrc={cropModalSrc}
          onCancel={() => setCropModalSrc(null)}
          onApply={(croppedDataUrl) => {
            setForm((prev) => ({
              ...prev,
              thumbnailUrl: croppedDataUrl,
              seo: { ...prev.seo, ogImage: croppedDataUrl },
            }));
            setCropModalSrc(null);
            showToast('썸네일 크기 및 구도 편집이 적용되었습니다.');
          }}
        />
      )}
    </div>
  );
}
