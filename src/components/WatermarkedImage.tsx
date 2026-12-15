import React, { useEffect, useRef, useState } from 'react';

interface WatermarkedImageProps {
  src: string;
  alt: string;
  watermarkText?: string;
  className?: string;
  objectFit?: 'cover' | 'contain';
  onError?: () => void;
}

/**
 * Renders proofing photos with a repeating diagonal watermark baked directly
 * into a <canvas> (so saving/inspecting the canvas still carries the watermark),
 * with a clean fallback to a protected <img> + full-coverage watermark overlay
 * for external URLs that do not allow CORS canvas reads.
 */
export const WatermarkedImage: React.FC<WatermarkedImageProps> = ({
  src,
  alt,
  watermarkText = 'THIAGO CARVALHO · AMOSTRA',
  className = '',
  objectFit = 'cover',
  onError,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasReady, setCanvasReady] = useState(false);
  const [useFallbackImg, setUseFallbackImg] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setCanvasReady(false);
    setUseFallbackImg(false);

    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }

    img.onload = () => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const naturalW = img.naturalWidth || img.width || 800;
      const naturalH = img.naturalHeight || img.height || 600;
      const maxDim = objectFit === 'contain' ? 1400 : 900;
      let drawW = naturalW;
      let drawH = naturalH;

      if (drawW > maxDim || drawH > maxDim) {
        if (drawW >= drawH) {
          drawH = Math.round((drawH * maxDim) / drawW);
          drawW = maxDim;
        } else {
          drawW = Math.round((drawW * maxDim) / drawH);
          drawH = maxDim;
        }
      }

      canvas.width = Math.max(1, drawW);
      canvas.height = Math.max(1, drawH);

      const ctx = canvas.getContext('2d');
      if (!ctx) {
        setUseFallbackImg(true);
        return;
      }

      try {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, drawW, drawH);

        // Bake repeating diagonal watermark directly into the rendered pixels
        ctx.save();
        const fontSize = Math.max(14, Math.round(Math.min(drawW, drawH) * 0.042));
        ctx.font = `600 ${fontSize}px 'Cormorant Garamond', Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const stepX = Math.max(240, Math.round(drawW * 0.44));
        const stepY = Math.max(130, Math.round(drawH * 0.26));

        ctx.translate(drawW / 2, drawH / 2);
        ctx.rotate(-Math.PI / 6);

        const span = Math.hypot(drawW, drawH);
        for (let y = -span; y <= span; y += stepY) {
          for (let x = -span; x <= span; x += stepX) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
            ctx.fillText(watermarkText, x + 1.5, y + 1.5);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.46)';
            ctx.fillText(watermarkText, x, y);
          }
        }

        // Centered slightly stronger proof seal
        const centerFontSize = Math.max(18, Math.round(Math.min(drawW, drawH) * 0.058));
        ctx.font = `600 ${centerFontSize}px 'Cormorant Garamond', Georgia, serif`;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        ctx.fillText(watermarkText, 2, 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.54)';
        ctx.fillText(watermarkText, 0, 0);
        ctx.restore();

        setCanvasReady(true);
      } catch {
        setUseFallbackImg(true);
      }
    };

    img.onerror = () => {
      if (cancelled) return;
      // External images without CORS headers fall back to protected <img> + tiled overlay
      if (!src.startsWith('data:')) {
        setUseFallbackImg(true);
      } else {
        onError?.();
      }
    };

    img.src = src;

    return () => {
      cancelled = true;
    };
  }, [src, watermarkText, objectFit]);

  if (useFallbackImg) {
    return (
      <div className="relative w-full h-full flex items-center justify-center overflow-hidden select-none">
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={onError}
          className={className}
        />
        {/* Tiled diagonal watermark overlay covering the entire image */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none overflow-hidden flex flex-col justify-around items-center -rotate-24 scale-150"
        >
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center justify-around gap-10 whitespace-nowrap">
              {[0, 1, 2].map((col) => (
                <span
                  key={col}
                  className="text-white/45 text-xs sm:text-sm font-serif-cormorant tracking-[0.22em] uppercase drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]"
                >
                  {watermarkText}
                </span>
              ))}
            </div>
          ))}
        </div>
        {/* Transparent shield intercepting long-press / drag on mobile */}
        <div className="absolute inset-0 bg-transparent" aria-hidden="true" />
      </div>
    );
  }

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        aria-label={alt}
        role="img"
        className={`${className} ${canvasReady ? 'opacity-100' : 'opacity-0'} transition-opacity duration-200`}
      />
      {!canvasReady && (
        <div className="absolute inset-0 bg-stone-200/60 animate-pulse" aria-hidden="true" />
      )}
      <div className="absolute inset-0 bg-transparent" aria-hidden="true" />
    </div>
  );
};
