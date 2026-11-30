import React from 'react';
import { BookOpen, Instagram, Youtube, Twitter } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AppView } from './Navbar';

export function Footer({ onNavigate }: { onNavigate: (view: AppView) => void }) {
  const { siteConfig } = useApp();
  const visibleSocials = siteConfig.socialLinks.filter((s) => s.enabled && s.showInFooter);

  const renderIcon = (platform: string) => {
    switch (platform) {
      case 'instagram':
        return <Instagram className="w-4 h-4" />;
      case 'youtube':
        return <Youtube className="w-4 h-4" />;
      case 'x':
        return <Twitter className="w-4 h-4" />;
      default:
        return <BookOpen className="w-4 h-4" />;
    }
  };

  return (
    <footer className="border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] mt-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-base font-bold text-[var(--text-primary)]">{siteConfig.brandName}</p>
            <p className="text-sm text-[var(--text-secondary)]">{siteConfig.slogan}</p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-sm text-[var(--text-secondary)]">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              전체 학습
            </button>
            <button
              type="button"
              onClick={() => onNavigate('drama')}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              드라마 대사
            </button>
            <button
              type="button"
              onClick={() => onNavigate('song')}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              노래 가사
            </button>
            <button
              type="button"
              onClick={() => onNavigate('vocab')}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              내 단어장
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              관리자 스튜디오
            </button>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <p className="text-xs text-[var(--text-muted)]">{siteConfig.footerCopyright}</p>

          {visibleSocials.length > 0 && (
            <div className="flex items-center gap-3">
              {visibleSocials.map((social) => (
                <a
                  key={social.id}
                  href={social.url || '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={social.label}
                  title={social.label}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs text-[var(--text-secondary)] hover:text-[var(--color-primary)] hover:border-[var(--color-primary)] transition-colors"
                >
                  {renderIcon(social.platform)}
                  <span>{social.label}</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </footer>
  );
}
