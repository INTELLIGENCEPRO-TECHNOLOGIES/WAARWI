import { invoiceIpmShare, invoicePatientDue } from '../lib/invoiceSettlement';
import { formatVatAmount, type VatAmounts } from '../lib/salesVat';
import {
  X, Printer, Link2, MessageCircle, Pencil,
  Coins, BookOpen, Loader2, Ban, Trash2, User, Calendar, Wallet, RotateCcw,
} from 'lucide-react';
import { formatFCFA, formatDate } from '../lib/format';

const STATUS_LABELS: Record<string, string> = {
  draft: 'Brouillon', validated: 'Validée', paid: 'Payée',
  partial: 'Partielle', cancelled: 'Annulée',
};
const STATUS_COLORS: Record<string, string> = {
  draft: 'text-slate-500', validated: 'text-neutral-700', paid: 'text-emerald-600',
  partial: 'text-amber-600', cancelled: 'text-red-600',
};

type InvoiceItem = {
  article_id: string | null;
  name: string;
  quantity: number;
  unit_price: number;
  discount: number;
  total: number;
};

type PaymentLine = {
  method_name: string;
  amount: number;
};

type Props = {
  invoice: VatAmounts & {
    id: string;
    sale_number: string;
    total: number;
    paid: number;
    ipm_patient_total?: number | null;
    status: string;
    created_at: string;
    customer_id?: string | null;
    accounting_status?: string;
    customers: { name: string } | null;
  };
  items: InvoiceItem[];
  payments: PaymentLine[];
  docHeader?: {
    doc_date?: string | null;
    reference?: string | null;
    delivery_date?: string | null;
    warranty?: string | null;
    representative?: string | null;
    imei?: string | null;
  } | null;
  onClose: () => void;
  onEdit?: () => void;
  onPay?: () => void;
  onApplyCredit?: () => void;
  onReturn?: () => void;
  onPrint?: () => void;
  onCopyLink?: () => void;
  onWhatsApp?: () => void;
  onComptabiliser?: () => void;
  onCancel?: () => void;
  onDelete?: () => void;
  accountingBusy?: boolean;
};

export function MobileInvoiceDetail({
  invoice,
  items,
  payments,
  docHeader,
  onClose,
  onEdit,
  onPay,
  onApplyCredit,
  onReturn,
  onPrint,
  onCopyLink,
  onWhatsApp,
  onComptabiliser,
  onCancel,
  onDelete,
  accountingBusy,
}: Props) {
  const ipmShare = invoiceIpmShare(invoice);
  const stLabel = invoice.status === 'paid' && ipmShare != null
    ? 'Part patient réglée'
    : STATUS_LABELS[invoice.status] || invoice.status;
  const stColor = STATUS_COLORS[invoice.status] || 'text-slate-500';
  const customerName = invoice.customers?.name || 'Client comptoir';
  const due = invoicePatientDue(invoice);
  const validItems = items.filter(i => i.name.trim());
  const subtotal = validItems.reduce((s, i) => s + Number(i.total), 0);
  const hasVat = invoice.vat_net_amount != null;
  const isAccounted = invoice.accounting_status === 'accounted';
  const isCancelled = invoice.status === 'cancelled';
  const iconAction = 'neo-document-control neo-document-icon inline-flex h-9 w-9 shrink-0 items-center justify-center';

  return (
    <div className="neo-mobile-document fixed inset-0 z-[55] flex min-w-0 flex-col bg-white">
      {/* Header */}
      <div className="neo-document-heading flex items-center justify-between px-4 h-12 border-b border-neutral-200 shrink-0">
        <button onClick={onClose} aria-label="Fermer" className={iconAction}><X className="w-5 h-5" /></button>
        <div className="text-center flex-1 min-w-0">
          <div className="text-sm font-bold text-neutral-900 truncate">{invoice.sale_number}</div>
        </div>
        <span className={`text-xs font-semibold ${stColor}`}>{stLabel}</span>
      </div>

      {/* Invoice info */}
      <div className="min-w-0 space-y-1 border-b border-neutral-100 px-4 py-3 [overflow-wrap:anywhere]">
        <div className="flex items-center gap-2 text-xs text-neutral-700">
          <User className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
          <span className="min-w-0 font-medium">{customerName}</span>
        </div>
        <div className="flex items-center gap-4 text-xs text-neutral-500">
          <span className="flex items-center gap-1">
            <Calendar className="w-3 h-3" />
            {formatDate(docHeader?.doc_date || invoice.created_at)}
          </span>
          {isAccounted && (
            <span className="flex items-center gap-1 text-emerald-600 font-medium">
              <BookOpen className="w-3 h-3" /> Comptabilisée
            </span>
          )}
        </div>
        {docHeader?.reference && (
          <div className="text-xs text-neutral-500">Réf : {docHeader.reference}</div>
        )}
        {docHeader?.delivery_date && (
          <div className="text-xs text-neutral-500">Livraison : {formatDate(docHeader.delivery_date)}</div>
        )}
        {docHeader?.warranty && (
          <div className="text-xs text-neutral-500">Garantie : {docHeader.warranty}</div>
        )}
        {docHeader?.imei && (
          <div className="text-xs text-neutral-400 font-mono">IMEI : {docHeader.imei}</div>
        )}
        {docHeader?.representative && (
          <div className="text-xs text-neutral-500">Représentant : {docHeader.representative}</div>
        )}
      </div>

      {/* Items */}
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className="divide-y divide-neutral-100">
          {validItems.map((item, idx) => (
            <div key={idx} className="px-4 py-2.5">
              <div className="text-sm font-medium text-neutral-800 [overflow-wrap:anywhere]">{item.name}</div>
              <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-xs text-neutral-500">
                  {item.quantity} x {formatFCFA(item.unit_price)}
                  {item.discount > 0 && <span className="text-amber-600 font-medium ml-2">-{formatFCFA(item.discount)}</span>}
                </span>
                <span className="num whitespace-nowrap text-sm font-bold text-neutral-900">{formatFCFA(item.total)}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Totals */}
        <div className="px-4 py-3 border-t border-neutral-100 space-y-1.5">
          {(!hasVat || Math.abs(subtotal - Number(invoice.vat_net_amount)) >= 0.01) && (
            <div className="flex items-center justify-between text-xs text-neutral-500">
              <span>Sous-total</span>
              <span className="num font-semibold">{formatFCFA(subtotal)}</span>
            </div>
          )}
          {hasVat && <>
            <div className="flex justify-between text-xs">
              <span>Total HT</span><span className="num">{formatVatAmount(invoice.vat_net_amount)}</span>
            </div>
            <div className="flex justify-between text-xs">
              <span>TVA</span><span className="num">{formatVatAmount(invoice.vat_amount)}</span>
            </div>
          </>}
          <div className="flex items-center justify-between text-sm font-bold text-neutral-900">
            <span>{hasVat ? 'Total TTC' : 'Total'}</span>
            <span className="num">{formatFCFA(invoice.total)}</span>
          </div>
          {ipmShare != null && (
            <>
              <div className="flex justify-between gap-2 text-sm">
                <span>Part organisme à l’émission</span><span className="num">{formatFCFA(ipmShare)}</span>
              </div>
              <div className="flex justify-between gap-2 text-sm">
                <span>Part patient à l’émission</span><span className="num">{formatFCFA(Number(invoice.ipm_patient_total))}</span>
              </div>
            </>
          )}
          {Number(invoice.paid) > 0 && (
            <div className="flex items-center justify-between text-xs text-emerald-600 font-medium">
              <span>Payé</span>
              <span className="num">{formatFCFA(invoice.paid)}</span>
            </div>
          )}
          {due > 0 && (
            <div className="flex items-center justify-between text-xs text-amber-600 font-bold">
              <span>{ipmShare == null ? 'Solde restant' : 'Solde patient'}</span>
              <span className="num">{formatFCFA(due)}</span>
            </div>
          )}
        </div>

        {/* Payments */}
        {payments.length > 0 && (
          <div className="px-4 py-2.5 border-t border-neutral-100">
            <div className="text-[10px] uppercase tracking-wider text-neutral-500 font-bold mb-1.5">Paiements</div>
            <div className="space-y-1">
              {payments.map((p, i) => (
                <div key={i} className="flex flex-wrap items-center justify-between gap-x-2 text-xs">
                  <span className="min-w-0 text-neutral-600 [overflow-wrap:anywhere]">{p.method_name}</span>
                  <span className="num whitespace-nowrap font-semibold text-neutral-900">{formatFCFA(p.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer actions */}
      <div className="neo-mobile-document-footer border-t border-neutral-200 px-4 py-3 shrink-0 bg-white">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-2">
          {onComptabiliser && !isAccounted && !isCancelled && (
            <button onClick={onComptabiliser} disabled={accountingBusy} className="neo-document-control inline-flex min-h-9 items-center gap-1.5 px-2.5 text-sm font-semibold disabled:opacity-60" title="Comptabiliser">
              {accountingBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <BookOpen className="w-4 h-4" />}
              Comptabiliser
            </button>
          )}
          {isAccounted && <span className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-neutral-700"><BookOpen className="w-4 h-4" />Comptabilisé</span>}
          {!isAccounted && !onComptabiliser && <span className="text-xs text-neutral-500">{validItems.length} article{validItems.length > 1 ? 's' : ''}</span>}
          <span className="num whitespace-nowrap text-base font-extrabold text-neutral-900">{formatFCFA(invoice.total)}</span>
        </div>
        <div className="neo-document-toolbar flex items-center gap-1.5 flex-wrap">
          {onEdit && !isCancelled && !isAccounted && (
            <button onClick={onEdit} className={iconAction} title="Modifier"><Pencil className="w-4 h-4" /></button>
          )}
          {onApplyCredit && (
            <button onClick={onApplyCredit} className={iconAction} title="Appliquer un avoir" aria-label="Appliquer un avoir"><Wallet className="w-4 h-4" /></button>
          )}
          {onPay && due > 0 && !isCancelled && (
            <button onClick={onPay} className={iconAction} title="Encaisser"><Coins className="w-4 h-4" /></button>
          )}
          {onReturn && (
            <button type="button" onClick={onReturn} className={iconAction} title="Retourner des articles" aria-label="Retourner des articles"><RotateCcw className="w-4 h-4" /></button>
          )}
          {onCopyLink && (
            <button onClick={onCopyLink} className={iconAction} title="Copier le lien"><Link2 className="w-4 h-4" /></button>
          )}
          {onWhatsApp && (
            <button onClick={onWhatsApp} className={iconAction} title="WhatsApp"><MessageCircle className="w-4 h-4" /></button>
          )}
          {onCancel && !isCancelled && !isAccounted && (
            <button onClick={onCancel} className={iconAction} title="Annuler"><Ban className="w-4 h-4" /></button>
          )}
          {onDelete && !isAccounted && (
            <button onClick={onDelete} className={iconAction} title="Supprimer"><Trash2 className="w-4 h-4" /></button>
          )}
          <span className="flex-1" />
          {onPrint && (
            <button onClick={onPrint} className={iconAction} title="Imprimer"><Printer className="w-4 h-4" /></button>
          )}
        </div>
      </div>
    </div>
  );
}
