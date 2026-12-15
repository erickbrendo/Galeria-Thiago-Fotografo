import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Music, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { AmbientSoundEngine } from '../lib/ambientAudio';
import { MusicPreset } from '../types';

interface AlbumMusicPlayerProps {
  title: string;
  preset: MusicPreset;
  customUrl: string;
  accentColor: string;
  textColor: string;
  autoPlay?: boolean;
}

export const AlbumMusicPlayer: React.FC<AlbumMusicPlayerProps> = ({
  title,
  preset,
  customUrl,
  accentColor,
  textColor,
  autoPlay = true,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const engineRef = useRef<AmbientSoundEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const userPausedRef = useRef(false);
  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;

  const useCustomAudio = preset === 'custom-url' && Boolean(customUrl);

  const startPlayback = useCallback(async (): Promise<boolean> => {
    if (preset === 'none') return false;

    if (useCustomAudio) {
      const audioEl = audioRef.current;
      if (!audioEl) return false;
      audioEl.muted = isMutedRef.current;
      try {
        await audioEl.play();
        setIsPlaying(true);
        return true;
      } catch {
        setIsPlaying(false);
        return false;
      }
    }

    if (!engineRef.current) {
      engineRef.current = new AmbientSoundEngine();
    }

    const synthPreset =
      preset === 'gentle-strings' || preset === 'editorial-ambient'
        ? preset
        : 'romantic-piano';
    engineRef.current.setMuted(isMutedRef.current);
    const started = await engineRef.current.start(synthPreset);
    setIsPlaying(started);
    return started;
  }, [preset, useCustomAudio]);

  useEffect(() => {
    return () => {
      engineRef.current?.stop();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let cleanupInteraction: (() => void) | null = null;

    // Reset playback when switching albums or tracks
    userPausedRef.current = false;
    engineRef.current?.stop();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setElapsedSec(0);

    if (!autoPlay || preset === 'none') {
      return;
    }

    const attachFirstGestureResume = () => {
      const handleFirstGesture = () => {
        if (cancelled || userPausedRef.current) return;
        removeListeners();
        void startPlayback();
      };

      const removeListeners = () => {
        window.removeEventListener('pointerdown', handleFirstGesture, true);
        window.removeEventListener('touchstart', handleFirstGesture, true);
        window.removeEventListener('keydown', handleFirstGesture, true);
      };

      window.addEventListener('pointerdown', handleFirstGesture, true);
      window.addEventListener('touchstart', handleFirstGesture, true);
      window.addEventListener('keydown', handleFirstGesture, true);
      cleanupInteraction = removeListeners;
    };

    // Attempt immediate autoplay as soon as the album opens
    void startPlayback().then((started) => {
      if (cancelled || userPausedRef.current) return;
      if (!started) {
        // Browser blocked unmuted autoplay before first gesture — resume automatically on first interaction anywhere
        attachFirstGestureResume();
      }
    });

    return () => {
      cancelled = true;
      cleanupInteraction?.();
    };
  }, [preset, customUrl, autoPlay, startPlayback]);

  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  if (preset === 'none') {
    return null;
  }

  const togglePlay = async () => {
    if (isPlaying) {
      userPausedRef.current = true;
      if (useCustomAudio) {
        audioRef.current?.pause();
      } else {
        engineRef.current?.stop();
      }
      setIsPlaying(false);
    } else {
      userPausedRef.current = false;
      await startPlayback();
    }
  };

  const toggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    if (audioRef.current) {
      audioRef.current.muted = next;
    }
    engineRef.current?.setMuted(next);
  };

  const formatTime = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <div
      className="max-w-lg mx-auto border px-5 py-3.5 flex items-center justify-between gap-4 transition-colors"
      style={{
        borderColor: `${textColor}24`,
        color: textColor,
      }}
    >
      {useCustomAudio && (
        <audio
          ref={audioRef}
          src={customUrl}
          loop
          autoPlay={autoPlay}
          playsInline
          onEnded={() => setIsPlaying(false)}
          className="hidden"
        />
      )}

      <div className="flex items-center gap-3.5 min-w-0">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pausar música do álbum' : 'Tocar música do álbum'}
          className="w-10 h-10 flex items-center justify-center shrink-0 transition-opacity hover:opacity-85 cursor-pointer"
          style={{
            backgroundColor: accentColor,
            color: '#FFFFFF',
          }}
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <div className="min-w-0 text-left">
          <div className="flex items-center gap-2 text-xs opacity-65">
            <Music className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {isPlaying ? 'Tocando trilha do ensaio' : 'Trilha sonora do ensaio'}
            </span>
          </div>
          <p className="text-sm font-medium truncate mt-0.5">
            {title || 'Trilha Sonora Especial'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <span className="text-xs opacity-60 tabular-nums">{formatTime(elapsedSec)}</span>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Ativar áudio' : 'Silenciar áudio'}
          className="p-2 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
