import type { CSSProperties, ReactNode } from 'react';
import {
  IconClock,
  IconMail,
  IconMapPin,
  IconMessageCircle,
  IconPhone,
  IconSearch,
  IconShoppingBag,
  IconWorld,
  IconX,
} from '@tabler/icons-react';
import { formatFCFA } from '../../lib/format';
import type { ShopPresentation } from '../../lib/shopPresentation';
import { shopPublicOrderLabels } from '../../lib/shopOrderOptions';
import { DEFAULT_SHOP_SETTINGS, type CartItem, type OrderConfirmation, type ShopArticle, type ShopSettings, type ShopTenant } from '../../lib/shopTypes';
import { ShopTrackOrder, type TrackedOrder } from '../ShopTrackOrder';
import { ShopCheckoutFlow } from './ShopCheckoutFlow';
import { ShopOrderConfirmation } from './ShopOrderConfirmation';
import { ShopBrand } from './ShopBrand';
import { ShopCoverCarousel } from './ShopCoverCarousel';
import { ShopLazyImage } from './ShopLazyImage';
import { ShopPurchaseCart, ShopPurchaseDetail } from './ShopPurchaseViews';
import '../../styles/shop-presentation.css';
import '../../styles/shop-readability.css';
import '../../styles/shop-order-flow.css';
import '../../styles/shop-storefront.css';

function hexColor(value: string | undefined | null): string | undefined {
  return value && /^#[\da-f]{6}$/i.test(value) ? value : undefined;
}

function contrastText(hex: string): string {
  const channels = [1, 3, 5].map((offset) => {
    const channel = parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance >= 0.179 ? '#000000' : '#ffffff';
}

function webUrl(value?: string | null, allowDomain = false): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) return trimmed;
  try {
    const candidate = allowDomain && !/^[\w+.-]+:/.test(trimmed) ? 'https://' + trimmed : trimmed;
    const url = new URL(candidate);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function ShopPresentationScope({ presentation, className, children }: {
  presentation: ShopPresentation | null;
  className?: string;
  children: ReactNode;
}) {
  const lightAccent = hexColor(presentation?.accentLight);
  const darkAccent = hexColor(presentation?.accentDark);
  const variables = {
    '--ww-shop-accent-light': lightAccent,
    '--ww-shop-accent-dark': darkAccent,
    '--ww-shop-accent-text-light': lightAccent ? contrastText(lightAccent) : undefined,
    '--ww-shop-accent-text-dark': darkAccent ? contrastText(darkAccent) : undefined,
    '--ww-shop-user-radius': presentation?.radius !== undefined ? presentation.radius + 'px' : undefined,
  } as CSSProperties;

  return (
    <div
      className={presentation ? ['shop-presentation-scope', className].filter(Boolean).join(' ') : className}
      data-shop-presentation={presentation?.layout}
      data-shop-theme={presentation?.theme}
      data-shop-mode={presentation?.mode}
      data-shop-readability={presentation?.readability === true ? 'true' : undefined}
      data-shop-order-flow={presentation?.themedOrderFlow === true ? 'true' : undefined}
      data-shop-columns={presentation?.theme === 'galerie' ? presentation.catalogueColumns : undefined}
      data-shop-density={presentation?.density}
      data-shop-font={presentation?.font}
      style={variables}
    >
      {children}
    </div>
  );
}

type HeaderProps = {
  shopName: string;
  shopLogo?: string;
  fallbackLogo?: string | null;
  cartCount: number;
  search: string;
  onSearchChange: (value: string) => void;
  onOpenCart: () => void;
  onOpenTrack: () => void;
};

export function ShopPresentationHeader({
  shopName, shopLogo, fallbackLogo, cartCount, search, onSearchChange, onOpenCart, onOpenTrack,
}: HeaderProps) {
  return (
    <header className="shop-presentation-header">
      <div className="shop-presentation-inner shop-presentation-header-row">
        <ShopBrand name={shopName} logo={shopLogo} fallbackLogo={fallbackLogo} className="shop-presentation-brand" />
        <div className="shop-presentation-search" role="search">
          <IconSearch size={20} aria-hidden="true" />
          <input
            type="search"
            aria-label="Produit ou référence"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Produit ou référence"
            enterKeyHint="search"
          />
          {!!search && (
            <button type="button" className="shop-presentation-icon" aria-label="Effacer la recherche" onClick={() => onSearchChange('')}>
              <IconX size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <nav className="shop-presentation-header-actions" aria-label="Vos commandes">
          <button type="button" aria-label="Suivi de commande" onClick={onOpenTrack}>
            <IconClock size={20} aria-hidden="true" />
            <span className="shop-presentation-desktop-label" aria-hidden="true">Suivi</span>
          </button>
          <button type="button" aria-label={cartCount ? 'Panier ' + cartCount + ' article' + (cartCount > 1 ? 's' : '') : 'Panier'} onClick={onOpenCart}>
            <IconShoppingBag size={20} aria-hidden="true" />
            <span className="shop-presentation-desktop-label" aria-hidden="true">Panier</span>
            {cartCount > 0 && <span className="shop-presentation-count" aria-hidden="true">{cartCount}</span>}
          </button>
        </nav>
      </div>
    </header>
  );
}

export function ShopPresentationHero({ shopName, settings, presentation, previewSlideIndex, preview = false, onBrowse }: {
  shopName: string;
  settings?: ShopSettings | null;
  presentation: ShopPresentation;
  previewSlideIndex?: number;
  preview?: boolean;
  onBrowse?: (categoryId?: string) => void;
}) {
  const cover = presentation.cover !== false;
  const campaigns = cover ? presentation.coverSlides : undefined;
  const configuredImage = cover && campaigns === undefined ? webUrl(settings?.cover_image_url) : undefined;
  const coverImage = presentation.coverImage === false ? undefined : configuredImage;
  const slides = campaigns?.map(slide => ({
    ...slide,
    imageUrl: presentation.coverImage === false ? undefined : webUrl(slide.imageUrl),
    title: slide.title?.trim(),
    subtitle: slide.subtitle?.trim(),
    ctaLabel: slide.ctaLabel?.trim() || (slide.categoryId ? 'Voir les produits' : undefined),
    focusX: slide.focusX ?? presentation.coverFocusX ?? settings?.cover_focal_x,
    focusY: slide.focusY ?? presentation.coverFocusY ?? settings?.cover_focal_y,
  }));
  const showCarousel = slides?.some(slide => slide.imageUrl || slide.title || slide.subtitle || slide.ctaLabel);
  const title = cover ? (presentation.coverTitle ?? settings?.hero_title)?.trim() : undefined;
  const subtitle = cover ? (presentation.coverSubtitle ?? settings?.hero_subtitle)?.trim() : undefined;
  const hasCoverSettings = presentation.coverImage !== undefined || presentation.coverHeight !== undefined ||
    presentation.coverFocusX !== undefined || presentation.coverFocusY !== undefined;
  const showCover = Boolean(coverImage || title || subtitle);
  const label = (presentation.coverCtaLabel ?? settings?.hero_cta_label)?.trim() || 'Voir le catalogue';
  const promo = settings?.promo_banner_active && settings.promo_banner_text?.trim();
  const promoColor = hexColor(settings?.promo_banner_color);

  return (
    <>
      {promo && (
        <p className="shop-presentation-promo" style={promoColor ? { backgroundColor: promoColor, color: contrastText(promoColor) } : undefined}>{promo}</p>
      )}
      {showCarousel && slides ? (
        <div className="shop-presentation-inner shop-presentation-hero-wrap">
          <ShopCoverCarousel slides={slides} shopName={shopName} height={presentation.coverHeight}
            motion={presentation.motion !== false} autoplay={!preview && presentation.coverAutoplay === true}
            initialIndex={previewSlideIndex} onBrowse={onBrowse} />
        </div>
      ) : showCover ? (
        <div className="shop-presentation-inner shop-presentation-hero-wrap">
          <section className="shop-presentation-hero" data-has-image={Boolean(coverImage)}
            data-cover-framing={hasCoverSettings ? 'custom' : undefined} data-cover-height={presentation.coverHeight}>
            <div className="shop-presentation-hero-copy">
              {title ? <h1>{title}</h1> : <h1 className="sr-only">{shopName}</h1>}
              {subtitle && <p>{subtitle}</p>}
              {onBrowse ? (
                <button type="button" className="shop-presentation-primary" onClick={() => onBrowse()}>{label}</button>
              ) : (
                <a href="#catalogue" className="shop-presentation-primary">{label}</a>
              )}
            </div>
            {coverImage && (
              <div className="shop-presentation-hero-media">
                <img
                  src={coverImage}
                  alt={settings?.cover_image_alt ?? ''}
                  width={960}
                  height={500}
                  {...{ fetchpriority: 'high' }}
                  style={{ objectPosition: `${presentation.coverFocusX ?? settings?.cover_focal_x ?? 50}% ${presentation.coverFocusY ?? settings?.cover_focal_y ?? 50}%` }}
                />
              </div>
            )}
          </section>
        </div>
      ) : (
        <h1 className="sr-only">{shopName}</h1>
      )}
    </>
  );
}

export function ShopPresentationCard({
  article, presentation, cartQty, onDetail, detailHref, onAddToCart, showReferences = true, showStock = true, lowStockThreshold = 3,
}: {
  article: ShopArticle;
  presentation: ShopPresentation;
  cartQty: number;
  onDetail: () => void;
  detailHref?: string;
  onAddToCart: () => void;
  showReferences?: boolean;
  showStock?: boolean;
  lowStockThreshold?: number;
}) {
  const quantity = Number.isFinite(article.stock_qty) ? Math.floor(article.stock_qty) : 0;
  const hasPrice = Number.isFinite(article.sale_price) && article.sale_price >= 0;
  const price = hasPrice ? formatFCFA(article.sale_price) : 'Prix à confirmer';
  const purchasable = hasPrice && quantity > 0;
  const quantityReached = purchasable && cartQty >= quantity;
  const quickBuy = presentation.theme === 'courses' && purchasable;
  const image = webUrl(article.image_url);
  const reference = showReferences && (article.internal_ref || article.oem_ref);
  const lowStock = quantity > 0 && quantity <= lowStockThreshold;
  const showAvailability = quantity <= 0 || showStock;
  const availability = quantity <= 0 ? 'Rupture de stock' : lowStock ? 'Stock faible' : 'Disponible';

  return (
    <article className="shop-presentation-card" data-has-image={Boolean(image)} data-quick-buy={quickBuy}>
      <div className="shop-presentation-product">
        <div className="shop-presentation-product-image" aria-hidden="true">
          <ShopLazyImage key={image} src={image ?? null} alt="" className="shop-presentation-image" fallbackClassName="shop-presentation-image-fallback" fallbackIconSize={24} />
        </div>
        <div className="shop-presentation-product-body">
          <h3 className="shop-presentation-product-name">{article.name}</h3>
          {reference && <span className="shop-presentation-product-reference">{reference}</span>}
          {presentation.theme === 'courses' && article.unit && <span className="shop-presentation-product-reference">{article.unit}</span>}
          {showAvailability && <span className="shop-presentation-stock" data-stock={quantity <= 0 ? 'unavailable' : lowStock ? 'low' : 'available'}>{availability}</span>}
        </div>
        {detailHref ? (
          <a href={detailHref} className="shop-presentation-product-link" aria-label={'Voir ' + article.name} onClick={event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onDetail();
          }} />
        ) : (
          <button type="button" className="shop-presentation-product-link" aria-label={'Voir ' + article.name} onClick={onDetail} />
        )}
      </div>
      <div className="shop-presentation-product-purchase">
        <strong className="shop-presentation-price">{price}</strong>
        {quickBuy && !quantityReached && <button type="button" className="shop-presentation-primary" aria-label={'Ajouter ' + article.name} onClick={onAddToCart}>Ajouter</button>}
        {quickBuy && quantityReached && <span className="shop-presentation-product-reference">Quantité maximale dans le panier</span>}
      </div>
    </article>
  );
}

export function ShopPresentationFooter({ tenant, settings, shopName, shopPhone, shopWhatsApp, onOpenTrack, presentation }: {
  tenant: ShopTenant;
  settings?: ShopSettings | null;
  shopName: string;
  shopPhone: string;
  shopWhatsApp: string;
  onOpenTrack: () => void;
  presentation?: ShopPresentation;
}) {
  const digits = shopPhone.replace(/[^\d+]/g, '');
  const whatsapp = shopWhatsApp.replace(/\D/g, '');
  const address = settings?.address || tenant.address;
  const website = webUrl(tenant.website, true);
  const email = tenant.email?.trim();
  const social = Object.entries(settings?.social_links ?? {}).flatMap(([name, link]) => {
    const url = webUrl(link, true);
    return url ? [{ name, url }] : [];
  });
  const credit = settings?.show_waarwi_badge !== false;
  const logo = webUrl(settings?.logo_url) || webUrl(tenant.logo_url);

  if (presentation?.footerBlocks) {
    const enabled = new Set(presentation.footerBlocks);
    const methods = shopPublicOrderLabels(settings ?? null);
    const hours = presentation.openingHours?.trim();
    const socialNames: Record<string, string> = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };

    return (
      <footer className="shop-presentation-footer shop-footer-blocks">
        <div className="shop-presentation-inner shop-presentation-footer-content">
          {enabled.has('identity') && (
            <section data-footer-block="identity">
              {logo ? <>
                <h2 className="sr-only">{shopName}</h2>
                <ShopBrand name={shopName} logo={settings?.logo_url} fallbackLogo={tenant.logo_url} />
              </> : <h2>{shopName}</h2>}
              {settings?.footer_text && <p>{settings.footer_text}</p>}
            </section>
          )}
          {enabled.has('help') && (
            <section data-footer-block="help" className="shop-presentation-footer-links">
              <h2>Aide</h2>
              <button type="button" onClick={onOpenTrack}><IconClock size={19} aria-hidden="true" />Suivre ma commande</button>
              {/\d/.test(digits) && <a href={'tel:' + digits}><IconPhone size={19} aria-hidden="true" />{shopPhone}</a>}
              {email && <a href={'mailto:' + encodeURIComponent(email)}><IconMail size={19} aria-hidden="true" />{email}</a>}
              {website && <a href={website} target="_blank" rel="noopener noreferrer"><IconWorld size={19} aria-hidden="true" />Site internet</a>}
            </section>
          )}
          {enabled.has('fulfilment') && methods.delivery.length > 0 && (
            <section data-footer-block="fulfilment">
              <h2>Retrait et paiement</h2>
              <p>{methods.delivery.join(' · ')}</p>
              <p>{methods.payment.join(' · ')}</p>
            </section>
          )}
          {enabled.has('hours') && hours && (
            <section data-footer-block="hours">
              <h2>Horaires</h2>
              <p>{hours}</p>
            </section>
          )}
          {enabled.has('whatsapp') && whatsapp && (
            <section data-footer-block="whatsapp" className="shop-presentation-footer-links">
              <h2>Contact</h2>
              <a href={'https://wa.me/' + whatsapp} target="_blank" rel="noopener noreferrer"><IconMessageCircle size={19} aria-hidden="true" />Écrire sur WhatsApp</a>
            </section>
          )}
          {enabled.has('address') && address && (
            <section data-footer-block="address">
              <h2>Adresse</h2>
              <p className="shop-presentation-address"><IconMapPin size={19} aria-hidden="true" />{address}</p>
            </section>
          )}
          {enabled.has('social') && social.length > 0 && (
            <section data-footer-block="social" className="shop-presentation-footer-links">
              <h2>Réseaux</h2>
              {social.map(({ url, name }) => <a key={name} href={url} target="_blank" rel="noopener noreferrer">{socialNames[name] ?? name}</a>)}
            </section>
          )}
          {credit && (
            <div className="shop-footer-credit shop-presentation-footer-links">
              <a href="https://waarwi.com" target="_blank" rel="noopener noreferrer">Boutique propulsée par WAARWI</a>
            </div>
          )}
        </div>
      </footer>
    );
  }

  return (
    <footer className="shop-presentation-footer">
      <div className="shop-presentation-inner shop-presentation-footer-content">
        <div>
          {logo
            ? <ShopBrand name={shopName} logo={settings?.logo_url} fallbackLogo={tenant.logo_url} />
            : <strong>{shopName}</strong>}
          {settings?.footer_text && <p>{settings.footer_text}</p>}
          {address && <p className="shop-presentation-address"><IconMapPin size={19} aria-hidden="true" />{address}</p>}
        </div>
        <div className="shop-presentation-footer-links">
          <button type="button" onClick={onOpenTrack}><IconClock size={19} aria-hidden="true" />Suivre ma commande</button>
          {/\d/.test(digits) && <a href={'tel:' + digits}><IconPhone size={19} aria-hidden="true" />{shopPhone}</a>}
          {whatsapp && <a href={'https://wa.me/' + whatsapp} target="_blank" rel="noopener noreferrer"><IconMessageCircle size={19} aria-hidden="true" />WhatsApp</a>}
          {email && <a href={'mailto:' + encodeURIComponent(email)}><IconMail size={19} aria-hidden="true" />{email}</a>}
          {website && <a href={website} target="_blank" rel="noopener noreferrer"><IconWorld size={19} aria-hidden="true" />Site internet</a>}
        </div>
        {(social.length > 0 || credit) && (
          <div className="shop-presentation-footer-links">
            {social.map(({ url, name }) => <a key={name} href={url} target="_blank" rel="noopener noreferrer">{name}</a>)}
            {credit && <a href="https://waarwi.com" target="_blank" rel="noopener noreferrer">Boutique propulsée par WAARWI</a>}
          </div>
        )}
      </div>
    </footer>
  );
}

const exampleArticle: ShopArticle = {
  id: 'preview',
  name: 'Article de démonstration avec une désignation complète',
  internal_ref: 'APERÇU-001',
  oem_ref: '',
  brand: '',
  category_id: null,
  sale_price: 0,
  image_url: null,
  description: '',
  unit: 'Pièce',
  condition: '',
  stock_qty: 8,
  compatibilities: [],
};

const exampleCatalogue = ['Station d’accueil USB-C', 'Clavier compact', 'Écran de bureau', 'Casque audio', 'Support pour ordinateur']
  .map((name, index) => ({ ...exampleArticle, id: `preview-${index}`, name }));

const exampleCart: CartItem[] = [
  { article: { ...exampleCatalogue[0], image_url: '/shop-preview-product.webp' }, qty: 2, unit_price: 8000 },
  { article: exampleCatalogue[1], qty: 1, unit_price: 12000 },
];

const exampleTotal = exampleCart.reduce((sum, item) => sum + item.qty * item.unit_price, 0);
const exampleConfirmation: OrderConfirmation = {
  order_number: 'WEB-00001', total: exampleTotal, items: exampleCart,
  customer_name: 'Client de démonstration', delivery_mode: 'retrait', payment_mode: 'retrait',
};
const exampleTracking: TrackedOrder = {
  order_number: exampleConfirmation.order_number,
  total: exampleTotal, status: 'en_preparation', payment_status: 'non_paye',
  delivery_mode: 'retrait', payment_mode: 'retrait', created_at: '2026-12-01T10:00:00Z',
  items: exampleCart.map(item => ({
    article_name: item.article.name, quantity: item.qty, unit_price: item.unit_price, line_total: item.qty * item.unit_price,
  })),
  history: [{ new_status: 'nouvelle', created_at: '2026-12-01T10:00:00Z' }, { new_status: 'en_preparation', created_at: '2026-12-01T11:00:00Z' }],
};

function previewOnly() {
  // The preview presents real components without submitting a shop action.
}

export type ShopPresentationPreviewScreen = 'storefront' | 'product' | 'cart' | 'checkout' | 'confirmation' | 'tracking';

export function ShopPresentationPreview({
  presentation, shopName, shopLogo, settings, articles, mode, className, view = 'storefront', previewSlideIndex,
}: {
  presentation: ShopPresentation;
  shopName: string;
  shopLogo?: string;
  settings?: ShopSettings | null;
  articles?: ShopArticle[];
  mode?: ShopPresentation['mode'];
  className?: string;
  view?: ShopPresentationPreviewScreen;
  previewSlideIndex?: number;
}) {
  const config = mode ? { ...presentation, mode } : presentation;
  const columns = config.theme === 'galerie' ? config.catalogueColumns : undefined;
  if (view !== 'storefront' && view !== 'product') {
    const tenant = { id: 'preview', name: shopName, logo_url: shopLogo || '', phone: '', currency: 'XOF' };
    const screens = {
      cart: <ShopPurchaseCart cart={exampleCart} cartTotal={exampleTotal} drawer={false} preview checking={false}
        message="" onClose={previewOnly} onQtyChange={previewOnly} onCheckout={previewOnly} />,
      checkout: <ShopCheckoutFlow cart={exampleCart} cartTotal={exampleTotal} tenant={tenant} shopName={shopName}
        shopSettings={{ ...DEFAULT_SHOP_SETTINGS, delivery_modes: ['retrait'], payment_modes: ['retrait'] }}
        preview visualPreview onBack={previewOnly} onConfirmed={previewOnly} />,
      confirmation: <ShopOrderConfirmation confirmation={exampleConfirmation} shopName={shopName} shopWhatsApp=""
        onBackToShop={previewOnly} onTrack={previewOnly} />,
      tracking: <ShopTrackOrder shopName={shopName} shopLogo={shopLogo} initialOrderNumber={exampleTracking.order_number}
        exampleReceipt={exampleTracking} onBack={previewOnly} />,
    };
    return <ShopPresentationScope presentation={config} className={className}>{screens[view]}</ShopPresentationScope>;
  }
  if (view === 'product') return (
    <ShopPresentationScope presentation={config} className={className}>
      <ShopPurchaseDetail article={articles?.[0] ?? { ...exampleArticle, image_url: '/shop-preview-product.webp' }}
        cartQty={0} onAdd={previewOnly} onOpenCart={previewOnly} onClose={previewOnly} catalogueHref="#catalogue"
        exampleImages={articles?.[0] ? undefined : ['/shop-preview-product-detail.webp']}
        stockThreshold={config.lowStockThreshold ?? settings?.low_stock_threshold ?? 3}
        showStock={(config.showStock ?? settings?.show_stock) !== false}
        showReferences={(config.showReferences ?? settings?.show_references) !== false} presentation={config} settings={settings} />
    </ShopPresentationScope>
  );
  return (
    <ShopPresentationScope presentation={config} className={['shop-public-storefront', className].filter(Boolean).join(' ')}>
      <ShopPresentationHeader
        shopName={shopName}
        shopLogo={shopLogo}
        cartCount={0}
        search=""
        onSearchChange={previewOnly}
        onOpenCart={previewOnly}
        onOpenTrack={previewOnly}
      />
      <ShopPresentationHero shopName={shopName} settings={settings} presentation={config}
        preview previewSlideIndex={previewSlideIndex} onBrowse={previewOnly} />
      <div className="shop-presentation-inner shop-presentation-preview-catalogue">
        <h2>Catalogue</h2>
        <div className="shop-presentation-grid">
          {(articles ?? (columns ? exampleCatalogue : [exampleArticle])).slice(0, columns ?? 4).map(article => (
            <ShopPresentationCard
              key={article.id}
              article={article}
              presentation={config}
              cartQty={0}
              onDetail={previewOnly}
              onAddToCart={previewOnly}
              showReferences={config.showReferences ?? settings?.show_references}
              showStock={config.showStock ?? settings?.show_stock}
              lowStockThreshold={config.lowStockThreshold ?? settings?.low_stock_threshold}
            />
          ))}
        </div>
      </div>
      {config.footerBlocks && (
        <ShopPresentationFooter tenant={{ id: 'preview', name: shopName, logo_url: shopLogo || '', phone: settings?.phone || '', currency: 'XOF' }}
          settings={settings} shopName={shopName} shopPhone={settings?.phone || ''} shopWhatsApp={settings?.whatsapp || ''}
          onOpenTrack={previewOnly} presentation={config} />
      )}
    </ShopPresentationScope>
  );
}
