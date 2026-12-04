import type { ShopSettings } from '../../lib/shopTypes';

type Props = {
  settings: ShopSettings | null;
  shopName: string;
  onScrollToProducts?: () => void;
};

export function ShopHero({ settings, shopName, onScrollToProducts }: Props) {
  const coverImage = settings?.cover_image_url?.trim();
  const title = settings?.hero_title?.trim();
  const subtitle = settings?.hero_subtitle?.trim();
  const ctaLabel = settings?.hero_cta_label?.trim();

  if (!coverImage && !title && !subtitle) return <h1 className="sr-only">{shopName}</h1>;

  return (
    <section className="shop-legacy-cover">
      {coverImage && <div className="shop-legacy-cover-image">
        <img src={coverImage} alt={settings?.cover_image_alt ?? ''} width={960} height={360}
          {...{ fetchpriority: 'high' }}
          style={{ objectPosition: `${settings?.cover_focal_x ?? 50}% ${settings?.cover_focal_y ?? 50}%` }} />
      </div>}
      <h1 className={title ? 'shop-legacy-gutter shop-legacy-cover-title' : 'sr-only'}>{title || shopName}</h1>
      {(subtitle || ctaLabel) && <div className="shop-legacy-gutter shop-legacy-cover-copy">
        {subtitle && <p>{subtitle}</p>}
        {ctaLabel && onScrollToProducts && <button type="button" className="shop-purchase-primary" onClick={onScrollToProducts}>{ctaLabel}</button>}
      </div>}
    </section>
  );
}
