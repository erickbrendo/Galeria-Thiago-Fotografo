import React, { useEffect, useRef, useState } from 'react';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Cloud,
  Copy,
  ExternalLink,
  Heart,
  ImagePlus,
  KeyRound,
  Link2,
  Loader2,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Video,
} from 'lucide-react';
import { CURATED_PHOTO_LIBRARY, GALLERY_ASSETS } from '../data/defaults';
import { MUSIC_PRESET_LABELS } from '../lib/ambientAudio';
import { ADMIN_EMAIL, auth, googleProvider } from '../lib/firebase';
import {
  addPhotoAdmin,
  addPhotosBatchAdmin,
  createAlbumAdmin,
  deleteAlbumAdmin,
  deletePhotoAdmin,
  fetchAlbumPhotos,
  generateRandomPin,
  listAdminAlbums,
  sanitizeAccessPin,
  saveStudioProfile,
  seedDemoAlbumsToCloud,
  updateAlbumAdmin,
  updatePhotoAdmin,
} from '../lib/galleryService';
import {
  ProcessedImageResult,
  processImageBlob,
  processMultipleImageFiles,
} from '../lib/imageUpload';
import { GoogleDriveModal } from './GoogleDriveModal';
import {
  Album,
  AlbumPhoto,
  AlbumType,
  BODY_FONT_OPTIONS,
  BodyFontOption,
  getBodyFontFamily,
  getTitleFontFamily,
  IntroType,
  MusicPreset,
  PhotoAspect,
  StudioProfile,
  THEME_PRESETS,
  TITLE_FONT_OPTIONS,
  TitleFontOption,
} from '../types';

interface PhotographerStudioProps {
  user: User | null;
  isAdmin: boolean;
  profile: StudioProfile;
  onProfileUpdated: (next: StudioProfile) => void;
  onOpenAlbumSlug: (slug: string) => void;
}

type StudioTab = 'albums' | 'selections' | 'editor' | 'profile';

type AlbumFieldErrorKey =
  | 'title'
  | 'clientName'
  | 'sessionCategory'
  | 'sessionDate'
  | 'accessPin'
  | 'coverUrl'
  | 'welcomeText'
  | 'introDuration'
  | 'musicUrl';

function emptyAlbumDraft(ownerId: string): Omit<Album, 'id' | 'createdAt' | 'updatedAt' | 'isDemo'> {
  return {
    title: '',
    clientName: '',
    type: 'proofing',
    status: 'open',
    sessionCategory: 'Ensaio de Casal',
    sessionDate: 'Dezembro 2026',
    coverUrl: GALLERY_ASSETS.coupleCover,
    welcomeText:
      'Que alegria compartilhar este momento com vocês! Naveguem com calma pelas fotografias e escolham as suas favoritas.',
    introType: 'cinematic',
    introDuration: 5,
    introHeadline: '',
    introSubheadline: 'Uma seleção exclusiva preparada com carinho por Thiago Carvalho',
    introVideoUrl: '',
    musicTitle: 'Luz da Tarde — Piano Romântico',
    musicPreset: 'romantic-piano',
    musicUrl: '',
    themeBgColor: '#FFFFFF',
    themeTextColor: '#1C1917',
    themeAccentColor: '#292524',
    themeTitleFont: 'Great Vibes',
    themeBodyFont: 'Lora',
    accessPin: generateRandomPin(),
    ownerId,
  };
}

export const PhotographerStudio: React.FC<PhotographerStudioProps> = ({
  user,
  isAdmin,
  profile,
  onProfileUpdated,
  onOpenAlbumSlug,
}) => {
  const [tab, setTab] = useState<StudioTab>('albums');
  const [albums, setAlbums] = useState<Album[]>([]);
  const [loadingAlbums, setLoadingAlbums] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Editor state
  const [editingAlbumId, setEditingAlbumId] = useState<string | null>(null);
  const [draft, setDraft] = useState(() => emptyAlbumDraft(user?.uid ?? 'studio'));
  const [editingPhotos, setEditingPhotos] = useState<AlbumPhoto[]>([]);
  const [newPhotoTitle, setNewPhotoTitle] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState<string>(GALLERY_ASSETS.coupleWindow);
  const [newPhotoAspect, setNewPhotoAspect] = useState<PhotoAspect>('landscape');
  const [savingAlbum, setSavingAlbum] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<AlbumFieldErrorKey, string>>>({});
  const [uploadingPhotos, setUploadingPhotos] = useState<{
    label: string;
    current: number;
    total: number;
  } | null>(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [dragOverPhotos, setDragOverPhotos] = useState(false);
  const [driveModalMode, setDriveModalMode] = useState<'photos' | 'cover' | null>(null);
  const photoFileInputRef = useRef<HTMLInputElement | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  // Client selections review state
  const [activeSelectionAlbumId, setActiveSelectionAlbumId] = useState<string | null>(null);
  const [selectionPhotos, setSelectionPhotos] = useState<AlbumPhoto[]>([]);
  const [loadingSelectionPhotos, setLoadingSelectionPhotos] = useState(false);
  const [selectionFilter, setSelectionFilter] = useState<'selected' | 'favorites' | 'all'>(
    'selected'
  );
  const [copiedNamesAlbumId, setCopiedNamesAlbumId] = useState<string | null>(null);

  const clearFieldError = (field: AlbumFieldErrorKey) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const getInputValidationClass = (field: AlbumFieldErrorKey) =>
    fieldErrors[field]
      ? 'border-red-500 ring-1 ring-red-500 bg-red-50/40 focus:border-red-600 focus:outline-none'
      : 'border-stone-300 bg-white focus:border-stone-900 focus:outline-none';

  const getLabelValidationClass = (field: AlbumFieldErrorKey) =>
    fieldErrors[field] ? 'text-red-700 font-semibold' : 'text-stone-700 font-medium';

  // Selfie video recorder preview (for photographer 5s intro)
  const [recordingSelfie, setRecordingSelfie] = useState(false);
  const [selfieSecondsLeft, setSelfieSecondsLeft] = useState(5);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);

  // Profile editor state
  const [profileDraft, setProfileDraft] = useState<StudioProfile>(profile);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setProfileDraft(profile);
  }, [profile]);

  const loadAlbums = async () => {
    if (!isAdmin) return;
    setLoadingAlbums(true);
    setErrorMessage(null);
    try {
      const list = await listAdminAlbums();
      setAlbums(list);
    } catch {
      setErrorMessage('Não foi possível carregar os álbuns privados.');
    } finally {
      setLoadingAlbums(false);
    }
  };

  useEffect(() => {
    if (isAdmin) {
      loadAlbums();
    }
  }, [isAdmin]);

  useEffect(() => {
    return () => {
      videoStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const handleLogin = async () => {
    setErrorMessage(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setErrorMessage('Login cancelado ou bloqueado pelo navegador. Tente novamente.');
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
  };

  const getPrivateAlbumLink = (albumId: string) => {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?album=${encodeURIComponent(albumId)}`;
  };

  const buildShareMessage = (
    albumId: string,
    accessPin: string,
    clientName?: string,
    title?: string
  ) => {
    const link = getPrivateAlbumLink(albumId);
    const greeting = clientName ? `Olá ${clientName}! ` : '';
    const albumLabel = title ? ` do álbum "${title}"` : '';
    const pinLine = accessPin ? `\nPIN de acesso: ${accessPin}` : '';
    return `${greeting}Segue o link privado${albumLabel}:\n${link}${pinLine}`;
  };

  const handleCopyLinkAndPin = async (
    albumId: string,
    accessPin: string,
    clientName?: string,
    title?: string
  ) => {
    const shareText = buildShareMessage(albumId, accessPin, clientName, title);
    const link = getPrivateAlbumLink(albumId);
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedId(albumId);
      setStatusMessage(
        accessPin
          ? `Link privado e PIN (${accessPin}) copiados para enviar ao cliente!`
          : `Link privado copiado: ${link}`
      );
      window.setTimeout(() => setCopiedId(null), 2400);
    } catch {
      setStatusMessage(
        accessPin ? `Link: ${link} · PIN: ${accessPin}` : `Link privado: ${link}`
      );
    }
  };

  const handleCopyLinkOnly = async (albumId: string) => {
    const link = getPrivateAlbumLink(albumId);
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(`link-${albumId}`);
      setStatusMessage(`Link do álbum copiado: ${link}`);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setStatusMessage(`Link do álbum: ${link}`);
    }
  };

  const handleCopyPinOnly = async (albumId: string, accessPin: string) => {
    if (!accessPin) return;
    try {
      await navigator.clipboard.writeText(accessPin);
      setCopiedId(`pin-${albumId}`);
      setStatusMessage(`PIN ${accessPin} copiado!`);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setStatusMessage(`PIN do álbum: ${accessPin}`);
    }
  };

  const handleStartNewAlbum = (type: AlbumType) => {
    setEditingAlbumId(null);
    const fresh = emptyAlbumDraft(user?.uid ?? 'studio');
    fresh.type = type;
    fresh.status = type === 'delivery' ? 'delivered' : 'open';
    setDraft(fresh);
    setEditingPhotos([]);
    setFieldErrors({});
    setSelfiePreviewUrl(null);
    setTab('editor');
    setStatusMessage(null);
    setErrorMessage(null);
  };

  const handleEditAlbum = async (album: Album) => {
    setEditingAlbumId(album.id);
    const { id: _id, createdAt: _c, updatedAt: _u, isDemo: _d, ...rest } = album;
    setDraft({
      ...rest,
      accessPin: rest.accessPin || generateRandomPin(),
    });
    setFieldErrors({});
    setSelfiePreviewUrl(null);
    setTab('editor');
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const photos = await fetchAlbumPhotos(album.id, false);
      setEditingPhotos(photos);
    } catch {
      setEditingPhotos([]);
    }
  };

  const validateAlbumDraft = (): Partial<Record<AlbumFieldErrorKey, string>> => {
    const errors: Partial<Record<AlbumFieldErrorKey, string>> = {};
    if (!draft.title.trim()) {
      errors.title = 'Informe o título do álbum.';
    }
    if (!draft.clientName.trim()) {
      errors.clientName = 'Informe o nome do cliente.';
    }
    if (!draft.sessionCategory.trim()) {
      errors.sessionCategory = 'Informe o segmento do ensaio (ex.: Casal, Gestante).';
    }
    if (!draft.sessionDate.trim()) {
      errors.sessionDate = 'Informe a data do ensaio.';
    }
    if (!/^\d{4}$/.test(draft.accessPin.trim())) {
      errors.accessPin = 'O PIN deve conter exatamente 4 dígitos numéricos.';
    }
    if (!draft.coverUrl.trim()) {
      errors.coverUrl = 'Envie, escolha ou cole o link de uma foto de capa.';
    }
    if (!draft.welcomeText.trim()) {
      errors.welcomeText = 'Escreva a mensagem de boas-vindas para o cliente.';
    }
    const duration = Number(draft.introDuration);
    if (!Number.isFinite(duration) || duration < 3 || duration > 15) {
      errors.introDuration = 'A duração deve ficar entre 3 e 15 segundos.';
    }
    if (draft.musicPreset === 'custom-url' && !draft.musicUrl.trim()) {
      errors.musicUrl = 'Informe o link da música MP3 personalizada.';
    }
    return errors;
  };

  const formatSaveErrorMessage = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
      return 'Permissão recusada pelo Firebase ao salvar. Confirme se está logado com a conta de administrador e se todos os campos (incluindo fotos e capa) estão preenchidos corretamente.';
    }
    if (raw.includes('exceeds the maximum allowed size')) {
      return 'Uma das imagens ficou acima do limite de tamanho. Tente selecionar novamente a imagem para otimização automática.';
    }
    if (raw.includes('offline') || raw.includes('network')) {
      return 'Sem conexão com o Firebase no momento. Verifique sua internet e tente novamente.';
    }
    return 'Erro ao salvar álbum. Verifique os campos destacados em vermelho e tente novamente.';
  };

  const handleSaveAlbum = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const validationErrors = validateAlbumDraft();
    setFieldErrors(validationErrors);
    const errorKeys = Object.keys(validationErrors) as AlbumFieldErrorKey[];
    if (errorKeys.length > 0) {
      setErrorMessage(
        `Preencha corretamente ${errorKeys.length === 1 ? 'o campo destacado' : `os ${errorKeys.length} campos destacados`} em vermelho abaixo.`
      );
      const firstEl = document.getElementById(`field-${errorKeys[0]}`);
      firstEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (
        firstEl instanceof HTMLInputElement ||
        firstEl instanceof HTMLTextAreaElement ||
        firstEl instanceof HTMLSelectElement
      ) {
        firstEl.focus();
      }
      return;
    }

    setSavingAlbum(true);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const finalPin = sanitizeAccessPin(draft.accessPin);
      const prepared = {
        ...draft,
        accessPin: finalPin,
        introHeadline: draft.introHeadline.trim() || draft.title.trim(),
        ownerId: user.uid,
      };
      setDraft((prev) => ({ ...prev, accessPin: finalPin }));

      if (editingAlbumId) {
        await updateAlbumAdmin(editingAlbumId, prepared);
        setStatusMessage(`Álbum atualizado com sucesso. PIN de acesso: ${finalPin}`);
      } else {
        const initialPhotos =
          editingPhotos.length > 0
            ? editingPhotos.map(({ id: _pid, albumId: _aid, ...rest }) => rest)
            : CURATED_PHOTO_LIBRARY.slice(0, 3).map((item, idx) => ({
                title: `Foto ${String(idx + 1).padStart(2, '0')} — ${item.label}`,
                url: item.url,
                order: idx + 1,
                aspect: item.aspect,
                photographerPick: idx === 0,
                clientSelected: false,
                clientFavorite: false,
                clientComment: '',
              }));

        const newId = await createAlbumAdmin(prepared, initialPhotos);
        setEditingAlbumId(newId);
        const savedPhotos = await fetchAlbumPhotos(newId, false);
        setEditingPhotos(savedPhotos);
        setStatusMessage(
          `Álbum privado criado! Link exclusivo e PIN de 4 dígitos (${finalPin}) prontos para compartilhar.`
        );
      }
      await loadAlbums();
    } catch (err) {
      setErrorMessage(formatSaveErrorMessage(err));
    } finally {
      setSavingAlbum(false);
    }
  };

  const appendUploadedPhotos = async (items: ProcessedImageResult[], sourceLabel: string) => {
    if (items.length === 0) return;
    setErrorMessage(null);
    const startOrder = editingPhotos.length + 1;

    const preparedPhotos = items.map((item, idx) => ({
      title: item.title || `TC_${String(startOrder + idx).padStart(3, '0')}`,
      url: item.url,
      order: startOrder + idx,
      aspect: item.aspect,
      photographerPick: false,
      clientSelected: false,
      clientFavorite: false,
      clientComment: '',
    }));

    if (editingAlbumId) {
      setUploadingPhotos({
        label: 'Salvando fotos no álbum...',
        current: 0,
        total: preparedPhotos.length,
      });
      try {
        const saved = await addPhotosBatchAdmin(
          editingAlbumId,
          preparedPhotos,
          (savedCount, total) => {
            setUploadingPhotos({
              label: 'Salvando fotos no álbum...',
              current: savedCount,
              total,
            });
          }
        );
        setEditingPhotos((prev) => [...prev, ...saved]);
        setStatusMessage(
          `${saved.length} fotografia(s) adicionada(s) ao álbum via ${sourceLabel}!`
        );
      } catch (err) {
        setErrorMessage(formatSaveErrorMessage(err));
      } finally {
        setUploadingPhotos(null);
      }
    } else {
      const localBatch: AlbumPhoto[] = preparedPhotos.map((p, idx) => ({
        id: `temp-${Date.now()}-${idx}`,
        albumId: 'new',
        ...p,
      }));
      setEditingPhotos((prev) => [...prev, ...localBatch]);
      setStatusMessage(
        `${localBatch.length} fotografia(s) carregada(s) via ${sourceLabel}! Clique em "Criar álbum privado e gerar link" para salvar tudo.`
      );
    }
  };

  const handleLocalPhotosSelected = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setErrorMessage(null);
    const totalFiles = files.length;
    setUploadingPhotos({
      label: 'Otimizando imagens...',
      current: 0,
      total: totalFiles,
    });

    try {
      const { processed, failed } = await processMultipleImageFiles(
        files,
        (current, total) => {
          setUploadingPhotos({
            label: 'Otimizando imagens...',
            current,
            total,
          });
        }
      );

      setUploadingPhotos(null);

      if (processed.length === 0) {
        setErrorMessage(
          'Nenhuma imagem válida encontrada. Selecione arquivos JPG, PNG ou WebP.'
        );
        return;
      }

      await appendUploadedPhotos(processed, 'upload direto');

      if (failed.length > 0) {
        setErrorMessage(
          `${processed.length} imagem(ns) adicionada(s), mas ${failed.length} arquivo(s) não puderam ser lidos.`
        );
      }
    } catch {
      setUploadingPhotos(null);
      setErrorMessage('Não foi possível processar as imagens selecionadas.');
    } finally {
      if (photoFileInputRef.current) {
        photoFileInputRef.current.value = '';
      }
    }
  };

  const handleLocalCoverSelected = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setUploadingCover(true);
    setErrorMessage(null);
    try {
      const processed = await processImageBlob(file, file.name, { maxDimension: 1800 });
      setDraft((prev) => ({ ...prev, coverUrl: processed.url }));
      clearFieldError('coverUrl');
      setStatusMessage('Foto de capa carregada com sucesso!');
    } catch {
      setErrorMessage('Não foi possível carregar a foto de capa selecionada.');
    } finally {
      setUploadingCover(false);
      if (coverFileInputRef.current) {
        coverFileInputRef.current.value = '';
      }
    }
  };

  const handleDriveImport = async (items: ProcessedImageResult[]) => {
    if (items.length === 0) return;
    if (driveModalMode === 'cover') {
      setDraft((prev) => ({ ...prev, coverUrl: items[0].url }));
      clearFieldError('coverUrl');
      setStatusMessage('Foto de capa importada do Google Drive!');
      return;
    }
    await appendUploadedPhotos(items, 'Google Drive');
  };

  const handleAddPhoto = async () => {
    if (!newPhotoUrl.trim()) return;
    const order = editingPhotos.length + 1;
    const title = newPhotoTitle.trim() || `TC_${String(order).padStart(3, '0')}`;

    if (editingAlbumId) {
      try {
        const added = await addPhotoAdmin(editingAlbumId, {
          title,
          url: newPhotoUrl.trim(),
          order,
          aspect: newPhotoAspect,
          photographerPick: false,
          clientSelected: false,
          clientFavorite: false,
          clientComment: '',
        });
        setEditingPhotos((prev) => [...prev, added]);
        setNewPhotoTitle('');
        setStatusMessage('Fotografia adicionada ao álbum.');
      } catch {
        setErrorMessage('Não foi possível adicionar a fotografia.');
      }
    } else {
      const localPhoto: AlbumPhoto = {
        id: `temp-${Date.now()}`,
        albumId: 'new',
        title,
        url: newPhotoUrl.trim(),
        order,
        aspect: newPhotoAspect,
        photographerPick: false,
        clientSelected: false,
        clientFavorite: false,
        clientComment: '',
      };
      setEditingPhotos((prev) => [...prev, localPhoto]);
      setNewPhotoTitle('');
    }
  };

  const handleTogglePhotographerPickInStudio = async (photo: AlbumPhoto) => {
    const next = !photo.photographerPick;
    setEditingPhotos((prev) =>
      prev.map((p) => (p.id === photo.id ? { ...p, photographerPick: next } : p))
    );
    if (editingAlbumId && !photo.id.startsWith('temp-')) {
      try {
        await updatePhotoAdmin(editingAlbumId, photo.id, { photographerPick: next });
      } catch {
        setErrorMessage('Erro ao atualizar indicação do fotógrafo.');
      }
    }
  };

  const handleRemovePhoto = async (photo: AlbumPhoto) => {
    setEditingPhotos((prev) => prev.filter((p) => p.id !== photo.id));
    if (editingAlbumId && !photo.id.startsWith('temp-')) {
      try {
        await deletePhotoAdmin(editingAlbumId, photo.id);
      } catch {
        setErrorMessage('Erro ao remover fotografia.');
      }
    }
  };

  const handleConvertProofToDelivery = async (sourceAlbum: Album) => {
    if (!user) return;
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      const sourcePhotos = await fetchAlbumPhotos(sourceAlbum.id, false);
      const chosen = sourcePhotos.filter((p) => p.clientSelected);
      const photosToDeliver = chosen.length > 0 ? chosen : sourcePhotos;

      const deliveryPin = generateRandomPin();
      const deliveryId = await createAlbumAdmin(
        {
          title: `${sourceAlbum.title} — Entrega Final`,
          clientName: sourceAlbum.clientName,
          type: 'delivery',
          status: 'delivered',
          sessionCategory: sourceAlbum.sessionCategory,
          sessionDate: sourceAlbum.sessionDate,
          coverUrl: sourceAlbum.coverUrl,
          welcomeText: `Olá ${sourceAlbum.clientName}! Suas fotografias escolhidas foram tratadas com todo cuidado e já estão liberadas abaixo para download em Resolução Máxima (impressão) e Otimizada (redes sociais).`,
          introType: sourceAlbum.introType,
          introDuration: sourceAlbum.introDuration,
          introHeadline: sourceAlbum.title,
          introSubheadline: 'Suas fotografias finalizadas estão prontas',
          introVideoUrl: sourceAlbum.introVideoUrl,
          musicTitle: sourceAlbum.musicTitle,
          musicPreset: sourceAlbum.musicPreset,
          musicUrl: sourceAlbum.musicUrl,
          themeBgColor: sourceAlbum.themeBgColor,
          themeTextColor: sourceAlbum.themeTextColor,
          themeAccentColor: sourceAlbum.themeAccentColor,
          themeTitleFont: sourceAlbum.themeTitleFont,
          themeBodyFont: sourceAlbum.themeBodyFont,
          accessPin: deliveryPin,
          ownerId: user.uid,
        },
        photosToDeliver.map((p, idx) => ({
          title: p.title,
          url: p.url,
          order: idx + 1,
          aspect: p.aspect,
          photographerPick: p.photographerPick,
          clientSelected: true,
          clientFavorite: p.clientFavorite,
          clientComment: '',
        }))
      );
      await loadAlbums();
      setStatusMessage(
        `Página de Entrega criada com ${photosToDeliver.length} foto(s)! Link: ?album=${deliveryId} · PIN: ${deliveryPin}`
      );
    } catch {
      setErrorMessage('Erro ao gerar página de entrega.');
    }
  };

  const handleDeleteAlbum = async (albumId: string) => {
    try {
      await deleteAlbumAdmin(albumId);
      setAlbums((prev) => prev.filter((a) => a.id !== albumId));
      if (editingAlbumId === albumId) {
        setEditingAlbumId(null);
        setTab('albums');
      }
      setStatusMessage('Álbum removido com sucesso.');
    } catch {
      setErrorMessage('Erro ao excluir álbum.');
    }
  };

  const handleSeedCloudDemos = async () => {
    if (!user) return;
    setErrorMessage(null);
    try {
      await seedDemoAlbumsToCloud(user.uid);
      await loadAlbums();
      setStatusMessage(
        'Álbuns de demonstração (Amostras e Entrega) salvos no banco de dados com links privados ativos!'
      );
    } catch {
      setErrorMessage('Não foi possível salvar os álbuns de demonstração.');
    }
  };

  const handleStartSelfieRecording = async () => {
    setErrorMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      videoStreamRef.current = stream;
      setRecordingSelfie(true);
      setSelfieSecondsLeft(5);

      window.setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
          liveVideoRef.current.play().catch(() => {});
        }
      }, 100);

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        const url = URL.createObjectURL(blob);
        setSelfiePreviewUrl(url);
        setDraft((prev) => ({ ...prev, introType: 'video', introVideoUrl: url }));
        stream.getTracks().forEach((t) => t.stop());
        videoStreamRef.current = null;
        setRecordingSelfie(false);
        setStatusMessage(
          'Vídeo selfie de 5s gravado para pré-visualização! Para compartilhar em outros dispositivos, hospede o vídeo e cole o link MP4/WebM abaixo.'
        );
      };

      recorder.start();

      let remaining = 5;
      const countdown = window.setInterval(() => {
        remaining -= 1;
        setSelfieSecondsLeft(remaining);
        if (remaining <= 0) {
          window.clearInterval(countdown);
          if (recorder.state === 'recording') recorder.stop();
        }
      }, 1000);
    } catch {
      setErrorMessage('Permissão de câmera/microfone não concedida para gravar vídeo selfie.');
      setRecordingSelfie(false);
    }
  };

  const handleInspectClientSelection = async (album: Album) => {
    setActiveSelectionAlbumId(album.id);
    setSelectionFilter('selected');
    setTab('selections');
    setLoadingSelectionPhotos(true);
    setErrorMessage(null);
    try {
      const photos = await fetchAlbumPhotos(album.id, false);
      setSelectionPhotos(photos);
    } catch {
      setSelectionPhotos([]);
      setErrorMessage('Não foi possível carregar as fotos selecionadas deste álbum.');
    } finally {
      setLoadingSelectionPhotos(false);
    }
  };

  const handleCopySelectedPhotoNames = async (album: Album, photos: AlbumPhoto[]) => {
    const selected = photos.filter((p) => p.clientSelected);
    if (selected.length === 0) return;
    const text = selected
      .map((p) => `${String(p.order).padStart(2, '0')} - ${p.title}${p.clientFavorite ? ' ★' : ''}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNamesAlbumId(album.id);
      setStatusMessage(
        `Lista com ${selected.length} foto(s) selecionada(s) de "${album.clientName}" copiada!`
      );
      window.setTimeout(() => setCopiedNamesAlbumId(null), 2200);
    } catch {
      setStatusMessage(`Fotos selecionadas: ${selected.map((p) => p.title).join(', ')}`);
    }
  };

  const handleSwitchAlbumToProofing = async (album: Album) => {
    setErrorMessage(null);
    try {
      await updateAlbumAdmin(album.id, { type: 'proofing', status: 'open' });
      await loadAlbums();
      setStatusMessage(
        `Álbum "${album.title}" alterado para Seleção do Cliente! Agora o cliente verá os botões de escolher fotos e Concluir Seleção nesse mesmo link.`
      );
    } catch {
      setErrorMessage('Não foi possível alterar o modo do álbum agora.');
    }
  };

  const handleReopenProofingAlbum = async (album: Album) => {
    try {
      await updateAlbumAdmin(album.id, { status: 'open' });
      await loadAlbums();
      setStatusMessage(`Álbum "${album.title}" reaberto para o cliente ajustar a seleção.`);
    } catch {
      setErrorMessage('Não foi possível reabrir este álbum agora.');
    }
  };

  // Auto-select the first submitted (or proofing) album when entering the Selections tab
  useEffect(() => {
    if (tab !== 'selections' || !isAdmin) return;
    const proofingList = albums.filter((a) => a.type === 'proofing');
    if (proofingList.length === 0) {
      setActiveSelectionAlbumId(null);
      setSelectionPhotos([]);
      return;
    }
    const existing = proofingList.find((a) => a.id === activeSelectionAlbumId);
    const target =
      existing ??
      proofingList.find((a) => a.status === 'submitted') ??
      proofingList[0];

    if (target && (target.id !== activeSelectionAlbumId || selectionPhotos.length === 0)) {
      setActiveSelectionAlbumId(target.id);
      setLoadingSelectionPhotos(true);
      fetchAlbumPhotos(target.id, false)
        .then((photos) => setSelectionPhotos(photos))
        .catch(() => setSelectionPhotos([]))
        .finally(() => setLoadingSelectionPhotos(false));
    }
  }, [tab, albums, isAdmin]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await saveStudioProfile(profileDraft);
      onProfileUpdated(profileDraft);
      setStatusMessage('Informações do menu fixo atualizadas com sucesso.');
    } catch {
      setErrorMessage('Erro ao salvar informações do estúdio.');
    } finally {
      setSavingProfile(false);
    }
  };

  // Unauthenticated or Non-Admin Gate
  if (!user || !isAdmin) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-white flex items-center justify-center p-6">
        <div className="max-w-md w-full border border-stone-200 p-8 sm:p-10 text-center space-y-6">
          <p className="text-xs tracking-[0.22em] uppercase text-stone-500">Acesso Restrito</p>
          <h1 className="font-cursive-great text-5xl text-stone-900 font-normal">
            Área do Fotógrafo
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Entre com sua conta Google de administrador para criar álbuns privados de amostras e
            entrega, personalizar cores e fontes, marcar indicações com a câmera e acompanhar as
            escolhas dos clientes.
          </p>

          {errorMessage && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 p-3">{errorMessage}</p>
          )}

          {user && !isAdmin ? (
            <div className="space-y-4">
              <p className="text-xs text-stone-600">
                Conectado como <strong>{user.email}</strong>. Este e-mail não possui permissão de
                administrador do estúdio ({ADMIN_EMAIL}).
              </p>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 text-xs border border-stone-300 text-stone-800 hover:border-stone-900 cursor-pointer"
              >
                Sair desta conta
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleLogin}
              className="w-full py-3 text-xs font-medium tracking-wide bg-stone-900 text-white hover:bg-stone-800 transition-colors cursor-pointer"
            >
              Entrar com Google
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-stone-50 text-stone-900 py-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Studio Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-stone-200 pb-6">
          <div>
            <p className="text-xs tracking-[0.2em] uppercase text-stone-500">
              Painel Administrativo
            </p>
            <h1 className="font-cursive-great text-5xl text-stone-900 font-normal mt-1">
              Estúdio Thiago Carvalho
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleStartNewAlbum('proofing')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Álbum (Cliente Escolhe Fotos)</span>
            </button>
            <button
              type="button"
              onClick={() => handleStartNewAlbum('delivery')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border border-stone-900 text-stone-900 hover:bg-stone-900 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Entrega Final (Já Editadas)</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              title="Sair"
              className="p-2 border border-stone-300 text-stone-600 hover:text-stone-950 hover:border-stone-900 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Studio Navigation Tabs */}
        {(() => {
          const submittedCount = albums.filter(
            (a) => a.type === 'proofing' && a.status === 'submitted'
          ).length;
          return (
            <div className="flex items-center gap-2 border-b border-stone-200 overflow-x-auto">
              {(
                [
                  ['albums', `Álbuns Privados (${albums.length})`],
                  ['selections', `Seleções Recebidas (${submittedCount})`],
                  ['editor', editingAlbumId ? 'Editar Álbum Selecionado' : 'Criar / Personalizar Álbum'],
                  ['profile', 'Editar Menu Fixo (Sobre · Contato · Portfólio · Dicas)'],
                ] as [StudioTab, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    tab === id
                      ? 'border-stone-900 text-stone-950'
                      : 'border-transparent text-stone-500 hover:text-stone-900'
                  }`}
                >
                  <span>{label}</span>
                  {id === 'selections' && submittedCount > 0 && (
                    <span className="inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-semibold bg-emerald-700 text-white rounded-full">
                      {submittedCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
          );
        })()}

        {statusMessage && (
          <div className="text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 px-4 py-3">
            {statusMessage}
          </div>
        )}
        {errorMessage && (
          <div className="text-xs text-red-800 bg-red-50 border border-red-200 px-4 py-3">
            {errorMessage}
          </div>
        )}

        {/* TAB 1: ALBUMS LIST */}
        {tab === 'albums' && (
          <section className="space-y-6">
            {albums.some((a) => a.type === 'proofing' && a.status === 'submitted') && (
              <div className="bg-emerald-50 border border-emerald-200 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-emerald-950">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  <span>
                    Você tem{' '}
                    <strong>
                      {albums.filter((a) => a.type === 'proofing' && a.status === 'submitted').length}
                    </strong>{' '}
                    seleção(ões) concluída(s) por clientes aguardando sua conferência!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('selections')}
                  className="px-4 py-2 text-xs font-medium bg-emerald-800 text-white hover:bg-emerald-900 cursor-pointer whitespace-nowrap shrink-0"
                >
                  Ver Fotos Selecionadas
                </button>
              </div>
            )}

            {loadingAlbums ? (
              <p className="text-sm text-stone-500 py-8">Carregando álbuns privados...</p>
            ) : albums.length === 0 ? (
              <div className="bg-white border border-stone-200 p-10 text-center space-y-4">
                <p className="font-serif-cormorant text-2xl text-stone-900">
                  Nenhum álbum privado salvo na nuvem ainda
                </p>
                <p className="text-sm text-stone-600 max-w-md mx-auto">
                  Crie seu primeiro álbum personalizado ou salve os dois álbuns de exemplo (Clara &
                  Rafael) no banco de dados para testar a persistência real em tempo real.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleSeedCloudDemos}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Salvar Álbuns de Demonstração na Nuvem</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStartNewAlbum('proofing')}
                    className="px-5 py-2.5 text-xs font-medium border border-stone-300 text-stone-800 hover:border-stone-900 cursor-pointer"
                  >
                    Criar do zero
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {albums.map((album) => (
                  <div
                    key={album.id}
                    className="bg-white border border-stone-200 flex flex-col justify-between overflow-hidden"
                  >
                    <div>
                      <div className="aspect-[16/9] bg-stone-100 overflow-hidden relative">
                        <img
                          src={album.coverUrl}
                          alt={album.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                        {album.type === 'proofing' && album.status === 'submitted' && (
                          <div className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-emerald-700 text-white shadow-sm">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Seleção Concluída</span>
                          </div>
                        )}
                        <div className="absolute bottom-3 left-4 right-4 text-white">
                          <p className="text-[11px] opacity-85">
                            {album.type === 'proofing' ? 'Envio de Amostras' : 'Entrega Final'} ·{' '}
                            {album.status === 'submitted'
                              ? 'Seleção enviada'
                              : album.status === 'delivered'
                                ? 'Liberado'
                                : 'Aberto'}
                          </p>
                          <h3
                            className="text-2xl truncate"
                            style={{ fontFamily: getTitleFontFamily(album.themeTitleFont) }}
                          >
                            {album.title}
                          </h3>
                        </div>
                      </div>

                      <div className="p-5 space-y-2 text-xs text-stone-600">
                        <p>
                          <strong className="text-stone-900">Cliente:</strong> {album.clientName}
                        </p>
                        <p>
                          <strong className="text-stone-900">Link privado:</strong>{' '}
                          <span className="font-mono text-[11px] text-stone-500">
                            ?album={album.id}
                          </span>
                        </p>
                        <div className="flex items-center justify-between gap-2 bg-stone-50 border border-stone-200 px-3 py-2">
                          <span className="inline-flex items-center gap-1.5 text-stone-700">
                            <KeyRound className="w-3.5 h-3.5 text-stone-500" />
                            <strong className="text-stone-900">PIN:</strong>
                            <span className="font-mono text-sm font-semibold tracking-[0.22em] text-stone-950">
                              {album.accessPin || '----'}
                            </span>
                          </span>
                          {album.accessPin && (
                            <button
                              type="button"
                              onClick={() => handleCopyPinOnly(album.id, album.accessPin)}
                              className="text-[11px] underline underline-offset-4 text-stone-600 hover:text-stone-950 cursor-pointer"
                            >
                              {copiedId === `pin-${album.id}` ? 'Copiado!' : 'Copiar PIN'}
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <span
                            className="w-4 h-4 border border-stone-300 inline-block"
                            style={{ backgroundColor: album.themeBgColor }}
                            title="Cor de fundo"
                          />
                          <span
                            className="w-4 h-4 border border-stone-300 inline-block"
                            style={{ backgroundColor: album.themeAccentColor }}
                            title="Cor de destaque"
                          />
                          <span className="text-[11px] text-stone-500">
                            {album.themeTitleFont} / {album.themeBodyFont}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="px-5 pb-5 space-y-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyLinkAndPin(
                              album.id,
                              album.accessPin,
                              album.clientName,
                              album.title
                            )
                          }
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs bg-stone-900 text-white hover:bg-stone-800 cursor-pointer"
                        >
                          {copiedId === album.id ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedId === album.id ? 'Copiado!' : 'Copiar Link + PIN'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenAlbumSlug(album.id)}
                          title="Abrir álbum"
                          className="p-2 border border-stone-300 hover:border-stone-900 text-stone-700 cursor-pointer"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyLinkOnly(album.id)}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-300 text-stone-800 hover:border-stone-900 hover:text-stone-950 transition-colors cursor-pointer"
                      >
                        {copiedId === `link-${album.id}` ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" />
                        ) : (
                          <Link2 className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {copiedId === `link-${album.id}` ? 'Link copiado!' : 'Copiar só o Link'}
                        </span>
                      </button>

                      {album.type === 'delivery' && (
                        <button
                          type="button"
                          onClick={() => handleSwitchAlbumToProofing(album)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border border-stone-900 text-stone-900 hover:bg-stone-900 hover:text-white transition-colors cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Ativar Seleção do Cliente neste Link</span>
                        </button>
                      )}

                      {album.type === 'proofing' && album.status === 'submitted' && (
                        <button
                          type="button"
                          onClick={() => handleInspectClientSelection(album)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-emerald-800 text-white hover:bg-emerald-900 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Ver Fotos Selecionadas pelo Cliente</span>
                        </button>
                      )}

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => handleEditAlbum(album)}
                          className="text-xs underline underline-offset-4 text-stone-700 hover:text-stone-950 cursor-pointer"
                        >
                          Editar Álbum
                        </button>

                        {album.type === 'proofing' && (
                          <button
                            type="button"
                            onClick={() => handleInspectClientSelection(album)}
                            className="text-xs text-stone-700 hover:text-stone-950 underline underline-offset-4 cursor-pointer"
                          >
                            Ver Escolhas
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDeleteAlbum(album.id)}
                          aria-label="Excluir álbum"
                          className="p-1 text-stone-400 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 1.5: CLIENT SELECTIONS REVIEW (ALBUMS WITH SELECTED PHOTOS) */}
        {tab === 'selections' && (
          <section className="space-y-6">
            {(() => {
              const submittedProofing = albums.filter(
                (a) => a.type === 'proofing' && a.status === 'submitted'
              );
              const openProofing = albums.filter(
                (a) => a.type === 'proofing' && a.status !== 'submitted'
              );
              const activeAlbum = albums.find((a) => a.id === activeSelectionAlbumId) ?? null;
              const selectedOnly = selectionPhotos.filter((p) => p.clientSelected);
              const favoritesOnly = selectionPhotos.filter((p) => p.clientFavorite);
              const commentedCount = selectionPhotos.filter((p) => p.clientComment?.trim()).length;
              const displayedPhotos =
                selectionFilter === 'selected'
                  ? selectedOnly
                  : selectionFilter === 'favorites'
                    ? favoritesOnly
                    : selectionPhotos;

              if (submittedProofing.length === 0 && openProofing.length === 0) {
                return (
                  <div className="bg-white border border-stone-200 p-10 text-center space-y-3">
                    <p className="font-serif-cormorant text-2xl text-stone-900">
                      Nenhum álbum de amostras criado ainda
                    </p>
                    <p className="text-xs sm:text-sm text-stone-600 max-w-md mx-auto">
                      Crie um álbum de amostras, envie o link + PIN para o cliente e assim que ele
                      clicar em <strong>Concluir Seleção</strong>, as fotos escolhidas aparecerão
                      automaticamente aqui.
                    </p>
                  </div>
                );
              }

              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left Sidebar: Submitted & In-progress Proofing Albums */}
                  <aside className="lg:col-span-4 space-y-4">
                    <div className="bg-white border border-stone-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-emerald-900">
                          Seleções Concluídas ({submittedProofing.length})
                        </h2>
                        <button
                          type="button"
                          onClick={loadAlbums}
                          title="Atualizar lista"
                          className="text-xs text-stone-500 hover:text-stone-900 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Atualizar</span>
                        </button>
                      </div>

                      {submittedProofing.length === 0 ? (
                        <p className="text-xs text-stone-500 py-3">
                          Nenhum cliente clicou em “Concluir Seleção” ainda.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {submittedProofing.map((album) => {
                            const isCurrent = album.id === activeAlbum?.id;
                            return (
                              <button
                                key={album.id}
                                type="button"
                                onClick={() => handleInspectClientSelection(album)}
                                className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                                  isCurrent
                                    ? 'border-emerald-700 bg-emerald-50/70'
                                    : 'border-stone-200 hover:border-stone-500 bg-white'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-sm font-medium text-stone-900 truncate">
                                    {album.title}
                                  </p>
                                  <span className="text-[10px] font-semibold px-2 py-0.5 bg-emerald-700 text-white shrink-0">
                                    Concluída
                                  </span>
                                </div>
                                <p className="text-xs text-stone-600 mt-0.5 truncate">
                                  Cliente: {album.clientName}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {openProofing.length > 0 && (
                      <div className="bg-white border border-stone-200 p-4 space-y-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                          Aguardando cliente concluir ({openProofing.length})
                        </h3>
                        <div className="space-y-2">
                          {openProofing.map((album) => {
                            const isCurrent = album.id === activeAlbum?.id;
                            return (
                              <button
                                key={album.id}
                                type="button"
                                onClick={() => handleInspectClientSelection(album)}
                                className={`w-full text-left p-3 border transition-colors cursor-pointer ${
                                  isCurrent
                                    ? 'border-stone-900 bg-stone-50'
                                    : 'border-stone-200 hover:border-stone-500 bg-white'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-sm font-medium text-stone-900 truncate">
                                    {album.title}
                                  </p>
                                  <span className="text-[10px] px-2 py-0.5 bg-stone-200 text-stone-700 shrink-0">
                                    Em aberto
                                  </span>
                                </div>
                                <p className="text-xs text-stone-500 mt-0.5 truncate">
                                  Cliente: {album.clientName}
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </aside>

                  {/* Right Main Panel: Selected Photos of Active Album */}
                  <div className="lg:col-span-8 bg-white border border-stone-200 p-6 space-y-6">
                    {!activeAlbum ? (
                      <p className="text-sm text-stone-500 text-center py-12">
                        Selecione um álbum ao lado para visualizar as fotos escolhidas pelo cliente.
                      </p>
                    ) : (
                      <>
                        {/* Album Header + Summary Stats */}
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-stone-200 pb-5">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`text-[11px] font-medium px-2.5 py-0.5 ${
                                  activeAlbum.status === 'submitted'
                                    ? 'bg-emerald-100 text-emerald-900'
                                    : 'bg-stone-100 text-stone-700'
                                }`}
                              >
                                {activeAlbum.status === 'submitted'
                                  ? '✓ Seleção concluída pelo cliente'
                                  : 'Em andamento (cliente ainda não clicou em Concluir Seleção)'}
                              </span>
                              <span className="text-xs text-stone-500">
                                {activeAlbum.sessionCategory} · {activeAlbum.sessionDate}
                              </span>
                            </div>
                            <h2 className="font-serif-cormorant text-3xl text-stone-900">
                              {activeAlbum.title}
                            </h2>
                            <p className="text-xs text-stone-600">
                              Cliente: <strong className="text-stone-900">{activeAlbum.clientName}</strong>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              disabled={selectedOnly.length === 0}
                              onClick={() => handleCopySelectedPhotoNames(activeAlbum, selectionPhotos)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-stone-300 text-stone-800 hover:border-stone-900 disabled:opacity-40 cursor-pointer"
                            >
                              <ClipboardList className="w-3.5 h-3.5" />
                              <span>
                                {copiedNamesAlbumId === activeAlbum.id
                                  ? 'Lista copiada!'
                                  : 'Copiar lista de fotos'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={selectedOnly.length === 0}
                              onClick={() => handleConvertProofToDelivery(activeAlbum)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Gerar Álbum de Entrega ({selectedOnly.length})</span>
                            </button>

                            {activeAlbum.status === 'submitted' && (
                              <button
                                type="button"
                                onClick={() => handleReopenProofingAlbum(activeAlbum)}
                                title="Permite ao cliente alterar a seleção novamente"
                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-stone-600 hover:text-stone-950 border border-stone-200 hover:border-stone-400 cursor-pointer"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                <span>Reabrir seleção</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Stats Row */}
                        <div className="grid grid-cols-3 gap-3">
                          <div className="bg-emerald-50 border border-emerald-200 p-3.5 text-center">
                            <p className="text-2xl font-semibold text-emerald-900 tabular-nums">
                              {selectedOnly.length}
                            </p>
                            <p className="text-[11px] text-emerald-800">
                              Selecionadas (de {selectionPhotos.length})
                            </p>
                          </div>
                          <div className="bg-stone-50 border border-stone-200 p-3.5 text-center">
                            <p className="text-2xl font-semibold text-stone-900 tabular-nums">
                              {favoritesOnly.length}
                            </p>
                            <p className="text-[11px] text-stone-600">Favoritas (prioridade)</p>
                          </div>
                          <div className="bg-stone-50 border border-stone-200 p-3.5 text-center">
                            <p className="text-2xl font-semibold text-stone-900 tabular-nums">
                              {commentedCount}
                            </p>
                            <p className="text-[11px] text-stone-600">Com comentários</p>
                          </div>
                        </div>

                        {/* Filter pills */}
                        <div className="flex flex-wrap items-center gap-2">
                          {(
                            [
                              ['selected', `Somente Selecionadas (${selectedOnly.length})`],
                              ['favorites', `Favoritas (${favoritesOnly.length})`],
                              ['all', `Todas do Álbum (${selectionPhotos.length})`],
                            ] as const
                          ).map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setSelectionFilter(key)}
                              className={`px-3.5 py-1.5 text-xs border cursor-pointer transition-colors ${
                                selectionFilter === key
                                  ? 'bg-stone-900 text-white border-stone-900'
                                  : 'bg-white text-stone-700 border-stone-300 hover:border-stone-900'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>

                        {/* Selected Photos Grid */}
                        {loadingSelectionPhotos ? (
                          <div className="py-12 flex items-center justify-center gap-2 text-xs text-stone-500">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>Carregando fotos selecionadas...</span>
                          </div>
                        ) : displayedPhotos.length === 0 ? (
                          <p className="text-xs text-stone-500 text-center py-10 border border-stone-200">
                            Nenhuma fotografia marcada neste filtro.
                          </p>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                            {displayedPhotos.map((photo) => (
                              <div
                                key={photo.id}
                                className={`border overflow-hidden flex flex-col ${
                                  photo.clientSelected
                                    ? 'border-emerald-600 bg-emerald-50/20'
                                    : 'border-stone-200 bg-white'
                                }`}
                              >
                                <div className="relative aspect-[4/3] bg-stone-100 overflow-hidden">
                                  <img
                                    src={photo.url}
                                    alt={photo.title}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute bottom-2 left-2 text-[11px] bg-black/65 text-white px-2 py-0.5 tabular-nums">
                                    #{String(photo.order).padStart(2, '0')}
                                  </span>
                                  {photo.clientSelected && (
                                    <span className="absolute top-2 left-2 inline-flex items-center gap-1 text-[10px] font-semibold bg-emerald-700 text-white px-2 py-0.5">
                                      <Check className="w-3 h-3" />
                                      Escolhida
                                    </span>
                                  )}
                                  {photo.clientFavorite && (
                                    <span className="absolute top-2 right-2 p-1 bg-white/90 text-red-700">
                                      <Heart className="w-3.5 h-3.5" fill="#B91C1C" />
                                    </span>
                                  )}
                                </div>
                                <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                                  <p className="text-xs font-medium text-stone-900 truncate">
                                    {photo.title}
                                  </p>
                                  {photo.clientComment && (
                                    <p className="text-[11px] text-stone-700 bg-amber-50 border border-amber-200 px-2 py-1.5 leading-snug">
                                      “{photo.clientComment}”
                                    </p>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })()}
          </section>
        )}

        {/* TAB 2: ALBUM CREATOR / CUSTOMIZER / PHOTO & SELECTIONS MANAGER */}
        {tab === 'editor' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <form
              onSubmit={handleSaveAlbum}
              noValidate
              className="lg:col-span-7 bg-white border border-stone-200 p-6 sm:p-8 space-y-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-4">
                <h2 className="font-serif-cormorant text-2xl text-stone-900">
                  {editingAlbumId ? 'Editar Álbum Privado' : 'Novo Álbum Privado'}
                </h2>
                {editingAlbumId && (
                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleCopyLinkOnly(editingAlbumId)}
                      className="inline-flex items-center gap-1.5 text-xs text-stone-700 hover:text-stone-950 underline underline-offset-4 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      <span>
                        {copiedId === `link-${editingAlbumId}` ? 'Link copiado!' : 'Copiar só o Link'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyLinkAndPin(
                          editingAlbumId,
                          draft.accessPin,
                          draft.clientName,
                          draft.title
                        )
                      }
                      className="inline-flex items-center gap-1.5 text-xs text-stone-700 hover:text-stone-950 underline underline-offset-4 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar Link + PIN ({draft.accessPin})</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Visual 2-Card Type Selector + Status */}
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-stone-800">
                  O que o cliente fará neste link? *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        type: 'proofing',
                        status: prev.status === 'delivered' ? 'open' : prev.status,
                      }))
                    }
                    className={`text-left p-3.5 border transition-colors cursor-pointer space-y-1 ${
                      draft.type === 'proofing'
                        ? 'border-stone-950 bg-stone-900 text-white'
                        : 'border-stone-300 bg-white text-stone-800 hover:border-stone-700'
                    }`}
                  >
                    <p className="text-xs font-semibold">1ª Etapa · Seleção de Fotos</p>
                    <p
                      className={`text-[11px] leading-snug ${
                        draft.type === 'proofing' ? 'text-stone-200' : 'text-stone-500'
                      }`}
                    >
                      O cliente escolhe as fotos que gostou e clica em Concluir Seleção para
                      retornar a você editar.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        type: 'delivery',
                        status: 'delivered',
                      }))
                    }
                    className={`text-left p-3.5 border transition-colors cursor-pointer space-y-1 ${
                      draft.type === 'delivery'
                        ? 'border-stone-950 bg-stone-900 text-white'
                        : 'border-stone-300 bg-white text-stone-800 hover:border-stone-700'
                    }`}
                  >
                    <p className="text-xs font-semibold">2ª Etapa · Entrega Final</p>
                    <p
                      className={`text-[11px] leading-snug ${
                        draft.type === 'delivery' ? 'text-stone-200' : 'text-stone-500'
                      }`}
                    >
                      Fotos já editadas liberadas para o cliente baixar em resolução máxima ou ZIP.
                    </p>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-stone-700">Status do álbum</label>
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        status: e.target.value as Album['status'],
                      }))
                    }
                    className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                  >
                    <option value="open">Aberto para escolhas do cliente</option>
                    <option value="submitted">Seleção finalizada pelo cliente</option>
                    <option value="delivered">Fotos entregues</option>
                  </select>
                </div>
              </div>

              {/* Title, Client, Category, Date */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="field-title"
                    className={`block text-xs ${getLabelValidationClass('title')}`}
                  >
                    Título do álbum *
                  </label>
                  <input
                    id="field-title"
                    type="text"
                    required
                    aria-invalid={Boolean(fieldErrors.title)}
                    value={draft.title}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, title: e.target.value }));
                      clearFieldError('title');
                    }}
                    placeholder="Ex.: Beatriz & Mateus"
                    className={`w-full px-3 py-2 text-sm border transition-colors ${getInputValidationClass('title')}`}
                  />
                  {fieldErrors.title && (
                    <p className="text-xs text-red-600 font-medium">{fieldErrors.title}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="field-clientName"
                    className={`block text-xs ${getLabelValidationClass('clientName')}`}
                  >
                    Nome do cliente *
                  </label>
                  <input
                    id="field-clientName"
                    type="text"
                    required
                    aria-invalid={Boolean(fieldErrors.clientName)}
                    value={draft.clientName}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, clientName: e.target.value }));
                      clearFieldError('clientName');
                    }}
                    placeholder="Ex.: Beatriz e Mateus"
                    className={`w-full px-3 py-2 text-sm border transition-colors ${getInputValidationClass('clientName')}`}
                  />
                  {fieldErrors.clientName && (
                    <p className="text-xs text-red-600 font-medium">{fieldErrors.clientName}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="field-sessionCategory"
                    className={`block text-xs ${getLabelValidationClass('sessionCategory')}`}
                  >
                    Segmento *
                  </label>
                  <input
                    id="field-sessionCategory"
                    type="text"
                    required
                    aria-invalid={Boolean(fieldErrors.sessionCategory)}
                    value={draft.sessionCategory}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, sessionCategory: e.target.value }));
                      clearFieldError('sessionCategory');
                    }}
                    placeholder="Casal, Gestante, Moda..."
                    className={`w-full px-3 py-2 text-sm border transition-colors ${getInputValidationClass('sessionCategory')}`}
                  />
                  {fieldErrors.sessionCategory && (
                    <p className="text-xs text-red-600 font-medium">{fieldErrors.sessionCategory}</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label
                    htmlFor="field-sessionDate"
                    className={`block text-xs ${getLabelValidationClass('sessionDate')}`}
                  >
                    Data do ensaio *
                  </label>
                  <input
                    id="field-sessionDate"
                    type="text"
                    required
                    aria-invalid={Boolean(fieldErrors.sessionDate)}
                    value={draft.sessionDate}
                    onChange={(e) => {
                      setDraft((prev) => ({ ...prev, sessionDate: e.target.value }));
                      clearFieldError('sessionDate');
                    }}
                    placeholder="Dezembro 2026"
                    className={`w-full px-3 py-2 text-sm border transition-colors ${getInputValidationClass('sessionDate')}`}
                  />
                  {fieldErrors.sessionDate && (
                    <p className="text-xs text-red-600 font-medium">{fieldErrors.sessionDate}</p>
                  )}
                </div>
              </div>

              {/* 4-digit Client Access PIN */}
              <div
                className={`p-4 space-y-2.5 border transition-colors ${
                  fieldErrors.accessPin
                    ? 'bg-red-50/50 border-red-400'
                    : 'bg-stone-50 border-stone-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="field-accessPin"
                    className={`flex items-center gap-1.5 text-xs ${
                      fieldErrors.accessPin ? 'text-red-700 font-semibold' : 'text-stone-800 font-semibold'
                    }`}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>PIN de acesso do cliente (4 dígitos) *</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, accessPin: generateRandomPin() }));
                      clearFieldError('accessPin');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-stone-700 hover:text-stone-950 underline underline-offset-4 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Gerar novo PIN aleatório</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    id="field-accessPin"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    pattern="\d{4}"
                    required
                    aria-invalid={Boolean(fieldErrors.accessPin)}
                    value={draft.accessPin}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                      setDraft((prev) => ({ ...prev, accessPin: digits }));
                      clearFieldError('accessPin');
                    }}
                    placeholder="0000"
                    className={`w-36 px-3.5 py-2 text-center font-mono text-base font-semibold tracking-[0.35em] border transition-colors ${getInputValidationClass('accessPin')}`}
                  />
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Gerado automaticamente junto com o link privado. Ao clicar em{' '}
                    <strong className="text-stone-700">Copiar Link + PIN</strong>, os dois já vão
                    prontos para enviar ao cliente.
                  </p>
                </div>
                {fieldErrors.accessPin && (
                  <p className="text-xs text-red-600 font-medium">{fieldErrors.accessPin}</p>
                )}
              </div>

              {/* Cover URL + Direct Upload + Google Drive + Quick Picker */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="field-coverUrl"
                    className={`block text-xs ${getLabelValidationClass('coverUrl')}`}
                  >
                    Foto de capa horizontal *
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={coverFileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleLocalCoverSelected(e.target.files)}
                    />
                    <button
                      type="button"
                      disabled={uploadingCover}
                      onClick={() => coverFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                    >
                      {uploadingCover ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingCover ? 'Enviando...' : 'Upload PC / Celular'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDriveModalMode('cover')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-stone-900 text-stone-900 hover:bg-stone-900 hover:text-white transition-colors cursor-pointer"
                    >
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Google Drive</span>
                    </button>
                  </div>
                </div>

                {draft.coverUrl && (
                  <div className="flex items-center gap-3 p-2 border border-stone-200 bg-stone-50">
                    <img
                      src={draft.coverUrl}
                      alt="Prévia da capa"
                      referrerPolicy="no-referrer"
                      className="w-24 h-14 object-cover bg-stone-200 shrink-0"
                    />
                    <p className="text-[11px] text-stone-600 truncate flex-1">
                      {draft.coverUrl.startsWith('data:image/')
                        ? 'Imagem enviada do dispositivo / Google Drive pronta para salvar.'
                        : draft.coverUrl}
                    </p>
                  </div>
                )}

                <input
                  id="field-coverUrl"
                  type="text"
                  aria-invalid={Boolean(fieldErrors.coverUrl)}
                  value={draft.coverUrl.startsWith('data:image/') ? '' : draft.coverUrl}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, coverUrl: e.target.value }));
                    clearFieldError('coverUrl');
                  }}
                  placeholder={
                    draft.coverUrl.startsWith('data:image/')
                      ? 'Capa carregada por upload (cole uma URL aqui apenas se quiser substituir)'
                      : 'Ou cole uma URL de imagem / link do Google Drive...'
                  }
                  className={`w-full px-3 py-2 text-sm border transition-colors ${getInputValidationClass('coverUrl')}`}
                />
                {fieldErrors.coverUrl && (
                  <p className="text-xs text-red-600 font-medium">{fieldErrors.coverUrl}</p>
                )}

                <div className="flex flex-wrap gap-2">
                  {CURATED_PHOTO_LIBRARY.map((item) => (
                    <button
                      key={item.url}
                      type="button"
                      onClick={() => {
                        setDraft((prev) => ({ ...prev, coverUrl: item.url }));
                        clearFieldError('coverUrl');
                      }}
                      className="text-[11px] px-2.5 py-1 border border-stone-200 hover:border-stone-900 cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Welcome text */}
              <div className="space-y-1.5">
                <label
                  htmlFor="field-welcomeText"
                  className={`block text-xs ${getLabelValidationClass('welcomeText')}`}
                >
                  Texto de boas-vindas personalizado *
                </label>
                <textarea
                  id="field-welcomeText"
                  rows={4}
                  aria-invalid={Boolean(fieldErrors.welcomeText)}
                  value={draft.welcomeText}
                  onChange={(e) => {
                    setDraft((prev) => ({ ...prev, welcomeText: e.target.value }));
                    clearFieldError('welcomeText');
                  }}
                  className={`w-full px-3 py-2 text-sm border resize-y transition-colors ${getInputValidationClass('welcomeText')}`}
                />
                {fieldErrors.welcomeText && (
                  <p className="text-xs text-red-600 font-medium">{fieldErrors.welcomeText}</p>
                )}
              </div>

              {/* 5-Second Fullscreen Intro / Selfie Video */}
              <div className="border-t border-stone-200 pt-5 space-y-4">
                <h3 className="text-xs font-semibold tracking-wide uppercase text-stone-700 flex items-center gap-2">
                  <Video className="w-4 h-4" />
                  <span>Abertura em Tela Cheia (5 segundos ou Vídeo Selfie)</span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs text-stone-600">Estilo da abertura</label>
                    <select
                      value={draft.introType}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, introType: e.target.value as IntroType }))
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                    >
                      <option value="cinematic">Animação Cinematográfica com Capa (5s)</option>
                      <option value="minimal">Clássico Minimalista Caligráfico (5s)</option>
                      <option value="video">Vídeo Selfie do Fotógrafo</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="field-introDuration"
                      className={`block text-xs ${
                        fieldErrors.introDuration ? 'text-red-700 font-semibold' : 'text-stone-600'
                      }`}
                    >
                      Duração (segundos)
                    </label>
                    <input
                      id="field-introDuration"
                      type="number"
                      min={3}
                      max={15}
                      aria-invalid={Boolean(fieldErrors.introDuration)}
                      value={draft.introDuration}
                      onChange={(e) => {
                        setDraft((prev) => ({ ...prev, introDuration: Number(e.target.value) }));
                        clearFieldError('introDuration');
                      }}
                      className={`w-full px-3 py-2 text-sm border transition-colors ${getInputValidationClass('introDuration')}`}
                    />
                    {fieldErrors.introDuration && (
                      <p className="text-xs text-red-600 font-medium">{fieldErrors.introDuration}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    value={draft.introHeadline}
                    onChange={(e) => setDraft((prev) => ({ ...prev, introHeadline: e.target.value }))}
                    placeholder="Título na abertura (ex.: Beatriz & Mateus)"
                    className="w-full px-3 py-2 text-sm border border-stone-300"
                  />
                  <input
                    type="text"
                    value={draft.introSubheadline}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, introSubheadline: e.target.value }))
                    }
                    placeholder="Frase complementar da abertura"
                    className="w-full px-3 py-2 text-sm border border-stone-300"
                  />
                </div>

                {draft.introType === 'video' && (
                  <div className="space-y-3 bg-stone-50 p-4 border border-stone-200">
                    <label className="block text-xs text-stone-700">
                      Link de vídeo MP4/WebM ou grave um vídeo selfie agora (5s):
                    </label>
                    <input
                      type="text"
                      value={draft.introVideoUrl}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, introVideoUrl: e.target.value }))
                      }
                      placeholder="https://.../video-selfie.mp4"
                      className="w-full px-3 py-2 text-xs border border-stone-300 bg-white"
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={recordingSelfie}
                        onClick={handleStartSelfieRecording}
                        className="inline-flex items-center gap-2 px-3.5 py-2 text-xs bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>
                          {recordingSelfie
                            ? `Gravando vídeo selfie (${selfieSecondsLeft}s)...`
                            : 'Gravar Vídeo Selfie de 5s'}
                        </span>
                      </button>
                    </div>
                    {recordingSelfie && (
                      <video
                        ref={liveVideoRef}
                        muted
                        playsInline
                        className="w-full max-w-xs aspect-video bg-black object-cover"
                      />
                    )}
                    {selfiePreviewUrl && !recordingSelfie && (
                      <video
                        src={selfiePreviewUrl}
                        controls
                        className="w-full max-w-xs aspect-video bg-black object-cover"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Music Player Settings */}
              <div className="border-t border-stone-200 pt-5 space-y-4">
                <h3 className="text-xs font-semibold tracking-wide uppercase text-stone-700">
                  Música do Álbum
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <select
                    value={draft.musicPreset}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, musicPreset: e.target.value as MusicPreset }))
                    }
                    className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                  >
                    {(Object.keys(MUSIC_PRESET_LABELS) as MusicPreset[]).map((key) => (
                      <option key={key} value={key}>
                        {MUSIC_PRESET_LABELS[key]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={draft.musicTitle}
                    onChange={(e) => setDraft((prev) => ({ ...prev, musicTitle: e.target.value }))}
                    placeholder="Nome exibido no player"
                    className="w-full px-3 py-2 text-sm border border-stone-300"
                  />
                </div>
                {draft.musicPreset === 'custom-url' && (
                  <div className="space-y-1">
                    <input
                      id="field-musicUrl"
                      type="text"
                      aria-invalid={Boolean(fieldErrors.musicUrl)}
                      value={draft.musicUrl}
                      onChange={(e) => {
                        setDraft((prev) => ({ ...prev, musicUrl: e.target.value }));
                        clearFieldError('musicUrl');
                      }}
                      placeholder="https://.../musica-do-ensaio.mp3"
                      className={`w-full px-3 py-2 text-sm border transition-colors ${getInputValidationClass('musicUrl')}`}
                    />
                    {fieldErrors.musicUrl && (
                      <p className="text-xs text-red-600 font-medium">{fieldErrors.musicUrl}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Colors & Fonts Customizer */}
              <div className="border-t border-stone-200 pt-5 space-y-4">
                <h3 className="text-xs font-semibold tracking-wide uppercase text-stone-700 flex items-center gap-2">
                  <Palette className="w-4 h-4" />
                  <span>Personalização de Cores e Fontes deste Álbum</span>
                </h3>

                {/* Quick Theme Presets */}
                <div className="space-y-2">
                  <p className="text-xs text-stone-600">
                    Temas prontos (clique para aplicar cores e fontes):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {THEME_PRESETS.map((preset) => {
                      const isActive =
                        draft.themeBgColor.toLowerCase() === preset.bgColor.toLowerCase() &&
                        draft.themeAccentColor.toLowerCase() === preset.accentColor.toLowerCase() &&
                        draft.themeTextColor.toLowerCase() === preset.textColor.toLowerCase();
                      return (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              themeBgColor: preset.bgColor,
                              themeTextColor: preset.textColor,
                              themeAccentColor: preset.accentColor,
                              themeTitleFont: preset.titleFont,
                              themeBodyFont: preset.bodyFont,
                            }))
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs border transition-colors cursor-pointer ${
                            isActive
                              ? 'border-stone-950 bg-stone-900 text-white'
                              : 'border-stone-200 bg-white text-stone-800 hover:border-stone-900'
                          }`}
                        >
                          <span
                            className="w-3 h-3 border border-stone-300 shrink-0"
                            style={{ backgroundColor: preset.bgColor }}
                          />
                          <span
                            className="w-3 h-3 border border-stone-300 shrink-0"
                            style={{ backgroundColor: preset.textColor }}
                          />
                          <span
                            className="w-3 h-3 shrink-0"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                          <span>{preset.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <label className="space-y-1 text-xs text-stone-600">
                    <span>Cor de fundo</span>
                    <input
                      type="color"
                      value={draft.themeBgColor}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, themeBgColor: e.target.value }))
                      }
                      className="block w-full h-9 border border-stone-300 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-stone-600">
                    <span>Cor do texto</span>
                    <input
                      type="color"
                      value={draft.themeTextColor}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, themeTextColor: e.target.value }))
                      }
                      className="block w-full h-9 border border-stone-300 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1 text-xs text-stone-600">
                    <span>Cor de destaque</span>
                    <input
                      type="color"
                      value={draft.themeAccentColor}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, themeAccentColor: e.target.value }))
                      }
                      className="block w-full h-9 border border-stone-300 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="block text-xs text-stone-600">Fonte dos títulos</label>
                    <select
                      value={draft.themeTitleFont}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          themeTitleFont: e.target.value as TitleFontOption,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                    >
                      {TITLE_FONT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs text-stone-600">Fonte dos textos gerais</label>
                    <select
                      value={draft.themeBodyFont}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          themeBodyFont: e.target.value as BodyFontOption,
                        }))
                      }
                      className="w-full px-3 py-2 text-sm border border-stone-300 bg-white"
                    >
                      {BODY_FONT_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Live Theme Preview Box */}
                <div
                  className="p-6 border text-center space-y-2"
                  style={{
                    backgroundColor: draft.themeBgColor,
                    color: draft.themeTextColor,
                    borderColor: `${draft.themeTextColor}22`,
                    fontFamily: getBodyFontFamily(draft.themeBodyFont),
                  }}
                >
                  <p className="text-[11px] uppercase tracking-widest opacity-60">
                    Prévia visual do álbum
                  </p>
                  <p
                    className="text-4xl"
                    style={{ fontFamily: getTitleFontFamily(draft.themeTitleFont) }}
                  >
                    {draft.title || 'Título do Ensaio'}
                  </p>
                  <p className="text-xs opacity-80">
                    Assim ficarão as cores e tipografias na página exclusiva do cliente.
                  </p>
                  <span
                    className="inline-block mt-2 px-4 py-1.5 text-[11px] text-white"
                    style={{ backgroundColor: draft.themeAccentColor }}
                  >
                    Botão em destaque
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={savingAlbum}
                className="w-full py-3 text-xs font-medium tracking-wide bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
              >
                {savingAlbum
                  ? 'Salvando álbum...'
                  : editingAlbumId
                    ? 'Salvar alterações do álbum'
                    : 'Criar álbum privado e gerar link'}
              </button>
            </form>

            {/* Right Column: Photos Manager & Client Selections Viewer */}
            <div className="lg:col-span-5 bg-white border border-stone-200 p-6 space-y-6">
              <div>
                <h3 className="font-serif-cormorant text-2xl text-stone-900">
                  Fotografias & Escolhas do Cliente
                </h3>
                <p className="text-xs text-stone-500 mt-1">
                  Adicione fotos, marque suas indicações com o ícone da câmera e visualize tudo que
                  o cliente escolheu ou comentou.
                </p>
              </div>

              {/* Add Photo Controls: Multi-file Upload (PC/Phone) + Google Drive + Manual URL */}
              <div className="space-y-3">
                <input
                  ref={photoFileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleLocalPhotosSelected(e.target.files)}
                />

                {/* Drag & Drop + Primary Upload Buttons */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverPhotos(true);
                  }}
                  onDragLeave={() => setDragOverPhotos(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOverPhotos(false);
                    if (e.dataTransfer.files?.length) {
                      handleLocalPhotosSelected(e.dataTransfer.files);
                    }
                  }}
                  className={`border-2 border-dashed p-5 text-center space-y-3 transition-colors ${
                    dragOverPhotos
                      ? 'border-stone-900 bg-stone-100'
                      : 'border-stone-300 bg-stone-50'
                  }`}
                >
                  <div className="flex flex-col items-center gap-1.5">
                    <ImagePlus className="w-6 h-6 text-stone-600" />
                    <p className="text-xs font-medium text-stone-800">
                      Envie várias imagens de uma só vez
                    </p>
                    <p className="text-[11px] text-stone-500">
                      Arraste e solte aqui, escolha direto do computador/celular ou importe do Google
                      Drive.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={Boolean(uploadingPhotos)}
                      onClick={() => photoFileInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>Computador / Celular</span>
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(uploadingPhotos)}
                      onClick={() => setDriveModalMode('photos')}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium border border-stone-900 bg-white text-stone-900 hover:bg-stone-900 hover:text-white transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Cloud className="w-4 h-4 shrink-0" />
                      <span>Google Drive</span>
                    </button>
                  </div>

                  {uploadingPhotos && (
                    <div className="space-y-1.5 pt-2">
                      <div className="flex items-center justify-center gap-2 text-xs text-stone-700 font-medium">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>
                          {uploadingPhotos.label} ({uploadingPhotos.current}/{uploadingPhotos.total})
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-stone-200 overflow-hidden">
                        <div
                          className="h-full bg-stone-900 transition-all duration-200"
                          style={{
                            width: `${Math.round(
                              (uploadingPhotos.current / Math.max(1, uploadingPhotos.total)) * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Secondary manual URL / curated library */}
                <details className="border border-stone-200 bg-stone-50">
                  <summary className="px-4 py-2.5 text-xs font-medium text-stone-700 cursor-pointer select-none">
                    Ou adicionar por link (URL) / biblioteca de exemplo
                  </summary>
                  <div className="px-4 pb-4 pt-2 space-y-2.5 border-t border-stone-200">
                    <input
                      type="text"
                      value={newPhotoTitle}
                      onChange={(e) => setNewPhotoTitle(e.target.value)}
                      placeholder="Nome da foto (ex.: TC_0412)"
                      className="w-full px-3 py-2 text-xs border border-stone-300 bg-white"
                    />
                    <input
                      type="text"
                      value={newPhotoUrl}
                      onChange={(e) => setNewPhotoUrl(e.target.value)}
                      placeholder="URL da imagem ou link compartilhado do Google Drive"
                      className="w-full px-3 py-2 text-xs border border-stone-300 bg-white"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {CURATED_PHOTO_LIBRARY.map((p) => (
                        <button
                          key={p.url}
                          type="button"
                          onClick={() => {
                            setNewPhotoUrl(p.url);
                            setNewPhotoAspect(p.aspect);
                          }}
                          className="text-[11px] px-2 py-1 border border-stone-300 bg-white hover:border-stone-900 cursor-pointer"
                        >
                          {p.label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleAddPhoto}
                      className="w-full py-2 text-xs font-medium bg-stone-800 text-white hover:bg-stone-900 cursor-pointer"
                    >
                      + Adicionar por link
                    </button>
                  </div>
                </details>
              </div>

              <div className="flex items-center justify-between text-xs text-stone-600 border-b border-stone-100 pb-2">
                <span>
                  <strong className="text-stone-900">{editingPhotos.length}</strong> fotografia(s) no
                  álbum
                </span>
                <span className="inline-flex items-center gap-1 text-amber-800">
                  <Camera className="w-3.5 h-3.5" />
                  <strong>{editingPhotos.filter((p) => p.photographerPick).length}</strong> sugerida(s)
                </span>
              </div>

              {/* Photos List */}
              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {editingPhotos.length === 0 ? (
                  <p className="text-xs text-stone-500 text-center py-8">
                    Nenhuma foto adicionada ainda. Ao criar um novo álbum sem fotos manuais, 3 fotos
                    iniciais do estúdio serão incluídas automaticamente para você testar.
                  </p>
                ) : (
                  editingPhotos.map((photo) => (
                    <div
                      key={photo.id}
                      className="border border-stone-200 p-3 flex gap-3 items-start"
                    >
                      <img
                        src={photo.url}
                        alt={photo.title}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 object-cover bg-stone-100 shrink-0"
                      />
                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-medium text-stone-900 truncate">
                            {photo.title}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleRemovePhoto(photo)}
                            aria-label="Remover foto"
                            className="text-stone-400 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => handleTogglePhotographerPickInStudio(photo)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 border cursor-pointer transition-colors ${
                              photo.photographerPick
                                ? 'bg-amber-600 text-white border-amber-700'
                                : 'border-stone-300 text-stone-600 hover:border-stone-900'
                            }`}
                          >
                            <Camera className="w-3 h-3" />
                            <span>
                              {photo.photographerPick
                                ? 'Sugerida pelo fotógrafo'
                                : 'Marcar como sugerida'}
                            </span>
                          </button>

                          {photo.clientSelected && (
                            <span className="text-emerald-800 font-medium">✓ Escolhida</span>
                          )}
                          {photo.clientFavorite && (
                            <span className="inline-flex items-center gap-0.5 text-red-700 font-medium">
                              <Heart className="w-3 h-3" fill="#B91C1C" /> Favorita
                            </span>
                          )}
                        </div>

                        {photo.clientComment && (
                          <p className="text-[11px] text-stone-600 bg-stone-50 px-2 py-1 border border-stone-100">
                            Comentário do cliente: “{photo.clientComment}”
                          </p>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: STUDIO PROFILE EDITOR (ABOUT, CONTACT, PORTFOLIO, TIPS) */}
        {tab === 'profile' && (
          <form
            onSubmit={handleSaveProfile}
            className="bg-white border border-stone-200 p-6 sm:p-8 max-w-3xl space-y-6"
          >
            <h2 className="font-serif-cormorant text-2xl text-stone-900">
              Editar Conteúdo do Menu Fixo
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-700">Nome do Fotógrafo</label>
                <input
                  type="text"
                  value={profileDraft.photographerName}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, photographerName: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-stone-300"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-700">Foto (URL)</label>
                <input
                  type="text"
                  value={profileDraft.aboutPhotoUrl}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, aboutPhotoUrl: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-stone-300"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-700">Frase de destaque</label>
              <input
                type="text"
                value={profileDraft.aboutHeadline}
                onChange={(e) =>
                  setProfileDraft((p) => ({ ...p, aboutHeadline: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-stone-300"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-stone-700">
                Apresentação (Sobre o Fotógrafo)
              </label>
              <textarea
                rows={5}
                value={profileDraft.aboutBio}
                onChange={(e) => setProfileDraft((p) => ({ ...p, aboutBio: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-stone-300"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-stone-200">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-700">
                  WhatsApp (somente números com DDI)
                </label>
                <input
                  type="text"
                  value={profileDraft.whatsappNumber}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, whatsappNumber: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-stone-300"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-700">Instagram</label>
                <input
                  type="text"
                  value={profileDraft.instagramHandle}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, instagramHandle: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-stone-300"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-700">E-mail de contato</label>
                <input
                  type="text"
                  value={profileDraft.contactEmail}
                  onChange={(e) =>
                    setProfileDraft((p) => ({ ...p, contactEmail: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm border border-stone-300"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-stone-700">Cidade / Atendimento</label>
                <input
                  type="text"
                  value={profileDraft.city}
                  onChange={(e) => setProfileDraft((p) => ({ ...p, city: e.target.value }))}
                  className="w-full px-3 py-2 text-sm border border-stone-300"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="px-6 py-3 text-xs font-medium bg-stone-900 text-white hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
            >
              {savingProfile ? 'Salvando...' : 'Salvar informações do estúdio'}
            </button>
          </form>
        )}
      </div>

      <GoogleDriveModal
        isOpen={driveModalMode !== null}
        mode={driveModalMode ?? 'photos'}
        onClose={() => setDriveModalMode(null)}
        onImport={handleDriveImport}
      />
    </div>
  );
};
