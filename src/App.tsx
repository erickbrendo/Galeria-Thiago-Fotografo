import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AlbumPinGate } from './components/AlbumPinGate';
import { AlbumView } from './components/AlbumView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FixedHeader } from './components/FixedHeader';
import { HomeEntrance } from './components/HomeEntrance';
import { IntroSplash } from './components/IntroSplash';
import { PhotographerStudio } from './components/PhotographerStudio';
import { StudioSections } from './components/StudioSections';
import { DEFAULT_REVIEWS, DEFAULT_STUDIO_PROFILE } from './data/defaults';
import { unlockWebAudio } from './lib/ambientAudio';
import { ADMIN_EMAIL, auth } from './lib/firebase';
import {
  fetchAlbumById,
  fetchAlbumPhotos,
  fetchReviews,
  fetchStudioProfile,
} from './lib/galleryService';
import { Album, AlbumPhoto, MenuSectionId, Review, StudioProfile } from './types';

type ActiveView = 'home' | 'album' | 'studio' | MenuSectionId;

function readAlbumSlugFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('album');
  return slug ? slug.trim() : null;
}

function getPinStorageKey(albumId: string, pin: string): string {
  return `galeria_pin_unlocked:${albumId}:${pin}`;
}

function hasSessionPinUnlock(album: Album): boolean {
  if (!album.accessPin || album.isDemo) return true;
  try {
    return window.sessionStorage.getItem(getPinStorageKey(album.id, album.accessPin)) === '1';
  } catch {
    return false;
  }
}

function markSessionPinUnlock(album: Album): void {
  if (!album.accessPin) return;
  try {
    window.sessionStorage.setItem(getPinStorageKey(album.id, album.accessPin), '1');
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

function GaleriaApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [profile, setProfile] = useState<StudioProfile>(DEFAULT_STUDIO_PROFILE);
  const [reviews, setReviews] = useState<Review[]>(DEFAULT_REVIEWS);

  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [currentAlbum, setCurrentAlbum] = useState<Album | null>(null);
  const [currentPhotos, setCurrentPhotos] = useState<AlbumPhoto[]>([]);
  const [loadingAlbum, setLoadingAlbum] = useState(false);
  const [notFoundSlug, setNotFoundSlug] = useState<string | null>(null);
  const [showIntro, setShowIntro] = useState(false);
  const [pinUnlocked, setPinUnlocked] = useState(false);

  const isAdmin = Boolean(user && user.emailVerified && user.email === ADMIN_EMAIL);
  const isAdminRef = useRef(isAdmin);
  isAdminRef.current = isAdmin;

  // Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load studio profile & published reviews once on mount
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [loadedProfile, cloudReviews] = await Promise.all([
          fetchStudioProfile(),
          fetchReviews(),
        ]);
        if (cancelled) return;
        setProfile(loadedProfile);
        // Merge cloud reviews on top of curated showcase reviews
        const cloudIds = new Set(cloudReviews.map((r) => r.id));
        const merged = [
          ...cloudReviews,
          ...DEFAULT_REVIEWS.filter((r) => !cloudIds.has(r.id)),
        ];
        setReviews(merged);
      } catch {
        // Keep graceful defaults if offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openAlbumBySlug = useCallback(
    async (slug: string, updateUrl = true) => {
      setLoadingAlbum(true);
      setNotFoundSlug(null);
      try {
        const album = await fetchAlbumById(slug);
        if (!album) {
          setCurrentAlbum(null);
          setCurrentPhotos([]);
          setPinUnlocked(false);
          setNotFoundSlug(slug);
          setActiveView('home');
          return;
        }

        const alreadyUnlocked = isAdminRef.current || hasSessionPinUnlock(album);
        setCurrentAlbum(album);
        setPinUnlocked(alreadyUnlocked);

        if (alreadyUnlocked) {
          const photos = await fetchAlbumPhotos(album.id, album.isDemo);
          setCurrentPhotos(photos);
          setShowIntro(true);
        } else {
          setCurrentPhotos([]);
          setShowIntro(false);
        }

        setActiveView('album');

        if (updateUrl) {
          const url = new URL(window.location.href);
          url.searchParams.set('album', album.id);
          window.history.pushState({ album: album.id }, '', url.toString());
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
      } catch {
        setNotFoundSlug(slug);
        setActiveView('home');
      } finally {
        setLoadingAlbum(false);
      }
    },
    []
  );

  // Auto-unlock for authenticated photographer admin once auth state resolves
  useEffect(() => {
    if (!isAdmin || !currentAlbum || pinUnlocked) return;
    let cancelled = false;
    (async () => {
      try {
        const photos = await fetchAlbumPhotos(currentAlbum.id, currentAlbum.isDemo);
        if (cancelled) return;
        setCurrentPhotos(photos);
        setPinUnlocked(true);
        setShowIntro(true);
      } catch {
        // Keep graceful fallback
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, currentAlbum, pinUnlocked]);

  const handlePinUnlocked = async () => {
    if (!currentAlbum) return;
    unlockWebAudio();
    markSessionPinUnlock(currentAlbum);
    setLoadingAlbum(true);
    try {
      const photos = await fetchAlbumPhotos(currentAlbum.id, currentAlbum.isDemo);
      setCurrentPhotos(photos);
      setPinUnlocked(true);
      setShowIntro(true);
    } finally {
      setLoadingAlbum(false);
    }
  };

  const handleLeaveLockedAlbum = () => {
    setCurrentAlbum(null);
    setCurrentPhotos([]);
    setPinUnlocked(false);
    setShowIntro(false);
    setActiveView('home');
    const url = new URL(window.location.href);
    if (url.searchParams.has('album')) {
      url.searchParams.delete('album');
      window.history.pushState({}, '', url.toString());
    }
  };

  // Open private album immediately if URL has ?album=<slug>
  useEffect(() => {
    const initialSlug = readAlbumSlugFromUrl();
    if (initialSlug) {
      openAlbumBySlug(initialSlug, false);
    }

    const onPopState = () => {
      const slug = readAlbumSlugFromUrl();
      if (slug) {
        openAlbumBySlug(slug, false);
      } else {
        setCurrentAlbum(null);
        setCurrentPhotos([]);
        setShowIntro(false);
        setActiveView('home');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [openAlbumBySlug]);

  const handleReturnToAlbumOrHome = () => {
    if (currentAlbum) {
      setActiveView('album');
    } else {
      setActiveView('home');
      const url = new URL(window.location.href);
      if (url.searchParams.has('album')) {
        url.searchParams.delete('album');
        window.history.pushState({}, '', url.toString());
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectMenuSection = (section: MenuSectionId) => {
    setActiveView(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenStudio = () => {
    setActiveView('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isMenuSection = (v: ActiveView): v is MenuSectionId =>
    v === 'sobre' ||
    v === 'contato' ||
    v === 'portfolio' ||
    v === 'dicas' ||
    v === 'avaliacoes';

  return (
    <div className="min-h-screen flex flex-col bg-white text-stone-900">
      {/* 5-Second Full-Screen Opening Animation / Selfie Video */}
      {showIntro && currentAlbum && (pinUnlocked || isAdmin) && activeView === 'album' && (
        <IntroSplash album={currentAlbum} onComplete={() => setShowIntro(false)} />
      )}

      {/* Persistent Fixed 5-Item Menu present across both pages */}
      <FixedHeader
        activeSection={activeView}
        hasOpenAlbum={Boolean(currentAlbum)}
        onSelectSection={handleSelectMenuSection}
        onReturnToAlbumOrHome={handleReturnToAlbumOrHome}
        onOpenStudio={handleOpenStudio}
        photographerName={profile.photographerName}
      />

      <main className="flex-1">
        {loadingAlbum ? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-stone-500">
            <p className="font-cursive-great text-4xl text-stone-900">
              {profile.photographerName}
            </p>
            <p className="text-xs tracking-widest uppercase">Preparando seu álbum privado...</p>
          </div>
        ) : activeView === 'album' && currentAlbum ? (
          pinUnlocked || isAdmin ? (
            <AlbumView
              album={currentAlbum}
              photos={currentPhotos}
              isAdmin={isAdmin}
              onPhotosChange={setCurrentPhotos}
              onAlbumChange={setCurrentAlbum}
              onReplayIntro={() => setShowIntro(true)}
            />
          ) : (
            <AlbumPinGate
              album={currentAlbum}
              onUnlocked={handlePinUnlocked}
              onBackHome={handleLeaveLockedAlbum}
            />
          )
        ) : activeView === 'studio' ? (
          authReady ? (
            <PhotographerStudio
              user={user}
              isAdmin={isAdmin}
              profile={profile}
              onProfileUpdated={setProfile}
              onOpenAlbumSlug={(slug) => openAlbumBySlug(slug, true)}
            />
          ) : (
            <div className="min-h-[60vh] flex items-center justify-center text-xs text-stone-500">
              Verificando sessão...
            </div>
          )
        ) : isMenuSection(activeView) ? (
          <StudioSections
            activeSection={activeView}
            profile={profile}
            reviews={reviews}
            isAdmin={isAdmin}
            hasOpenAlbum={Boolean(currentAlbum)}
            onReturnToAlbum={() => setActiveView('album')}
            onReviewsChange={setReviews}
          />
        ) : (
          <HomeEntrance
            onOpenAlbumSlug={(slug) => openAlbumBySlug(slug, true)}
            onSelectSection={handleSelectMenuSection}
            notFoundSlug={notFoundSlug}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GaleriaApp />
    </ErrorBoundary>
  );
}
