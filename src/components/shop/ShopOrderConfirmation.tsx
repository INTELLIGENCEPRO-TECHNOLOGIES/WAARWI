import { formatFCFA } from '../../lib/format';
import { DELIVERY_LABELS, PAYMENT_LABELS, type OrderConfirmation } from '../../lib/shopTypes';
import './shop-purchase-views.css';

export function ShopOrderConfirmation({ confirmation, shopName, shopWhatsApp, onBackToShop, onTrack }: {
  confirmation: OrderConfirmation;
  shopName: string;
  shopWhatsApp: string;
  onBackToShop: () => void;
  onTrack: () => void;
}) {
  const isDelivery = confirmation.delivery_mode === 'livraison';
  const whatsapp = shopWhatsApp.replace(/[^0-9]/g, '');
  const message = encodeURIComponent('Bonjour ' + shopName + ', je souhaite échanger au sujet de la commande ' + confirmation.order_number + '.');
  const payment = PAYMENT_LABELS[confirmation.payment_mode]
    ?? (confirmation.payment_mode === 'especes' ? 'Espèces' : confirmation.payment_mode === 'virement' ? 'Virement' : 'À confirmer');

  return (
    <main className="shop-purchase-page" data-shop-order-page="confirmation">
      <h1>Commande enregistrée</h1>
      <div className="shop-purchase-body shop-order-receipt-body">
        <div className="shop-order-grid">
          <div className="shop-order-group shop-order-panel">
            <p>Numéro de commande <strong>{confirmation.order_number}</strong></p>
            {confirmation.items.length > 0 && (
              <ul className="shop-purchase-lines" aria-label="Articles commandés">
                {confirmation.items.map(item => (
                  <li key={item.article.id} className="shop-purchase-line">
                    <div className="shop-purchase-line-info">
                      <h2>{item.article.name}</h2>
                      <div className="shop-purchase-line-actions">
                        <span className="shop-purchase-muted">Quantité {item.qty}</span>
                        <strong>{formatFCFA(item.qty * item.unit_price)}</strong>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="shop-order-group shop-order-panel shop-order-summary">
            <div className="shop-purchase-total">
              <span>{isDelivery ? 'Sous-total des articles' : 'Total'}</span>
              <strong>{formatFCFA(confirmation.total)}</strong>
            </div>
            {isDelivery && <p className="shop-purchase-muted">Frais de livraison à confirmer par la boutique.</p>}
            <div className="shop-purchase-muted">
              <p>{DELIVERY_LABELS[confirmation.delivery_mode] || 'Réception à confirmer'}</p>
              <p>{confirmation.total === 0 && !isDelivery ? 'Aucun règlement à prévoir' : payment}</p>
            </div>
          </div>
        </div>
        <button type="button" onClick={onTrack} className="shop-purchase-primary">Suivre ma commande</button>
        <div className="shop-purchase-actions">
          {whatsapp && <a className="shop-purchase-secondary" href={'https://wa.me/' + whatsapp + '?text=' + message}
            target="_blank" rel="noopener noreferrer">Contacter la boutique sur WhatsApp</a>}
          <button type="button" onClick={onBackToShop} className="shop-purchase-secondary">Retour au catalogue</button>
        </div>
      </div>
    </main>
  );
}
