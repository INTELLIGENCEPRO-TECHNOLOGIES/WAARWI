import { useState } from 'react';
import { Package } from 'lucide-react';

type ShopLazyImageProps = {
  src: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  fallbackIconSize?: number;
  onSize?: (width: number, height: number) => void;
  referrerPolicy?: 'no-referrer';
};

export function ShopLazyImage({
  src,
  alt,
  className = '',
  fallbackClassName = '',
  fallbackIconSize = 32,
  onSize,
  referrerPolicy,
}: ShopLazyImageProps) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  if (!src || errored) {
    return (
      <div
        className={`flex items-center justify-center ${fallbackClassName}`}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
      >
        <Package
          style={{ width: fallbackIconSize, height: fallbackIconSize }}
          className="text-slate-300 opacity-40"
        />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy={referrerPolicy}
      onLoad={({ currentTarget }) => {
        onSize?.(currentTarget.naturalWidth, currentTarget.naturalHeight);
        setLoaded(true);
      }}
      onError={() => setErrored(true)}
      className={`shop-lazy-img ${loaded ? 'loaded' : ''} ${className}`}
    />
  );
}
