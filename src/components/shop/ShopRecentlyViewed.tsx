import { formatFCFA } from '../../lib/format';
import { shopProductPath } from '../../lib/shopRoutes';
import type { ShopArticle } from '../../lib/shopTypes';
import { ShopLazyImage } from './ShopLazyImage';

export function ShopRecentlyViewed({ slug, articles, onDetail }: {
  slug: string;
  articles: ShopArticle[];
  onDetail: (article: ShopArticle) => void;
}) {
  if (!articles.length) return null;
  return (
    <section className="shop-presentation-inner shop-legacy-gutter shop-recently-viewed" aria-labelledby="shop-recent-heading">
      <h2 id="shop-recent-heading">Récemment consultés</h2>
      <ul>
        {articles.map(article => (
          <li key={article.id}>
            <a href={shopProductPath(slug, article.id)} onClick={event => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              onDetail(article);
            }}>
              <ShopLazyImage src={article.image_url} alt="" className="shop-recent-image"
                fallbackClassName="shop-recent-image" fallbackIconSize={18} />
              <span>
                <strong>{article.name}</strong>
                <span>{Number.isFinite(article.sale_price) && article.sale_price >= 0 ? formatFCFA(article.sale_price) : 'Prix à confirmer'}</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
