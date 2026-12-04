import { useState, type CSSProperties } from 'react';
import { ShopLazyImage } from './ShopLazyImage';
import './shop-product-media.css';

export function ShopProductMedia({ src, name, adapted, additional }: { src: string; name: string; adapted?: boolean; additional?: boolean }) {
  const [ratio, setRatio] = useState(1);

  return (
    <div className="shop-purchase-product-media" data-adapted={adapted || undefined}>
      <div className="shop-purchase-product-frame" style={adapted ? { '--shop-product-ratio': ratio } as CSSProperties : undefined}>
        <ShopLazyImage src={src} alt={name} className="shop-purchase-product-image" fallbackClassName="shop-purchase-product-image"
          referrerPolicy={additional ? 'no-referrer' : undefined}
          onSize={adapted ? (width, height) => {
            if (width > 0 && height > 0) setRatio(Math.max(0.85, Math.min(1.5, width / height)));
          } : undefined} />
      </div>
    </div>
  );
}
