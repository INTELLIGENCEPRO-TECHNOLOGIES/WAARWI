import { useState } from 'react';
import '../../styles/shop-storefront.css';

function imageUrl(value?: string | null) {
  const source = value?.trim();
  if (!source) return undefined;
  if (source.startsWith('/') && !source.startsWith('//') && !source.startsWith('/\\')) return source;
  try {
    const url = new URL(source);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function ShopBrand({ name, logo, fallbackLogo, className }: {
  name: string;
  logo?: string | null;
  fallbackLogo?: string | null;
  className?: string;
}) {
  const [failed, setFailed] = useState<string[]>([]);
  const source = [imageUrl(logo), imageUrl(fallbackLogo)].find(url => url && !failed.includes(url));

  return (
    <div className={className ? 'shop-brand ' + className : 'shop-brand'}>
      {source ? (
        <img key={source} className="shop-brand-image" src={source} alt={name} width={144} height={42}
          onError={() => setFailed(previous => [...previous, source])} />
      ) : <span>{name}</span>}
    </div>
  );
}
