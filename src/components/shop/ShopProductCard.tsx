import { ShoppingCart } from 'lucide-react';
import type { ShopArticle, Category } from '../../lib/shopTypes';
import { stockBadge } from '../../lib/shopTypes';
import { formatFCFA } from '../../lib/format';
import type { ShopThemeConfig } from '../../lib/shopThemes';
import { ShopLazyImage } from './ShopLazyImage';

type Props = {
  article: ShopArticle;
  categories: Category[];
  cartQty: number;
  onDetail: () => void;
  detailHref?: string;
  onAddToCart: () => void;
  theme: ShopThemeConfig;
  showReferences: boolean;
  showStock: boolean;
  lowStockThreshold: number;
};

export function ShopProductCard({
  article,
  cartQty,
  onDetail,
  detailHref,
  onAddToCart,
  showReferences,
  showStock,
  lowStockThreshold,
}: Props) {
  const badge = stockBadge(article.stock_qty, lowStockThreshold);
  const outOfStock = article.stock_qty < 1;
  const hasPrice = Number.isFinite(article.sale_price) && article.sale_price >= 0;
  const maxReached = cartQty >= article.stock_qty;
  const title = (
    <>
      <div className="shop-legacy-card-title text-xs font-semibold text-neutral-900 leading-tight">{article.name}</div>
      {showReferences && article.internal_ref && (
        <div className="shop-legacy-card-reference text-[0.6875rem] text-neutral-600 mt-0.5">{article.internal_ref}</div>
      )}
    </>
  );

  return (
    <div className="group flex flex-col bg-white hover:bg-neutral-50/50 transition-colors">
      {/* Image */}
      <button
        onClick={onDetail}
        className="relative w-full aspect-square overflow-hidden bg-white shrink-0"
        aria-label={`Voir ${article.name}`}
      >
        <ShopLazyImage
          src={article.image_url}
          alt={article.name}
          className="w-full h-full object-contain p-2"
          fallbackClassName="w-full h-full p-2"
          fallbackIconSize={20}
        />
        {showStock && (
          <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
            <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
            <span className="text-[9px] font-medium text-neutral-500">{badge.label}</span>
          </div>
        )}
      </button>

      {/* Info */}
      <div className="flex-1 flex flex-col px-2 pt-1.5 pb-2">
        {detailHref ? (
          <a href={detailHref} className="flex-1 text-left" onClick={event => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onDetail();
          }}>{title}</a>
        ) : <button type="button" onClick={onDetail} className="flex-1 text-left">{title}</button>}

        <div className="text-[11px] font-bold text-neutral-900 num mt-1">
          {hasPrice ? formatFCFA(article.sale_price) : 'Prix à confirmer'}
        </div>

        {/* CTA */}
        <button
          onClick={onAddToCart}
          disabled={!hasPrice || outOfStock || maxReached}
          className={`mt-1.5 inline-flex min-h-11 items-center justify-center gap-1 px-2 py-1 text-xs font-bold transition-all ${
            !hasPrice || outOfStock || maxReached
              ? 'border border-neutral-200 text-neutral-300 cursor-not-allowed'
              : 'bg-neutral-900 text-white hover:bg-neutral-800 active:scale-95'
          }`}
        >
          {!hasPrice ? (
            'Sur demande'
          ) : outOfStock ? (
            'Rupture'
          ) : maxReached ? (
            'Max'
          ) : (
            <>
              <ShoppingCart className="w-2.5 h-2.5" />
              Ajouter
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export function ShopProductCardSkeleton() {
  return (
    <div className="flex flex-col bg-white">
      <div className="w-full aspect-square bg-neutral-50 animate-pulse" />
      <div className="px-2 pt-1.5 pb-2">
        <div className="h-2.5 bg-neutral-100 mb-1 w-3/4 animate-pulse" />
        <div className="h-2.5 bg-neutral-100 mt-1 w-1/3 animate-pulse" />
        <div className="h-5 bg-neutral-100 mt-1.5 w-12 animate-pulse" />
      </div>
    </div>
  );
}
