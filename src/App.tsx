import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AppView, Navbar } from './components/Navbar';
import { HomePage } from './components/HomePage';
import { LessonDetailPage } from './components/LessonDetailPage';
import { VocabBookPage } from './components/VocabBookPage';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { Footer } from './components/Footer';
import { syncDocumentSEO } from './utils/seo';

function parseInitialRoute(): { view: AppView; slug?: string } {
  if (typeof window === 'undefined') return { view: 'home' };
  const path = window.location.pathname;
  const hash = window.location.hash.replace(/^#/, '');

  if (path === '/admin' || hash === 'admin') return { view: 'admin' };
  if (path === '/vocab' || hash === 'vocab') return { view: 'vocab' };
  if (hash === 'drama') return { view: 'drama' };
  if (hash === 'song') return { view: 'song' };
  if (hash.startsWith('lesson/')) {
    return { view: 'lesson', slug: decodeURIComponent(hash.replace('lesson/', '')) };
  }
  return { view: 'home' };
}

function ToastContainer() {
  const { toasts } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-16 sm:bottom-6 right-4 sm:right-6 z-50 flex flex-col gap-2 pointer-events-none"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`px-4 py-2.5 rounded-lg shadow-lg text-xs sm:text-sm font-medium border backdrop-blur-md transition-all ${
            toast.type === 'error'
              ? 'bg-red-600 text-white border-red-700'
              : toast.type === 'info'
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-hairline)]'
              : 'bg-[var(--color-primary)] text-white border-transparent'
          }`}
        >
          {toast.text}
        </div>
      ))}
    </div>
  );
}

function AppShell() {
  const { lessons, siteConfig } = useApp();
  const [route, setRoute] = useState<{ view: AppView; slug?: string }>(() =>
    parseInitialRoute()
  );

  const navigate = useCallback((view: AppView, param?: string) => {
    const nextRoute = { view, slug: param };
    setRoute(nextRoute);

    if (typeof window !== 'undefined') {
      if (view === 'admin') {
        window.history.pushState(null, '', '#admin');
      } else if (view === 'lesson' && param) {
        window.history.pushState(null, '', `#lesson/${encodeURIComponent(param)}`);
      } else if (view === 'vocab') {
        window.history.pushState(null, '', '#vocab');
      } else if (view === 'drama') {
        window.history.pushState(null, '', '#drama');
      } else if (view === 'song') {
        window.history.pushState(null, '', '#song');
      } else {
        window.history.pushState(null, '', '#home');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseInitialRoute());
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, []);

  const activeLesson = useMemo(() => {
    if (route.view !== 'lesson' || !route.slug) return null;
    return (
      lessons.find((l) => l.seo.slug === route.slug || l.id === route.slug) ||
      lessons[0] ||
      null
    );
  }, [lessons, route]);

  useEffect(() => {
    syncDocumentSEO(siteConfig, activeLesson);
  }, [siteConfig, activeLesson, route.view]);

  const textureClass =
    siteConfig.backgroundTexture === 'grid'
      ? 'texture-grid'
      : siteConfig.backgroundTexture === 'canvas'
      ? 'texture-canvas'
      : '';

  return (
    <div className={`min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] ${textureClass}`}>
      <Navbar currentView={route.view} onNavigate={navigate} />

      <div className="flex-1">
        {(route.view === 'home' || route.view === 'drama' || route.view === 'song') && (
          <HomePage
            initialCategory={
              route.view === 'drama' ? 'drama' : route.view === 'song' ? 'song' : 'all'
            }
            onSelectLesson={(slug) => navigate('lesson', slug)}
          />
        )}

        {route.view === 'lesson' && activeLesson && (
          <LessonDetailPage
            lesson={activeLesson}
            onBack={() => navigate('home')}
            onSelectLesson={(slug) => navigate('lesson', slug)}
          />
        )}

        {route.view === 'vocab' && (
          <VocabBookPage
            onSelectLesson={(slug) => navigate('lesson', slug)}
            onGoHome={() => navigate('home')}
          />
        )}

        {route.view === 'admin' && (
          <AdminDashboard
            onViewLesson={(slug) => navigate('lesson', slug)}
            onGoHome={() => navigate('home')}
          />
        )}
      </div>

      <Footer onNavigate={(v) => navigate(v)} />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
