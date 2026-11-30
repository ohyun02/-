import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Globe,
  HardDrive,
  Lock,
  LogIn,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  GENERATED_GALLERY_IMAGES,
  THEME_PRESETS,
} from '../../data/defaultData';
import { useApp } from '../../context/AppContext';
import {
  BackgroundTexture,
  FontStyle,
  LessonPost,
  SiteConfig,
  ThemePresetId,
} from '../../types';
import { compressImageFileToDataUrl } from '../../utils/firestoreSync';
import { getMediaBlob } from '../../utils/mediaStorage';
import { LessonEditor } from './LessonEditor';

const ADMIN_PASSCODE = '0321';
const ADMIN_AUTH_STORAGE_KEY = 'taegugeo_admin_unlocked';

type AdminTab = 'overview' | 'posts' | 'design' | 'seo' | 'sync';

interface AdminDashboardProps {
  onViewLesson: (slug: string) => void;
  onGoHome?: () => void;
}

export function AdminDashboard({ onViewLesson, onGoHome }: AdminDashboardProps) {
  const {
    lessons,
    siteConfig,
    addLesson,
    updateLesson,
    deleteLesson,
    togglePublishStatus,
    updateSiteConfig,
    resetSiteConfig,
    showToast,
    devSyncAvailable,
    lastSyncedAt,
    isSyncing,
    syncNowToProject,
    importBackupData,
    firebaseUser,
    isFirebaseAdmin,
    cloudConnected,
    cloudLessonsCount,
    cloudSyncing,
    signInWithGoogle,
    signOutGoogle,
    uploadLocalDataToFirebase,
  } = useApp();

  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ADMIN_AUTH_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [editingLesson, setEditingLesson] = useState<LessonPost | null | 'new'>(null);
  const [postSearch, setPostSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [selectedSeoLessonId, setSelectedSeoLessonId] = useState<string>(
    () => lessons[0]?.id || ''
  );
  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingBackup, setPendingBackup] = useState<{
    fileName: string;
    lessons: LessonPost[];
    siteConfig: SiteConfig;
  } | null>(null);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordInput.trim() === ADMIN_PASSCODE) {
      try {
        sessionStorage.setItem(ADMIN_AUTH_STORAGE_KEY, 'true');
      } catch {
        // Ignore session storage errors
      }
      setIsUnlocked(true);
      setAuthError('');
      setPasswordInput('');
      showToast('관리자 스튜디오에 입장했습니다.');
    } else {
      setAuthError('비밀번호가 일치하지 않습니다. 다시 확인해 주세요.');
    }
  };

  const handleLockStudio = () => {
    try {
      sessionStorage.removeItem(ADMIN_AUTH_STORAGE_KEY);
    } catch {
      // Ignore session storage errors
    }
    setIsUnlocked(false);
    setEditingLesson(null);
    showToast('관리자 스튜디오가 잠겼습니다.', 'info');
  };

  // Dashboard Summary Stats
  const stats = useMemo(() => {
    const total = lessons.length;
    const published = lessons.filter((l) => l.status === 'published').length;
    const dramaCount = lessons.filter((l) => l.category === 'drama').length;
    const songCount = lessons.filter((l) => l.category === 'song').length;
    const totalViews = lessons.reduce((acc, l) => acc + l.views, 0);
    const totalBookmarks = lessons.reduce((acc, l) => acc + l.bookmarksCount, 0);
    const dramaRatio = total > 0 ? Math.round((dramaCount / total) * 100) : 0;
    const songRatio = total > 0 ? 100 - dramaRatio : 0;

    const recent = [...lessons].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    const popular = [...lessons].sort((a, b) => b.views - a.views);

    return {
      total,
      published,
      drafts: total - published,
      dramaCount,
      songCount,
      dramaRatio,
      songRatio,
      totalViews,
      totalBookmarks,
      recent: recent.slice(0, 4),
      popular: popular.slice(0, 4),
    };
  }, [lessons]);

  const filteredPosts = useMemo(() => {
    const q = postSearch.trim().toLowerCase();
    if (!q) return lessons;
    return lessons.filter((l) =>
      [l.title, l.thaiSentence, l.sourceWork, l.koreanTranslation]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [lessons, postSearch]);

  const selectedSeoLesson = useMemo(
    () => lessons.find((l) => l.id === selectedSeoLessonId) || lessons[0],
    [lessons, selectedSeoLessonId]
  );

  const handleDuplicatePost = (lesson: LessonPost) => {
    const now = new Date().toISOString();
    const copy: LessonPost = {
      ...JSON.parse(JSON.stringify(lesson)),
      id: `lesson-${Date.now()}`,
      title: `${lesson.title} (사본)`,
      status: 'draft',
      isFeatured: false,
      views: 0,
      bookmarksCount: 0,
      createdAt: now,
      updatedAt: now,
      seo: {
        ...lesson.seo,
        slug: `${lesson.seo.slug}-copy-${Date.now().toString().slice(-4)}`,
      },
    };
    addLesson(copy);
  };

  const handleConfigImageUpload = async (
    field: 'heroImageUrl' | 'defaultThumbnailUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      showToast('이미지는 15MB 이하 파일만 업로드할 수 있습니다.', 'error');
      return;
    }
    try {
      const compressed = await compressImageFileToDataUrl(file, 1200, 0.82);
      updateSiteConfig({ [field]: compressed });
      showToast('이미지가 최적화되어 실시간으로 반영되었습니다.');
    } catch {
      showToast('이미지 처리 중 오류가 발생했습니다.', 'error');
    }
  };

  const handlePresetChange = (presetId: ThemePresetId) => {
    const preset = THEME_PRESETS[presetId];
    updateSiteConfig({
      themePreset: presetId,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      backgroundTexture: preset.backgroundTexture,
    });
    showToast(`'${preset.name}' 테마가 적용되었습니다.`);
  };

  const localMediaLessons = useMemo(
    () => lessons.filter((l) => l.mediaUrl?.startsWith('idb://')),
    [lessons]
  );

  const handleDownloadJson = (filename: string, payload: Record<string, unknown>) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportFullBackup = () => {
    const dateStamp = new Date().toISOString().slice(0, 10);
    handleDownloadJson(`taegugeo-backup-${dateStamp}.json`, {
      version: 2,
      exportedAt: new Date().toISOString(),
      lessons,
      siteConfig,
    });
    showToast('전체 백업 JSON 파일을 다운로드했습니다.');
  };

  const handleExportSiteDataJson = () => {
    handleDownloadJson('site-data.json', {
      version: 2,
      syncedAt: new Date().toISOString(),
      lessons,
      siteConfig,
    });
    showToast('배포용 site-data.json 파일을 다운로드했습니다.');
  };

  const handleManualProjectSync = async () => {
    const ok = await syncNowToProject();
    if (ok) {
      showToast('배포용 프로젝트 파일(public/site-data.json)에 저장했습니다.');
    } else {
      showToast('현재 환경에서는 프로젝트 파일에 직접 저장할 수 없습니다.', 'error');
    }
  };

  const handleSelectBackupFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '')) as {
          lessons?: unknown;
          siteConfig?: unknown;
        };
        if (
          !parsed ||
          !Array.isArray(parsed.lessons) ||
          !parsed.siteConfig ||
          typeof parsed.siteConfig !== 'object'
        ) {
          showToast('올바른 태국어익히기 백업 JSON 파일이 아닙니다.', 'error');
          return;
        }
        setPendingBackup({
          fileName: file.name,
          lessons: parsed.lessons as LessonPost[],
          siteConfig: parsed.siteConfig as SiteConfig,
        });
      } catch {
        showToast('백업 파일을 읽는 중 JSON 오류가 발생했습니다.', 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDownloadLocalVideo = async (lesson: LessonPost) => {
    const targetUrl = lesson.mediaUrl?.startsWith('idb://') ? lesson.mediaUrl : '';
    if (!targetUrl) return;
    try {
      const blob = await getMediaBlob(targetUrl);
      if (!blob) {
        showToast('현재 브라우저에서 해당 영상 파일을 찾을 수 없습니다.', 'error');
        return;
      }
      const ext = blob.type.includes('webm') ? 'webm' : blob.type.includes('quicktime') ? 'mov' : 'mp4';
      const safeTitle = (lesson.seo.slug || lesson.id || 'lesson-video').replace(/[^a-zA-Z0-9_-]/g, '_');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeTitle}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('영상 파일을 다운로드했습니다.');
    } catch {
      showToast('영상 파일 다운로드에 실패했습니다.', 'error');
    }
  };

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode }[] = [
    { id: 'overview', label: '대시보드 홈', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'posts', label: '게시물 작성 및 관리', icon: <FileText className="w-4 h-4" /> },
    { id: 'design', label: '디자인·콘텐츠 스튜디오', icon: <Palette className="w-4 h-4" /> },
    { id: 'seo', label: 'SEO·소셜 연동 관리', icon: <Globe className="w-4 h-4" /> },
    { id: 'sync', label: '백업 · 배포 동기화', icon: <HardDrive className="w-4 h-4" /> },
  ];

  if (!isUnlocked) {
    return (
      <main className="max-w-md mx-auto px-4 sm:px-6 py-16 sm:py-24">
        <div className="scrapbook-card rounded-2xl p-6 sm:p-8 space-y-6 border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <div className="w-12 h-12 rounded-xl bg-[var(--bg-mint-soft)] text-[var(--color-primary)] flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              관리자 스튜디오 잠금
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              관리자 전용 공간입니다. 비밀번호를 입력해야 게시물 작성 및 스튜디오 설정에 들어갈 수 있습니다.
            </p>
          </div>

          <form onSubmit={handleUnlock} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-passcode-input"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                관리자 비밀번호
              </label>
              <div className="relative">
                <input
                  id="admin-passcode-input"
                  type={showPassword ? 'text' : 'password'}
                  inputMode="numeric"
                  autoFocus
                  value={passwordInput}
                  onChange={(e) => {
                    setPasswordInput(e.target.value);
                    if (authError) setAuthError('');
                  }}
                  placeholder="비밀번호 입력"
                  className={`w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[var(--bg-canvas)] border text-sm tracking-widest focus:outline-none ${
                    authError
                      ? 'border-red-500 focus:border-red-500'
                      : 'border-[var(--border-hairline)] focus:border-[var(--color-primary)]'
                  }`}
                />
                <button
                  type="button"
                  aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {authError && (
                <p role="alert" className="text-xs font-medium text-red-600 pt-0.5">
                  {authError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              관리자 스튜디오 들어가기
            </button>
          </form>

          {onGoHome && (
            <button
              type="button"
              onClick={onGoHome}
              className="w-full py-2 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              학습 홈으로 돌아가기
            </button>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Admin Sidebar */}
        <aside className="w-full lg:w-64 shrink-0 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-4">
          <div className="pb-3 border-b border-[var(--border-hairline)] flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[var(--color-primary)]">관리자 스튜디오</p>
              <h1 className="text-base font-bold text-[var(--text-primary)] mt-0.5">
                {siteConfig.brandName} 운영 콘솔
              </h1>
            </div>
            <button
              type="button"
              onClick={handleLockStudio}
              title="관리자 스튜디오 잠그기"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] cursor-pointer shrink-0"
            >
              <Lock className="w-3 h-3" />
              <span>잠금</span>
            </button>
          </div>

          <nav aria-label="관리자 메뉴" className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setEditingLesson(null);
                }}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs sm:text-sm font-medium transition-colors text-left cursor-pointer ${
                  activeTab === item.id
                    ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-alt)] hover:text-[var(--text-primary)]'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            ))}
          </nav>

          <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('posts');
                setEditingLesson('new');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>새 학습 글 쓰기</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('sync');
                setEditingLesson(null);
              }}
              className="w-full p-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-left hover:border-[var(--color-primary)] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-primary)]">
                {isFirebaseAdmin ? (
                  <Cloud className="w-3.5 h-3.5 text-[var(--color-primary)] shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )}
                <span>
                  {isFirebaseAdmin
                    ? 'Firebase 클라우드 동기화 중'
                    : firebaseUser
                    ? '관리자 Google 인증 필요'
                    : '클라우드 로그인 필요'}
                </span>
              </div>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
                {isFirebaseAdmin
                  ? '저장 즉시 Netlify 등 모든 페이지에 실시간 반영됩니다.'
                  : '클라우드 실시간 연동을 위해 Google 로그인을 진행하세요.'}
              </p>
            </button>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          {/* Firebase Cloud Sync Top Bar */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                  isFirebaseAdmin
                    ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)]'
                    : 'bg-amber-500/10 text-amber-600'
                }`}
              >
                <Cloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                  {isFirebaseAdmin
                    ? `Firebase 클라우드 실시간 동기화 연결됨 (${firebaseUser?.email})`
                    : firebaseUser
                    ? `로그인된 계정(${firebaseUser.email})에 관리자 권한이 없습니다`
                    : 'Firebase 클라우드 실시간 동기화를 위해 관리자 Google 로그인이 필요합니다'}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] truncate">
                  {isFirebaseAdmin
                    ? `현재 클라우드 게시물 ${cloudLessonsCount}개 · 여기서 저장하면 Netlify 페이지에도 즉시 반영됩니다.`
                    : '로그인 전에는 현재 브라우저에만 임시 저장됩니다.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {!firebaseUser ? (
                <button
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Google 관리자 로그인</span>
                </button>
              ) : (
                <>
                  {isFirebaseAdmin && (
                    <button
                      type="button"
                      disabled={cloudSyncing}
                      onClick={() => void uploadLocalDataToFirebase()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                      <span>{cloudSyncing ? '동기화 중...' : '클라우드 지금 동기화'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void signOutGoogle()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>로그아웃</span>
                  </button>
                </>
              )}
            </div>
          </div>
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)]">대시보드 요약</h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                    등록된 학습 콘텐츠 현황과 사용자 반응을 한눈에 확인하세요.
                  </p>
                </div>
              </div>

              {/* 4 KPI Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1">
                  <span className="text-xs text-[var(--text-muted)]">총 학습 게시물</span>
                  <p className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                    {stats.total}개
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                    공개 {stats.published} · 임시저장 {stats.drafts}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1.5">
                  <span className="text-xs text-[var(--text-muted)]">드라마 / 노래 비중</span>
                  <p className="text-lg font-bold tabular-nums text-[var(--text-primary)]">
                    {stats.dramaRatio}% : {stats.songRatio}%
                  </p>
                  <div className="w-full h-2 rounded-full bg-[var(--bg-surface-alt)] overflow-hidden flex">
                    <div
                      style={{ width: `${stats.dramaRatio}%` }}
                      className="bg-[var(--color-primary)] h-full"
                    />
                    <div
                      style={{ width: `${stats.songRatio}%` }}
                      className="bg-[var(--color-accent)] h-full"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1">
                  <span className="text-xs text-[var(--text-muted)]">누적 학습 조회수</span>
                  <p className="text-2xl font-bold tabular-nums text-[var(--text-primary)]">
                    {stats.totalViews.toLocaleString()}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">전체 게시물 합계</p>
                </div>

                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-1">
                  <span className="text-xs text-[var(--text-muted)]">누적 북마크 수</span>
                  <p className="text-2xl font-bold tabular-nums text-[var(--color-primary)]">
                    {stats.totalBookmarks.toLocaleString()}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)]">학습자 저장 횟수</p>
                </div>
              </div>

              {/* Recent & Popular Lists */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">최근 작성·수정된 글</h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('posts')}
                      className="text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                    >
                      전체 보기
                    </button>
                  </div>
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {stats.recent.map((post) => (
                      <div key={post.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {post.title}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] truncate">
                            {post.category === 'drama' ? '드라마 대사' : '노래 가사'} · {post.sourceWork}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('posts');
                            setEditingLesson(post);
                          }}
                          className="px-2.5 py-1 rounded-md border border-[var(--border-hairline)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
                        >
                          편집
                        </button>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">인기 학습 TOP 4</h3>
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {stats.popular.map((post, idx) => (
                      <div key={post.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-mono tabular-nums font-bold text-[var(--color-primary)] w-4">
                            0{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                              {post.title}
                            </p>
                            <p className="text-xs text-[var(--text-muted)] tabular-nums">
                              조회 {post.views.toLocaleString()} · 북마크 {post.bookmarksCount}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onViewLesson(post.seo.slug || post.id)}
                          className="px-2.5 py-1 rounded-md bg-[var(--bg-surface-alt)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--color-primary)] shrink-0 cursor-pointer"
                        >
                          열기
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* TAB 2: POSTS CRUD */}
          {activeTab === 'posts' && (
            <>
              {editingLesson ? (
                <LessonEditor
                  initialLesson={editingLesson === 'new' ? null : editingLesson}
                  onCancel={() => setEditingLesson(null)}
                  onSaved={() => setEditingLesson(null)}
                />
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-xl font-bold text-[var(--text-primary)]">
                        게시물 작성 및 관리
                      </h2>
                      <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                        태국어 학습 세트를 추가, 수정, 공개 전환하거나 삭제할 수 있습니다.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setEditingLesson('new')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:opacity-90 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>새 게시물 작성</span>
                    </button>
                  </div>

                  {/* Search */}
                  <div className="relative max-w-sm">
                    <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={postSearch}
                      onChange={(e) => setPostSearch(e.target.value)}
                      placeholder="제목, 태국어, 작품명 검색..."
                      className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-sm"
                    />
                  </div>

                  {/* Table */}
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[680px]">
                      <thead>
                        <tr className="border-b border-[var(--border-hairline)] text-xs text-[var(--text-muted)] bg-[var(--bg-surface-alt)]/60">
                          <th className="py-3 px-4 font-semibold">제목 및 태국어 문장</th>
                          <th className="py-3 px-3 font-semibold">구분</th>
                          <th className="py-3 px-3 font-semibold">상태</th>
                          <th className="py-3 px-3 font-semibold text-right">조회</th>
                          <th className="py-3 px-4 font-semibold text-right">관리</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-hairline)] text-sm">
                        {filteredPosts.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-10 text-center text-sm text-[var(--text-muted)]">
                              검색 결과가 없습니다.
                            </td>
                          </tr>
                        ) : (
                          filteredPosts.map((post) => (
                            <tr key={post.id} className="hover:bg-[var(--bg-surface-alt)]/35">
                              <td className="py-3 px-4 max-w-xs">
                                <p className="font-semibold text-[var(--text-primary)] truncate">
                                  {post.title}
                                </p>
                                <p className="font-thai text-xs text-[var(--text-secondary)] truncate">
                                  {post.thaiSentence}
                                </p>
                              </td>
                              <td className="py-3 px-3 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                                <span className="font-semibold text-[var(--color-primary)]">
                                  {post.category === 'drama' ? '드라마' : '노래'}
                                </span>
                                {' · '}
                                {post.sourceWork}
                                {post.sceneOrSongGroup ? ` (${post.sceneOrSongGroup})` : ''}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => togglePublishStatus(post.id)}
                                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                                    post.status === 'published'
                                      ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)]'
                                      : 'bg-[var(--bg-surface-alt)] text-[var(--text-muted)]'
                                  }`}
                                >
                                  {post.status === 'published' ? '공개중' : '임시저장'}
                                </button>
                              </td>
                              <td className="py-3 px-3 text-right text-xs tabular-nums text-[var(--text-secondary)]">
                                {post.views.toLocaleString()}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    title="학습 페이지 보기"
                                    onClick={() => onViewLesson(post.seo.slug || post.id)}
                                    className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                                  >
                                    <Eye className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="수정"
                                    onClick={() => setEditingLesson(post)}
                                    className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                                  >
                                    <Edit3 className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="복제"
                                    onClick={() => handleDuplicatePost(post)}
                                    className="p-1.5 rounded-md text-[var(--text-secondary)] hover:text-[var(--color-primary)] cursor-pointer"
                                  >
                                    <Copy className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="삭제"
                                    onClick={() => setConfirmDeleteId(post.id)}
                                    className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Delete Confirmation Modal */}
                  {confirmDeleteId && (
                    <div
                      role="dialog"
                      aria-modal="true"
                      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
                    >
                      <div className="w-full max-w-sm rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 space-y-4 shadow-xl">
                        <h3 className="text-base font-bold text-[var(--text-primary)]">
                          게시물을 삭제할까요?
                        </h3>
                        <p className="text-sm text-[var(--text-secondary)]">
                          삭제한 학습 게시물은 복구할 수 없습니다. 계속하시겠습니까?
                        </p>
                        <div className="flex items-center justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
                          >
                            취소
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteLesson(confirmDeleteId);
                              setConfirmDeleteId(null);
                            }}
                            className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            삭제하기
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* TAB 3: DESIGN & CONTENT CUSTOMIZATION STUDIO */}
          {activeTab === 'design' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-[var(--text-primary)]">
                    디자인 & 콘텐츠 커스터마이징 스튜디오
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                    텍스트, 히어로 이미지, 테마 프리셋, 색상, 종이 질감, 폰트를 수정하면 즉시 반영됩니다.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={resetSiteConfig}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>기본값으로 초기화</span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Text Editing */}
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    텍스트 & 문구 편집
                  </h3>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      웹사이트 로고명
                    </label>
                    <input
                      type="text"
                      value={siteConfig.brandName}
                      onChange={(e) => updateSiteConfig({ brandName: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      상단 슬로건
                    </label>
                    <input
                      type="text"
                      value={siteConfig.slogan}
                      onChange={(e) => updateSiteConfig({ slogan: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      히어로 메인 타이틀
                    </label>
                    <textarea
                      rows={2}
                      value={siteConfig.heroTitle}
                      onChange={(e) => updateSiteConfig({ heroTitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      히어로 안내 문구
                    </label>
                    <textarea
                      rows={2}
                      value={siteConfig.heroSubtitle}
                      onChange={(e) => updateSiteConfig({ heroSubtitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      추천 문장 버튼 라벨
                    </label>
                    <input
                      type="text"
                      value={siteConfig.heroFeaturedLabel}
                      onChange={(e) => updateSiteConfig({ heroFeaturedLabel: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      푸터 저작권 문구
                    </label>
                    <input
                      type="text"
                      value={siteConfig.footerCopyright}
                      onChange={(e) => updateSiteConfig({ footerCopyright: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs"
                    />
                  </div>
                </section>

                {/* Theme, Color, Texture & Fonts */}
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    테마 · 색상 · 질감 · 폰트
                  </h3>

                  {/* Theme Presets */}
                  <div className="space-y-2">
                    <span className="block text-xs font-medium text-[var(--text-secondary)]">
                      원클릭 테마 프리셋
                    </span>
                    <div className="grid grid-cols-1 gap-2">
                      {(Object.keys(THEME_PRESETS) as ThemePresetId[]).map((presetId) => {
                        const preset = THEME_PRESETS[presetId];
                        const active = siteConfig.themePreset === presetId;
                        return (
                          <button
                            key={presetId}
                            type="button"
                            onClick={() => handlePresetChange(presetId)}
                            className={`p-3 rounded-lg border text-left flex items-center justify-between gap-3 cursor-pointer ${
                              active
                                ? 'border-[var(--color-primary)] bg-[var(--bg-mint-soft)]/50'
                                : 'border-[var(--border-hairline)] bg-[var(--bg-canvas)]'
                            }`}
                          >
                            <div>
                              <p className="text-xs font-bold text-[var(--text-primary)]">
                                {preset.name}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)]">
                                {preset.description}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className="w-4 h-4 rounded-full border border-black/15"
                                style={{ backgroundColor: preset.primaryColor }}
                              />
                              <span
                                className="w-4 h-4 rounded-full border border-black/15"
                                style={{ backgroundColor: preset.accentColor }}
                              />
                              {active && <Check className="w-4 h-4 text-[var(--color-primary)]" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Custom Color Pickers */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[var(--text-secondary)]">
                        메인 컬러
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={siteConfig.primaryColor}
                          onChange={(e) => updateSiteConfig({ primaryColor: e.target.value })}
                          className="w-9 h-9 rounded-md border border-[var(--border-hairline)] cursor-pointer"
                        />
                        <span className="text-xs font-mono text-[var(--text-muted)]">
                          {siteConfig.primaryColor}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[var(--text-secondary)]">
                        포인트 컬러
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={siteConfig.accentColor}
                          onChange={(e) => updateSiteConfig({ accentColor: e.target.value })}
                          className="w-9 h-9 rounded-md border border-[var(--border-hairline)] cursor-pointer"
                        />
                        <span className="text-xs font-mono text-[var(--text-muted)]">
                          {siteConfig.accentColor}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Background Texture */}
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[var(--text-secondary)]">
                      배경 종이 질감
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'grid', label: '모눈종이' },
                          { id: 'canvas', label: '리넨 캔버스' },
                          { id: 'plain', label: '깔끔한 무지' },
                        ] as { id: BackgroundTexture; label: string }[]
                      ).map((tex) => (
                        <button
                          key={tex.id}
                          type="button"
                          onClick={() => updateSiteConfig({ backgroundTexture: tex.id })}
                          className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                            siteConfig.backgroundTexture === tex.id
                              ? 'bg-[var(--color-primary)] text-white border-[var(--color-primary)]'
                              : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {tex.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Font Style & Thai Font Size */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <span className="block text-xs font-medium text-[var(--text-secondary)]">
                        한국어 폰트 스타일
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { id: 'modern', label: '모던 고딕' },
                            { id: 'editorial', label: '감성 명조' },
                          ] as { id: FontStyle; label: string }[]
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => updateSiteConfig({ fontStyle: f.id })}
                            className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                              siteConfig.fontStyle === f.id
                                ? 'bg-[var(--bg-mint-soft)] border-[var(--color-primary)] text-[var(--color-primary)] font-semibold'
                                : 'bg-[var(--bg-canvas)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--text-secondary)]">
                          태국어 문장 크기
                        </span>
                        <span className="font-mono tabular-nums text-[var(--color-primary)] font-semibold">
                          {siteConfig.thaiFontSizePx}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={26}
                        max={48}
                        step={2}
                        value={siteConfig.thaiFontSizePx}
                        onChange={(e) =>
                          updateSiteConfig({ thaiFontSizePx: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--color-primary)] cursor-pointer"
                      />
                    </div>
                  </div>
                </section>
              </div>

              {/* Image Customization */}
              <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  히어로 콜라주 & 기본 썸네일 이미지 교체
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[var(--text-secondary)]">
                      메인 히어로 콜라주 이미지
                    </p>
                    <div className="aspect-[16/9] rounded-lg overflow-hidden border border-[var(--border-hairline)]">
                      <img
                        src={siteConfig.heroImageUrl}
                        alt="현재 히어로 이미지"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={siteConfig.heroImageUrl}
                        onChange={(e) => updateSiteConfig({ heroImageUrl: e.target.value })}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs"
                      />
                      <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] text-xs font-medium cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>업로드</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleConfigImageUpload('heroImageUrl', e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-medium text-[var(--text-secondary)]">
                      새 글 기본 썸네일 이미지
                    </p>
                    <div className="aspect-[16/9] rounded-lg overflow-hidden border border-[var(--border-hairline)]">
                      <img
                        src={siteConfig.defaultThumbnailUrl}
                        alt="기본 썸네일"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={siteConfig.defaultThumbnailUrl}
                        onChange={(e) =>
                          updateSiteConfig({ defaultThumbnailUrl: e.target.value })
                        }
                        className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs"
                      />
                      <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface-alt)] text-xs font-medium cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>업로드</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleConfigImageUpload('defaultThumbnailUrl', e)}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      {GENERATED_GALLERY_IMAGES.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => updateSiteConfig({ defaultThumbnailUrl: g.url })}
                          className="w-10 h-8 rounded overflow-hidden border border-[var(--border-hairline)] cursor-pointer"
                        >
                          <img src={g.url} alt={g.label} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: SEO & SOCIAL MEDIA */}
          {activeTab === 'seo' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-[var(--text-primary)]">
                  SEO 도구 및 소셜 미디어 연동 관리
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                  검색 엔진 메타데이터와 게시물별 OpenGraph 카드, 공식 SNS 채널을 관리합니다.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Global SEO */}
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">전역 SEO 설정</h3>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      기본 메타 타이틀
                    </label>
                    <input
                      type="text"
                      value={siteConfig.globalSeo.defaultMetaTitle}
                      onChange={(e) =>
                        updateSiteConfig((prev) => ({
                          ...prev,
                          globalSeo: { ...prev.globalSeo, defaultMetaTitle: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      기본 메타 설명 (120~160자 권장)
                    </label>
                    <textarea
                      rows={3}
                      value={siteConfig.globalSeo.defaultMetaDescription}
                      onChange={(e) =>
                        updateSiteConfig((prev) => ({
                          ...prev,
                          globalSeo: {
                            ...prev.globalSeo,
                            defaultMetaDescription: e.target.value,
                          },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-secondary)]">
                      전역 키워드
                    </label>
                    <input
                      type="text"
                      value={siteConfig.globalSeo.defaultKeywords}
                      onChange={(e) =>
                        updateSiteConfig((prev) => ({
                          ...prev,
                          globalSeo: { ...prev.globalSeo, defaultKeywords: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs"
                    />
                  </div>

                  {/* Google Search Preview */}
                  <div className="p-4 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] space-y-1">
                    <p className="text-[11px] text-[var(--text-muted)]">검색 결과 미리보기</p>
                    <p className="text-sm font-semibold text-[#1a0dab] dark:text-[#8ab4f8] line-clamp-1">
                      {siteConfig.globalSeo.defaultMetaTitle}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                      {siteConfig.globalSeo.defaultMetaDescription}
                    </p>
                  </div>
                </section>

                {/* Social Media Links Manager */}
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    소셜 미디어 채널 관리
                  </h3>

                  <div className="space-y-3">
                    {siteConfig.socialLinks.map((social, idx) => (
                      <div
                        key={social.id}
                        className="p-3.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {social.label}
                          </span>
                          <div className="flex items-center gap-3 text-xs">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={social.enabled}
                                onChange={(e) =>
                                  updateSiteConfig((prev) => {
                                    const next = [...prev.socialLinks];
                                    next[idx] = { ...next[idx], enabled: e.target.checked };
                                    return { ...prev, socialLinks: next };
                                  })
                                }
                                className="accent-[var(--color-primary)]"
                              />
                              <span>사용</span>
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={social.showInFooter}
                                onChange={(e) =>
                                  updateSiteConfig((prev) => {
                                    const next = [...prev.socialLinks];
                                    next[idx] = {
                                      ...next[idx],
                                      showInFooter: e.target.checked,
                                    };
                                    return { ...prev, socialLinks: next };
                                  })
                                }
                                className="accent-[var(--color-primary)]"
                              />
                              <span>푸터 노출</span>
                            </label>
                          </div>
                        </div>

                        <input
                          type="url"
                          value={social.url}
                          onChange={(e) =>
                            updateSiteConfig((prev) => {
                              const next = [...prev.socialLinks];
                              next[idx] = { ...next[idx], url: e.target.value };
                              return { ...prev, socialLinks: next };
                            })
                          }
                          placeholder="https://..."
                          className="w-full px-3 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs"
                        />
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Per-Post SEO Editor */}
              {selectedSeoLesson && (
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      게시물별 개별 SEO 및 OG 카드 편집
                    </h3>
                    <select
                      value={selectedSeoLesson.id}
                      onChange={(e) => setSelectedSeoLessonId(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm max-w-xs"
                    >
                      {lessons.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    <div className="lg:col-span-7 space-y-3">
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-[var(--text-secondary)]">
                          URL 슬러그
                        </label>
                        <input
                          type="text"
                          value={selectedSeoLesson.seo.slug}
                          onChange={(e) =>
                            updateLesson({
                              ...selectedSeoLesson,
                              seo: { ...selectedSeoLesson.seo, slug: e.target.value },
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-[var(--text-secondary)]">
                          메타 타이틀
                        </label>
                        <input
                          type="text"
                          value={selectedSeoLesson.seo.metaTitle}
                          onChange={(e) =>
                            updateLesson({
                              ...selectedSeoLesson,
                              seo: { ...selectedSeoLesson.seo, metaTitle: e.target.value },
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-[var(--text-secondary)]">
                          메타 설명
                        </label>
                        <textarea
                          rows={2}
                          value={selectedSeoLesson.seo.metaDescription}
                          onChange={(e) =>
                            updateLesson({
                              ...selectedSeoLesson,
                              seo: {
                                ...selectedSeoLesson.seo,
                                metaDescription: e.target.value,
                              },
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-sm"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-[var(--text-secondary)]">
                          키워드
                        </label>
                        <input
                          type="text"
                          value={selectedSeoLesson.seo.keywords}
                          onChange={(e) =>
                            updateLesson({
                              ...selectedSeoLesson,
                              seo: { ...selectedSeoLesson.seo, keywords: e.target.value },
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs"
                        />
                      </div>
                    </div>

                    {/* OG Card Live Preview */}
                    <div className="lg:col-span-5">
                      <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
                        소셜 공유(OpenGraph) 미리보기
                      </p>
                      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] overflow-hidden">
                        <div className="aspect-[16/9] bg-[var(--bg-surface-alt)] overflow-hidden">
                          <img
                            src={
                              selectedSeoLesson.seo.ogImage ||
                              selectedSeoLesson.thumbnailUrl ||
                              siteConfig.globalSeo.defaultOgImage
                            }
                            alt="OG 이미지 미리보기"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-3.5 space-y-1">
                          <p className="text-[11px] text-[var(--text-muted)] font-mono truncate">
                            taegugeo.app/#lesson/{selectedSeoLesson.seo.slug}
                          </p>
                          <p className="text-sm font-bold text-[var(--text-primary)] line-clamp-1">
                            {selectedSeoLesson.seo.metaTitle || selectedSeoLesson.title}
                          </p>
                          <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                            {selectedSeoLesson.seo.metaDescription}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}

          {/* TAB 5: BACKUP & DEPLOYMENT SYNC */}
          {activeTab === 'sync' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-[var(--text-primary)]">
                  백업 및 배포 동기화 센터
                </h2>
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-0.5">
                  AI Studio에서 수정한 내용을 Netlify 배포 사이트와 맞추거나 전체 데이터를 파일로 백업·복원합니다.
                </p>
              </div>

              {/* Firebase Cloud Sync Card */}
              <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)]">
                      {isFirebaseAdmin ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)]" />
                          <span>Firebase 실시간 클라우드 동기화 활성</span>
                        </>
                      ) : (
                        <>
                          <Cloud className="w-4 h-4 text-amber-500" />
                          <span>Firebase 클라우드 연결 대기 ({cloudConnected ? '읽기 연결됨' : '연결 확인 중'})</span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {isFirebaseAdmin
                        ? '관리자 Google 계정으로 인증되어 있습니다. 게시물을 추가·수정·삭제하거나 디자인·SEO 설정을 바꾸면 AI Studio와 Netlify 배포 페이지에 실시간으로 동일하게 반영됩니다.'
                        : '현재 Google 관리자 계정으로 로그인하지 않아 클라우드에 저장할 수 없습니다. 상단 [Google 관리자 로그인] 버튼을 눌러 인증하면 기존 글과 설정이 즉시 클라우드로 올라갑니다.'}
                    </p>
                    <p className="text-[11px] font-mono text-[var(--text-muted)] pt-0.5">
                      클라우드 저장 게시물: {cloudLessonsCount}개
                      {lastSyncedAt ? ` · 로컬 배포파일 동기화: ${new Date(lastSyncedAt).toLocaleString('ko-KR')}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {isFirebaseAdmin ? (
                      <button
                        type="button"
                        disabled={cloudSyncing}
                        onClick={() => void uploadLocalDataToFirebase()}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                        <span>{cloudSyncing ? '업로드 중...' : '현재 데이터 Firebase에 업로드'}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void signInWithGoogle()}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>Google 관리자 로그인</span>
                      </button>
                    )}

                    {devSyncAvailable && (
                      <button
                        type="button"
                        disabled={isSyncing}
                        onClick={handleManualProjectSync}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--color-primary)] disabled:opacity-60 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                        <span>site-data.json 저장</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] p-4 text-xs text-[var(--text-secondary)] space-y-1.5">
                  <p className="font-bold text-[var(--text-primary)]">
                    Netlify 배포 사이트와 실시간 동기화 안내
                  </p>
                  <p>
                    1. Firebase 설정(`firebase-applet-config.json`)이 포함된 최신 코드를 Netlify에 한 번 배포하면, 이후부터는 재배포 없이도 여기서 수정한 글과 디자인이 Netlify에 실시간으로 반영됩니다.
                  </p>
                  <p>
                    2. 만약 Netlify 주소에서 직접 Google 관리자 로그인을 사용하려면, Firebase Console → Authentication → Settings → Authorized domains에 Netlify 도메인(예: `*.netlify.app`)을 추가해 주세요.
                  </p>
                </div>
              </section>

              {/* JSON Backup Export & Import */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      데이터 내보내기 (백업 / 배포용)
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      현재 등록된 학습 게시물 {lessons.length}개와 디자인·SEO 설정 전체를 JSON 파일로 저장합니다.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportFullBackup}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>전체 백업 내보내기 (.json)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportSiteDataJson}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--color-primary)] cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>site-data.json 저장</span>
                    </button>
                  </div>
                </section>

                <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      백업 파일 가져오기 (복원 / 덮어쓰기)
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      AI Studio 또는 다른 브라우저에서 내보낸 `.json` 백업 파일을 불러와 현재 사이트에 즉시 적용합니다.
                    </p>
                  </div>

                  <input
                    ref={backupFileInputRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleSelectBackupFile}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => backupFileInputRef.current?.click()}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-dashed border-[var(--color-primary)] bg-[var(--bg-mint-soft)]/50 text-[var(--color-primary)] text-xs font-semibold hover:bg-[var(--bg-mint-soft)] cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    <span>백업 JSON 파일 선택하여 불러오기</span>
                  </button>
                </section>
              </div>

              {/* Local IndexedDB Video Warning & Extractor */}
              <section className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      직접 업로드한 영상 파일(`idb://`) 점검
                    </h3>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      컴퓨터에서 직접 업로드한 동영상(최대 300MB)은 현재 브라우저 내부 저장소(IndexedDB)에만 보관되며 JSON 백업이나 Netlify 정적 빌드에는 포함되지 않습니다. Netlify 방문자에게도 영상을 보여주려면 아래 게시물의 영상을 <strong>유튜브 링크</strong> 또는 <strong>외부 MP4 URL</strong>로 등록해 주세요.
                    </p>
                  </div>
                </div>

                {localMediaLessons.length === 0 ? (
                  <div className="rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-hairline)] px-4 py-3 text-xs text-[var(--text-secondary)] flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[var(--color-primary)] shrink-0" />
                    <span>현재 브라우저 전용 로컬 영상(`idb://`)을 사용하는 게시물이 없습니다. 모든 게시물이 외부/유튜브 링크로 호환됩니다.</span>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)]">
                    {localMediaLessons.map((lesson) => (
                      <div
                        key={lesson.id}
                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                            {lesson.title}
                          </p>
                          <p className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                            {lesson.mediaUrl}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDownloadLocalVideo(lesson)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>영상 파일 받기</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab('posts');
                              setEditingLesson(lesson);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[var(--bg-mint-soft)] text-[var(--color-primary)] text-xs font-semibold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>링크 수정</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Import Confirmation Modal */}
              {pendingBackup && (
                <div
                  role="dialog"
                  aria-modal="true"
                  className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4"
                >
                  <div className="w-full max-w-md rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] p-6 space-y-4 shadow-xl">
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      백업 데이터를 적용할까요?
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      선택한 파일(<strong>{pendingBackup.fileName}</strong>)에는 학습 게시물{' '}
                      <strong>{pendingBackup.lessons.length}개</strong>와 사이트 설정이 들어 있습니다.
                      적용하면 현재 브라우저의 게시물과 디자인 설정이 백업 파일 내용으로 교체됩니다.
                    </p>
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setPendingBackup(null)}
                        className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] text-xs font-semibold cursor-pointer"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await importBackupData({
                            lessons: pendingBackup.lessons,
                            siteConfig: pendingBackup.siteConfig,
                          });
                          setPendingBackup(null);
                        }}
                        className="px-3.5 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold cursor-pointer"
                      >
                        백업 덮어쓰기 적용
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
