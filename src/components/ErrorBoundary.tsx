import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let display = error.message || '알 수 없는 오류가 발생했습니다.';
    try {
      const parsed = JSON.parse(display) as { error?: string; operationType?: string };
      if (parsed && parsed.error) {
        if (parsed.error.includes('Quota exceeded')) {
          display = '오늘의 Firebase 무료 읽기/쓰기 한도를 초과했습니다. 내일 다시 시도해 주세요.';
        } else if (parsed.error.includes('Missing or insufficient permissions')) {
          display = '데이터 접근 권한이 부족합니다. 관리자 계정 로그인 상태를 확인해 주세요.';
        } else {
          display = parsed.error;
        }
      }
    } catch {
      // Plain error message
    }
    return { hasError: true, message: display };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] px-4">
          <div className="max-w-md w-full rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 sm:p-8 text-center space-y-4 shadow-sm">
            <h1 className="text-lg font-bold text-[var(--text-primary)]">
              화면을 불러오는 중 문제가 발생했습니다
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs sm:text-sm font-semibold hover:opacity-90 cursor-pointer"
            >
              페이지 새로고침
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
