export function ShopAddFeedback({ feedback, floating = false }: { feedback?: number; floating?: boolean }) {
  return (
    <div className={floating ? 'shop-add-status shop-add-status-floating' : 'shop-add-status'} role="status" aria-atomic="true">
      {feedback !== undefined && <span key={feedback}>Ajouté au panier</span>}
    </div>
  );
}
