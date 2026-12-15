import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Lock,
  Maximize2,
  MessageSquare,
  Play,
  Send,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import {
  downloadAllPhotosZip,
  DownloadResolution,
  downloadSinglePhoto,
} from '../lib/downloadUtils';
import {
  submitClientProofingSelection,
  updateClientPhotoFeedback,
  updatePhotoAdmin,
} from '../lib/galleryService';
import {
  Album,
  AlbumPhoto,
  getBodyFontFamily,
  getTitleFontFamily,
  SCHEMA_LIMITS,
} from '../types';
import { AlbumMusicPlayer } from './AlbumMusicPlayer';
import { WatermarkedImage } from './WatermarkedImage';

interface AlbumViewProps {
  album: Album;
  photos: AlbumPhoto[];
  isAdmin: boolean;
  onPhotosChange: (next: AlbumPhoto[]) => void;
  onAlbumChange: (next: Album) => void;
  onReplayIntro: () => void;
}

type ProofFilter = 'all' | 'selected' | 'favorites' | 'photographer';

export const AlbumView: React.FC<AlbumViewProps> = ({
  album,
  photos,
  isAdmin,
  onPhotosChange,
  onAlbumChange,
  onReplayIntro,
}) => {
  const [filter, setFilter] = useState<ProofFilter>('all');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [savingPhotoId, setSavingPhotoId] = useState<string | null>(null);
  const [submittingSelection, setSubmittingSelection] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number; mode: DownloadResolution } | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const toastTimerRef = useRef<number | null>(null);

  const isProofing = album.type === 'proofing';
  const isLockedSubmitted = isProofing && album.status === 'submitted' && !isAdmin;

  const titleFont = getTitleFontFamily(album.themeTitleFont);
  const bodyFont = getBodyFontFamily(album.themeBodyFont);

  useEffect(() => {
    const initial: Record<string, string> = {};
    photos.forEach((p) => {
      initial[p.id] = p.clientComment || '';
    });
    setCommentDrafts(initial);
  }, [album.id, photos.length]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  };

  const counts = useMemo(() => {
    return {
      total: photos.length,
      selected: photos.filter((p) => p.clientSelected).length,
      favorites: photos.filter((p) => p.clientFavorite).length,
      photographer: photos.filter((p) => p.photographerPick).length,
    };
  }, [photos]);

  const filteredPhotos = useMemo(() => {
    if (!isProofing || filter === 'all') return photos;
    if (filter === 'selected') return photos.filter((p) => p.clientSelected);
    if (filter === 'favorites') return photos.filter((p) => p.clientFavorite);
    if (filter === 'photographer') return photos.filter((p) => p.photographerPick);
    return photos;
  }, [photos, isProofing, filter]);

  // Lightbox keyboard navigation
  useEffect(() => {
    if (lightboxIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredPhotos.length
        );
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev - 1 + filteredPhotos.length) % filteredPhotos.length
        );
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxIndex, filteredPhotos.length]);

  // Block Ctrl+S / Ctrl+P shortcuts on proofing albums
  useEffect(() => {
    if (!isProofing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'u'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        showToast('As amostras possuem marca d’água e são protegidas contra download e impressão.');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isProofing]);

  const handleBlockedContext = (e: React.MouseEvent) => {
    if (!isProofing) return;
    e.preventDefault();
    showToast('As amostras possuem marca d’água e estão protegidas contra download sem autorização.');
  };

  const handleToggleSelect = async (photo: AlbumPhoto) => {
    if (isLockedSubmitted) {
      showToast('Sua seleção já foi enviada ao fotógrafo.');
      return;
    }
    const nextVal = !photo.clientSelected;
    const updated = photos.map((p) =>
      p.id === photo.id ? { ...p, clientSelected: nextVal } : p
    );
    onPhotosChange(updated);

    if (!album.isDemo) {
      setSavingPhotoId(photo.id);
      try {
        await updateClientPhotoFeedback(album.id, photo.id, { clientSelected: nextVal });
      } catch {
        onPhotosChange(photos);
        showToast('Não foi possível salvar sua marcação agora.');
      } finally {
        setSavingPhotoId(null);
      }
    }
  };

  const handleToggleFavorite = async (photo: AlbumPhoto) => {
    if (isLockedSubmitted) {
      showToast('Sua seleção já foi enviada ao fotógrafo.');
      return;
    }
    const nextVal = !photo.clientFavorite;
    const updated = photos.map((p) =>
      p.id === photo.id ? { ...p, clientFavorite: nextVal } : p
    );
    onPhotosChange(updated);

    if (!album.isDemo) {
      setSavingPhotoId(photo.id);
      try {
        await updateClientPhotoFeedback(album.id, photo.id, { clientFavorite: nextVal });
      } catch {
        onPhotosChange(photos);
        showToast('Não foi possível atualizar favorita agora.');
      } finally {
        setSavingPhotoId(null);
      }
    }
  };

  const handleTogglePhotographerPick = async (photo: AlbumPhoto) => {
    if (!isAdmin) {
      showToast(
        photo.photographerPick
          ? 'Esta fotografia foi destacada pelo fotógrafo Thiago Carvalho como recomendação.'
          : 'Apenas o fotógrafo Thiago Carvalho pode marcar indicações com a câmera.'
      );
      return;
    }

    const nextVal = !photo.photographerPick;
    const updated = photos.map((p) =>
      p.id === photo.id ? { ...p, photographerPick: nextVal } : p
    );
    onPhotosChange(updated);

    if (!album.isDemo) {
      setSavingPhotoId(photo.id);
      try {
        await updatePhotoAdmin(album.id, photo.id, { photographerPick: nextVal });
        showToast(nextVal ? 'Marcada como indicação do fotógrafo.' : 'Indicação removida.');
      } catch {
        onPhotosChange(photos);
        showToast('Erro ao atualizar indicação do fotógrafo.');
      } finally {
        setSavingPhotoId(null);
      }
    }
  };

  const handleSaveComment = async (photo: AlbumPhoto) => {
    if (isLockedSubmitted) return;
    const draft = (commentDrafts[photo.id] ?? '').trim().slice(0, SCHEMA_LIMITS.CLIENT_COMMENT_MAX);
    if (draft === (photo.clientComment || '')) return;

    const updated = photos.map((p) =>
      p.id === photo.id ? { ...p, clientComment: draft } : p
    );
    onPhotosChange(updated);

    if (!album.isDemo) {
      setSavingPhotoId(photo.id);
      try {
        await updateClientPhotoFeedback(album.id, photo.id, { clientComment: draft });
        showToast('Comentário salvo para o tratamento.');
      } catch {
        onPhotosChange(photos);
        showToast('Não foi possível salvar o comentário.');
      } finally {
        setSavingPhotoId(null);
      }
    } else {
      showToast('Comentário registrado na prévia.');
    }
  };

  const handleRequestFinalizeSelection = () => {
    if (counts.selected === 0) {
      showToast('Selecione ao menos uma fotografia antes de concluir sua seleção.');
      return;
    }
    setConfirmSubmitOpen(true);
  };

  const handleFinalizeSelection = async () => {
    if (counts.selected === 0) {
      setConfirmSubmitOpen(false);
      showToast('Selecione ao menos uma fotografia antes de concluir sua seleção.');
      return;
    }
    setSubmittingSelection(true);
    try {
      if (!album.isDemo) {
        await submitClientProofingSelection(album.id);
      }
      onAlbumChange({ ...album, status: 'submitted' });
      setConfirmSubmitOpen(false);
      showToast(`Seleção concluída! ${counts.selected} foto(s) enviada(s) ao fotógrafo Thiago Carvalho.`);
    } catch {
      showToast('Não foi possível concluir o envio agora. Tente novamente.');
    } finally {
      setSubmittingSelection(false);
    }
  };

  const handleDownloadOne = async (photo: AlbumPhoto, resolution: DownloadResolution) => {
    setDownloadingId(`${photo.id}-${resolution}`);
    try {
      await downloadSinglePhoto(photo, resolution);
      showToast(
        resolution === 'max'
          ? 'Download iniciado em Resolução Máxima (Impressão).'
          : 'Download iniciado em Resolução Otimizada (Redes Sociais).'
      );
    } catch {
      showToast('Erro ao preparar o download desta imagem.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadAll = async (resolution: DownloadResolution) => {
    if (photos.length === 0 || zipProgress) return;
    setZipProgress({ current: 0, total: photos.length, mode: resolution });
    try {
      await downloadAllPhotosZip(photos, album.title, resolution, (current, total) => {
        setZipProgress({ current, total, mode: resolution });
      });
      showToast(
        `Arquivo ZIP com todas as ${photos.length} fotos (${
          resolution === 'max' ? 'Máxima' : 'Otimizada'
        }) baixado com sucesso!`
      );
    } catch {
      showToast('Não foi possível gerar o pacote ZIP. Tente baixar individualmente.');
    } finally {
      setZipProgress(null);
    }
  };

  const activeLightboxPhoto =
    lightboxIndex !== null && filteredPhotos[lightboxIndex]
      ? filteredPhotos[lightboxIndex]
      : null;

  return (
    <article
      className={`min-h-screen pb-32 transition-colors duration-300 ${
        isProofing ? 'protected-gallery-root' : ''
      }`}
      style={{
        backgroundColor: album.themeBgColor,
        color: album.themeTextColor,
        fontFamily: bodyFont,
      }}
    >
      {/* Floating non-intrusive toast */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-md px-5 py-3 text-xs sm:text-sm bg-stone-900 text-white shadow-lg text-center"
        >
          {toastMsg}
        </div>
      )}

      {/* 1. HORIZONTAL FACEBOOK-STYLE COVER PHOTO */}
      <section
        className="relative w-full h-[300px] sm:h-[400px] lg:h-[470px] overflow-hidden bg-stone-900"
        onContextMenu={handleBlockedContext}
      >
        {!brokenImages['cover'] ? (
          <img
            src={album.coverUrl}
            alt={`Capa do álbum ${album.title}`}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setBrokenImages((prev) => ({ ...prev, cover: true }))}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full bg-stone-800 flex items-center justify-center text-stone-300 text-sm">
            Capa do álbum · {album.title}
          </div>
        )}

        {/* Measured contrast scrim */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-black/15" />

        {/* Replay 5s intro button */}
        <button
          type="button"
          onClick={onReplayIntro}
          className="absolute top-5 right-5 flex items-center gap-2 px-3.5 py-2 text-xs text-white/90 bg-black/35 hover:bg-black/55 backdrop-blur-xs border border-white/25 transition-colors cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Rever abertura</span>
        </button>

        {/* Cover text block */}
        <div className="absolute bottom-0 inset-x-0 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-8 sm:pb-10 text-white">
          <div className="flex flex-wrap items-center gap-2 text-xs text-white/80 mb-2">
            <span>{isProofing ? 'Envio de Amostras · Álbum Privado' : 'Entrega Final · Álbum Privado'}</span>
            <span aria-hidden="true">·</span>
            <span>{album.sessionCategory}</span>
            <span aria-hidden="true">·</span>
            <span>{album.sessionDate}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{photos.length} fotografias</span>
          </div>

          <h1
            className="text-4xl sm:text-6xl lg:text-7xl font-normal leading-tight text-white"
            style={{ fontFamily: titleFont }}
          >
            {album.title}
          </h1>
        </div>
      </section>

      {/* 2. PERSONALIZED WELCOME LETTER & 3. CONTEXTUAL MUSIC PLAYER */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 pt-12 pb-10 text-center space-y-8">
        <div className="space-y-4">
          <p className="text-xs tracking-[0.22em] uppercase opacity-60">
            Uma mensagem para {album.clientName}
          </p>
          <div className="text-sm sm:text-base leading-relaxed opacity-90 whitespace-pre-line max-w-2xl mx-auto">
            {album.welcomeText}
          </div>
        </div>

        <AlbumMusicPlayer
          title={album.musicTitle}
          preset={album.musicPreset}
          customUrl={album.musicUrl}
          accentColor={album.themeAccentColor}
          textColor={album.themeTextColor}
        />
      </section>

      {/* Hairline editorial divider */}
      <div
        className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8"
      >
        <div
          className="h-px w-full"
          style={{ backgroundColor: `${album.themeTextColor}1A` }}
        />
      </div>

      {/* 4. ACTION TOOLBAR (Proofing selection controls OR Delivery bulk download bar) */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-8">
        {isProofing ? (
          <div className="space-y-5">
            {/* Proofing security & legend note */}
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs opacity-75">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  Amostras bloqueadas para download
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckSquare className="w-3.5 h-3.5" />
                  <strong className="tabular-nums font-medium">{counts.selected}</strong> de{' '}
                  <span className="tabular-nums">{counts.total}</span> escolhidas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Heart className="w-3.5 h-3.5" />
                  <strong className="tabular-nums font-medium">{counts.favorites}</strong> favoritas
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />
                  <strong className="tabular-nums font-medium">{counts.photographer}</strong> indicações do fotógrafo
                </span>
              </div>

              {album.status === 'submitted' ? (
                <div
                  className="inline-flex items-center gap-2 text-xs font-medium px-4 py-2 border"
                  style={{ borderColor: `${album.themeAccentColor}55`, color: album.themeAccentColor }}
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Seleção concluída e enviada ao fotógrafo ({counts.selected})</span>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submittingSelection}
                  onClick={handleRequestFinalizeSelection}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                  style={{ backgroundColor: album.themeAccentColor }}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submittingSelection
                      ? 'Concluindo seleção...'
                      : `Concluir Seleção (${counts.selected})`}
                  </span>
                </button>
              )}
            </div>

            {/* Interactive Filter Tabs */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {(
                [
                  { id: 'all', label: `Todas (${counts.total})` },
                  { id: 'selected', label: `Escolhidas (${counts.selected})` },
                  { id: 'favorites', label: `Favoritas (${counts.favorites})` },
                  { id: 'photographer', label: `Indicações do Fotógrafo (${counts.photographer})` },
                ] as { id: ProofFilter; label: string }[]
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className="px-3.5 py-2 text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0 border"
                    style={{
                      backgroundColor: active ? album.themeAccentColor : 'transparent',
                      color: active ? '#FFFFFF' : album.themeTextColor,
                      borderColor: active ? album.themeAccentColor : `${album.themeTextColor}26`,
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Delivery Bulk Download Toolbar */
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-1">
              <h2
                className="text-3xl sm:text-4xl font-normal"
                style={{ fontFamily: titleFont }}
              >
                Suas Fotografias Finalizadas
              </h2>
              <p className="text-xs sm:text-sm opacity-75">
                Escolha baixar cada imagem individualmente ou faça o download completo do ensaio em ZIP.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={Boolean(zipProgress)}
                onClick={() => handleDownloadAll('max')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                style={{ backgroundColor: album.themeAccentColor }}
              >
                <Download className="w-4 h-4" />
                <span>
                  {zipProgress?.mode === 'max'
                    ? `Compactando ${zipProgress.current}/${zipProgress.total}...`
                    : 'BAIXAR TODAS · Máxima (Impressão)'}
                </span>
              </button>

              <button
                type="button"
                disabled={Boolean(zipProgress)}
                onClick={() => handleDownloadAll('web')}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium border transition-colors hover:opacity-80 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  borderColor: album.themeAccentColor,
                  color: album.themeAccentColor,
                }}
              >
                <Download className="w-4 h-4" />
                <span>
                  {zipProgress?.mode === 'web'
                    ? `Compactando ${zipProgress.current}/${zipProgress.total}...`
                    : 'BAIXAR TODAS · Otimizada (Redes Sociais)'}
                </span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 5. PHOTO GALLERY GRID */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {filteredPhotos.length === 0 ? (
          <div
            className="border py-16 px-6 text-center text-sm opacity-70"
            style={{ borderColor: `${album.themeTextColor}20` }}
          >
            Nenhuma fotografia corresponde ao filtro selecionado.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredPhotos.map((photo, idx) => {
              const isSaving = savingPhotoId === photo.id;
              return (
                <div
                  key={photo.id}
                  className="flex flex-col border transition-colors"
                  style={{
                    borderColor: photo.clientSelected && isProofing
                      ? album.themeAccentColor
                      : `${album.themeTextColor}1C`,
                  }}
                >
                  {/* Image container */}
                  <div
                    className={`relative aspect-[4/3] w-full overflow-hidden bg-stone-100 group cursor-pointer ${
                      isProofing ? 'protected-photo' : ''
                    }`}
                    onContextMenu={handleBlockedContext}
                    onDragStart={(e) => {
                      if (isProofing) e.preventDefault();
                    }}
                    onClick={() => setLightboxIndex(idx)}
                  >
                    {!brokenImages[photo.id] ? (
                      isProofing ? (
                        <WatermarkedImage
                          src={photo.url}
                          alt={photo.title}
                          watermarkText="THIAGO CARVALHO · AMOSTRA"
                          objectFit="cover"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [photo.id]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <img
                          src={photo.url}
                          alt={photo.title}
                          referrerPolicy="no-referrer"
                          draggable={false}
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [photo.id]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      )
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-stone-500 p-4 text-center">
                        {photo.title}
                      </div>
                    )}

                    {/* Selected badge overlay in proofing mode */}
                    {isProofing && photo.clientSelected && (
                      <div
                        className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-white shadow-sm pointer-events-none"
                        style={{ backgroundColor: album.themeAccentColor }}
                      >
                        <Check className="w-3 h-3" />
                        <span>Selecionada</span>
                      </div>
                    )}

                    {/* Subtle enlarge hint on hover */}
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-end justify-between p-3 pointer-events-none">
                      <span className="text-[11px] text-white/95 bg-black/55 px-2 py-0.5 tabular-nums">
                        {String(photo.order).padStart(2, '0')}
                      </span>
                      <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1 text-[11px] text-white bg-black/60 px-2.5 py-1">
                        <Maximize2 className="w-3 h-3" />
                        Ampliar
                      </span>
                    </div>
                  </div>

                  {/* Card Footer: Proofing Controls OR Delivery Download Actions */}
                  {isProofing ? (
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs opacity-75 truncate">{photo.title}</p>
                        {isSaving && (
                          <span className="text-[11px] opacity-55 shrink-0">Salvando...</span>
                        )}
                      </div>

                      {/* 3 Interactive Icons Row: Checkbox (Select) + Heart (Favorite) + Camera (Photographer Pick) */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        {/* 1. Checkbox: Foto escolhida */}
                        <button
                          type="button"
                          onClick={() => handleToggleSelect(photo)}
                          disabled={isLockedSubmitted}
                          className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          style={{
                            backgroundColor: photo.clientSelected
                              ? album.themeAccentColor
                              : 'transparent',
                            color: photo.clientSelected ? '#FFFFFF' : album.themeTextColor,
                            borderColor: photo.clientSelected
                              ? album.themeAccentColor
                              : `${album.themeTextColor}2E`,
                          }}
                        >
                          {photo.clientSelected ? (
                            <CheckSquare className="w-4 h-4" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                          <span>{photo.clientSelected ? 'Selecionada' : 'Escolher foto'}</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          {/* 2. Heart icon: Foto favorita (prioridade) */}
                          <button
                            type="button"
                            onClick={() => handleToggleFavorite(photo)}
                            disabled={isLockedSubmitted}
                            title="Marcar como favorita (edição prioritária)"
                            aria-label="Marcar como favorita"
                            className="p-2.5 border transition-colors cursor-pointer disabled:opacity-60"
                            style={{
                              borderColor: photo.clientFavorite
                                ? '#B91C1C'
                                : `${album.themeTextColor}24`,
                              color: photo.clientFavorite ? '#B91C1C' : album.themeTextColor,
                              backgroundColor: photo.clientFavorite
                                ? 'rgba(185, 28, 28, 0.08)'
                                : 'transparent',
                            }}
                          >
                            <Heart
                              className="w-4 h-4"
                              fill={photo.clientFavorite ? '#B91C1C' : 'none'}
                            />
                          </button>

                          {/* 3. Camera icon: Indicação do fotógrafo */}
                          <button
                            type="button"
                            onClick={() => handleTogglePhotographerPick(photo)}
                            title={
                              photo.photographerPick
                                ? 'Indicação do fotógrafo Thiago Carvalho'
                                : isAdmin
                                  ? 'Marcar como indicação do fotógrafo'
                                  : 'Espaço reservado para indicação do fotógrafo'
                            }
                            aria-label="Indicação do fotógrafo"
                            className="inline-flex items-center gap-1.5 px-2.5 py-2.5 border transition-colors cursor-pointer"
                            style={{
                              borderColor: photo.photographerPick
                                ? album.themeAccentColor
                                : `${album.themeTextColor}24`,
                              backgroundColor: photo.photographerPick
                                ? `${album.themeAccentColor}18`
                                : 'transparent',
                              color: photo.photographerPick
                                ? album.themeAccentColor
                                : `${album.themeTextColor}66`,
                            }}
                          >
                            <Camera className="w-4 h-4" />
                            {photo.photographerPick && (
                              <span className="text-[11px] font-medium whitespace-nowrap">
                                Indicação
                              </span>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* 4. Comment box for retouching instructions */}
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`comment-${photo.id}`}
                          className="flex items-center gap-1.5 text-[11px] opacity-65"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>Orientação para o tratamento</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id={`comment-${photo.id}`}
                            type="text"
                            disabled={isLockedSubmitted}
                            maxLength={SCHEMA_LIMITS.CLIENT_COMMENT_MAX}
                            value={commentDrafts[photo.id] ?? ''}
                            onChange={(e) =>
                              setCommentDrafts((prev) => ({
                                ...prev,
                                [photo.id]: e.target.value,
                              }))
                            }
                            onBlur={() => handleSaveComment(photo)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.currentTarget.blur();
                              }
                            }}
                            placeholder="Ex.: Suavizar pele, versão em P&B..."
                            className="w-full text-xs px-3 py-2 border bg-transparent focus:outline-none disabled:opacity-60"
                            style={{
                              borderColor: `${album.themeTextColor}26`,
                              color: album.themeTextColor,
                            }}
                          />
                          {(commentDrafts[photo.id] ?? '').trim() !==
                            (photo.clientComment || '') && (
                            <button
                              type="button"
                              onClick={() => handleSaveComment(photo)}
                              className="px-2.5 py-2 text-[11px] text-white shrink-0 cursor-pointer"
                              style={{ backgroundColor: album.themeAccentColor }}
                            >
                              Salvar
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Delivery Photo Card Controls: 2 Resolutions */
                    <div className="p-4 space-y-3.5">
                      <p className="text-xs opacity-80 truncate">{photo.title}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={downloadingId === `${photo.id}-max`}
                          onClick={() => handleDownloadOne(photo, 'max')}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          style={{ backgroundColor: album.themeAccentColor }}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {downloadingId === `${photo.id}-max`
                              ? 'Baixando...'
                              : 'Máxima (Impressão)'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={downloadingId === `${photo.id}-web`}
                          onClick={() => handleDownloadOne(photo, 'web')}
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border transition-opacity hover:opacity-80 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          style={{
                            borderColor: `${album.themeTextColor}36`,
                            color: album.themeTextColor,
                          }}
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {downloadingId === `${photo.id}-web`
                              ? 'Baixando...'
                              : 'Otimizada (Redes)'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* FULL-SCREEN LIGHTBOX VIEWER */}
      {activeLightboxPhoto && lightboxIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-stone-950/95 text-white flex flex-col"
          onContextMenu={handleBlockedContext}
        >
          {/* Lightbox Top Bar */}
          <div className="flex items-center justify-between px-4 sm:px-8 h-16 border-b border-white/10 shrink-0">
            <div className="text-xs sm:text-sm text-stone-300 flex items-center gap-3 min-w-0">
              <span className="tabular-nums font-medium text-white">
                {String(lightboxIndex + 1).padStart(2, '0')} /{' '}
                {String(filteredPhotos.length).padStart(2, '0')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{activeLightboxPhoto.title}</span>
            </div>

            <button
              type="button"
              onClick={() => setLightboxIndex(null)}
              aria-label="Fechar visualização ampliada"
              className="p-2 text-stone-300 hover:text-white cursor-pointer"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Center Image Stage */}
          <div className="relative flex-1 flex items-center justify-center p-4 sm:p-10 min-h-0">
            {filteredPhotos.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setLightboxIndex(
                    (lightboxIndex - 1 + filteredPhotos.length) % filteredPhotos.length
                  )
                }
                aria-label="Foto anterior"
                className="absolute left-3 sm:left-6 z-10 p-3 bg-black/50 hover:bg-black/80 text-white cursor-pointer"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            <div
              className={`relative max-h-full max-w-5xl flex items-center justify-center ${
                isProofing ? 'protected-photo' : ''
              }`}
              onDragStart={(e) => {
                if (isProofing) e.preventDefault();
              }}
            >
              {isProofing ? (
                <WatermarkedImage
                  src={activeLightboxPhoto.url}
                  alt={activeLightboxPhoto.title}
                  watermarkText="THIAGO CARVALHO · AMOSTRA"
                  objectFit="contain"
                  className="max-h-[70vh] max-w-full object-contain"
                />
              ) : (
                <img
                  src={activeLightboxPhoto.url}
                  alt={activeLightboxPhoto.title}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="max-h-[70vh] max-w-full object-contain"
                />
              )}
            </div>

            {filteredPhotos.length > 1 && (
              <button
                type="button"
                onClick={() => setLightboxIndex((lightboxIndex + 1) % filteredPhotos.length)}
                aria-label="Próxima foto"
                className="absolute right-3 sm:right-6 z-10 p-3 bg-black/50 hover:bg-black/80 text-white cursor-pointer"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Lightbox Action Footer */}
          <div className="border-t border-white/10 px-4 sm:px-8 py-4 shrink-0">
            {isProofing ? (
              <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isLockedSubmitted}
                    onClick={() => handleToggleSelect(activeLightboxPhoto)}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border cursor-pointer ${
                      activeLightboxPhoto.clientSelected
                        ? 'bg-white text-stone-950 border-white'
                        : 'border-white/30 text-white hover:border-white'
                    }`}
                  >
                    {activeLightboxPhoto.clientSelected ? (
                      <CheckSquare className="w-4 h-4" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                    <span>
                      {activeLightboxPhoto.clientSelected ? 'Escolhida' : 'Escolher foto'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={isLockedSubmitted}
                    onClick={() => handleToggleFavorite(activeLightboxPhoto)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs border cursor-pointer ${
                      activeLightboxPhoto.clientFavorite
                        ? 'border-red-400 text-red-300 bg-red-950/50'
                        : 'border-white/30 text-white hover:border-white'
                    }`}
                  >
                    <Heart
                      className="w-4 h-4"
                      fill={activeLightboxPhoto.clientFavorite ? '#FCA5A5' : 'none'}
                    />
                    <span>Favorita</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleTogglePhotographerPick(activeLightboxPhoto)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs border cursor-pointer ${
                      activeLightboxPhoto.photographerPick
                        ? 'border-amber-300 text-amber-200 bg-amber-950/40'
                        : 'border-white/20 text-stone-400 hover:text-white'
                    }`}
                  >
                    <Camera className="w-4 h-4" />
                    <span>
                      {activeLightboxPhoto.photographerPick
                        ? 'Indicação do Thiago'
                        : 'Fotógrafo'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2 flex-1 max-w-md">
                  <input
                    type="text"
                    disabled={isLockedSubmitted}
                    maxLength={SCHEMA_LIMITS.CLIENT_COMMENT_MAX}
                    value={commentDrafts[activeLightboxPhoto.id] ?? ''}
                    onChange={(e) =>
                      setCommentDrafts((prev) => ({
                        ...prev,
                        [activeLightboxPhoto.id]: e.target.value,
                      }))
                    }
                    onBlur={() => handleSaveComment(activeLightboxPhoto)}
                    placeholder="Comentário para tratamento desta foto..."
                    className="w-full px-3 py-2 text-xs bg-white/10 border border-white/25 text-white placeholder:text-stone-400 focus:outline-none focus:border-white"
                  />
                  <button
                    type="button"
                    disabled={isLockedSubmitted}
                    onClick={() => handleSaveComment(activeLightboxPhoto)}
                    className="px-3.5 py-2 text-xs bg-white text-stone-950 font-medium cursor-pointer shrink-0"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            ) : (
              <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleDownloadOne(activeLightboxPhoto, 'max')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-white text-stone-950 hover:bg-stone-200 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar Resolução Máxima (Impressão)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadOne(activeLightboxPhoto, 'web')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium border border-white/40 text-white hover:border-white cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar Otimizada (Redes Sociais)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STICKY BOTTOM PROOFING SELECTION BAR */}
      {isProofing && album.status !== 'submitted' && lightboxIndex === null && (
        <div
          className="fixed bottom-0 inset-x-0 z-40 border-t backdrop-blur-md shadow-lg"
          style={{
            backgroundColor: `${album.themeBgColor}F2`,
            borderColor: `${album.themeTextColor}22`,
            color: album.themeTextColor,
          }}
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CheckSquare className="w-4 h-4" style={{ color: album.themeAccentColor }} />
                <strong className="tabular-nums">{counts.selected}</strong> de{' '}
                <span className="tabular-nums">{counts.total}</span> foto(s) selecionada(s) para
                compra
              </span>
              {counts.selected > 0 && filter !== 'selected' && (
                <button
                  type="button"
                  onClick={() => setFilter('selected')}
                  className="text-xs underline underline-offset-4 opacity-80 hover:opacity-100 cursor-pointer"
                >
                  Revisar escolhidas
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={submittingSelection}
              onClick={handleRequestFinalizeSelection}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
              style={{ backgroundColor: album.themeAccentColor }}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {submittingSelection
                  ? 'Enviando...'
                  : `Concluir Seleção (${counts.selected})`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* CONFIRMATION MODAL FOR "CONCLUIR SELEÇÃO" */}
      {confirmSubmitOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar conclusão da seleção"
        >
          <div className="bg-white text-stone-900 border border-stone-200 max-w-md w-full p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="space-y-1.5">
              <p className="text-[11px] uppercase tracking-[0.2em] text-stone-500">
                Enviar seleção ao fotógrafo
              </p>
              <h3 className="font-serif-cormorant text-2xl text-stone-900">
                Concluir seleção de fotos?
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
                Você selecionou <strong className="text-stone-900">{counts.selected}</strong> de{' '}
                {counts.total} fotografia(s)
                {counts.favorites > 0 ? ` (${counts.favorites} favorita(s))` : ''}. Ao confirmar, sua
                seleção será enviada imediatamente para o painel do fotógrafo Thiago Carvalho.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={submittingSelection}
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 text-xs border border-stone-300 text-stone-700 hover:border-stone-900 cursor-pointer"
              >
                Voltar e revisar
              </button>
              <button
                type="button"
                disabled={submittingSelection}
                onClick={handleFinalizeSelection}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-medium text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: album.themeAccentColor }}
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submittingSelection ? 'Enviando...' : 'Confirmar e Enviar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </article>
  );
};
