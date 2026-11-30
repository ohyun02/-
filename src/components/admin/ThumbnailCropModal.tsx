import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Maximize,
  Minimize,
  Move,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface ThumbnailCropModalProps {
  imageSrc: string;
  onCancel: () => void;
  onApply: (dataUrl: string) => void;
}

type AspectOption = {
  id: '4:3' | '16:10' | '1:1';
  label: string;
  ratio: number;
};

const ASPECT_OPTIONS: AspectOption[] = [
  { id: '4:3', label: '4:3 (기본 카드)', ratio: 4 / 3 },
  { id: '16:10', label: '16:10 (와이드)', ratio: 16 / 10 },
  { id: '1:1', label: '1:1 (정사각형)', ratio: 1 },
];

const WIDTH_PRESETS = [
  { label: '소형 (600px)', width: 600 },
  { label: '표준 (800px)', width: 800 },
  { label: '고화질 (1200px)', width: 1200 },
];

function drawThumbnailToCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  img: HTMLImageElement,
  zoom: number,
  panFracX: number,
  panFracY: number,
  rotationDeg: number
) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(0, 0, width, height);

  const isRotatedOdd = Math.abs(rotationDeg % 180) === 90;
  const effW = isRotatedOdd ? img.naturalHeight : img.naturalWidth;
  const effH = isRotatedOdd ? img.naturalWidth : img.naturalHeight;

  const coverScale = Math.max(width / effW, height / effH);
  const scale = coverScale * zoom;

  const cx = width / 2 + panFracX * width;
  const cy = height / 2 + panFracY * height;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(scale, scale);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
  ctx.restore();
}

export function ThumbnailCropModal({
  imageSrc,
  onCancel,
  onApply,
}: ThumbnailCropModalProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);

  const [imgLoaded, setImgLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [aspectId, setAspectId] = useState<AspectOption['id']>('4:3');
  const [outputWidth, setOutputWidth] = useState<number>(800);
  const [zoom, setZoom] = useState<number>(1);
  const [panFrac, setPanFrac] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [rotationDeg, setRotationDeg] = useState<number>(0);
  const [estimatedKb, setEstimatedKb] = useState<number | null>(null);

  const activeAspect =
    ASPECT_OPTIONS.find((a) => a.id === aspectId) ?? ASPECT_OPTIONS[0];
  const outputHeight = Math.round(outputWidth / activeAspect.ratio);

  useEffect(() => {
    setImgLoaded(false);
    setLoadError(null);
    const img = new Image();
    if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:') && !imageSrc.startsWith('/')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      loadedImgRef.current = img;
      setZoom(1);
      setPanFrac({ x: 0, y: 0 });
      setRotationDeg(0);
      setImgLoaded(true);
    };
    img.onerror = () => {
      setLoadError('이 이미지는 편집할 수 없습니다. PC/기기에서 이미지 파일을 직접 업로드해 주세요.');
    };
    img.src = imageSrc;
  }, [imageSrc]);

  const previewW = 520;
  const previewH = Math.round(previewW / activeAspect.ratio);

  const renderPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const img = loadedImgRef.current;
    if (!canvas || !img || !imgLoaded) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawThumbnailToCanvas(
      ctx,
      previewW,
      previewH,
      img,
      zoom,
      panFrac.x,
      panFrac.y,
      rotationDeg
    );
  }, [imgLoaded, previewW, previewH, zoom, panFrac, rotationDeg]);

  useEffect(() => {
    renderPreview();
  }, [renderPreview]);

  // Estimate exported file size subtly when adjustments settle
  useEffect(() => {
    const img = loadedImgRef.current;
    if (!imgLoaded || !img) return;
    const timer = window.setTimeout(() => {
      try {
        const off = document.createElement('canvas');
        off.width = outputWidth;
        off.height = outputHeight;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        drawThumbnailToCanvas(
          ctx,
          outputWidth,
          outputHeight,
          img,
          zoom,
          panFrac.x,
          panFrac.y,
          rotationDeg
        );
        const dataUrl = off.toDataURL('image/jpeg', 0.88);
        const bytes = Math.round((dataUrl.length * 3) / 4);
        setEstimatedKb(Math.max(1, Math.round(bytes / 1024)));
      } catch {
        setEstimatedKb(null);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [imgLoaded, outputWidth, outputHeight, zoom, panFrac, rotationDeg]);

  const handleContainFit = () => {
    const img = loadedImgRef.current;
    if (!img) return;
    const isRotatedOdd = Math.abs(rotationDeg % 180) === 90;
    const effW = isRotatedOdd ? img.naturalHeight : img.naturalWidth;
    const effH = isRotatedOdd ? img.naturalWidth : img.naturalHeight;
    const coverScale = Math.max(previewW / effW, previewH / effH);
    const containScale = Math.min(previewW / effW, previewH / effH);
    const ratio = Number((containScale / coverScale).toFixed(2));
    setZoom(Math.max(0.35, Math.min(1, ratio)));
    setPanFrac({ x: 0, y: 0 });
  };

  const handleCoverFit = () => {
    setZoom(1);
    setPanFrac({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imgLoaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: panFrac.x,
      panY: panFrac.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const start = dragStartRef.current;
    const canvas = previewCanvasRef.current;
    if (!start || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxFrac = (e.clientX - start.x) / rect.width;
    const dyFrac = (e.clientY - start.y) / rect.height;
    setPanFrac({
      x: Math.max(-1.2, Math.min(1.2, start.panX + dxFrac)),
      y: Math.max(-1.2, Math.min(1.2, start.panY + dyFrac)),
    });
  };

  const handlePointerUp = () => {
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((prev) => Number(Math.max(0.35, Math.min(3, prev + delta)).toFixed(2)));
  };

  const handleApply = () => {
    const img = loadedImgRef.current;
    if (!img) return;
    try {
      const out = document.createElement('canvas');
      out.width = outputWidth;
      out.height = outputHeight;
      const ctx = out.getContext('2d');
      if (!ctx) return;
      drawThumbnailToCanvas(
        ctx,
        outputWidth,
        outputHeight,
        img,
        zoom,
        panFrac.x,
        panFrac.y,
        rotationDeg
      );
      const dataUrl = out.toDataURL('image/jpeg', 0.88);
      onApply(dataUrl);
    } catch {
      setLoadError('외부 이미지 보안 정책으로 인해 편집 저장할 수 없습니다. 파일을 직접 업로드해 주세요.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="썸네일 크기 조절 및 편집"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] bg-[var(--bg-mint-soft)]/50 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
              썸네일 크기 조절 &amp; 위치 편집
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              이미지를 드래그해 구도를 맞추고 확대·축소 및 저장 크기를 설정하세요.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="닫기"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {loadError ? (
            <div className="p-6 rounded-xl bg-red-50 border border-red-200 text-center space-y-2">
              <p className="text-sm font-semibold text-red-700">{loadError}</p>
            </div>
          ) : (
            <>
              {/* Interactive Canvas Stage */}
              <div className="flex flex-col items-center gap-2">
                <div className="relative w-full max-w-[460px] rounded-xl overflow-hidden border-2 border-[var(--color-primary)]/40 bg-[#FAF8F4] shadow-inner">
                  <canvas
                    ref={previewCanvasRef}
                    width={previewW}
                    height={previewH}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onWheel={handleWheel}
                    className="w-full h-auto block cursor-grab active:cursor-grabbing touch-none"
                  />
                  {/* Subtle Rule-of-thirds overlay */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-30"
                  >
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-white/60" />
                    ))}
                  </div>
                </div>
                <p className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  <Move className="w-3.5 h-3.5" />
                  <span>사진을 마우스나 손가락으로 끌어 위치를 옮길 수 있습니다</span>
                </p>
              </div>

              {/* Zoom & Quick Fit Controls */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--text-primary)]">
                      사진 확대 / 축소 크기 조절
                    </span>
                    <span className="font-mono font-bold text-[var(--color-primary)] tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => Number(Math.max(0.35, z - 0.1).toFixed(2)))
                      }
                      aria-label="축소"
                      className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <input
                      type="range"
                      min={0.35}
                      max={3}
                      step={0.02}
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      aria-label="사진 확대 축소 비율"
                      className="flex-1 h-1.5 accent-[var(--color-primary)] cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setZoom((z) => Number(Math.min(3, z + 0.1).toFixed(2)))
                      }
                      aria-label="확대"
                      className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleContainFit}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--color-primary)] cursor-pointer"
                    >
                      <Minimize className="w-3.5 h-3.5" />
                      <span>사진 전체 맞추기</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCoverFit}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--color-primary)] cursor-pointer"
                    >
                      <Maximize className="w-3.5 h-3.5" />
                      <span>프레임 꽉 채우기</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotationDeg((d) => (d + 90) % 360)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--color-primary)] cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>90° 회전</span>
                    </button>
                  </div>
                </div>

                {/* Aspect & Export Resolution */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--border-hairline)]">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                      썸네일 비율
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ASPECT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setAspectId(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            aspectId === opt.id
                              ? 'bg-[var(--bg-mint-soft)] border-[var(--color-primary)] text-[var(--color-primary)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-[var(--text-secondary)]">
                      저장 해상도 ({outputWidth}×{outputHeight}px
                      {estimatedKb !== null ? ` · 약 ${estimatedKb}KB` : ''})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {WIDTH_PRESETS.map((preset) => (
                        <button
                          key={preset.width}
                          type="button"
                          onClick={() => setOutputWidth(preset.width)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            outputWidth === preset.width
                              ? 'bg-[var(--bg-mint-soft)] border-[var(--color-primary)] text-[var(--color-primary)]'
                              : 'bg-[var(--bg-surface)] border-[var(--border-hairline)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            취소
          </button>
          {!loadError && (
            <button
              type="button"
              disabled={!imgLoaded}
              onClick={handleApply}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-primary)] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>이 크기로 적용하기</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
