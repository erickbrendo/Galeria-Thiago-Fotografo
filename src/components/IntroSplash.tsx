import React, { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { Album, getBodyFontFamily, getTitleFontFamily } from '../types';

interface IntroSplashProps {
  album: Album;
  onComplete: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ album, onComplete }) => {
  const durationMs = Math.max(3, Math.min(15, album.introDuration || 5)) * 1000;
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const finishedRef = useRef(false);

  const triggerExit = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    window.setTimeout(() => {
      onComplete();
    }, 650);
  };

  useEffect(() => {
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const pct = Math.min(100, (elapsed / durationMs) * 100);
      setProgress(pct);
      if (elapsed >= durationMs) {
        triggerExit();
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [durationMs]);

  const titleFont = getTitleFontFamily(album.themeTitleFont);
  const bodyFont = getBodyFontFamily(album.themeBodyFont);
  const hasVideo = album.introType === 'video' && Boolean(album.introVideoUrl);
  const isMinimal = album.introType === 'minimal';

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden transition-opacity duration-700 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        backgroundColor: isMinimal ? album.themeBgColor : '#0C0A09',
        color: isMinimal ? album.themeTextColor : '#FFFFFF',
        fontFamily: bodyFont,
      }}
    >
      {/* Background visual layer */}
      {hasVideo ? (
        <div className="absolute inset-0">
          <video
            ref={videoRef}
            src={album.introVideoUrl}
            autoPlay
            playsInline
            muted={videoMuted}
            onEnded={triggerExit}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/40" />
        </div>
      ) : !isMinimal ? (
        <div className="absolute inset-0 overflow-hidden">
          <img
            src={album.coverUrl}
            alt={album.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover animate-ken-burns opacity-70"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/55" />
        </div>
      ) : null}

      {/* Center Editorial Reveal */}
      <div className="relative z-10 max-w-2xl px-8 text-center space-y-5">
        <p
          className="text-xs tracking-[0.28em] uppercase opacity-75"
          style={{ color: isMinimal ? album.themeAccentColor : '#E7E5E4' }}
        >
          Galeria Thiago Carvalho
        </p>

        <h1
          className="text-5xl sm:text-7xl leading-tight font-normal"
          style={{ fontFamily: titleFont }}
        >
          {album.introHeadline || album.title}
        </h1>

        <p className="text-sm sm:text-base opacity-85 max-w-lg mx-auto leading-relaxed">
          {album.introSubheadline ||
            (album.type === 'proofing'
              ? 'Suas amostras exclusivas estão prontas para seleção'
              : 'Suas fotografias finalizadas chegaram em alta resolução')}
        </p>

        <div className="pt-6 w-48 mx-auto">
          <div
            className="h-[1px] w-full overflow-hidden"
            style={{
              backgroundColor: isMinimal ? 'rgba(28, 25, 23, 0.16)' : 'rgba(255, 255, 255, 0.25)',
            }}
          >
            <div
              className="h-full transition-transform duration-75 origin-left"
              style={{
                transform: `scaleX(${progress / 100})`,
                backgroundColor: isMinimal ? album.themeAccentColor : '#FFFFFF',
              }}
            />
          </div>
          <p className="mt-3 text-[11px] opacity-65 tabular-nums">
            Abrindo álbum privado...
          </p>
        </div>
      </div>

      {/* Controls bottom bar */}
      <div className="absolute bottom-8 inset-x-0 px-8 flex items-center justify-between max-w-4xl mx-auto z-10">
        {hasVideo ? (
          <button
            type="button"
            onClick={() => setVideoMuted((m) => !m)}
            className="flex items-center gap-2 text-xs text-white/85 hover:text-white transition-colors cursor-pointer py-2 px-3 border border-white/25"
          >
            {videoMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{videoMuted ? 'Ativar som do vídeo' : 'Silenciar vídeo'}</span>
          </button>
        ) : (
          <span className="text-xs opacity-60">
            {album.type === 'proofing' ? 'Envio de Amostras' : 'Entrega Final'}
          </span>
        )}

        <button
          type="button"
          onClick={triggerExit}
          className="text-xs underline underline-offset-4 opacity-75 hover:opacity-100 transition-opacity cursor-pointer py-2 px-3"
        >
          Pular abertura
        </button>
      </div>
    </div>
  );
};
