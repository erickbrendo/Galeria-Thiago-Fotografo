import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, KeyRound, Lock } from 'lucide-react';
import { Album, getBodyFontFamily, getTitleFontFamily } from '../types';

interface AlbumPinGateProps {
  album: Album;
  onUnlocked: () => void;
  onBackHome: () => void;
}

export const AlbumPinGate: React.FC<AlbumPinGateProps> = ({
  album,
  onUnlocked,
  onBackHome,
}) => {
  const [digits, setDigits] = useState<string[]>(['', '', '', '']);
  const [error, setError] = useState<string | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const titleFont = getTitleFontFamily(album.themeTitleFont);
  const bodyFont = getBodyFontFamily(album.themeBodyFont);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, [album.id]);

  const verifyPin = (candidate: string) => {
    if (candidate.length < 4) {
      setError('Digite os 4 dígitos do PIN enviado pelo fotógrafo.');
      return;
    }
    if (candidate === album.accessPin) {
      setError(null);
      onUnlocked();
    } else {
      setError('PIN incorreto. Verifique os 4 dígitos enviados pelo fotógrafo e tente novamente.');
      setDigits(['', '', '', '']);
      window.setTimeout(() => inputRefs.current[0]?.focus(), 30);
    }
  };

  const handleChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    setError(null);

    if (clean.length > 1) {
      const next = ['', '', '', ''];
      for (let i = 0; i < 4; i++) {
        next[i] = clean[i] ?? '';
      }
      setDigits(next);
      const joined = next.join('');
      if (joined.length === 4) {
        verifyPin(joined);
      } else {
        inputRefs.current[Math.min(clean.length, 3)]?.focus();
      }
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);

    if (clean && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }

    const joined = next.join('');
    if (clean && index === 3 && joined.length === 4) {
      verifyPin(joined);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', ''];
    for (let i = 0; i < 4; i++) {
      next[i] = pasted[i] ?? '';
    }
    setDigits(next);
    setError(null);
    if (pasted.length === 4) {
      verifyPin(pasted);
    } else {
      inputRefs.current[Math.min(pasted.length, 3)]?.focus();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    verifyPin(digits.join(''));
  };

  return (
    <div
      className="min-h-[calc(100vh-64px)] flex items-center justify-center px-4 py-12 transition-colors duration-300"
      style={{
        backgroundColor: album.themeBgColor,
        color: album.themeTextColor,
        fontFamily: bodyFont,
      }}
    >
      <div
        className="max-w-md w-full p-8 sm:p-10 text-center space-y-6 border"
        style={{
          borderColor: `${album.themeTextColor}22`,
          backgroundColor: `${album.themeBgColor}`,
        }}
      >
        <div
          className="w-11 h-11 mx-auto rounded-full flex items-center justify-center border"
          style={{ borderColor: `${album.themeAccentColor}44`, color: album.themeAccentColor }}
        >
          <Lock className="w-5 h-5" />
        </div>

        <div className="space-y-2">
          <p className="text-[11px] tracking-[0.24em] uppercase opacity-60">
            Álbum Privado · Protegido por Senha
          </p>
          <h1
            className="text-4xl sm:text-5xl font-normal leading-tight"
            style={{ fontFamily: titleFont }}
          >
            {album.title}
          </h1>
          <p className="text-xs sm:text-sm opacity-75 leading-relaxed pt-1">
            Digite a senha (PIN de 4 dígitos) enviada pelo fotógrafo para acessar sua galeria exclusiva.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex items-center justify-center gap-3" role="group" aria-label="PIN de 4 dígitos">
            {digits.map((digit, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputRefs.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={4}
                aria-label={`Dígito ${idx + 1} do PIN`}
                value={digit}
                onChange={(e) => handleChange(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                onPaste={handlePaste}
                className="w-13 h-14 text-center font-mono text-2xl font-semibold border focus:outline-none transition-colors bg-transparent"
                style={{
                  borderColor: digit ? album.themeAccentColor : `${album.themeTextColor}33`,
                  color: album.themeTextColor,
                }}
              />
            ))}
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-3 px-5 text-xs font-medium tracking-wide inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: album.themeAccentColor,
              color: '#FFFFFF',
            }}
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>Desbloquear Álbum</span>
          </button>
        </form>

        <div className="pt-2">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs opacity-65 hover:opacity-100 transition-opacity cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar à página inicial</span>
          </button>
        </div>
      </div>
    </div>
  );
};
