import { useState } from 'react';
import { ShopLazyImage } from './ShopLazyImage';
import { ShopProductMedia } from './ShopProductMedia';
import { publicPhotoUrls } from './useShopAdditionalPhotos';

export function ShopProductGallery({ src, name, adapted, images }: {
  src: string | null;
  name: string;
  adapted?: boolean;
  images: readonly string[];
}) {
  const [selection, setSelection] = useState<string | null>(null);

  const primaryUrls = src ? new Set([src, ...publicPhotoUrls([src])]) : new Set<string>();
  const photos = [...(src ? [src] : []), ...new Set(images.filter(photo => !primaryUrls.has(photo)))];
  const active = selection && photos.includes(selection) ? selection : photos[0];
  if (!active) return null;
  const position = photos.indexOf(active) + 1;

  return (
    <div className="shop-product-gallery">
      <div className="shop-product-gallery-stage">
        <ShopProductMedia key={active} src={active} name={photos.length > 1 ? `${name} · Photo ${position} sur ${photos.length}` : name}
          adapted={adapted} additional={active !== src} />
        {photos.length > 1 && (
          <div className="shop-product-thumbnails" role="group" aria-label="Photos du produit">
            {photos.map((photo, index) => (
              <button key={photo} type="button" aria-label={`Voir la photo ${index + 1} sur ${photos.length}`}
                aria-pressed={active === photo} onClick={() => setSelection(photo)}>
                <ShopLazyImage src={photo} alt="" fallbackIconSize={18} referrerPolicy="no-referrer" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
