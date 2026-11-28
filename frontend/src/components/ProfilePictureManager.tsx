import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  preloadPassportValidator,
  validatePassportCanvas,
  type PassportValidationResult,
} from '../utils/passportPhotoValidator';

interface ProfilePictureManagerProps {
  currentPhotoUrl?: string | null;
  uploading?: boolean;
  locked?: boolean;
  lockedReason?: string;
  externalError?: string;
  onUpload: (file: File) => Promise<void> | void;
  onViewPhoto?: () => void;
}

const MIN_DIMENSION = 200;
const MAX_SIZE_BYTES = 2 * 1024 * 1024;
const CROP_BOX_W = 168;
const CROP_BOX_H = 210; // 4:5 passport portrait ratio

type SampleVariant =
  | 'tilted'
  | 'straight'
  | 'smiling'
  | 'neutral'
  | 'tinted_glasses'
  | 'clear_glasses'
  | 'busy_bg'
  | 'plain_bg';

const SamplePortraitSvg: React.FC<{ variant: SampleVariant; good: boolean }> = ({ variant, good }) => {
  const isTilted = variant === 'tilted';
  const isSmiling = variant === 'smiling';
  const isTintedGlasses = variant === 'tinted_glasses';
  const isClearGlasses = variant === 'clear_glasses';
  const isBusyBg = variant === 'busy_bg';

  return (
    <div className="relative rounded-lg overflow-hidden border border-slate-300 dark:border-white/20 bg-slate-200 dark:bg-slate-800 shadow-xs">
      <svg viewBox="0 0 80 96" className="w-full h-24 sm:h-28 block select-none">
        {/* Background */}
        {isBusyBg ? (
          <>
            <rect width="80" height="96" fill="#fef9c3" />
            <circle cx="14" cy="18" r="7" fill="#581c87" opacity="0.45" />
            <circle cx="66" cy="14" r="9" fill="#4c1d95" opacity="0.4" />
            <circle cx="22" cy="48" r="5" fill="#7e22ce" opacity="0.35" />
            <circle cx="68" cy="52" r="8" fill="#6b21a8" opacity="0.4" />
            <path d="M8 70 Q20 62 28 74 T14 88 Z" fill="#581c87" opacity="0.35" />
            <path d="M56 28 Q68 24 72 34 T62 44 Z" fill="#3b0764" opacity="0.4" />
          </>
        ) : (
          <rect width="80" height="96" fill="#d1d5db" />
        )}

        {/* Head & Shoulders Group */}
        <g transform={isTilted ? 'rotate(-14 40 52)' : undefined}>
          {/* Shirt / Shoulders */}
          <path d="M12 96 C14 78, 26 72, 40 72 C54 72, 66 78, 68 96 Z" fill="#ffffff" stroke="#64748b" strokeWidth="1.2" />
          <path d="M31 72 Q40 80 49 72" fill="none" stroke="#64748b" strokeWidth="1" />

          {/* Neck */}
          <rect x="34" y="59" width="12" height="15" rx="4" fill="#ffffff" stroke="#64748b" strokeWidth="1.1" />

          {/* Ears */}
          <ellipse cx="23.5" cy="44" rx="2.5" ry="5" fill="#ffffff" stroke="#64748b" strokeWidth="1.1" />
          <ellipse cx="56.5" cy="44" rx="2.5" ry="5" fill="#ffffff" stroke="#64748b" strokeWidth="1.1" />

          {/* Face Oval */}
          <path
            d="M24 38 C24 23, 56 23, 56 38 C56 54, 48 63, 40 63 C32 63, 24 54, 24 38 Z"
            fill="#ffffff"
            stroke="#475569"
            strokeWidth="1.3"
          />

          {/* Hair */}
          <path
            d="M23.5 39 C22 25, 31 17, 41 17 C51 17, 57 25, 56.5 39 C55 31, 51 27, 45 27 C40 27, 36 29, 32 28 C27 27, 25 32, 23.5 39 Z"
            fill="#4b5563"
          />

          {/* Eyebrows */}
          <path d="M29 36 Q33 34 37 36" fill="none" stroke="#334155" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M43 36 Q47 34 51 36" fill="none" stroke="#334155" strokeWidth="1.3" strokeLinecap="round" />

          {/* Eyes */}
          <ellipse cx="33" cy="40.5" rx="2.6" ry="1.6" fill="#ffffff" stroke="#334155" strokeWidth="0.9" />
          <circle cx="33" cy="40.5" r="1.1" fill="#1e293b" />
          <ellipse cx="47" cy="40.5" rx="2.6" ry="1.6" fill="#ffffff" stroke="#334155" strokeWidth="0.9" />
          <circle cx="47" cy="40.5" r="1.1" fill="#1e293b" />

          {/* Glasses if applicable */}
          {isTintedGlasses && (
            <g>
              <rect x="27.5" y="37.2" width="10.5" height="6.5" rx="1.5" fill="#1e293b" fillOpacity="0.88" stroke="#0f172a" strokeWidth="1.2" />
              <rect x="42" y="37.2" width="10.5" height="6.5" rx="1.5" fill="#1e293b" fillOpacity="0.55" stroke="#0f172a" strokeWidth="1.2" />
              <line x1="38" y1="39.5" x2="42" y2="39.5" stroke="#0f172a" strokeWidth="1.2" />
              <line x1="24" y1="39" x2="27.5" y2="39.5" stroke="#0f172a" strokeWidth="1.1" />
              <line x1="52.5" y1="39.5" x2="56" y2="39" stroke="#0f172a" strokeWidth="1.1" />
            </g>
          )}
          {isClearGlasses && (
            <g>
              <rect x="27.5" y="37.5" width="10.5" height="6.2" rx="1.5" fill="none" stroke="#0f172a" strokeWidth="1.2" />
              <rect x="42" y="37.5" width="10.5" height="6.2" rx="1.5" fill="none" stroke="#0f172a" strokeWidth="1.2" />
              <line x1="38" y1="39.5" x2="42" y2="39.5" stroke="#0f172a" strokeWidth="1.2" />
              <line x1="24" y1="39" x2="27.5" y2="39.5" stroke="#0f172a" strokeWidth="1.1" />
              <line x1="52.5" y1="39.5" x2="56" y2="39" stroke="#0f172a" strokeWidth="1.1" />
            </g>
          )}

          {/* Nose */}
          <path d="M40 41 L39 48 L41.5 49" fill="none" stroke="#64748b" strokeWidth="1" strokeLinecap="round" />

          {/* Mouth */}
          {isSmiling ? (
            <path d="M33 53 Q40 60 47 53 Z" fill="#ffffff" stroke="#475569" strokeWidth="1.1" />
          ) : (
            <path d="M35.5 54 Q40 55 44.5 54" fill="none" stroke="#475569" strokeWidth="1.2" strokeLinecap="round" />
          )}
        </g>
      </svg>

      {/* Bottom Corner Pass / Fail Mark */}
      <span
        className={`absolute bottom-1 left-1 w-5 h-5 rounded-full flex items-center justify-center shadow-sm text-white text-[11px] font-black ${
          good ? 'bg-emerald-600' : 'bg-rose-600'
        }`}
        aria-label={good ? 'Good sample' : 'Bad sample'}
      >
        {good ? '✓' : '✕'}
      </span>
    </div>
  );
};

const SAMPLE_PAIRS: Array<{
  title: string;
  bad: SampleVariant;
  good: SampleVariant;
}> = [
  { title: 'Straight Head', bad: 'tilted', good: 'straight' },
  { title: 'Neutral Face', bad: 'smiling', good: 'neutral' },
  { title: 'Clear Eyes', bad: 'tinted_glasses', good: 'clear_glasses' },
  { title: 'Plain Background', bad: 'busy_bg', good: 'plain_bg' },
];

export const ProfilePictureManager: React.FC<ProfilePictureManagerProps> = ({
  currentPhotoUrl,
  uploading = false,
  locked = false,
  lockedReason,
  externalError,
  onUpload,
  onViewPhoto,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ clientX: number; clientY: number; origX: number; origY: number } | null>(null);

  const [localError, setLocalError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<PassportValidationResult | null>(null);
  const validationSeqRef = useRef(0);

  useEffect(() => {
    if (!locked) {
      preloadPassportValidator();
    }
  }, [locked]);

  useEffect(() => {
    return () => {
      if (previewSrc) URL.revokeObjectURL(previewSrc);
    };
  }, [previewSrc]);

  const clearSelection = () => {
    validationSeqRef.current++;
    if (previewSrc) URL.revokeObjectURL(previewSrc);
    setSelectedFile(null);
    setPreviewSrc(null);
    setNaturalSize({ w: 0, h: 0 });
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setLocalError('');
    setValidating(false);
    setValidationResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLocalError('');

    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !['jpg', 'jpeg', 'png'].includes(ext)) {
      setLocalError('Unsupported file format. Please choose a JPG or PNG photo.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setLocalError(`Photo size (${sizeMb} MB) exceeds the 2 MB maximum limit.`);
      e.target.value = '';
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth < MIN_DIMENSION || img.naturalHeight < MIN_DIMENSION) {
        URL.revokeObjectURL(objectUrl);
        setLocalError(
          `Photo resolution (${img.naturalWidth}×${img.naturalHeight}px) is too small. Please select a clear photo of at least ${MIN_DIMENSION}×${MIN_DIMENSION}px.`
        );
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      if (previewSrc) URL.revokeObjectURL(previewSrc);
      setSelectedFile(file);
      setPreviewSrc(objectUrl);
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setLocalError('Could not read the selected image file.');
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    img.src = objectUrl;
  };

  // Compute scale factor so image always covers the CROP_BOX_W x CROP_BOX_H frame
  const baseScale =
    naturalSize.w > 0 && naturalSize.h > 0
      ? Math.max(CROP_BOX_W / naturalSize.w, CROP_BOX_H / naturalSize.h)
      : 1;
  const effectiveScale = baseScale * zoom;
  const renderedW = naturalSize.w * effectiveScale;
  const renderedH = naturalSize.h * effectiveScale;
  const maxOffsetX = Math.max((renderedW - CROP_BOX_W) / 2, 0);
  const maxOffsetY = Math.max((renderedH - CROP_BOX_H) / 2, 0);

  const clampOffset = (nx: number, ny: number, w = renderedW, h = renderedH) => {
    const mx = Math.max((w - CROP_BOX_W) / 2, 0);
    const my = Math.max((h - CROP_BOX_H) / 2, 0);
    return {
      x: Math.min(mx, Math.max(-mx, nx)),
      y: Math.min(my, Math.max(-my, ny)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!previewSrc || locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.clientX;
    const dy = e.clientY - dragStartRef.current.clientY;
    setOffset(clampOffset(dragStartRef.current.origX + dx, dragStartRef.current.origY + dy));
  };

  const handlePointerUp = () => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleZoomChange = (newZoom: number) => {
    setZoom(newZoom);
    const nextScale = baseScale * newZoom;
    setOffset((prev) => clampOffset(prev.x, prev.y, naturalSize.w * nextScale, naturalSize.h * nextScale));
  };

  const renderCroppedCanvas = useCallback((): Promise<HTMLCanvasElement> => {
    return new Promise((resolve, reject) => {
      if (!previewSrc || !selectedFile) {
        reject(new Error('No photo selected.'));
        return;
      }

      const img = new Image();
      img.onload = () => {
        const outW = 480;
        const outH = 600; // 4:5 passport resolution
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas is unavailable.'));
          return;
        }

        // Fill plain white background behind portrait
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);

        const ratio = outW / CROP_BOX_W;
        const drawW = renderedW * ratio;
        const drawH = renderedH * ratio;
        const drawX = (outW - drawW) / 2 + offset.x * ratio;
        const drawY = (outH - drawH) / 2 + offset.y * ratio;

        ctx.drawImage(img, drawX, drawY, drawW, drawH);
        resolve(canvas);
      };
      img.onerror = () => reject(new Error('Failed to process selected photo.'));
      img.src = previewSrc;
    });
  }, [offset.x, offset.y, previewSrc, renderedH, renderedW, selectedFile]);

  const canvasToJpegFile = (canvas: HTMLCanvasElement, sourceFile: File): Promise<File> => {
    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(sourceFile);
            return;
          }
          const baseName = sourceFile.name.replace(/\.[^.]+$/, '');
          resolve(
            new File([blob], `${baseName}_passport.jpg`, {
              type: 'image/jpeg',
            })
          );
        },
        'image/jpeg',
        0.92
      );
    });
  };

  useEffect(() => {
    if (!previewSrc || !selectedFile || naturalSize.w === 0 || dragging) return;

    const seq = ++validationSeqRef.current;
    setValidating(true);

    const timer = window.setTimeout(async () => {
      try {
        const canvas = await renderCroppedCanvas();
        const result = await validatePassportCanvas(canvas);
        if (validationSeqRef.current !== seq) return;
        setValidationResult(result);
        setLocalError(result.valid ? '' : result.primaryError);
      } catch (err: any) {
        if (validationSeqRef.current !== seq) return;
        setValidationResult(null);
        setLocalError(err?.message || 'Unable to run passport photo validation in this browser.');
      } finally {
        if (validationSeqRef.current === seq) {
          setValidating(false);
        }
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
    };
  }, [dragging, naturalSize.w, previewSrc, renderCroppedCanvas, selectedFile]);

  const handleConfirmUpload = async () => {
    if (!selectedFile || locked || uploading || processing || validating) return;
    setLocalError('');
    setProcessing(true);
    try {
      const canvas = await renderCroppedCanvas();
      const validation = await validatePassportCanvas(canvas);
      setValidationResult(validation);
      if (!validation.valid) {
        setLocalError(validation.primaryError);
        return;
      }

      const fileToUpload = await canvasToJpegFile(canvas, selectedFile);
      await onUpload(fileToUpload);
      clearSelection();
    } catch (err: any) {
      if (!err?.response) {
        setLocalError(err?.message || 'Failed to upload profile picture.');
      }
    } finally {
      setProcessing(false);
    }
  };

  const displayError = localError || externalError;
  const isBusy = uploading || processing;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-[#0a0a0a] overflow-hidden shadow-sm">
      {/* Blue Section Header Bar matching reference */}
      <div className="bg-gradient-to-r from-[#0075ff] to-[#0284c7] px-4 py-2.5 flex items-center justify-between text-white force-white">
        <div className="flex items-center space-x-2">
          <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2.2}
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
            />
          </svg>
          <h3 className="text-xs sm:text-sm font-bold tracking-wide">Manage Your Profile Picture</h3>
        </div>
        {locked && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20 text-white">
            Locked
          </span>
        )}
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* Green-bordered "Good & Bad Picture Samples" Box */}
        <fieldset className="rounded-xl border border-emerald-500/70 dark:border-emerald-500/50 bg-emerald-500/[0.03] px-3 sm:px-4 pb-3.5 pt-2">
          <legend className="px-2 text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
            Good &amp; Bad Picture Samples
          </legend>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 pt-1">
            {SAMPLE_PAIRS.map((pair) => (
              <div
                key={pair.title}
                className="p-2 rounded-xl bg-white dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 shadow-xs space-y-1.5"
              >
                <div className="grid grid-cols-2 gap-1.5">
                  <SamplePortraitSvg variant={pair.bad} good={false} />
                  <SamplePortraitSvg variant={pair.good} good={true} />
                </div>
                <p className="text-[10px] font-bold text-center text-slate-600 dark:text-slate-300">
                  {pair.title}
                </p>
              </div>
            ))}
          </div>
        </fieldset>

        {/* Current Portrait + Interactive Passport Frame Adjuster */}
        <div className="flex flex-col md:flex-row items-center md:items-start gap-4 p-3.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10">
          {previewSrc ? (
            <>
              {/* Draggable 4:5 Passport Frame */}
              <div className="flex flex-col items-center space-y-2 shrink-0">
                <div
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ width: `${CROP_BOX_W}px`, height: `${CROP_BOX_H}px` }}
                  className={`relative overflow-hidden rounded-xl border-2 border-[#0075ff] bg-white shadow-md select-none touch-none ${
                    dragging ? 'cursor-grabbing' : 'cursor-grab'
                  }`}
                >
                  <img
                    src={previewSrc}
                    alt="Passport Crop Preview"
                    draggable={false}
                    style={{
                      width: `${renderedW}px`,
                      height: `${renderedH}px`,
                      transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
                      left: '50%',
                      top: '50%',
                      maxWidth: 'none',
                    }}
                    className="absolute pointer-events-none"
                  />
                  {/* Subtle Passport Head Oval Guide */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="w-[104px] h-[132px] -mt-3 rounded-full border border-dashed border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.22)]" />
                  </div>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                  Drag photo to center face
                </span>
              </div>

              {/* Crop Controls */}
              <div className="flex-1 w-full space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      Adjust Passport Frame
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Position your head upright inside the oval, then click Upload.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelection}
                    disabled={isBusy}
                    className="text-[11px] font-bold text-rose-500 hover:text-rose-600 px-2 py-1 rounded-lg hover:bg-rose-500/10 transition"
                  >
                    Cancel
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span>Zoom ({zoom.toFixed(1)}×)</span>
                    <button
                      type="button"
                      onClick={() => {
                        setZoom(1);
                        setOffset({ x: 0, y: 0 });
                      }}
                      className="text-[#0075ff] hover:underline text-[10px] font-bold"
                    >
                      Reset Position
                    </button>
                  </div>
                  <input
                    type="range"
                    min="1"
                    max="2.5"
                    step="0.05"
                    value={zoom}
                    onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                    className="w-full accent-[#0075ff] cursor-pointer"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-500 dark:text-slate-400">
                  <span className="px-2 py-0.5 rounded bg-slate-200/70 dark:bg-white/10">
                    Source: {naturalSize.w}×{naturalSize.h}px
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                    ID Output: 480×600px JPEG
                  </span>
                  {maxOffsetX === 0 && maxOffsetY === 0 && (
                    <span>Zoom in slightly to adjust position</span>
                  )}
                </div>

                {/* Live MediaPipe Passport Validation Checklist */}
                <div className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-black/40 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold">
                    <span className="text-slate-700 dark:text-slate-200">
                      Passport Photo AI Check
                    </span>
                    {validating ? (
                      <span className="inline-flex items-center space-x-1 text-[#0075ff]">
                        <span className="w-2.5 h-2.5 border-2 border-[#0075ff] border-t-transparent rounded-full animate-spin" />
                        <span>Checking...</span>
                      </span>
                    ) : validationResult?.valid ? (
                      <span className="text-emerald-600 dark:text-emerald-400">All Checks Passed</span>
                    ) : validationResult ? (
                      <span className="text-rose-600 dark:text-rose-400">Needs Correction</span>
                    ) : null}
                  </div>
                  {validationResult && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[10px]">
                      {validationResult.checks.map((item) => (
                        <div
                          key={item.key}
                          className={`flex items-center space-x-1.5 px-2 py-1 rounded-lg ${
                            item.passed
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 font-semibold'
                          }`}
                          title={item.detail}
                        >
                          <span className="font-black shrink-0">{item.passed ? '✓' : '✕'}</span>
                          <span className="truncate">{item.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-between w-full gap-3">
              <div className="flex items-center space-x-3.5">
                {currentPhotoUrl ? (
                  <img
                    src={currentPhotoUrl}
                    alt="Current Profile Photograph"
                    className="w-16 h-20 rounded-xl object-cover border-2 border-emerald-500 shadow-sm shrink-0 bg-white"
                  />
                ) : (
                  <div className="w-16 h-20 rounded-xl bg-slate-200 dark:bg-white/10 border border-dashed border-slate-400 dark:border-white/20 flex items-center justify-center text-slate-400 shrink-0">
                    <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.5}
                        d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                      />
                    </svg>
                  </div>
                )}
                <div className="space-y-0.5">
                  <div className="flex items-center space-x-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      {currentPhotoUrl ? 'Current Passport Photograph' : 'No Profile Photograph Uploaded'}
                    </h4>
                    {currentPhotoUrl && (
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                        Uploaded
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {locked
                      ? lockedReason || 'Photo is locked after official admission approval.'
                      : 'Choose a clear front-facing photo matching the good samples above (JPG/PNG, min 200×200px, max 2MB).'}
                  </p>
                </div>
              </div>

              {currentPhotoUrl && onViewPhoto && (
                <button
                  type="button"
                  onClick={onViewPhoto}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 border border-blue-500/30 transition shrink-0"
                >
                  View Full Size
                </button>
              )}
            </div>
          )}
        </div>

        {/* Error Display */}
        {displayError && (
          <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0"></span>
            <span>{displayError}</span>
          </div>
        )}

        {/* Bottom File Picker Bar + Green Upload Button (matching screenshot) */}
        <div className="flex flex-col sm:flex-row items-stretch rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-white/[0.04] overflow-hidden">
          <div className="flex-1 flex items-center gap-3 px-3 py-2 min-w-0">
            <label
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-white/20 bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-white transition shrink-0 ${
                locked || isBusy
                  ? 'opacity-50 cursor-not-allowed'
                  : 'hover:bg-slate-200 dark:hover:bg-white/20 cursor-pointer'
              }`}
            >
              <span>Choose File</span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/jpg"
                disabled={locked || isBusy}
                onChange={handleFilePick}
                className="hidden"
              />
            </label>
            <span className="text-xs text-slate-600 dark:text-slate-300 truncate">
              {selectedFile ? selectedFile.name : 'No file chosen'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleConfirmUpload}
            disabled={
              locked ||
              !selectedFile ||
              isBusy ||
              validating ||
              (validationResult !== null && !validationResult.valid)
            }
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-600/40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center space-x-1.5 transition shrink-0 force-white"
          >
            {validating ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Validating...</span>
              </>
            ) : isBusy ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <span>✓</span>
                <span>Upload</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ProfilePictureManager;
