import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { formatFCFA } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { DELIVERY_LABELS, type CartItem, type OrderConfirmation, type ShopSettings, type ShopTenant } from '../../lib/shopTypes';
import { paymentRequiresInstructions, shopOrderOptions, shopPaymentName, soleShopOption, type ShopDelivery, type ShopPayment } from '../../lib/shopOrderOptions';
import './shop-checkout.css';

type Props = {
  cart: CartItem[];
  cartTotal: number;
  tenant: ShopTenant;
  shopName: string;
  shopSiteId?: string | null;
  shopSettings: ShopSettings | null;
  preview: boolean;
  visualPreview?: boolean;
  onBack: (refreshCatalogue?: boolean) => void;
  onConfirmed: (confirmation: OrderConfirmation) => void;
};

type CheckoutDetails = {
  customer_name: string;
  customer_phone: string;
  customer_whatsapp: string;
  customer_email: string;
  customer_note: string;
  delivery_address: string;
  delivery_mode: ShopDelivery | '';
  payment_mode: ShopPayment | '';
};

type OrderRequest = {
  p_tenant_id: string;
  p_customer: CheckoutDetails & { request_id: string; expected_site_id?: string };
  p_items: { article_id: string; quantity: number; expected_unit_price: number }[];
};

const STEP_TITLES = ['Vos coordonnées', 'Retrait et règlement', 'Votre commande'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function nonNegativeNumber(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function receiptLines(payload: Record<string, unknown>, cart: CartItem[], total: number, cartTotal: number): CartItem[] {
  if (!Array.isArray(payload.lines)) return total === cartTotal ? cart : [];
  const original = new Map(cart.map(item => [item.article.id, item]));
  const items: CartItem[] = [];
  for (const row of payload.lines) {
    if (!isRecord(row) || typeof row.article_id !== 'string') return [];
    const item = original.get(row.article_id);
    const quantity = nonNegativeNumber(row.qty);
    const price = nonNegativeNumber(row.price);
    if (!item || quantity === null || quantity < 1 || price === null) return [];
    items.push({
      article: { ...item.article, name: typeof row.name === 'string' ? row.name : item.article.name, sale_price: price },
      qty: quantity,
      unit_price: price,
    });
  }
  return items;
}

export function ShopCheckoutFlow({ cart, cartTotal, tenant, shopName, shopSiteId, shopSettings, preview, visualPreview = false, onBack, onConfirmed }: Props) {
  const [step, setStep] = useState(visualPreview ? 2 : 0);
  const [submitting, setSubmitting] = useState(false);
  const [awaitingReceipt, setAwaitingReceipt] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [formError, setFormError] = useState('');
  const [details, setDetails] = useState<CheckoutDetails>({
    customer_name: visualPreview ? 'Client de démonstration' : '', customer_phone: visualPreview ? '77 000 00 00' : '', customer_whatsapp: '', customer_email: '',
    customer_note: '', delivery_address: '', delivery_mode: '', payment_mode: '',
  });

  const titleRef = useRef<HTMLHeadingElement>(null);
  const submissionRef = useRef(false);
  const requestRef = useRef<OrderRequest | null>(null);
  const options = shopOrderOptions(shopSettings);
  const delivery = soleShopOption(details.delivery_mode, options.delivery);
  const payments = options.paymentsFor(delivery);
  const payment = soleShopOption(details.payment_mode, payments);
  const hasValidTotal = Number.isFinite(cartTotal) && cartTotal >= 0;

  useEffect(() => {
    if (!visualPreview) titleRef.current?.focus();
  }, [step, visualPreview]);

  function patch(next: Partial<CheckoutDetails>) {
    setDetails(previous => ({ ...previous, ...next }));
    setFormError('');
  }

  function goBack() {
    if (awaitingReceipt || submissionRef.current) return;
    setFormError('');
    if (step === 0) onBack();
    else setStep(step - 1);
  }

  function checkChoices() {
    if (!delivery || !payment) {
      setFormError('Choisissez les options disponibles de retrait ou de livraison et de règlement.');
      return false;
    }
    if (delivery === 'livraison' && !details.delivery_address.trim()) {
      setFormError('Indiquez l’adresse de livraison.');
      return false;
    }
    return true;
  }

  async function submitOrder() {
    if (submissionRef.current) return;
    if (preview || visualPreview) {
      setFormError('La boutique est en aperçu. La commande sera disponible après sa publication.');
      return;
    }

    let request = requestRef.current;
    if (!request || !awaitingReceipt) {
      if (!hasValidTotal || cart.length === 0) {
        setFormError('Votre panier n’est plus valide. Revenez au panier pour le vérifier.');
        return;
      }
      if (!checkChoices() || !delivery || !payment) return;
      request = {
        p_tenant_id: tenant.id,
        p_customer: {
          customer_name: details.customer_name.trim(),
          customer_phone: details.customer_phone.trim(),
          customer_whatsapp: details.customer_whatsapp.trim(),
          customer_email: details.customer_email.trim(),
          customer_note: details.customer_note.trim(),
          delivery_address: delivery === 'livraison' ? details.delivery_address.trim() : '',
          delivery_mode: delivery,
          payment_mode: payment,
          request_id: crypto.randomUUID(),
          ...(shopSiteId ? { expected_site_id: shopSiteId } : {}),
        },
        p_items: cart.map(item => ({ article_id: item.article.id, quantity: item.qty, expected_unit_price: item.unit_price })),
      };
      requestRef.current = request;
    }

    submissionRef.current = true;
    setSubmitting(true);
    setFormError('');
    try {
      const { data, error } = await supabase.rpc('create_online_order', request);
      if (error) {
        const knownRejection = error.code === 'P0001' || error.code === '22023' || error.code === '42501';
        if (!knownRejection) throw error;
        requestRef.current = null;
        setAwaitingReceipt(false);
        if (error.message === 'SHOP_ORDER_PRICE_CHANGED' || error.message === 'SHOP_ORDER_PRICE_UNAVAILABLE' ||
            error.message === 'SHOP_ORDER_OPTIONS_CHANGED' || error.message.startsWith('Stock insuffisant')) {
          setNeedsRefresh(true);
          setFormError('Les prix, le stock ou les options de la boutique ont changé. Actualisez votre panier avant de confirmer.');
        } else if (error.message === 'SHOP_ORDER_REQUEST_CHANGED') {
          setFormError('Cette tentative ne correspond plus à votre panier. Vérifiez vos commandes avec la boutique avant de réessayer.');
        } else {
          setFormError('La boutique n’a pas pu accepter la commande. Vérifiez les informations du panier.');
        }
        return;
      }

      if (!isRecord(data) || typeof data.order_number !== 'string') throw new Error('Commande sans reçu');
      const total = nonNegativeNumber(data.total);
      if (total === null) throw new Error('Commande sans total');
      onConfirmed({
        order_number: data.order_number,
        total,
        items: receiptLines(data, cart, total, cartTotal),
        customer_name: request.p_customer.customer_name,
        delivery_mode: typeof data.delivery_mode === 'string' ? data.delivery_mode : request.p_customer.delivery_mode,
        payment_mode: typeof data.payment_mode === 'string' ? data.payment_mode : request.p_customer.payment_mode,
      });
    } catch {
      setAwaitingReceipt(true);
      setFormError('Le reçu n’est pas encore disponible. Vérifiez la commande pour retrouver sa confirmation.');
    } finally {
      submissionRef.current = false;
      setSubmitting(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (visualPreview) return;
    setFormError('');
    if (step === 0) {
      if (!details.customer_name.trim() || !details.customer_phone.trim()) {
        setFormError('Indiquez votre nom et votre numéro de téléphone.');
        return;
      }
      setStep(1);
    } else if (step === 1) {
      if (checkChoices()) {
        patch({ delivery_mode: delivery, payment_mode: payment });
        setStep(2);
      }
    } else {
      void submitOrder();
    }
  }

  return (
    <main className="shop-checkout" data-shop-order-page="checkout">
      <div className="shop-checkout__frame">
        <header className="shop-checkout__header">
          <button type="button" onClick={goBack} disabled={awaitingReceipt || submitting} aria-label={step === 0 ? 'Retour au panier' : 'Étape précédente'}>
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <p>{shopName}</p>
        </header>

        <div className="shop-checkout__heading">
          <p>Étape {step + 1} sur {STEP_TITLES.length}</p>
          <h1 ref={titleRef} tabIndex={-1}>{STEP_TITLES[step]}</h1>
        </div>

        {(!visualPreview && preview) || !options.delivery.length || !cart.length || !hasValidTotal ? (
          <section className="shop-checkout__form">
            <p role="status">
              {preview ? 'Cette boutique est en aperçu.'
                : !cart.length ? 'Votre panier est vide.'
                  : !options.delivery.length ? 'La boutique n’a pas de mode de réception et de règlement compatible.'
                    : 'Le montant de votre panier est indisponible.'}
            </p>
            <button type="button" className="shop-checkout__primary" onClick={() => onBack()}>Retour au panier</button>
          </section>
        ) : (
          <form onSubmit={handleSubmit} className="shop-checkout__form" aria-busy={submitting}>
            {step < 2 && <div className="shop-order-group shop-order-panel shop-checkout__fields">
              {step === 0 && <>
                <label>Nom complet
                  <input value={details.customer_name} onChange={event => patch({ customer_name: event.target.value })} required maxLength={160} autoComplete="name" />
                </label>
                <label>Téléphone
                  <input type="tel" value={details.customer_phone} onChange={event => patch({ customer_phone: event.target.value })} required maxLength={40} autoComplete="tel" />
                </label>
                <details className="shop-checkout__optional">
                  <summary>Ajouter un contact ou une note</summary>
                  <div>
                    <label>WhatsApp
                      <input type="tel" value={details.customer_whatsapp} onChange={event => patch({ customer_whatsapp: event.target.value })} maxLength={40} />
                    </label>
                    <label>E-mail
                      <input type="email" value={details.customer_email} onChange={event => patch({ customer_email: event.target.value })} maxLength={160} autoComplete="email" />
                    </label>
                    <label>Note pour la boutique
                      <textarea value={details.customer_note} onChange={event => patch({ customer_note: event.target.value })} rows={2} maxLength={1000} />
                    </label>
                  </div>
                </details>
              </>}
              {step === 1 && <>
                <fieldset>
                  <legend>Comment recevoir votre commande ?</legend>
                  {options.delivery.map(mode => (
                    <label className="shop-checkout__choice" key={mode}>
                      <input type="radio" name="checkoutDelivery" value={mode} checked={delivery === mode}
                        onChange={() => patch({ delivery_mode: mode, payment_mode: payment && options.paymentsFor(mode).includes(payment) ? payment : '' })} required />
                      <span>
                        <strong>{DELIVERY_LABELS[mode]}</strong>
                        {mode === 'retrait' && (shopSettings?.address || tenant.address) && <small>{shopSettings?.address || tenant.address}</small>}
                        {mode === 'livraison' && <small>Frais de livraison à confirmer par la boutique.</small>}
                      </span>
                    </label>
                  ))}
                </fieldset>
                {delivery === 'livraison' && (
                  <label>Adresse de livraison
                    <textarea value={details.delivery_address} onChange={event => patch({ delivery_address: event.target.value })} rows={2} required maxLength={400} autoComplete="street-address" />
                  </label>
                )}
                {delivery && (
                  <fieldset>
                    <legend>Mode de règlement</legend>
                    {payments.map(mode => (
                      <label className="shop-checkout__choice" key={mode}>
                        <input type="radio" name="checkoutPayment" value={mode} checked={payment === mode} onChange={() => patch({ payment_mode: mode })} required />
                        <span>
                          <strong>{shopPaymentName(mode)}</strong>
                          {paymentRequiresInstructions(mode) && <small>Instructions à confirmer avec la boutique.</small>}
                        </span>
                      </label>
                    ))}
                  </fieldset>
                )}
              </>}
            </div>}
            {step === 2 && (
              <div className="shop-order-grid">
                <div className="shop-order-group shop-order-panel shop-checkout__fields">
                  <ul className="shop-checkout__lines" aria-label="Articles de votre commande">
                    {cart.map(item => (
                      <li key={item.article.id}>
                        <span>{item.article.name}<small>Quantité : {item.qty}</small></span>
                        <strong>{formatFCFA(item.qty * item.unit_price)}</strong>
                      </li>
                    ))}
                  </ul>
                  <dl className="shop-checkout__details">
                    <div><dt>Contact</dt><dd>{details.customer_name} · {details.customer_phone}</dd></div>
                    {delivery && <div><dt>Réception</dt><dd>{DELIVERY_LABELS[delivery]}{delivery === 'livraison' && details.delivery_address && <><br />{details.delivery_address}</>}</dd></div>}
                    {payment && <div><dt>Règlement</dt><dd>{shopPaymentName(payment)}</dd></div>}
                  </dl>
                </div>
                <div className="shop-order-group shop-order-panel shop-order-summary">
                  <div className="shop-checkout__total">
                    <span>{delivery === 'livraison' ? 'Sous-total des articles' : 'Total'}</span>
                    <strong>{formatFCFA(cartTotal)}</strong>
                  </div>
                  {delivery === 'livraison' && <p className="shop-checkout__note">Frais de livraison à confirmer par la boutique.</p>}
                </div>
              </div>
            )}
            {formError && <p className="shop-checkout__error" role="alert">{formError}</p>}
            {needsRefresh ? (
              <button type="button" className="shop-checkout__primary" onClick={() => onBack(true)}>Actualiser le panier</button>
            ) : step === 2 && !awaitingReceipt && (!delivery || !payment) ? (
              <button type="button" className="shop-checkout__primary" onClick={() => setStep(1)}>Revoir les options</button>
            ) : (
              <button type="submit" className="shop-checkout__primary" disabled={submitting || visualPreview}>
                {submitting && <Loader2 size={17} className="animate-spin" aria-hidden="true" />}
                {submitting ? 'Enregistrement…' : step < 2 ? 'Continuer' : awaitingReceipt ? 'Vérifier ma commande' : 'Confirmer la commande'}
              </button>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
