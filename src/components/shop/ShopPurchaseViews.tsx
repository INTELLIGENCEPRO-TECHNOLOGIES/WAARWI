import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { IconArrowLeft, IconMinus, IconPlus, IconX } from '@tabler/icons-react';
import { formatFCFA } from '../../lib/format';
import { shopStockLimit, stockBadge, type CartItem, type ShopArticle, type ShopSettings } from '../../lib/shopTypes';
import type { ShopPresentation } from '../../lib/shopPresentation';
import { shopPublicOrderLabels } from '../../lib/shopOrderOptions';
import { useBodyScrollLock } from '../modalStack';
import { ShopLazyImage } from './ShopLazyImage';
import { ShopAddFeedback } from './ShopAddFeedback';
import { ShopProductMedia } from './ShopProductMedia';
import { ShopProductGallery } from './ShopProductGallery';
import { useShopAdditionalPhotos } from './useShopAdditionalPhotos';
import './shop-purchase-views.css';
import './shop-readability-media.css';

function PurchaseDialog({ title, drawer, onClose, children }: {
  title: string;
  drawer?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useBodyScrollLock(true);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const opener = document.activeElement;
    element.showModal();
    close.current?.focus();
    return () => {
      if (element.open) element.close();
      if (opener instanceof HTMLElement && opener.isConnected && !document.querySelector('dialog[open]')) {
        opener.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <dialog
      className={'shop-purchase-dialog' + (drawer ? ' shop-purchase-drawer' : '')}
      aria-labelledby={titleId}
      ref={dialog}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section className="shop-purchase-panel">
        <header className="shop-purchase-header">
          <h2 id={titleId}>{title}</h2>
          <button ref={close} type="button" className="shop-purchase-icon" onClick={onClose} aria-label="Fermer">
            <IconX size={20} aria-hidden="true" />
          </button>
        </header>
        {children}
      </section>
    </dialog>
  );
}

export function ShopPurchaseDetail({
  article, cartQty, onAdd, onOpenCart, onClose, catalogueHref, stockThreshold, showStock, showReferences, presentation, settings, slug, exampleImages, addFeedback,
}: {
  article: ShopArticle;
  cartQty: number;
  onAdd: (quantity: number) => void;
  onOpenCart: () => void;
  onClose: () => void;
  catalogueHref?: string;
  stockThreshold: number;
  showStock: boolean;
  showReferences: boolean;
  presentation?: ShopPresentation | null;
  settings?: ShopSettings | null;
  slug?: string;
  exampleImages?: readonly string[];
  addFeedback?: number;
}) {
  const selling = typeof article.sale_price === 'number' && Number.isFinite(article.sale_price) && article.sale_price >= 0;
  const available = article.stock_qty >= 1;
  const stock = stockBadge(article.stock_qty, stockThreshold);
  const references = [showReferences ? article.internal_ref : '', showReferences ? article.oem_ref : '', article.brand].filter(Boolean);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const maxQuantity = Math.max(0, shopStockLimit(article.stock_qty) - cartQty);
  const quantity = Math.min(selectedQuantity, maxQuantity);
  const canAdd = selling && available && maxQuantity > 0;
  const orderLabels = presentation?.productReassurance && settings ? shopPublicOrderLabels(settings) : null;
  const reassurance = presentation?.productReassurance
    ? presentation.reassuranceText?.trim() || (orderLabels ? [...orderLabels.delivery, ...orderLabels.payment].join(' · ') : '')
    : '';
  const photos = useShopAdditionalPhotos(slug, article.id, presentation?.productThumbnails === true);
  const waitingForFirstPhoto = photos.pending && !article.image_url;

  const CompatibilityHeading = catalogueHref ? 'h2' : 'h3';
  const contents = (
      <div className="shop-purchase-body shop-purchase-detail">
        {references.length > 0 && <p className="shop-purchase-muted">{references.join(' · ')}</p>}
        <div className="shop-purchase-price">
          <strong>{selling ? formatFCFA(article.sale_price) : 'Sur demande'}</strong>
          {(!available || showStock) && <span className="shop-purchase-muted">{stock.label}</span>}
        </div>
        {waitingForFirstPhoto ? <p role="status" className="shop-purchase-muted">Chargement des photos</p> : presentation?.productThumbnails ? (
          <ShopProductGallery key={`${slug ?? ''}:${article.id}`} src={article.image_url} name={article.name}
            adapted={presentation.adaptProductPhoto} images={exampleImages ?? photos.images} />
        ) : article.image_url && (
          <ShopProductMedia key={article.image_url} src={article.image_url} name={article.name} adapted={presentation?.adaptProductPhoto} />
        )}
        {!waitingForFirstPhoto && <div className="shop-purchase-actions">
          {canAdd && presentation?.productQuantity && (
            <div className="shop-purchase-qty" role="group" aria-label="Quantité à ajouter">
              <button type="button" className="shop-purchase-icon" aria-label="Diminuer la quantité à ajouter" disabled={quantity <= 1}
                onClick={() => setSelectedQuantity(quantity - 1)}><IconMinus size={18} aria-hidden="true" /></button>
              <span aria-live="polite">{quantity}</span>
              <button type="button" className="shop-purchase-icon" aria-label="Augmenter la quantité à ajouter" disabled={quantity >= maxQuantity}
                onClick={() => setSelectedQuantity(quantity + 1)}><IconPlus size={18} aria-hidden="true" /></button>
            </div>
          )}
          {canAdd && (
            <button type="button" className="shop-purchase-primary" onClick={() => {
              onAdd(presentation?.productQuantity ? quantity : 1);
              setSelectedQuantity(1);
            }}>Ajouter au panier</button>
          )}
          {canAdd && reassurance && <p className="shop-purchase-reassurance shop-purchase-muted">{reassurance}</p>}
          {cartQty > 0 && (
            <button type="button" className="shop-purchase-secondary" onClick={onOpenCart}>Voir le panier ({cartQty})</button>
          )}
        </div>}
        <ShopAddFeedback feedback={addFeedback} />
        {article.description && <p className="shop-purchase-description">{article.description}</p>}
        {article.compatibilities.length > 0 && (
          <div className="shop-purchase-compatibilities">
            <CompatibilityHeading>Compatibilités</CompatibilityHeading>
            <ul>
              {article.compatibilities.map((item, index) => (
                <li key={[item.brand_id ?? item.brand_name, item.model_id ?? item.model_name, index].join('-')}>
                  {[item.brand_name, item.model_name].filter(Boolean).join(' ')}
                  {item.year_start > 0 && item.year_end > 0 && (
                    <span className="shop-purchase-muted"> · {item.year_start}–{item.year_end}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
  );
  if (catalogueHref) return (
    <main className="shop-purchase-page shop-product-route">
      <a href={catalogueHref} className="shop-purchase-back"><IconArrowLeft size={18} aria-hidden="true" /> Catalogue</a>
      <h1>{article.name}</h1>
      {contents}
    </main>
  );
  return <PurchaseDialog title={article.name} onClose={onClose}>{contents}</PurchaseDialog>;
}

export function ShopPurchaseCart({ cart, cartTotal, drawer, preview, checking, message, onClose, onQtyChange, onCheckout }: {
  cart: CartItem[];
  cartTotal: number;
  drawer: boolean;
  preview: boolean;
  checking: boolean;
  message: string;
  onClose: () => void;
  onQtyChange: (id: string, qty: number, max: number) => void;
  onCheckout: () => void;
}) {
  const contents = (
    <div className="shop-purchase-body shop-order-cart-body">
      {message && <p role="status" className="shop-purchase-muted">{message}</p>}
      {cart.length === 0 ? (
        <div className="shop-purchase-empty shop-order-panel">
          <p>Votre panier est vide.</p>
          <button type="button" className="shop-purchase-secondary" onClick={onClose}>Voir le catalogue</button>
        </div>
      ) : (
        <div className={'shop-order-grid' + (drawer ? ' shop-order-cart-drawer-grid' : '')}>
          <ul className="shop-purchase-lines shop-order-panel">
            {cart.map(item => (
              <li className="shop-purchase-line" key={item.article.id}>
                {item.article.image_url && (
                  <div className="shop-purchase-line-media">
                    <ShopLazyImage key={item.article.image_url} src={item.article.image_url} alt="" className="shop-purchase-line-image"
                      fallbackClassName="shop-purchase-line-image" />
                  </div>
                )}
                <div className="shop-purchase-line-info">
                  <h2>{item.article.name}</h2>
                  <div className="shop-purchase-line-actions">
                    <div className="shop-purchase-qty" role="group" aria-label={'Quantité · ' + item.article.name}>
                      <button type="button" className="shop-purchase-icon" aria-label={'Diminuer la quantité de ' + item.article.name}
                        onClick={() => onQtyChange(item.article.id, item.qty - 1, item.article.stock_qty)}>
                        <IconMinus size={18} aria-hidden="true" />
                      </button>
                      <span aria-live="polite">{item.qty}</span>
                      <button type="button" className="shop-purchase-icon" aria-label={'Augmenter la quantité de ' + item.article.name}
                        disabled={item.qty >= item.article.stock_qty}
                        onClick={() => onQtyChange(item.article.id, item.qty + 1, item.article.stock_qty)}>
                        <IconPlus size={18} aria-hidden="true" />
                      </button>
                    </div>
                    <strong>{formatFCFA(item.qty * item.unit_price)}</strong>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="shop-order-group shop-order-panel shop-order-summary">
            <div className="shop-purchase-total">
              <span>Sous-total</span>
              <strong>{formatFCFA(cartTotal)}</strong>
            </div>
            {preview ? <p className="shop-purchase-muted">Les commandes sont désactivées dans cet aperçu.</p> : (
              <button type="button" className="shop-purchase-primary" onClick={onCheckout} disabled={checking}>
                {checking ? 'Vérification du panier…' : 'Commander'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  if (drawer) return <PurchaseDialog title="Panier" drawer onClose={onClose}>{contents}</PurchaseDialog>;

  return (
    <main className="shop-purchase-page" data-shop-order-page="cart">
      <button type="button" className="shop-purchase-back" onClick={onClose}>
        <IconArrowLeft size={18} aria-hidden="true" /> Catalogue
      </button>
      <h1>Panier</h1>
      {contents}
    </main>
  );
}
