import React, { useState } from 'react';
import { LessonCategory } from '../types';

export function TornPaperEdge({
  position = 'bottom',
  fillColor = 'var(--bg-canvas)',
  className = '',
}: {
  position?: 'top' | 'bottom';
  fillColor?: string;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`w-full overflow-hidden leading-none pointer-events-none select-none ${
        position === 'top' ? 'rotate-180' : ''
      } ${className}`}
    >
      <svg
        viewBox="0 0 1440 36"
        preserveAspectRatio="none"
        className="w-full h-5 sm:h-7 block"
      >
        <path
          d="M0,18 L36,12 L72,22 L114,9 L156,24 L198,13 L242,21 L286,8 L330,23 L376,14 L420,25 L468,10 L512,20 L558,12 L604,26 L648,11 L696,22 L742,9 L788,24 L834,13 L880,21 L928,8 L972,25 L1018,14 L1066,22 L1112,11 L1158,23 L1204,10 L1250,24 L1298,13 L1346,21 L1394,11 L1440,19 L1440,36 L0,36 Z"
          fill={fillColor}
        />
      </svg>
    </div>
  );
}

export function CategoryMotif({
  category,
  size = 24,
  className = '',
}: {
  category: LessonCategory | 'grammar';
  size?: number;
  className?: string;
}) {
  if (category === 'drama') {
    // Vintage cinema slate + cloud motif
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M21.5 9.5C21.5 7.567 19.933 6 18 6C16.43 6 15.102 7.033 14.657 8.456C14.294 8.292 13.892 8.2 13.47 8.2C11.83 8.2 10.5 9.53 10.5 11.17C10.5 11.28 10.506 11.39 10.518 11.5H23.2C24.47 11.5 25.5 10.47 25.5 9.2C25.5 8.05 24.65 7.1 23.54 6.94C22.84 7.36 22.02 8.28 21.5 9.5Z"
          fill="var(--bg-mint)"
          opacity="0.7"
        />
        <rect
          x="5"
          y="13"
          width="22"
          height="14"
          rx="2.5"
          stroke="currentColor"
          strokeWidth="1.75"
          fill="var(--bg-surface)"
        />
        <path
          d="M5 17.5H27M9.5 13L12.5 17.5M16 13L19 17.5M22.5 13L25.5 17.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="24" cy="8" r="2" fill="var(--color-accent)" />
      </svg>
    );
  }

  if (category === 'song') {
    // Retro headphones + musical note motif
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={className}
        aria-hidden="true"
      >
        <path
          d="M6.5 17.5V15.5C6.5 10.253 10.753 6 16 6C21.247 6 25.5 10.253 25.5 15.5V17.5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect
          x="4.5"
          y="16.5"
          width="4.5"
          height="8"
          rx="2"
          fill="var(--bg-mint)"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <rect
          x="23"
          y="16.5"
          width="4.5"
          height="8"
          rx="2"
          fill="var(--bg-mint)"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M15 22.5V13.5L20 12.2V20.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="13.5" cy="22.5" r="2" fill="var(--color-accent)" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="18.5" cy="20.5" r="2" fill="var(--color-accent)" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  }

  // Grammar note: brush + palette + pastel yellow star
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M15.8 5.5C9.9 5.5 5.5 9.8 5.5 15.2C5.5 18.8 7.8 21.4 10.7 21.4C12.2 21.4 13.1 22.3 13 23.8C12.9 25.3 14.1 26.5 16.3 26.5C22.4 26.5 26.5 21.7 26.5 15.6C26.5 9.9 21.9 5.5 15.8 5.5Z"
        fill="var(--bg-surface)"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <circle cx="11.5" cy="12" r="1.6" fill="var(--color-primary)" />
      <circle cx="16.5" cy="10.2" r="1.6" fill="var(--color-accent)" />
      <circle cx="21" cy="13.5" r="1.6" fill="var(--color-soft-teal)" />
      <path
        d="M23.5 4.5L24.4 6.6L26.7 6.9L25 8.4L25.4 10.7L23.5 9.6L21.6 10.7L22 8.4L20.3 6.9L22.6 6.6L23.5 4.5Z"
        fill="var(--color-accent)"
        stroke="currentColor"
        strokeWidth="1"
      />
    </svg>
  );
}

export function StarSticker({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={`w-5 h-5 inline-block ${className}`}
      aria-hidden="true"
    >
      <path
        d="M14 2.5L17.1 9.5L24.7 10.4L19 15.6L20.6 23.1L14 19.3L7.4 23.1L9 15.6L3.3 10.4L10.9 9.5L14 2.5Z"
        fill="var(--color-accent)"
        stroke="var(--text-primary)"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LessonThumbnail({
  src,
  alt,
  category,
  title,
  thaiPreview,
  className = '',
}: {
  src: string;
  alt: string;
  category: LessonCategory;
  title: string;
  thaiPreview?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (src === 'svg://vinyl-scrapbook' || failed || !src) {
    return (
      <div
        className={`relative w-full h-full flex flex-col items-center justify-center p-5 overflow-hidden bg-gradient-to-br from-[#e2f2f0] via-[#faf8f4] to-[#ece4cf] dark:from-[#1f3b39] dark:via-[#23282e] dark:to-[#322f26] ${className}`}
      >
        <div
          className="absolute inset-0 opacity-25 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 25%, var(--color-soft-teal) 1px, transparent 1px)',
            backgroundSize: '14px 14px',
          }}
        />
        {/* Vinyl / Scrapbook Sleeve Artwork */}
        <div className="relative flex items-center justify-center mb-2">
          <div className="w-24 h-24 rounded-full bg-[#2F3438] border-4 border-[#E5DEC9] shadow-md flex items-center justify-center">
            <div className="w-9 h-9 rounded-full bg-[#7CC7C1] border-2 border-[#FAF8F4] flex items-center justify-center">
              <div className="w-2.5 h-2.5 rounded-full bg-[#2F3438]" />
            </div>
          </div>
          <div className="absolute -right-4 -bottom-1">
            <CategoryMotif category={category} size={34} className="text-[#1E7E79] dark:text-[#4FD1C5]" />
          </div>
        </div>
        {thaiPreview && (
          <p className="font-thai text-sm font-semibold text-center text-[#2F3438] dark:text-[#F2F4F5] line-clamp-1 max-w-[90%] mt-1">
            {thaiPreview}
          </p>
        )}
        <span className="text-[11px] text-[#586066] dark:text-[#C5CCD1] mt-0.5 line-clamp-1">
          {title}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
