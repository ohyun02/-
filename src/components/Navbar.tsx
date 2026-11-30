import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export type AppView = 'home' | 'drama' | 'song' | 'vocab' | 'lesson' | 'admin';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView, param?: string) => void;
}

export function Navbar({ currentView, onNavigate }: NavbarProps) {
  const { siteConfig } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (view: AppView) => {
    setMobileMenuOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('home');
          }}
          className="text-xl font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 hover:opacity-85 transition-opacity"
        >
          {siteConfig.brandName}
        </a>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav
          aria-label="주 메뉴"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--text-secondary)]"
        >
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('home');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentView === 'home'
                ? 'border-[var(--color-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent hover:text-[var(--text-primary)]'
            }`}
          >
            전체 학습
          </a>
          <a
            href="#drama"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('drama');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentView === 'drama'
                ? 'border-[var(--color-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent hover:text-[var(--text-primary)]'
            }`}
          >
            드라마 대사
          </a>
          <a
            href="#song"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('song');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentView === 'song'
                ? 'border-[var(--color-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent hover:text-[var(--text-primary)]'
            }`}
          >
            노래 가사
          </a>
          <a
            href="#vocab"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('vocab');
            }}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
              currentView === 'vocab'
                ? 'border-[var(--color-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent hover:text-[var(--text-primary)]'
            }`}
          >
            내 단어장
          </a>
        </nav>

        {/* Zone 3: 1 primary action + mobile menu trigger */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleLinkClick(currentView === 'admin' ? 'home' : 'admin')}
            className="hidden md:inline-flex items-center justify-center px-4 py-2 rounded-lg text-xs font-semibold text-white bg-[var(--color-primary)] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
          >
            {currentView === 'admin' ? '학습 홈 보기' : '관리자 스튜디오'}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? '메뉴 닫기' : '메뉴 열기'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-[var(--text-primary)] hover:bg-[var(--bg-surface-alt)] transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-4 space-y-2">
          <button
            type="button"
            onClick={() => handleLinkClick('home')}
            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
              currentView === 'home'
                ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] font-semibold'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            전체 학습
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('drama')}
            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
              currentView === 'drama'
                ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] font-semibold'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            드라마 대사
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('song')}
            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
              currentView === 'song'
                ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] font-semibold'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            노래 가사
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('vocab')}
            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
              currentView === 'vocab'
                ? 'bg-[var(--bg-mint-soft)] text-[var(--color-primary)] font-semibold'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            내 단어장
          </button>
          <div className="pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => handleLinkClick(currentView === 'admin' ? 'home' : 'admin')}
              className="w-full px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-[var(--color-primary)]"
            >
              {currentView === 'admin' ? '학습 홈 보기' : '관리자 스튜디오'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
