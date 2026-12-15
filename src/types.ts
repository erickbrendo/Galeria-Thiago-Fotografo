export type AlbumType = 'proofing' | 'delivery';
export type AlbumStatus = 'open' | 'submitted' | 'delivered';
export type IntroType = 'cinematic' | 'minimal' | 'video';
export type MusicPreset =
  | 'romantic-piano'
  | 'gentle-strings'
  | 'editorial-ambient'
  | 'custom-url'
  | 'none';

export type TitleFontOption =
  | 'Great Vibes'
  | 'Alex Brush'
  | 'Dancing Script'
  | 'Cormorant Garamond'
  | 'Playfair Display';

export type BodyFontOption =
  | 'Lora'
  | 'Plus Jakarta Sans'
  | 'Times New Roman'
  | 'Arial';

export type PhotoAspect = 'landscape' | 'portrait' | 'square';

export type MenuSectionId = 'sobre' | 'contato' | 'portfolio' | 'dicas' | 'avaliacoes';

export interface Album {
  id: string;
  title: string;
  clientName: string;
  type: AlbumType;
  status: AlbumStatus;
  sessionCategory: string;
  sessionDate: string;
  coverUrl: string;
  welcomeText: string;
  introType: IntroType;
  introDuration: number;
  introHeadline: string;
  introSubheadline: string;
  introVideoUrl: string;
  musicTitle: string;
  musicPreset: MusicPreset;
  musicUrl: string;
  themeBgColor: string;
  themeTextColor: string;
  themeAccentColor: string;
  themeTitleFont: TitleFontOption;
  themeBodyFont: BodyFontOption;
  accessPin: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isDemo?: boolean;
}

export interface AlbumPhoto {
  id: string;
  albumId: string;
  title: string;
  url: string;
  order: number;
  aspect: PhotoAspect;
  photographerPick: boolean;
  clientSelected: boolean;
  clientFavorite: boolean;
  clientComment: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Review {
  id: string;
  clientName: string;
  sessionType: string;
  rating: number;
  comment: string;
  isPublished: boolean;
  createdAt?: unknown;
  displayDate?: string;
}

export interface PortfolioItem {
  id: string;
  title: string;
  category: string;
  caption: string;
  url: string;
  aspect: PhotoAspect;
}

export interface TipItem {
  id: string;
  category: 'Preparação' | 'Uso das Fotos';
  title: string;
  content: string;
}

export interface StudioProfile {
  photographerName: string;
  aboutPhotoUrl: string;
  aboutHeadline: string;
  aboutBio: string;
  whatsappNumber: string;
  whatsappMessage: string;
  instagramHandle: string;
  contactEmail: string;
  city: string;
  portfolioItems: PortfolioItem[];
  tips: TipItem[];
  updatedAt?: unknown;
}

/**
 * Validation constants synchronized verbatim with firebase-blueprint.json & firestore.rules
 */
export const SCHEMA_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  HEX_COLOR_PATTERN: /^#[0-9a-fA-F]{6}$/,
  PIN_PATTERN: /^\d{4}$/,
  ALBUM_TITLE_MAX: 120,
  CLIENT_NAME_MAX: 100,
  CATEGORY_MAX: 60,
  DATE_MAX: 40,
  URL_MAX: 2000,
  IMAGE_DATA_URL_MAX: 750000,
  WELCOME_MAX: 2000,
  INTRO_HEADLINE_MAX: 140,
  INTRO_SUBHEADLINE_MAX: 200,
  MUSIC_TITLE_MAX: 120,
  PHOTO_TITLE_MAX: 120,
  CLIENT_COMMENT_MAX: 500,
  REVIEW_NAME_MIN: 2,
  REVIEW_NAME_MAX: 80,
  REVIEW_COMMENT_MIN: 5,
  REVIEW_COMMENT_MAX: 1000,
  BIO_MAX: 3000,
  PORTFOLIO_MAX: 12,
  TIPS_MAX: 12,
} as const;

export const TITLE_FONT_OPTIONS: { value: TitleFontOption; label: string; style: string }[] = [
  { value: 'Great Vibes', label: 'Great Vibes (Cursiva Clássica)', style: "'Great Vibes', cursive" },
  { value: 'Alex Brush', label: 'Alex Brush (Escrita à Mão)', style: "'Alex Brush', cursive" },
  { value: 'Dancing Script', label: 'Dancing Script (Cursiva Leve)', style: "'Dancing Script', cursive" },
  { value: 'Cormorant Garamond', label: 'Cormorant Garamond (Editorial)', style: "'Cormorant Garamond', Georgia, serif" },
  { value: 'Playfair Display', label: 'Playfair Display (Clássico)', style: "'Playfair Display', Georgia, serif" },
];

export const BODY_FONT_OPTIONS: { value: BodyFontOption; label: string; style: string }[] = [
  { value: 'Lora', label: 'Lora (Serifa Clássica)', style: "'Lora', Georgia, serif" },
  { value: 'Times New Roman', label: 'Times New Roman', style: "'Times New Roman', Times, serif" },
  { value: 'Plus Jakarta Sans', label: 'Plus Jakarta Sans (Minimalista)', style: "'Plus Jakarta Sans', Arial, sans-serif" },
  { value: 'Arial', label: 'Arial (Clássica Limpa)', style: "Arial, Helvetica, sans-serif" },
];

export interface ThemePreset {
  name: string;
  bgColor: string;
  textColor: string;
  accentColor: string;
  titleFont: TitleFontOption;
  bodyFont: BodyFontOption;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    name: 'Branco Clássico',
    bgColor: '#FFFFFF',
    textColor: '#1C1917',
    accentColor: '#292524',
    titleFont: 'Great Vibes',
    bodyFont: 'Lora',
  },
  {
    name: 'Romance em Linho',
    bgColor: '#FAF7F2',
    textColor: '#2C241E',
    accentColor: '#8B6244',
    titleFont: 'Alex Brush',
    bodyFont: 'Lora',
  },
  {
    name: 'Editorial Minimalista',
    bgColor: '#F8F9FA',
    textColor: '#18181B',
    accentColor: '#3F3F46',
    titleFont: 'Cormorant Garamond',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    name: 'Rosé Gestante',
    bgColor: '#FDF8F7',
    textColor: '#3B2828',
    accentColor: '#9D5C63',
    titleFont: 'Dancing Script',
    bodyFont: 'Lora',
  },
  {
    name: 'Galeria Noturna',
    bgColor: '#121212',
    textColor: '#F5F5F4',
    accentColor: '#D6B88D',
    titleFont: 'Playfair Display',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    name: 'Natalino Clássico',
    bgColor: '#FFF9F5',
    textColor: '#163020',
    accentColor: '#B91C1C',
    titleFont: 'Great Vibes',
    bodyFont: 'Lora',
  },
  {
    name: 'Natalino Noite Dourada',
    bgColor: '#0F2419',
    textColor: '#FAF5EB',
    accentColor: '#D4A017',
    titleFont: 'Playfair Display',
    bodyFont: 'Lora',
  },
  {
    name: 'Carnavalesco',
    bgColor: '#FFFBF0',
    textColor: '#2E1065',
    accentColor: '#DB2777',
    titleFont: 'Dancing Script',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    name: 'Páscoa & Primavera',
    bgColor: '#FAF7FF',
    textColor: '#4A2C2A',
    accentColor: '#8B5CF6',
    titleFont: 'Alex Brush',
    bodyFont: 'Lora',
  },
  {
    name: 'Aniversário & Festa',
    bgColor: '#FFFDF7',
    textColor: '#1F2937',
    accentColor: '#D97706',
    titleFont: 'Dancing Script',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    name: 'Aniversário Infantil',
    bgColor: '#F4FAFF',
    textColor: '#1E3A5F',
    accentColor: '#EA580C',
    titleFont: 'Dancing Script',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    name: 'Esportivo & Ação',
    bgColor: '#0D1117',
    textColor: '#F8FAFC',
    accentColor: '#EF4444',
    titleFont: 'Playfair Display',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    name: 'Esportivo Energia',
    bgColor: '#F3F6FA',
    textColor: '#0F172A',
    accentColor: '#0284C7',
    titleFont: 'Cormorant Garamond',
    bodyFont: 'Plus Jakarta Sans',
  },
  {
    name: 'Casamento Dourado',
    bgColor: '#FDFBF7',
    textColor: '#292018',
    accentColor: '#A17A3E',
    titleFont: 'Great Vibes',
    bodyFont: 'Lora',
  },
  {
    name: 'Formatura & Gala',
    bgColor: '#0B132B',
    textColor: '#F8F5EE',
    accentColor: '#C9A227',
    titleFont: 'Playfair Display',
    bodyFont: 'Lora',
  },
];

export function getTitleFontFamily(font: TitleFontOption): string {
  return TITLE_FONT_OPTIONS.find((f) => f.value === font)?.style ?? "'Great Vibes', cursive";
}

export function getBodyFontFamily(font: BodyFontOption): string {
  return BODY_FONT_OPTIONS.find((f) => f.value === font)?.style ?? "'Lora', Georgia, serif";
}
