import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_STUDIO_PROFILE,
  DEMO_DELIVERY_ALBUM,
  DEMO_DELIVERY_PHOTOS,
  DEMO_PROOFING_ALBUM,
  DEMO_PROOFING_PHOTOS,
} from '../data/defaults';
import {
  Album,
  AlbumPhoto,
  Review,
  SCHEMA_LIMITS,
  StudioProfile,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { convertDriveLinkToDirectImageUrl } from './imageUpload';

function trimTo(val: string | undefined | null, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function sanitizeImageUrl(val: string | undefined | null): string {
  const clean = (val ?? '').trim();
  if (!clean) return '';
  if (clean.startsWith('data:image/')) {
    return clean.slice(0, SCHEMA_LIMITS.IMAGE_DATA_URL_MAX);
  }
  return convertDriveLinkToDirectImageUrl(clean).slice(0, SCHEMA_LIMITS.URL_MAX);
}

function sanitizeHex(val: string | undefined | null, fallback: string): string {
  const clean = (val ?? '').trim();
  return SCHEMA_LIMITS.HEX_COLOR_PATTERN.test(clean) ? clean : fallback;
}

export function generateRandomPin(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(buf[0] % 10000).padStart(4, '0');
  }
  return String(Math.floor(Math.random() * 10000)).padStart(4, '0');
}

export function sanitizeAccessPin(val: string | undefined | null): string {
  const digits = (val ?? '').replace(/\D/g, '').slice(0, 4);
  return SCHEMA_LIMITS.PIN_PATTERN.test(digits) ? digits : generateRandomPin();
}

export function sanitizeSlug(raw: string): string {
  const normalized = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  const suffix = Math.random().toString(36).slice(2, 7);
  return normalized ? `${normalized}-${suffix}` : `album-${suffix}`;
}

export function createSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`;
}

export function formatFirestoreDate(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    });
  }
  return 'Recentemente';
}

// ---------------------------------------------------------------------------
// Private Album Fetching (Client via exact link slug)
// ---------------------------------------------------------------------------
export async function fetchAlbumById(albumId: string): Promise<Album | null> {
  if (!SCHEMA_LIMITS.ID_PATTERN.test(albumId)) {
    return null;
  }
  const path = `albums/${albumId}`;
  try {
    const snap = await getDoc(doc(db, 'albums', albumId));
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<Album, 'id'>), isDemo: false };
    }
    // Fallback to built-in demo showcases if not yet persisted to Firestore
    if (albumId === DEMO_PROOFING_ALBUM.id) return DEMO_PROOFING_ALBUM;
    if (albumId === DEMO_DELIVERY_ALBUM.id) return DEMO_DELIVERY_ALBUM;
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAlbumPhotos(albumId: string, isDemo?: boolean): Promise<AlbumPhoto[]> {
  if (isDemo) {
    if (albumId === DEMO_PROOFING_ALBUM.id) return DEMO_PROOFING_PHOTOS;
    if (albumId === DEMO_DELIVERY_ALBUM.id) return DEMO_DELIVERY_PHOTOS;
    return [];
  }
  if (!SCHEMA_LIMITS.ID_PATTERN.test(albumId)) {
    return [];
  }
  const path = `albums/${albumId}/photos`;
  try {
    const q = query(
      collection(db, 'albums', albumId, 'photos'),
      where('albumId', '==', albumId),
      limit(150)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AlbumPhoto, 'id'>),
    }));
    return items.sort((a, b) => a.order - b.order);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ---------------------------------------------------------------------------
// Client Proofing Actions (Strict field-scoped updates on OPEN proofing albums)
// ---------------------------------------------------------------------------
export async function updateClientPhotoFeedback(
  albumId: string,
  photoId: string,
  patch: {
    clientSelected?: boolean;
    clientFavorite?: boolean;
    clientComment?: string;
  }
): Promise<void> {
  const path = `albums/${albumId}/photos/${photoId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (typeof patch.clientSelected === 'boolean') {
    payload.clientSelected = patch.clientSelected;
  }
  if (typeof patch.clientFavorite === 'boolean') {
    payload.clientFavorite = patch.clientFavorite;
  }
  if (typeof patch.clientComment === 'string') {
    payload.clientComment = patch.clientComment.slice(0, SCHEMA_LIMITS.CLIENT_COMMENT_MAX);
  }
  try {
    await updateDoc(doc(db, 'albums', albumId, 'photos', photoId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitClientProofingSelection(albumId: string): Promise<void> {
  const path = `albums/${albumId}`;
  try {
    await updateDoc(doc(db, 'albums', albumId), {
      status: 'submitted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Reviews (Public read & client creation with mandatory clientName)
// ---------------------------------------------------------------------------
export async function fetchReviews(): Promise<Review[]> {
  const path = 'reviews';
  try {
    const q = query(
      collection(db, 'reviews'),
      where('isPublished', '==', true),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Omit<Review, 'id'>;
      return {
        id: d.id,
        ...data,
        displayDate: formatFirestoreDate(data.createdAt),
      };
    });
  } catch (error) {
    // Fallback without orderBy index if composite index is still building
    try {
      const fallbackQ = query(
        collection(db, 'reviews'),
        where('isPublished', '==', true),
        limit(50)
      );
      const snap = await getDocs(fallbackQ);
      return snap.docs
        .map((d) => {
          const data = d.data() as Omit<Review, 'id'>;
          return {
            id: d.id,
            ...data,
            displayDate: formatFirestoreDate(data.createdAt),
          };
        })
        .sort((a, b) => {
          const tA = a.createdAt instanceof Timestamp ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt instanceof Timestamp ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, path);
    }
  }
}

export async function createReview(input: {
  clientName: string;
  sessionType: string;
  rating: number;
  comment: string;
}): Promise<Review> {
  const clientName = trimTo(input.clientName, SCHEMA_LIMITS.REVIEW_NAME_MAX);
  const sessionType = trimTo(input.sessionType || 'Ensaio Fotográfico', SCHEMA_LIMITS.CATEGORY_MAX);
  const comment = trimTo(input.comment, SCHEMA_LIMITS.REVIEW_COMMENT_MAX);
  const rating = Math.min(5, Math.max(1, Math.round(input.rating)));

  if (clientName.length < SCHEMA_LIMITS.REVIEW_NAME_MIN) {
    throw new Error('Por favor, informe seu nome completo (mínimo 2 caracteres).');
  }
  if (comment.length < SCHEMA_LIMITS.REVIEW_COMMENT_MIN) {
    throw new Error('Por favor, escreva um breve comentário (mínimo 5 caracteres).');
  }

  const reviewId = createSafeId('rev');
  const path = `reviews/${reviewId}`;
  try {
    await setDoc(doc(db, 'reviews', reviewId), {
      clientName,
      sessionType,
      rating,
      comment,
      isPublished: true,
      createdAt: serverTimestamp(),
    });
    return {
      id: reviewId,
      clientName,
      sessionType,
      rating,
      comment,
      isPublished: true,
      displayDate: 'Agora mesmo',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteReviewAdmin(reviewId: string): Promise<void> {
  const path = `reviews/${reviewId}`;
  try {
    await deleteDoc(doc(db, 'reviews', reviewId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Studio Profile (About, Contact, Portfolio, Tips)
// ---------------------------------------------------------------------------
export async function fetchStudioProfile(): Promise<StudioProfile> {
  const path = 'studioProfile/main';
  try {
    const snap = await getDoc(doc(db, 'studioProfile', 'main'));
    if (snap.exists()) {
      return snap.data() as StudioProfile;
    }
    return DEFAULT_STUDIO_PROFILE;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveStudioProfile(profile: StudioProfile): Promise<void> {
  const path = 'studioProfile/main';
  const payload = {
    photographerName: trimTo(profile.photographerName, 100) || 'Thiago Carvalho',
    aboutPhotoUrl: trimTo(profile.aboutPhotoUrl, SCHEMA_LIMITS.URL_MAX) || DEFAULT_STUDIO_PROFILE.aboutPhotoUrl,
    aboutHeadline: trimTo(profile.aboutHeadline, 160) || DEFAULT_STUDIO_PROFILE.aboutHeadline,
    aboutBio: trimTo(profile.aboutBio, SCHEMA_LIMITS.BIO_MAX) || DEFAULT_STUDIO_PROFILE.aboutBio,
    whatsappNumber: trimTo(profile.whatsappNumber, 30),
    whatsappMessage: trimTo(profile.whatsappMessage, 300),
    instagramHandle: trimTo(profile.instagramHandle, 60),
    contactEmail: trimTo(profile.contactEmail, 120),
    city: trimTo(profile.city, 100),
    portfolioItems: profile.portfolioItems.slice(0, SCHEMA_LIMITS.PORTFOLIO_MAX),
    tips: profile.tips.slice(0, SCHEMA_LIMITS.TIPS_MAX),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'studioProfile', 'main'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Photographer Admin Operations
// ---------------------------------------------------------------------------
export async function listAdminAlbums(): Promise<Album[]> {
  const path = 'albums';
  try {
    const q = query(collection(db, 'albums'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Album, 'id'>),
        isDemo: false,
      }))
      .sort((a, b) => {
        const tA = a.updatedAt instanceof Timestamp ? a.updatedAt.toMillis() : 0;
        const tB = b.updatedAt instanceof Timestamp ? b.updatedAt.toMillis() : 0;
        return tB - tA;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAlbumAdmin(
  albumInput: Omit<Album, 'id' | 'createdAt' | 'updatedAt' | 'isDemo'>,
  initialPhotos: Omit<AlbumPhoto, 'id' | 'albumId' | 'createdAt' | 'updatedAt'>[],
  customSlug?: string
): Promise<string> {
  const albumId =
    customSlug && SCHEMA_LIMITS.ID_PATTERN.test(customSlug)
      ? customSlug
      : sanitizeSlug(`${albumInput.clientName}-${albumInput.type === 'proofing' ? 'amostras' : 'entrega'}`);

  const albumPath = `albums/${albumId}`;
  const albumData = {
    title: trimTo(albumInput.title, SCHEMA_LIMITS.ALBUM_TITLE_MAX) || 'Novo Álbum',
    clientName: trimTo(albumInput.clientName, SCHEMA_LIMITS.CLIENT_NAME_MAX) || 'Cliente',
    type: albumInput.type,
    status: albumInput.type === 'delivery' ? 'delivered' : 'open',
    sessionCategory: trimTo(albumInput.sessionCategory, SCHEMA_LIMITS.CATEGORY_MAX) || 'Ensaio',
    sessionDate: trimTo(albumInput.sessionDate, SCHEMA_LIMITS.DATE_MAX) || '2026',
    coverUrl: sanitizeImageUrl(albumInput.coverUrl),
    welcomeText: trimTo(albumInput.welcomeText, SCHEMA_LIMITS.WELCOME_MAX) || 'Bem-vindo à sua galeria privada.',
    introType: albumInput.introType,
    introDuration: Math.min(15, Math.max(3, Number(albumInput.introDuration) || 5)),
    introHeadline: trimTo(albumInput.introHeadline, SCHEMA_LIMITS.INTRO_HEADLINE_MAX),
    introSubheadline: trimTo(albumInput.introSubheadline, SCHEMA_LIMITS.INTRO_SUBHEADLINE_MAX),
    introVideoUrl: trimTo(albumInput.introVideoUrl, SCHEMA_LIMITS.URL_MAX),
    musicTitle: trimTo(albumInput.musicTitle, SCHEMA_LIMITS.MUSIC_TITLE_MAX),
    musicPreset: albumInput.musicPreset,
    musicUrl: trimTo(albumInput.musicUrl, SCHEMA_LIMITS.URL_MAX),
    themeBgColor: sanitizeHex(albumInput.themeBgColor, '#FFFFFF'),
    themeTextColor: sanitizeHex(albumInput.themeTextColor, '#1C1917'),
    themeAccentColor: sanitizeHex(albumInput.themeAccentColor, '#292524'),
    themeTitleFont: albumInput.themeTitleFont,
    themeBodyFont: albumInput.themeBodyFont,
    accessPin: sanitizeAccessPin(albumInput.accessPin),
    ownerId: albumInput.ownerId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'albums', albumId), albumData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, albumPath);
  }

  if (initialPhotos.length > 0) {
    await addPhotosBatchAdmin(albumId, initialPhotos);
  }

  return albumId;
}

export async function addPhotosBatchAdmin(
  albumId: string,
  photos: Omit<AlbumPhoto, 'id' | 'albumId' | 'createdAt' | 'updatedAt'>[],
  onProgress?: (saved: number, total: number) => void
): Promise<AlbumPhoto[]> {
  const CHUNK_SIZE = 6;
  const savedItems: AlbumPhoto[] = [];

  for (let start = 0; start < photos.length; start += CHUNK_SIZE) {
    const slice = photos.slice(start, start + CHUNK_SIZE);
    const batch = writeBatch(db);
    const chunkItems: AlbumPhoto[] = [];

    slice.forEach((p, idx) => {
      const photoId = createSafeId('photo');
      const url = sanitizeImageUrl(p.url);
      if (!url) return;
      const docData = {
        albumId,
        title: trimTo(p.title, SCHEMA_LIMITS.PHOTO_TITLE_MAX) || `Foto ${start + idx + 1}`,
        url,
        order: Math.min(500, Math.max(0, Number(p.order) || start + idx + 1)),
        aspect: p.aspect,
        photographerPick: Boolean(p.photographerPick),
        clientSelected: Boolean(p.clientSelected),
        clientFavorite: Boolean(p.clientFavorite),
        clientComment: trimTo(p.clientComment, SCHEMA_LIMITS.CLIENT_COMMENT_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'albums', albumId, 'photos', photoId), docData);
      chunkItems.push({ id: photoId, ...docData });
    });

    if (chunkItems.length > 0) {
      try {
        await batch.commit();
        savedItems.push(...chunkItems);
        onProgress?.(savedItems.length, photos.length);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `albums/${albumId}/photos`);
      }
    }
  }

  return savedItems;
}

export async function updateAlbumAdmin(
  albumId: string,
  patch: Partial<Omit<Album, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isDemo'>>
): Promise<void> {
  const path = `albums/${albumId}`;
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) clean.title = trimTo(patch.title, SCHEMA_LIMITS.ALBUM_TITLE_MAX) || 'Álbum';
  if (patch.clientName !== undefined) clean.clientName = trimTo(patch.clientName, SCHEMA_LIMITS.CLIENT_NAME_MAX) || 'Cliente';
  if (patch.type !== undefined) clean.type = patch.type;
  if (patch.status !== undefined) clean.status = patch.status;
  if (patch.sessionCategory !== undefined) clean.sessionCategory = trimTo(patch.sessionCategory, SCHEMA_LIMITS.CATEGORY_MAX) || 'Ensaio';
  if (patch.sessionDate !== undefined) clean.sessionDate = trimTo(patch.sessionDate, SCHEMA_LIMITS.DATE_MAX) || '2026';
  if (patch.coverUrl !== undefined) clean.coverUrl = sanitizeImageUrl(patch.coverUrl);
  if (patch.welcomeText !== undefined) clean.welcomeText = trimTo(patch.welcomeText, SCHEMA_LIMITS.WELCOME_MAX);
  if (patch.introType !== undefined) clean.introType = patch.introType;
  if (patch.introDuration !== undefined) clean.introDuration = Math.min(15, Math.max(3, Number(patch.introDuration) || 5));
  if (patch.introHeadline !== undefined) clean.introHeadline = trimTo(patch.introHeadline, SCHEMA_LIMITS.INTRO_HEADLINE_MAX);
  if (patch.introSubheadline !== undefined) clean.introSubheadline = trimTo(patch.introSubheadline, SCHEMA_LIMITS.INTRO_SUBHEADLINE_MAX);
  if (patch.introVideoUrl !== undefined) clean.introVideoUrl = trimTo(patch.introVideoUrl, SCHEMA_LIMITS.URL_MAX);
  if (patch.musicTitle !== undefined) clean.musicTitle = trimTo(patch.musicTitle, SCHEMA_LIMITS.MUSIC_TITLE_MAX);
  if (patch.musicPreset !== undefined) clean.musicPreset = patch.musicPreset;
  if (patch.musicUrl !== undefined) clean.musicUrl = trimTo(patch.musicUrl, SCHEMA_LIMITS.URL_MAX);
  if (patch.themeBgColor !== undefined) clean.themeBgColor = sanitizeHex(patch.themeBgColor, '#FFFFFF');
  if (patch.themeTextColor !== undefined) clean.themeTextColor = sanitizeHex(patch.themeTextColor, '#1C1917');
  if (patch.themeAccentColor !== undefined) clean.themeAccentColor = sanitizeHex(patch.themeAccentColor, '#292524');
  if (patch.themeTitleFont !== undefined) clean.themeTitleFont = patch.themeTitleFont;
  if (patch.themeBodyFont !== undefined) clean.themeBodyFont = patch.themeBodyFont;
  if (patch.accessPin !== undefined) clean.accessPin = sanitizeAccessPin(patch.accessPin);

  try {
    await updateDoc(doc(db, 'albums', albumId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addPhotoAdmin(
  albumId: string,
  photo: Omit<AlbumPhoto, 'id' | 'albumId' | 'createdAt' | 'updatedAt'>
): Promise<AlbumPhoto> {
  const photoId = createSafeId('photo');
  const path = `albums/${albumId}/photos/${photoId}`;
  const data = {
    albumId,
    title: trimTo(photo.title, SCHEMA_LIMITS.PHOTO_TITLE_MAX) || 'Fotografia',
    url: sanitizeImageUrl(photo.url),
    order: Math.min(500, Math.max(0, photo.order)),
    aspect: photo.aspect,
    photographerPick: Boolean(photo.photographerPick),
    clientSelected: Boolean(photo.clientSelected),
    clientFavorite: Boolean(photo.clientFavorite),
    clientComment: trimTo(photo.clientComment, SCHEMA_LIMITS.CLIENT_COMMENT_MAX),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'albums', albumId, 'photos', photoId), data);
    return { id: photoId, ...data };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePhotoAdmin(
  albumId: string,
  photoId: string,
  patch: Partial<Pick<AlbumPhoto, 'title' | 'url' | 'order' | 'aspect' | 'photographerPick' | 'clientSelected' | 'clientFavorite' | 'clientComment'>>
): Promise<void> {
  const path = `albums/${albumId}/photos/${photoId}`;
  const clean: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.title !== undefined) clean.title = trimTo(patch.title, SCHEMA_LIMITS.PHOTO_TITLE_MAX) || 'Fotografia';
  if (patch.url !== undefined) clean.url = sanitizeImageUrl(patch.url);
  if (patch.order !== undefined) clean.order = Math.min(500, Math.max(0, patch.order));
  if (patch.aspect !== undefined) clean.aspect = patch.aspect;
  if (patch.photographerPick !== undefined) clean.photographerPick = Boolean(patch.photographerPick);
  if (patch.clientSelected !== undefined) clean.clientSelected = Boolean(patch.clientSelected);
  if (patch.clientFavorite !== undefined) clean.clientFavorite = Boolean(patch.clientFavorite);
  if (patch.clientComment !== undefined) clean.clientComment = trimTo(patch.clientComment, SCHEMA_LIMITS.CLIENT_COMMENT_MAX);

  try {
    await updateDoc(doc(db, 'albums', albumId, 'photos', photoId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePhotoAdmin(albumId: string, photoId: string): Promise<void> {
  const path = `albums/${albumId}/photos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'albums', albumId, 'photos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAlbumAdmin(albumId: string): Promise<void> {
  const photos = await fetchAlbumPhotos(albumId, false);
  const batch = writeBatch(db);
  photos.forEach((p) => {
    batch.delete(doc(db, 'albums', albumId, 'photos', p.id));
  });
  batch.delete(doc(db, 'albums', albumId));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `albums/${albumId}`);
  }
}

export async function seedDemoAlbumsToCloud(ownerUid: string): Promise<void> {
  // Check if already seeded to stay quota-friendly
  const existingProof = await getDoc(doc(db, 'albums', DEMO_PROOFING_ALBUM.id));
  if (!existingProof.exists()) {
    const { id: _id, isDemo: _d, ...proofFields } = DEMO_PROOFING_ALBUM;
    await createAlbumAdmin(
      { ...proofFields, accessPin: generateRandomPin(), ownerId: ownerUid },
      DEMO_PROOFING_PHOTOS.map(({ id: _pid, albumId: _aid, ...rest }) => rest),
      DEMO_PROOFING_ALBUM.id
    );
  }

  const existingDelivery = await getDoc(doc(db, 'albums', DEMO_DELIVERY_ALBUM.id));
  if (!existingDelivery.exists()) {
    const { id: _id, isDemo: _d, ...deliveryFields } = DEMO_DELIVERY_ALBUM;
    await createAlbumAdmin(
      { ...deliveryFields, accessPin: generateRandomPin(), ownerId: ownerUid },
      DEMO_DELIVERY_PHOTOS.map(({ id: _pid, albumId: _aid, ...rest }) => rest),
      DEMO_DELIVERY_ALBUM.id
    );
  }
}
