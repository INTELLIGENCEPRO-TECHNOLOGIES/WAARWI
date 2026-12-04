import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  X,
  Package,
  ShoppingCart,
  LayoutGrid,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  AlertCircle,
} from 'lucide-react';
import { formatFCFA } from '../lib/format';
import { ShopTrackOrder } from '../components/ShopTrackOrder';
import type {
  Category,
  ShopArticle,
  ShopCatalogueSort,
  OrderConfirmation,
  VehicleBrand,
  VehicleModel,
} from '../lib/shopTypes';
import { getTheme } from '../lib/shopThemes';
import { filterShopArticles } from '../lib/shopCatalogue';
import { resolveShopArticles, SHOP_PAGE_SIZE } from '../lib/shopCatalogueApi';
import { shopPath, shopProductPath } from '../lib/shopRoutes';
import { useShopCatalogue } from '../components/shop/useShopCatalogue';
import { useShopTrackingPresentation } from '../components/shop/useShopTrackingPresentation';
import { usePersistentCart } from '../components/shop/usePersistentCart';
import { ShopProductCard } from '../components/shop/ShopProductCard';
import { ShopSearchBar } from '../components/shop/ShopSearchBar';
import { ShopFilters } from '../components/shop/ShopFilters';
import { ShopCartDrawer } from '../components/shop/ShopCartDrawer';
import { ShopProductDetail } from '../components/shop/ShopProductDetail';
import { ShopHero } from '../components/shop/ShopHero';
import { ShopFooter } from '../components/shop/ShopFooter';
import { ShopFeaturedRow } from '../components/shop/ShopFeaturedRow';
import { ShopCategoryScroller } from '../components/shop/ShopCategoryScroller';
import { ShopCategoryDialog } from '../components/shop/ShopCategoryDialog';
import { ShopCheckoutFlow } from '../components/shop/ShopCheckoutFlow';
import { ShopOrderConfirmation } from '../components/shop/ShopOrderConfirmation';
import { ShopAddFeedback } from '../components/shop/ShopAddFeedback';
import { ShopBrand } from '../components/shop/ShopBrand';
import { ShopRecentlyViewed } from '../components/shop/ShopRecentlyViewed';
import { useShopRecentlyViewed } from '../components/shop/useShopRecentlyViewed';
import { useShopReveal } from '../components/shop/useShopReveal';
import '../styles/shop-live-catalogue.css';
import {
  ShopPresentationCard,
  ShopPresentationFooter,
  ShopPresentationHeader,
  ShopPresentationHero,
  ShopPresentationScope,
} from '../components/shop/ShopPresentationView';
import { ShopPurchaseCart, ShopPurchaseDetail } from '../components/shop/ShopPurchaseViews';

const EMPTY_ARTICLES: ShopArticle[] = [];
const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_BRANDS: VehicleBrand[] = [];
const EMPTY_MODELS: VehicleModel[] = [];

// ─── Meta helpers ─────────────────────────────────────────────────────

function setMetaTag(attr: 'property' | 'name', key: string, content: string) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

const DEFAULT_TITLE = 'WAARWI — Plateforme Business 2.0 made in Sénégal';
const DEFAULT_DESC = 'WAARWI — Plateforme Business 2.0 made in Sénégal';
const DEFAULT_OG_IMAGE = '/waarwi-mark.png';

function applyShopMeta(name: string, tagline: string, logo: string) {
  document.title = `${name} — WAARWI`;
  setMetaTag('property', 'og:title', name);
  setMetaTag('property', 'og:description', tagline);
  setMetaTag('property', 'og:image', logo || DEFAULT_OG_IMAGE);
  setMetaTag('name', 'twitter:title', name);
  setMetaTag('name', 'twitter:description', tagline);
  setMetaTag('name', 'twitter:image', logo || DEFAULT_OG_IMAGE);
}

function resetMeta() {
  document.title = DEFAULT_TITLE;
  setMetaTag('property', 'og:title', DEFAULT_TITLE);
  setMetaTag('property', 'og:description', DEFAULT_DESC);
  setMetaTag('property', 'og:image', DEFAULT_OG_IMAGE);
  setMetaTag('name', 'twitter:title', DEFAULT_TITLE);
  setMetaTag('name', 'twitter:description', DEFAULT_DESC);
  setMetaTag('name', 'twitter:image', DEFAULT_OG_IMAGE);
}

// ─── Main component ───────────────────────────────────────────────────

export function Shop({ slug, initialView = 'shop', articleId }: { slug: string; initialView?: 'shop' | 'track' | 'product'; articleId?: string }) {
  const [view, setView] = useState<'shop' | 'product' | 'cart' | 'checkout' | 'confirmation' | 'track'>(initialView);
  const browseView = articleId ? 'product' : 'shop';
  const directTracking = initialView === 'track' && view === 'track';
  const trackingPresentation = useShopTrackingPresentation(directTracking ? slug : undefined);
  const {
    catalogue, legacy, query, changeFilters, setPage, retry, loading, pending, failed,
  } = useShopCatalogue(slug, !directTracking, articleId);
  const { search, category: filterCat, brand: filterBrand, model: filterModel, available: filterAvail, sort, page } = query;
  const tenant = catalogue?.tenant ?? null;
  const shopSettings = catalogue?.settings ?? null;
  const presentation = catalogue?.presentation ?? null;
  const shopSiteId = catalogue?.siteId ?? null;
  const preview = catalogue?.preview ?? false;
  const tenantId = tenant?.id ?? null;
  const articles = catalogue?.articles ?? EMPTY_ARTICLES;
  const categories = catalogue?.categories ?? EMPTY_CATEGORIES;
  const vehicleBrands = catalogue?.brands ?? EMPTY_BRANDS;
  const vehicleModels = catalogue?.models ?? EMPTY_MODELS;

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [detail, setDetail] = useState<ShopArticle | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartChecking, setCartChecking] = useState(false);
  const [cartMessage, setCartMessage] = useState('');
  const checkoutCheck = useRef<symbol | null>(null);
  const [confirmation, setConfirmation] = useState<OrderConfirmation | null>(null);
  const [addFeedback, setAddFeedback] = useState<number>();
  const feedbackSequence = useRef(0);
  const feedbackTimer = useRef<number>();
  const catalogueHeading = useRef<HTMLHeadingElement>(null);
  const catalogueScroll = useRef({ root: 0, window: 0 });
  const catalogueGrid = useRef<HTMLDivElement>(null);

  const resolvePaged = useCallback((ids: string[], signal: AbortSignal) => {
    if (!tenantId || !shopSiteId) return Promise.reject(new Error('Missing shop scope'));
    return resolveShopArticles(slug, shopSiteId, tenantId, ids, signal);
  }, [slug, tenantId, shopSiteId]);
  const resolveLegacy = useCallback(async () => articles, [articles]);
  const { cart, addToCart, setCartQty, removeFromCart, clearCart, validate } = usePersistentCart(
    tenantId, shopSiteId, legacy ? resolveLegacy : resolvePaged,
  );
  const { remember, recentArticles } = useShopRecentlyViewed(slug, shopSiteId,
    presentation?.recentlyViewed === true && !preview, view === 'shop', legacy ? resolveLegacy : resolvePaged);

  useEffect(() => { void validate(); }, [validate]);
  useEffect(() => () => window.clearTimeout(feedbackTimer.current), []);

  function addArticle(article: ShopArticle, quantity = 1) {
    if (!addToCart(article, quantity)) return;
    window.clearTimeout(feedbackTimer.current);
    setAddFeedback(++feedbackSequence.current);
    feedbackTimer.current = window.setTimeout(() => setAddFeedback(undefined), 2800);
  }

  function openDetail(article: ShopArticle) {
    setAddFeedback(undefined);
    remember(article.id);
    setDetail(article);
  }

  function closeDetail() {
    setAddFeedback(undefined);
    setDetail(null);
  }

  function setSearch(value: string) { changeFilters({ search: value }); }
  function setFilterCat(category: string) { changeFilters({ category }); }
  function setFilterBrand(brand: string) { changeFilters({ brand, model: '' }); }
  function setFilterModel(model: string) { changeFilters({ model }); }
  function setFilterAvail(available: boolean) { changeFilters({ available }); }
  function setSort(value: ShopCatalogueSort) { changeFilters({ sort: value }); }

  // ── Cart helpers ──
  const cartTotal = useMemo(() => cart.reduce((s, i) => s + i.unit_price * i.qty, 0), [cart]);
  const cartCount = useMemo(() => cart.reduce((s, i) => s + i.qty, 0), [cart]);

  const handleOrderConfirmed = (conf: OrderConfirmation) => {
    setConfirmation(conf);
    clearCart();
    setCartOpen(false);
    navigate('confirmation');
  };

  // ── Filtered articles ──
  const filtered = useMemo(() => {
    if (!legacy) return articles;
    const matching = filterShopArticles(articles, categories, {
      search,
      categoryId: filterCat,
      brand: vehicleBrands.find(brand => brand.id === filterBrand),
      model: vehicleModels.find(model => model.id === filterModel),
      availableOnly: filterAvail,
    });
    if (sort === 'price-asc') return matching.sort((a, b) => a.sale_price - b.sale_price);
    if (sort === 'price-desc') return matching.sort((a, b) => b.sale_price - a.sale_price);
    if (sort === 'name') return matching.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
    return matching;
  }, [legacy, articles, categories, search, filterCat, filterBrand, filterModel, filterAvail, sort, vehicleBrands, vehicleModels]);

  const modelsForBrand = vehicleModels.filter(m => !filterBrand || m.brand_id === filterBrand);
  const activeFilters = [filterCat, filterBrand, filterModel, filterAvail].filter(Boolean).length;

  const total = legacy ? filtered.length : catalogue?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / SHOP_PAGE_SIZE));
  const currentPage = legacy ? Math.min(page, totalPages) : catalogue?.page ?? 1;
  const paginatedArticles = legacy
    ? filtered.slice((currentPage - 1) * SHOP_PAGE_SIZE, currentPage * SHOP_PAGE_SIZE)
    : filtered;
  const motion = presentation?.motion !== false;
  const motionClass = motion ? 'shop-motion-enabled' : 'shop-motion-disabled';
  useShopReveal(catalogueGrid, paginatedArticles, motion && view === 'shop' && !pending && !failed);

  const autoMode = (tenant?.business_type || 'auto_parts') === 'auto_parts';
  const theme = getTheme(shopSettings);
  const shopName = shopSettings?.shop_name || tenant?.name || 'Boutique';
  const shopPhone = shopSettings?.phone || tenant?.phone || '';
  const shopWhatsApp = shopSettings?.whatsapp || '';
  const shopLogo = shopSettings?.logo_url || tenant?.logo_url || '';
  const directArticle = articleId ? articles.find(article => article.id === articleId) : undefined;
  const showReferences = presentation?.showReferences ?? shopSettings?.show_references ?? true;
  const showStock = presentation?.showStock ?? shopSettings?.show_stock ?? true;
  const stockThreshold = presentation?.lowStockThreshold ?? shopSettings?.low_stock_threshold ?? 3;

  useEffect(() => {
    if (view === 'product' && directArticle) remember(directArticle.id);
  }, [view, directArticle, remember]);

  useEffect(() => {
    if (document.head.querySelector('link[rel="canonical"]')) return;
    if (tenantId && !articleId && view !== 'track') {
      const tagline = shopSettings?.tagline || `${shopName} sur WAARWI`;
      applyShopMeta(shopName, tagline, shopLogo);
    }
    if (directArticle && view !== 'track') {
      applyShopMeta(directArticle.name, directArticle.description || `${directArticle.name} chez ${shopName}`, directArticle.image_url || shopLogo);
    }
    if (view === 'track') document.title = 'Suivi de commande — WAARWI';
  }, [tenantId, view, shopName, shopLogo, shopSettings?.tagline, directArticle, articleId]);
  useEffect(() => () => {
    if (!document.head.querySelector('link[rel="canonical"]')) resetMeta();
  }, []);

  const featuredKey = !articleId && !presentation && theme.showFeaturedRow ? catalogue?.featuredIds.join(',') ?? '' : '';
  const [resolvedFeatured, setResolvedFeatured] = useState<{ key: string; articles: ShopArticle[] } | null>(null);

  useEffect(() => {
    if (!featuredKey || legacy || !tenantId || !shopSiteId) return;
    const controller = new AbortController();
    const key = shopSiteId + ':' + featuredKey;
    void resolvePaged(featuredKey.split(','), controller.signal).then(items => {
      if (!controller.signal.aborted) setResolvedFeatured({ key, articles: items });
    }).catch(() => {});
    return () => controller.abort();
  }, [featuredKey, legacy, resolvePaged, tenantId, shopSiteId]);

  const allFeatured = resolvedFeatured?.key === shopSiteId + ':' + featuredKey ? resolvedFeatured.articles : [];
  const featuredArticles = featuredKey
    ? featuredKey.split(',').flatMap(id => {
      const item = articles.find(article => article.id === id) ?? allFeatured.find(article => article.id === id);
      return item ? [item] : [];
    })
    : articles.slice(0, 6);

  function navigate(next: typeof view) {
    const root = document.getElementById('root');
    if (view === browseView && next !== browseView) {
      catalogueScroll.current = { root: root?.scrollTop ?? 0, window: window.scrollY };
    }
    setAddFeedback(undefined);
    setView(next);
    requestAnimationFrame(() => {
      const previous = next === browseView ? catalogueScroll.current : { root: 0, window: 0 };
      root?.scrollTo({ top: previous.root });
      window.scrollTo({ top: previous.window });
    });
  }

  function focusCatalogue() {
    requestAnimationFrame(() => {
      const heading = catalogueHeading.current;
      if (!heading) return;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    });
  }

  function browseCampaign(categoryId?: string) {
    if (categoryId && categories.some(category => category.id === categoryId)) setFilterCat(categoryId);
    focusCatalogue();
  }

  function changePage(next: number) {
    setPage(next);
    focusCatalogue();
  }

  function openPresentationCart() {
    closeDetail();
    setCartMessage('');
    const drawer = presentation && (presentation.theme === 'galerie' || presentation.theme === 'courses')
      && matchMedia('(min-width: 900px)').matches;
    if (drawer) setCartOpen(true);
    else navigate('cart');
  }

  function openLegacyCart() {
    setCartMessage('');
    setCartOpen(true);
  }

  function clearFilters() {
    changeFilters({ search: '', category: '', brand: '', model: '', available: false });
  }

  function cancelCheckoutCheck() {
    checkoutCheck.current = null;
    setCartChecking(false);
  }

  function closeCart() {
    cancelCheckoutCheck();
    setCartOpen(false);
  }

  async function startCheckout() {
    if (preview || checkoutCheck.current || !cart.length) return;
    if (cart.length > 200) {
      setCartMessage('La commande peut contenir jusqu’à 200 articles différents. Retirez quelques lignes pour continuer.');
      return;
    }
    const check = Symbol();
    checkoutCheck.current = check;
    setCartChecking(true);
    setCartMessage('');
    try {
      const result = await validate();
      if (checkoutCheck.current !== check) return;
      if (result === 'changed') {
        setCartMessage('Les prix ou les quantités disponibles ont changé. Vérifiez votre panier pour continuer.');
        return;
      }
      if (result !== 'unchanged') {
        setCartMessage('La vérification du panier a échoué. Votre panier est conservé. Réessayez.');
        return;
      }
      setCartOpen(false);
      navigate('checkout');
    } finally {
      if (checkoutCheck.current === check) cancelCheckoutCheck();
    }
  }

  if (view === 'track') {
    const tracking = (
      <ShopTrackOrder
        key={slug}
        slug={slug}
        tenantId={tenant?.id}
        shopName={tenant ? shopName : 'Suivi de commande'}
        shopLogo={shopSettings?.logo_url}
        fallbackLogo={tenant?.logo_url}
        shopPhone={shopPhone}
        onBack={() => {
          if (directTracking) window.location.assign(shopPath(slug));
          else navigate(browseView);
        }}
        initialOrderNumber={confirmation?.order_number}
      />
    );
    return <ShopPresentationScope presentation={presentation ?? trackingPresentation}
      className={(presentation ?? trackingPresentation)?.motion === false ? 'shop-motion-disabled' : 'shop-motion-enabled'}>{tracking}</ShopPresentationScope>;
  }

  if (loading) return <ShopLoader />;
  if (failed && !tenant) return <ShopLoadError onRetry={retry} />;
  if (!tenant) return <ShopNotFound slug={slug} />;

  if (view === 'cart') {
    const contents = (
      <ShopPurchaseCart
        cart={cart} cartTotal={cartTotal} drawer={false} preview={preview}
        onClose={() => { cancelCheckoutCheck(); navigate(browseView); }} onQtyChange={setCartQty} onCheckout={startCheckout}
        checking={cartChecking} message={cartMessage}
      />
    );
    return presentation ? <ShopPresentationScope presentation={presentation}>{contents}</ShopPresentationScope> : contents;
  }

  // ── Checkout view ──
  if (view === 'checkout' && tenant) {
    const checkout = (
      <ShopCheckoutFlow
        cart={cart}
        cartTotal={cartTotal}
        tenant={tenant}
        shopSiteId={shopSiteId}
        shopName={shopName}
        shopSettings={shopSettings}
        preview={preview}
        onBack={refresh => {
          if (refresh) {
            retry();
            if (!legacy) void validate();
            setCartMessage('Votre panier est en cours de mise à jour. Vérifiez les prix et les quantités avant de commander.');
          }
          if (!presentation && !articleId) setCartOpen(true);
          navigate(presentation || articleId ? 'cart' : 'shop');
        }}
        onConfirmed={handleOrderConfirmed}
      />
    );
    return presentation ? <ShopPresentationScope presentation={presentation}>{checkout}</ShopPresentationScope> : checkout;
  }

  // ── Confirmation view ──
  if (view === 'confirmation' && confirmation) {
    const receipt = (
      <ShopOrderConfirmation
        confirmation={confirmation}
        shopName={shopName}
        shopWhatsApp={shopWhatsApp}
        onBackToShop={() => {
          if (articleId) window.location.assign(shopPath(slug));
          else { navigate('shop'); setConfirmation(null); }
        }}
        onTrack={() => navigate('track')}
      />
    );
    return presentation ? <ShopPresentationScope presentation={presentation}>{receipt}</ShopPresentationScope> : receipt;
  }

  if (view === 'product') {
    const contents = directArticle ? (
      <>
        <ShopPurchaseDetail article={directArticle} catalogueHref={shopPath(slug)}
          cartQty={cart.find(item => item.article.id === directArticle.id)?.qty ?? 0}
          slug={slug} onAdd={quantity => addArticle(directArticle, quantity)} onOpenCart={openPresentationCart} onClose={() => window.location.assign(shopPath(slug))}
          addFeedback={addFeedback}
          stockThreshold={stockThreshold} showStock={showStock} showReferences={showReferences} presentation={presentation} settings={shopSettings} />
        {cartOpen && (
          <ShopPurchaseCart cart={cart} cartTotal={cartTotal} drawer preview={preview} onQtyChange={setCartQty}
            onClose={closeCart} onCheckout={startCheckout} checking={cartChecking} message={cartMessage} />
        )}
      </>
    ) : (
      <main className="shop-purchase-page">
        <h1>Article indisponible</h1>
        <a href={shopPath(slug)} className="shop-purchase-back">Retour au catalogue</a>
      </main>
    );
    return <ShopPresentationScope presentation={presentation} className={motionClass}>{contents}</ShopPresentationScope>;
  }

  if (presentation) {
    const rootCategories = categories.filter(category => !category.parent_id).slice(0, 6);

    return (
      <ShopPresentationScope presentation={presentation} className={`shop-public-storefront ${motionClass}`}>
        {preview && <p className="shop-presentation-notice">Aperçu de votre boutique. Les commandes sont désactivées.</p>}
        <ShopPresentationHeader
          shopName={shopName} shopLogo={shopSettings?.logo_url} fallbackLogo={tenant.logo_url} cartCount={cartCount} search={search}
          onSearchChange={setSearch} onOpenCart={openPresentationCart} onOpenTrack={() => navigate('track')}
        />
        {!search && !activeFilters ? (
          <ShopPresentationHero shopName={shopName} settings={shopSettings} presentation={presentation} onBrowse={browseCampaign} />
        ) : <h1 className="sr-only">{shopName}</h1>}
        <main id="catalogue" className="shop-presentation-inner shop-live-catalogue">
          {presentation.layout === 'vitrine' && rootCategories.length > 0 && (
            <aside className="shop-live-rail" aria-label="Accès rapide aux catégories">
              <h2>Catégories</h2>
              <button type="button" aria-pressed={!filterCat} onClick={() => setFilterCat('')}>Tout voir</button>
              {rootCategories.map(category => (
                <button key={category.id} type="button" aria-pressed={filterCat === category.id} onClick={() => setFilterCat(category.id)}>
                  {category.name}
                </button>
              ))}
            </aside>
          )}
          <section className="shop-live-results" aria-labelledby="shop-catalogue-heading">
            <div className="shop-live-header">
              <div className="shop-live-heading">
                <h2 id="shop-catalogue-heading" ref={catalogueHeading} tabIndex={-1}>Catalogue</h2>
                <p role="status">{pending ? 'Chargement du catalogue…' : failed ? 'Catalogue indisponible' : `${total} produit${total !== 1 ? 's' : ''}`}</p>
              </div>
              <div className="shop-live-controls" data-has-categories={categories.length > 0}>
                {categories.length > 0 && (
                  <button type="button" className="shop-purchase-secondary" aria-haspopup="dialog" onClick={() => setCategoriesOpen(true)}>
                    <LayoutGrid size={18} aria-hidden="true" /> Catégories
                  </button>
                )}
                <button type="button" className="shop-purchase-secondary" aria-haspopup={presentation.readability ? 'dialog' : undefined} onClick={() => setFiltersOpen(true)}>
                  <SlidersHorizontal size={18} aria-hidden="true" /> Filtres et tri
                </button>
              </div>
            </div>
            {activeFilters > 0 && (
              <div className="shop-live-active-filters" aria-label="Filtres actifs">
                {filterCat && <FilterChip label={categories.find(category => category.id === filterCat)?.name ?? 'Catégorie'} onRemove={() => setFilterCat('')} />}
                {filterBrand && <FilterChip label={vehicleBrands.find(brand => brand.id === filterBrand)?.name ?? 'Constructeur'} onRemove={() => setFilterBrand('')} />}
                {filterModel && <FilterChip label={vehicleModels.find(model => model.id === filterModel)?.name ?? 'Modèle'} onRemove={() => setFilterModel('')} />}
                {filterAvail && <FilterChip label="En stock" onRemove={() => setFilterAvail(false)} />}
              </div>
            )}
            {pending ? <div className="shop-live-loading" aria-hidden="true" /> : failed ? <CatalogueRetry onRetry={retry} /> : total === 0 ? <EmptyResults search={search} hasFilters={activeFilters > 0} onClear={clearFilters} readability={presentation.readability} /> : (
              <div className="shop-presentation-grid" ref={catalogueGrid}>
                {paginatedArticles.map(article => (
                  <ShopPresentationCard
                    key={article.id} article={article} presentation={presentation}
                    cartQty={cart.find(item => item.article.id === article.id)?.qty ?? 0}
                    detailHref={preview ? undefined : shopProductPath(slug, article.id)}
                    onDetail={() => openDetail(article)} onAddToCart={() => addArticle(article)}
                    showReferences={showReferences} showStock={showStock} lowStockThreshold={stockThreshold}
                  />
                ))}
              </div>
            )}
            {!pending && !failed && totalPages > 1 && (
              <nav className="shop-live-pages" aria-label="Pages du catalogue">
                <button type="button" className="shop-purchase-icon" aria-label="Page précédente" disabled={currentPage === 1}
                  onClick={() => changePage(currentPage - 1)}>
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <span>Page {currentPage} sur {totalPages}</span>
                <button type="button" className="shop-purchase-icon" aria-label="Page suivante" disabled={currentPage === totalPages}
                  onClick={() => changePage(currentPage + 1)}>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              </nav>
            )}
          </section>
        </main>
        {!search && !activeFilters && <ShopRecentlyViewed slug={slug} articles={recentArticles} onDetail={openDetail} />}
        <ShopPresentationFooter
          tenant={tenant} settings={shopSettings} shopName={shopName} shopPhone={shopPhone} shopWhatsApp={shopWhatsApp}
          onOpenTrack={() => navigate('track')} presentation={presentation}
        />
        {categoriesOpen && (
          <ShopCategoryDialog categories={categories} selectedId={filterCat} onSelect={(id) => {
            setFilterCat(id);
            focusCatalogue();
          }} onClose={() => setCategoriesOpen(false)} />
        )}
        {filtersOpen && (
          <ShopFilters categories={[]} vehicleBrands={autoMode ? vehicleBrands : []} vehicleModels={autoMode ? modelsForBrand : []}
            accessibleDialog={presentation.readability}
            filterCat={filterCat} filterBrand={filterBrand} filterModel={filterModel} filterAvail={filterAvail} sort={sort}
            onCat={setFilterCat} onBrand={setFilterBrand}
            onModel={setFilterModel} onAvail={setFilterAvail} onSort={setSort} onClose={() => setFiltersOpen(false)} />
        )}
        {detail && (
          <ShopPurchaseDetail key={detail.id} article={detail} cartQty={cart.find(item => item.article.id === detail.id)?.qty ?? 0}
            slug={slug} onAdd={quantity => addArticle(detail, quantity)} onOpenCart={openPresentationCart} onClose={closeDetail}
            addFeedback={addFeedback}
            stockThreshold={stockThreshold} showStock={showStock} showReferences={showReferences} presentation={presentation} settings={shopSettings} />
        )}
        {cartOpen && (
          <ShopPurchaseCart cart={cart} cartTotal={cartTotal} drawer preview={preview} onQtyChange={setCartQty}
            onClose={closeCart} onCheckout={startCheckout} checking={cartChecking} message={cartMessage} />
        )}
        <ShopAddFeedback feedback={detail || cartOpen ? undefined : addFeedback} floating />
      </ShopPresentationScope>
    );
  }

  // ── Shop view ──
  return (
    <div className={`shop-public-storefront-legacy min-h-screen bg-white shop-container ${motionClass}`}>
      {preview && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs font-medium text-amber-800">
          Aperçu réservé à votre équipe : la boutique est désactivée et invisible pour les clients.
        </div>
      )}
      {/* Sticky header + search */}
      <div className="sticky top-0 z-40 bg-white border-b border-neutral-100">
        <header className="shop-legacy-gutter">
          <div className="flex items-center gap-3 py-3">
            <ShopBrand className="min-w-0 flex-1 text-sm font-bold text-neutral-900" name={shopName}
              logo={shopSettings?.logo_url} fallbackLogo={tenant.logo_url} />
            <div className="flex items-center gap-4 shrink-0">
              <button type="button" onClick={() => navigate('track')}
                className="min-h-11 min-w-11 text-xs font-medium text-neutral-500 hover:text-neutral-900 transition-colors">
                Suivi
              </button>
              <button type="button" onClick={openLegacyCart} aria-label={cartCount ? `Panier (${cartCount})` : 'Panier'}
                className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 transition-colors">
                <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                {cartCount > 0 && <span className="font-bold">{cartCount}</span>}
              </button>
            </div>
          </div>
        </header>

        {/* Promo banner */}
        {shopSettings?.promo_banner_active && shopSettings.promo_banner_text && (
          <p className="shop-legacy-gutter py-1.5 text-center text-xs font-bold text-white" style={{ background: shopSettings.promo_banner_color || '#dc2626' }}>
            {shopSettings.promo_banner_text}
          </p>
        )}

        {/* Search bar */}
        <div className="shop-legacy-gutter py-3">
          <ShopSearchBar
            value={search}
            onChange={setSearch}
            onOpenFilters={() => setFiltersOpen(true)}
            activeFilterCount={activeFilters}
            isAutoParts={autoMode}
          />
        </div>
      </div>

      {/* Hero */}
      <ShopHero
        settings={shopSettings}
        shopName={shopName}
        onScrollToProducts={focusCatalogue}
      />

      {/* Category bar */}
      {theme.showCategoryBar && (
        <ShopCategoryScroller
          categories={categories}
          filterCat={filterCat}
          onCat={setFilterCat}
          theme={theme}
        />
      )}

      {/* Featured row */}
      {theme.showFeaturedRow && featuredArticles.length > 0 && !search && !filterCat && (
        <ShopFeaturedRow
          articles={featuredArticles}
          cart={cart}
          onDetail={openDetail}
          onAddToCart={addArticle}
          onSetQty={(id, qty) => setCartQty(id, qty, featuredArticles.find(article => article.id === id)?.stock_qty ?? 0)}
          theme={theme}
        />
      )}

      {/* Active filter chips */}
      {activeFilters > 0 && (
        <div className="shop-legacy-gutter pt-3 flex items-center gap-2 flex-wrap">
          {filterCat && <FilterChip label={categories.find(c => c.id === filterCat)?.name || 'Catégorie'} onRemove={() => setFilterCat('')} />}
          {autoMode && filterBrand && <FilterChip label={vehicleBrands.find(b => b.id === filterBrand)?.name || 'Constructeur'} onRemove={() => setFilterBrand('')} />}
          {autoMode && filterModel && <FilterChip label={vehicleModels.find(m => m.id === filterModel)?.name || 'Modèle'} onRemove={() => setFilterModel('')} />}
          {filterAvail && <FilterChip label="En stock" onRemove={() => setFilterAvail(false)} />}
          <button onClick={() => changeFilters({ category: '', brand: '', model: '', available: false })} className="text-xs text-neutral-500 hover:text-red-600 font-medium transition-colors">Effacer</button>
        </div>
      )}

      {/* Results count */}
      <div className="shop-legacy-gutter pt-4 pb-2">
        <h2 id="shop-legacy-catalogue-heading" tabIndex={-1} ref={catalogueHeading} className="text-xs font-bold text-neutral-600 uppercase tracking-wider">
          {pending ? 'Chargement du catalogue…' : failed ? 'Catalogue indisponible' : total === 0 ? 'Aucun résultat' : `${total} article${total > 1 ? 's' : ''}`}
          {search && <span className="normal-case"> pour « {search} »</span>}
        </h2>
      </div>

      {/* Product grid */}
      <main className="shop-legacy-gutter pb-24 sm:pb-16">
        {pending ? <div className="shop-live-loading" aria-hidden="true" /> : failed ? <CatalogueRetry onRetry={retry} /> : total === 0 ? (
          <EmptyResults search={search} hasFilters={activeFilters > 0}
            onClear={clearFilters} />
        ) : (
          <>
          <div className="shop-legacy-grid grid grid-cols-2 min-[480px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 2xl:grid-cols-8 gap-px bg-neutral-100" ref={catalogueGrid}>
            {paginatedArticles.map(art => (
              <ShopProductCard
                key={art.id}
                article={art}
                categories={categories}
                cartQty={cart.find(i => i.article.id === art.id)?.qty || 0}
                detailHref={preview ? undefined : shopProductPath(slug, art.id)}
                onDetail={() => openDetail(art)}
                onAddToCart={() => addArticle(art)}
                theme={theme}
                showReferences={shopSettings?.show_references ?? true}
                showStock={shopSettings?.show_stock ?? true}
                lowStockThreshold={shopSettings?.low_stock_threshold ?? 3}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <nav aria-label="Pages du catalogue" className="flex flex-wrap items-center justify-center gap-1 pt-6 pb-2">
              <button
                type="button"
                aria-label="Page précédente"
                onClick={() => changePage(Math.max(1, currentPage - 1))}
                disabled={currentPage === 1}
                className="w-11 h-11 border border-neutral-200 text-neutral-700 hover:bg-neutral-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="px-2 text-sm text-neutral-700">Page {currentPage} sur {totalPages}</span>
              <button
                type="button"
                aria-label="Page suivante"
                onClick={() => changePage(Math.min(totalPages, currentPage + 1))}
                disabled={currentPage === totalPages}
                className="w-11 h-11 border border-neutral-200 text-neutral-700 hover:bg-neutral-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </nav>
          )}
          </>
        )}
      </main>

      {/* Footer */}
      <ShopFooter
        tenant={tenant}
        settings={shopSettings}
        shopName={shopName}
        shopPhone={shopPhone}
        shopWhatsApp={shopWhatsApp}
        theme={theme}
      />

      {/* Mobile sticky cart button */}
      {cartCount > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-40 sm:hidden">
          <button
            onClick={openLegacyCart}
            className="w-full h-12 bg-neutral-900 text-white flex items-center justify-between px-4 active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-2">
              <ShoppingCart className="w-4 h-4" />
              <span className="font-bold text-sm">Panier ({cartCount})</span>
            </div>
            <span className="font-bold text-sm num">{formatFCFA(cartTotal)}</span>
          </button>
        </div>
      )}

      {/* Filters */}
      {filtersOpen && (
        <ShopFilters
          categories={categories}
          vehicleBrands={autoMode ? vehicleBrands : []}
          vehicleModels={autoMode ? modelsForBrand : []}
          filterCat={filterCat}
          filterBrand={filterBrand}
          filterModel={filterModel}
          filterAvail={filterAvail}
          onCat={setFilterCat}
          onBrand={setFilterBrand}
          onModel={setFilterModel}
          onAvail={setFilterAvail}
          onClose={() => setFiltersOpen(false)}
        />
      )}

      {/* Detail */}
      {detail && (
        <ShopProductDetail
          article={detail}
          categories={categories}
          shopWhatsApp={shopWhatsApp}
          shopName={shopName}
          cartQty={cart.find(i => i.article.id === detail.id)?.qty || 0}
          onAddToCart={() => addArticle(detail)}
          onRemoveOne={() => setCartQty(detail.id, (cart.find(i => i.article.id === detail.id)?.qty || 1) - 1, detail.stock_qty)}
          onClose={closeDetail}
          addFeedback={addFeedback}
          lowStockThreshold={shopSettings?.low_stock_threshold ?? 3}
        />
      )}
      <ShopAddFeedback feedback={detail || cartOpen ? undefined : addFeedback} floating />

      {/* Cart */}
      {cartOpen && (
        <ShopCartDrawer
          cart={cart}
          cartTotal={cartTotal}
          onClose={closeCart}
          onQtyChange={(id, qty, max) => setCartQty(id, qty, max)}
          onRemove={removeFromCart}
          onCheckout={startCheckout}
          checking={cartChecking} message={cartMessage} preview={preview}
        />
      )}
    </div>
  );
}

function FilterChip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="shop-filter-chip inline-flex items-center gap-1.5 px-2.5 py-1 border border-neutral-200 text-neutral-700 text-xs font-medium">
      {label}
      <button type="button" onClick={onRemove} aria-label={'Retirer le filtre « ' + label + ' »'} className="ml-0.5 hover:text-red-500 transition-colors"><X className="w-3 h-3" aria-hidden="true" /></button>
    </span>
  );
}

function CatalogueRetry({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="shop-live-error" role="alert">
      <p>Le catalogue n’a pas pu être chargé.</p>
      <button type="button" className="shop-purchase-secondary" onClick={onRetry}>Réessayer</button>
    </div>
  );
}

function EmptyResults({ search, hasFilters, onClear, readability }: { search: string; hasFilters: boolean; onClear: () => void; readability?: boolean }) {
  return (
    <div className="shop-catalogue-empty flex flex-col items-center justify-center py-24 text-center">
      <Search className={'w-8 h-8 mb-4' + (readability ? '' : ' text-neutral-300')} />
      <h3 className={'text-base font-bold mb-1' + (readability ? '' : ' text-neutral-700')}>Aucun article trouvé</h3>
      <p className={'text-sm max-w-xs mb-5' + (readability ? '' : ' text-neutral-400')}>{search ? `Aucun résultat pour \u00ab ${search} \u00bb` : 'Aucun article ne correspond à vos filtres.'}</p>
      {(search || hasFilters) && (
        <button onClick={onClear} className="px-5 py-2.5 bg-neutral-900 text-white text-sm font-bold hover:bg-neutral-800 active:scale-[0.98] transition-all">Effacer</button>
      )}
    </div>
  );
}

function ShopLoader() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-white">
      <div className="w-12 h-12 bg-neutral-900 flex items-center justify-center">
        <Package className="w-6 h-6 text-white" />
      </div>
      <div className="text-center">
        <div className="text-sm font-bold text-neutral-700">Chargement...</div>
        <div className="text-xs text-neutral-400 mt-0.5">Preparation du catalogue</div>
      </div>
      <div className="flex gap-1.5 mt-2">
        {[0, 1, 2].map(i => (
          <div key={i} className="w-1.5 h-1.5 bg-neutral-900 animate-bounce" style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </div>
    </div>
  );
}

function ShopLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-5 bg-white p-6 text-center">
      <AlertCircle className="w-8 h-8 text-red-400" />
      <div>
        <h2 className="text-lg font-bold text-neutral-800 mb-1">Chargement impossible</h2>
        <p className="text-sm text-neutral-500 max-w-xs">Le catalogue n'a pas pu être chargé. Vérifiez votre connexion puis réessayez.</p>
      </div>
      <button onClick={onRetry} className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-900 text-white text-sm font-bold hover:bg-neutral-800 active:scale-[0.98] transition-all">
        Réessayer
      </button>
    </div>
  );
}

function ShopNotFound({ slug }: { slug: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-5 bg-white p-6 text-center">
      <AlertCircle className="w-8 h-8 text-neutral-400" />
      <div>
        <h2 className="text-lg font-bold text-neutral-800 mb-1">Boutique introuvable</h2>
        <p className="text-sm text-neutral-500 max-w-xs">La boutique <span className="font-mono text-neutral-700">\u00ab {slug} \u00bb</span> n'existe pas ou n'est pas encore ouverte.</p>
      </div>
      <a href="/" className="inline-flex items-center gap-2 px-5 py-2.5 bg-neutral-900 text-white text-sm font-bold hover:bg-neutral-800 active:scale-[0.98] transition-all">
        <ArrowLeft className="w-4 h-4" />Retour
      </a>
    </div>
  );
}
