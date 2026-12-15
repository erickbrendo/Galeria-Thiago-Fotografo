import React, { useEffect, useRef, useState } from 'react';
import { Music, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { AmbientSoundEngine } from '../lib/ambientAudio';
import { MusicPreset } from '../types';

interface AlbumMusicPlayerProps {
  title: string;
  preset: MusicPreset;
  customUrl: string;
  accentColor: string;
  textColor: string;
}

export const AlbumMusicPlayer: React.FC<AlbumMusicPlayerProps> = ({
  title,
  preset,
  customUrl,
  accentColor,
  textColor,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const engineRef = useRef<AmbientSoundEngine | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const useCustomAudio = preset === 'custom-url' && Boolean(customUrl);

  useEffect(() => {
    return () => {
      engineRef.current?.stop();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  useEffect(() => {
    // Stop playback when switching albums or tracks
    engineRef.current?.stop();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setElapsedSec(0);
  }, [preset, customUrl]);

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
    if (useCustomAudio) {
      if (!audioRef.current) return;
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        try {
          await audioRef.current.play();
          setIsPlaying(true);
        } catch {
          setIsPlaying(false);
        }
      }
      return;
    }

    if (!engineRef.current) {
      engineRef.current = new AmbientSoundEngine();
    }

    if (isPlaying) {
      engineRef.current.stop();
      setIsPlaying(false);
    } else {
      const synthPreset =
        preset === 'gentle-strings' || preset === 'editorial-ambient'
          ? preset
          : 'romantic-piano';
      engineRef.current.setMuted(isMuted);
      engineRef.current.start(synthPreset);
      setIsPlaying(true);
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

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs opacity-65">
            <Music className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Trilha sonora do ensaio</span>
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
