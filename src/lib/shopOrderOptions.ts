import { DEFAULT_SHOP_SETTINGS, DELIVERY_LABELS, PAYMENT_LABELS, type ShopSettings } from './shopTypes';

export type ShopDelivery = 'retrait' | 'livraison';
export type ShopPayment = keyof typeof PAYMENT_NAMES;

const PAYMENT_NAMES = {
  retrait: PAYMENT_LABELS.retrait,
  livraison: PAYMENT_LABELS.livraison,
  wave: PAYMENT_LABELS.wave,
  orange_money: PAYMENT_LABELS.orange_money,
  free_money: PAYMENT_LABELS.free_money,
  especes: 'Espèces',
  virement: 'Virement',
} as const;

function isDelivery(value: unknown): value is ShopDelivery {
  return value === 'retrait' || value === 'livraison';
}

function isPayment(value: unknown): value is ShopPayment {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PAYMENT_NAMES, value);
}

export function shopPaymentName(mode: ShopPayment): string {
  return PAYMENT_NAMES[mode];
}

export function paymentRequiresInstructions(mode: ShopPayment): boolean {
  return mode === 'wave' || mode === 'orange_money' || mode === 'free_money' || mode === 'virement';
}

function matchesDelivery(payment: ShopPayment, delivery: ShopDelivery): boolean {
  return (payment !== 'retrait' && payment !== 'livraison') || payment === delivery;
}

export function shopOrderOptions(settings: ShopSettings | null) {
  const configuredDelivery = settings?.delivery_modes ?? DEFAULT_SHOP_SETTINGS.delivery_modes;
  const configuredPayment = settings?.payment_modes ?? DEFAULT_SHOP_SETTINGS.payment_modes;
  const payments = Array.isArray(configuredPayment)
    ? [...new Set(configuredPayment.map(mode => mode === 'paiement_livraison' ? 'livraison' : mode).filter(isPayment))]
    : [];
  const delivery = Array.isArray(configuredDelivery) ? [...new Set(configuredDelivery.filter(isDelivery))] : [];

  return {
    delivery: delivery.filter(mode => payments.some(payment => matchesDelivery(payment, mode))),
    paymentsFor: (mode: ShopDelivery | '') => mode ? payments.filter(payment => matchesDelivery(payment, mode)) : [],
  };
}

export function shopPublicOrderLabels(settings: ShopSettings | null) {
  const options = shopOrderOptions(settings);
  const payments = new Set(options.delivery.flatMap(options.paymentsFor));
  return {
    delivery: options.delivery.map(mode => DELIVERY_LABELS[mode]),
    payment: [...payments].map(shopPaymentName),
  };
}

export function soleShopOption<T extends string>(selection: T | '', allowed: T[]): T | '' {
  if (selection) return allowed.includes(selection) ? selection : '';
  return allowed.length === 1 ? allowed[0] : '';
}
