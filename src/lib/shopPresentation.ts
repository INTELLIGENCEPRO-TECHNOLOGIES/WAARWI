export type ShopLayout = 'comptoir' | 'vitrine';
export type ShopVisualTheme = 'essentiel' | 'reference' | 'galerie' | 'courses';
export type ShopColorMode = 'light' | 'dark' | 'system';
export const SHOP_FOOTER_BLOCKS = ['identity', 'help', 'fulfilment', 'hours', 'whatsapp', 'address', 'social'] as const;
export type ShopFooterBlock = typeof SHOP_FOOTER_BLOCKS[number];

export type ShopCoverSlide = {
  imageUrl: string;
  alt?: string;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  categoryId?: string;
  focusX?: number;
  focusY?: number;
};

export type ShopPresentation = {
  layout: ShopLayout;
  theme: ShopVisualTheme;
  mode: ShopColorMode;
  readability?: boolean;
  themedOrderFlow?: boolean;
  adaptProductPhoto?: boolean;
  footerBlocks?: ShopFooterBlock[];
  openingHours?: string;
  productReassurance?: boolean;
  reassuranceText?: string;
  productQuantity?: boolean;
  productThumbnails?: boolean;
  catalogueColumns?: 3 | 4 | 5;
  density?: 'compact' | 'comfortable' | 'spacious';
  font?: 'inter' | 'system';
  radius?: 0 | 6 | 12;
  accentLight?: string;
  accentDark?: string;
  cover?: boolean;
  coverImage?: boolean;
  coverHeight?: 'compact' | 'standard' | 'tall';
  coverFocusX?: number;
  coverFocusY?: number;
  coverTitle?: string;
  coverSubtitle?: string;
  coverCtaLabel?: string;
  coverSlides?: ShopCoverSlide[];
  coverAutoplay?: boolean;
  motion?: boolean;
  recentlyViewed?: boolean;
  showReferences?: boolean;
  showStock?: boolean;
  lowStockThreshold?: number;
};

export type ShopPresentationDraft = {
  version: number;
  config: ShopPresentation | null;
  publishedRevisionId: string | null;
  draftIsPublished: boolean;
};

export const DEFAULT_SHOP_PRESENTATION: ShopPresentation = {
  layout: 'comptoir',
  theme: 'essentiel',
  mode: 'light',
  readability: true,
  themedOrderFlow: true,
  adaptProductPhoto: true,
  footerBlocks: [...SHOP_FOOTER_BLOCKS],
  productReassurance: true,
  productQuantity: true,
  productThumbnails: true,
  catalogueColumns: 4,
  coverImage: true,
  coverHeight: 'standard',
  motion: true,
  recentlyViewed: true,
};

function oneOf<T extends string | number>(value: unknown, options: readonly T[]): T | undefined {
  return options.find(option => value === option);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function color(value: unknown): string | undefined {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : undefined;
}

function boundedText(value: unknown, maxLength: number): string | undefined {
  return typeof value === 'string' && value.length <= maxLength ? value : undefined;
}

function optionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function percentage(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100 ? value : undefined;
}

const COVER_CATEGORY_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const COVER_HTTPS_ORIGIN = /^https:\/\/(?:[a-z0-9.-]+|\[[a-f0-9:.]+\])(?::[0-9]{1,5})?(?:[/?#]|$)/i;

export function parseShopCoverImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value || value.length > 800 || /[\s\p{Cc}\\]/u.test(value)) return undefined;
  if (value.length > 1 && value.startsWith('/') && !value.startsWith('//')) return value;
  if (!COVER_HTTPS_ORIGIN.test(value)) return undefined;

  try {
    return new URL(value).protocol === 'https:' ? value : undefined;
  } catch {
    return undefined;
  }
}

function parseCoverSlides(value: unknown): ShopCoverSlide[] | undefined {
  if (!Array.isArray(value) || value.length > 5) return undefined;

  const slides: ShopCoverSlide[] = [];
  for (const item of value) {
    const slide = asRecord(item);
    const imageUrl = parseShopCoverImageUrl(slide?.imageUrl);
    if (!slide || !imageUrl) return undefined;

    slides.push({
      imageUrl,
      alt: boundedText(slide.alt, 240),
      title: boundedText(slide.title, 160),
      subtitle: boundedText(slide.subtitle, 280),
      ctaLabel: boundedText(slide.ctaLabel, 80),
      categoryId: typeof slide.categoryId === 'string' && COVER_CATEGORY_ID.test(slide.categoryId)
        ? slide.categoryId.toLowerCase()
        : undefined,
      focusX: percentage(slide.focusX),
      focusY: percentage(slide.focusY),
    });
  }
  return slides;
}

export function parseShopPresentation(value: unknown): ShopPresentation | null {
  const raw = asRecord(value);
  if (!raw) return null;

  const layout = oneOf(raw.layout, ['comptoir', 'vitrine'] as const);
  const theme = oneOf(raw.theme, ['essentiel', 'reference', 'galerie', 'courses'] as const);
  const mode = oneOf(raw.mode, ['light', 'dark', 'system'] as const);
  const footerBlocks = raw.footerBlocks;
  if (!layout || !theme || !mode) return null;

  const lowStockThreshold = typeof raw.lowStockThreshold === 'number'
    && Number.isInteger(raw.lowStockThreshold) && raw.lowStockThreshold >= 1 && raw.lowStockThreshold <= 20
    ? raw.lowStockThreshold
    : undefined;

  return {
    layout,
    theme,
    mode,
    readability: optionalBoolean(raw.readability),
    themedOrderFlow: optionalBoolean(raw.themedOrderFlow),
    adaptProductPhoto: optionalBoolean(raw.adaptProductPhoto),
    footerBlocks: Array.isArray(footerBlocks)
      ? SHOP_FOOTER_BLOCKS.filter(block => footerBlocks.includes(block))
      : undefined,
    openingHours: boundedText(raw.openingHours, 360),
    productReassurance: optionalBoolean(raw.productReassurance),
    reassuranceText: boundedText(raw.reassuranceText, 180),
    productQuantity: optionalBoolean(raw.productQuantity),
    productThumbnails: optionalBoolean(raw.productThumbnails),
    catalogueColumns: oneOf(raw.catalogueColumns, [3, 4, 5] as const),
    density: oneOf(raw.density, ['compact', 'comfortable', 'spacious'] as const),
    font: oneOf(raw.font, ['inter', 'system'] as const),
    radius: oneOf(raw.radius, [0, 6, 12] as const),
    accentLight: color(raw.accentLight),
    accentDark: color(raw.accentDark),
    cover: optionalBoolean(raw.cover),
    coverImage: optionalBoolean(raw.coverImage),
    coverHeight: oneOf(raw.coverHeight, ['compact', 'standard', 'tall'] as const),
    coverFocusX: percentage(raw.coverFocusX),
    coverFocusY: percentage(raw.coverFocusY),
    coverTitle: boundedText(raw.coverTitle, 160),
    coverSubtitle: boundedText(raw.coverSubtitle, 400),
    coverCtaLabel: boundedText(raw.coverCtaLabel, 80),
    coverSlides: parseCoverSlides(raw.coverSlides),
    coverAutoplay: optionalBoolean(raw.coverAutoplay),
    motion: optionalBoolean(raw.motion),
    recentlyViewed: optionalBoolean(raw.recentlyViewed),
    showReferences: optionalBoolean(raw.showReferences),
    showStock: optionalBoolean(raw.showStock),
    lowStockThreshold,
  };
}

export function parseShopPresentationDraft(value: unknown): ShopPresentationDraft | null {
  const raw = asRecord(value);
  if (!raw || typeof raw.version !== 'number' || !Number.isSafeInteger(raw.version) || raw.version < 0) {
    return null;
  }
  const config = parseShopPresentation(raw.config);
  if (raw.config !== null && !config) return null;
  if (raw.publishedRevisionId !== null && typeof raw.publishedRevisionId !== 'string') return null;
  return { version: raw.version, config, publishedRevisionId: raw.publishedRevisionId, draftIsPublished: raw.draftIsPublished === true };
}
