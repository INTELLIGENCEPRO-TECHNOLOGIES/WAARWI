type Row = Record<string, unknown>;
const uid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;

export const tenantId = uid(1);
export const userId = uid(2);
export const siteId = uid(3);
const registerId = uid(4);

export const demoEmail = 'recette@waarwi.example';
export const demoPassword = 'waarwi-recette';
const today = new Date().toISOString();
const scope = { tenant_id: tenantId, site_id: siteId, is_active: true };
const profile = {
  ...scope, id: userId, email: demoEmail, full_name: 'Administrateur de démonstration',
  role: 'admin', site_access_mode: 'all', default_site_id: siteId,
};
const tenant = {
  id: tenantId, owner_user_id: userId, name: 'Waarwi Démonstration',
  legal_name: 'Waarwi Démonstration · Données fictives', business_type: 'grocery',
  email: demoEmail, phone: '', currency: 'XOF', status: 'active', approval_status: 'approved',
  is_active: true, plan: 'pro', subscription_status: 'active',
  enabled_modules: ['dashboard', 'pos', 'cash_history', 'articles', 'stock', 'tiers', 'sales', 'billing', 'supplier_orders',
    'online_orders', 'accounting', 'settings', 'reports', 'vault', 'money_transfer'],
  settings: { shared_articles: true, shared_customers: true, shared_suppliers: true },
};

const categories = ['Épicerie', 'Boissons', 'Entretien', 'Hygiène', 'Maison', 'Produits frais', 'Papeterie']
  .map((name, i) => ({ ...scope, id: uid(20 + i), code: `CAT-${i + 1}`, name, parent_id: null, track_stock: true }));
const products = [
  ['Riz parfumé 5 kg', 3800, 8, 0], ['Huile végétale 1 L', 1500, 14, 0],
  ['Eau minérale 1,5 L', 400, 36, 1], ['Jus de bissap 33 cl', 600, 15, 1],
  ['Liquide vaisselle citron 750 ml', 1950, 10, 2], ['Lessive poudre 500 g', 1000, 0, 2],
  ['Savon doux 100 g', 650, 3, 3], ['Essuie-tout 2 rouleaux', 1300, 12, 4],
  ['Lait entier 1 L', 1000, 27, 5], ['Œufs frais – plateau de 30', 2950, 5, 5],
  ['Papier A4 500 feuilles', 3500, 11, 6], ['Cahier 96 pages', 800, 4, 6],
] as const;
export const articles = products.map(([name, price, quantity, category], i) => ({
  ...scope, id: uid(50 + i), name, internal_ref: `ART-${String(i + 1).padStart(3, '0')}`,
  oem_ref: '', supplier_ref: '', image_url: null, category_id: categories[category].id,
  category_name: categories[category].name, sale_price: price, purchase_price: Math.round(price * .7),
  track_stock: true, stock_min: 5, stock_quantity: quantity, quantity, unit: 'pièce',
  barcode: String(1000000000000 + i), created_at: today,
}));
const customers = ['Client comptoir', 'Atelier des Tilleuls', 'Maison Équinoxe', 'Boutique Horizon']
  .map((name, i) => ({ ...scope, id: uid(80 + i), name, email: '', phone: '', customer_type: 'particulier', balance: i * 17500, credit_limit: 200000, account_code: `4110${i}` }));
const suppliers = ['Nord Distribution', 'Comptoir Marchand', 'Les Halles du Marché']
  .map((name, i) => ({ ...scope, id: uid(90 + i), name, email: '', phone: '', balance: -(i * 48000), credit_limit: 300000, account_code: `4010${i}` }));
const sales = [24500, 26850, 87000, 56000].map((total, i) => ({
  ...scope, id: uid(100 + i), sale_number: `FAC-RC-00${i + 1}`, total, subtotal: total,
  paid: i === 2 ? 50000 : total, status: i === 2 ? 'partial' : 'paid',
  customer_id: customers[i].id, customer_name: customers[i].name,
  customers: { name: customers[i].name }, sale_payments: [{ method_name: 'Espèces' }],
  user_id: userId, source: i % 2 ? 'invoice' : 'pos', created_at: today,
}));
const quotes = [{ ...scope, id: uid(110), quote_number: 'DEV-RC-001', customer_id: customers[2].id,
  customer_name: customers[2].name, customers: { name: customers[2].name }, total: 23700, status: 'draft',
  user_id: userId, created_at: today }];
const orders = [{ ...scope, id: uid(120), order_number: 'CF-RC-001', supplier_id: suppliers[1].id,
  supplier_name: suppliers[1].name, suppliers: { name: suppliers[1].name }, total: 187500, paid: 90000,
  status: 'partial', user_id: userId, created_at: today }];
const payments = sales.map(({ id, paid, customers, sale_number }, i) => ({
  ...scope, id: uid(130 + i), sale_id: id, amount: paid, method_name: 'Espèces', created_at: today,
  sales: { site_id: siteId, customers, sale_number, user_id: userId },
}));
const cash = {
  ...scope, id: uid(150), user_id: userId, cash_register_id: registerId, register_name: 'Caisse principale',
  register_code: 'C01', status: 'open', opening_amount: 25000, opened_at: today,
};
const cashRegisters = [{
  ...scope, id: registerId, code: 'C01', name: 'Caisse principale', is_default: true, status: 'mine',
}];
const financial = {
  ca_net: sales.reduce((sum, sale) => sum + sale.total, 0),
  encaissements: payments.reduce((sum, payment) => sum + payment.amount, 0),
  nb_ventes: sales.length, marge_brute: 53200, taux_marge: 27.4, charges_exploitation: 3500,
  resultat_exploitation: 49700, depenses_session: 3500,
};

export const fixtures: Record<string, readonly Row[]> = {
  profiles: [profile],
  tenants: [tenant],
  platform_login_config: [{ id: 'default', login_subtitle: 'Recette visuelle · Utilisez uniquement le compte fictif de démonstration.' }],
  sites: [
    { ...scope, id: siteId, code: 'MAG-01', name: 'Magasin principal', address: 'Dakar', is_warehouse: false, parent_site_id: null },
    { ...scope, id: uid(5), code: 'DEP-01', name: 'Dépôt central', address: 'Dakar', is_warehouse: true, parent_site_id: siteId },
  ],
  part_categories: categories,
  articles,
  stock_levels: articles.map(a => ({ ...scope, article_id: a.id, quantity: a.quantity })),
  customers,
  suppliers,
  sales,
  quotes,
  supplier_orders: orders,
  sale_payments: payments,
  sale_items: sales.map((sale, i) => ({ id: uid(180 + i), sale_id: sale.id, article_id: articles[i].id,
    name: articles[i].name, quantity: 4, unit_price: articles[i].sale_price, discount: 0,
    total: 4 * articles[i].sale_price, purchase_cost: articles[i].purchase_price })),
  payment_methods: [
    { ...scope, id: uid(160), name: 'Espèces', code: 'CASH', payment_type: 'cash', sort_order: 1 },
    { ...scope, id: uid(161), name: 'Mobile Money', code: 'MOBILE', payment_type: 'mobile', sort_order: 2 },
  ],
  cash_registers: cashRegisters,
  cash_sessions: [cash],
  cash_movements: [{ ...scope, id: uid(170), kind: 'expense', amount: 3500, note: 'Consommables (exemple)', reason: '', created_at: today, user_id: userId }],
  plans: [{ id: uid(200), name: 'Professionnel', code: 'pro', is_active: true }],
};

const normal = (value: unknown) => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export const demoReadRpc: Record<string, (parameters: Row) => unknown> = {
  get_financial_summary: () => financial,
  get_session_financial_summary: () => financial,
  dashboard_stock_counts: () => ({ low_stock_count: 2, out_of_stock_count: 1 }),
  cash_pos_context: () => ({ multi_enabled: true, my_session: cash, registers: cashRegisters }),
  my_operational_cash_session: () => cash,
  get_tenant_effective_limits: () => ({}),
  tenant_usage: () => ({ articles: articles.length }),
  touch_tenant_activity: () => null,
  read_active_return_request: () => null,
  preview_sale_price: parameters => {
    const lines = Array.isArray(parameters.p_items) ? parameters.p_items as Row[] : [];
    const subtotal = lines.reduce((sum, line) => sum + Number(line.quantity ?? 0) * Number(line.unit_price ?? 0) - Number(line.discount ?? 0), 0);
    const total = Math.max(0, subtotal - Number(parameters.p_discount ?? 0));
    return { enabled: false, subtotal, ht: total, vat: 0, ttc: total };
  },
  rpc_paginated_articles: parameters => page(articles, parameters),
  rpc_paginated_stock: parameters => page(articles.map(a => ({ ...a, article_id: a.id })), parameters),
  rpc_paginated_invoices: parameters => page(sales, parameters),
  rpc_paginated_quotes: parameters => page(quotes, parameters),
  rpc_paginated_returns: parameters => page([], parameters),
  rpc_paginated_sales: parameters => page(sales, parameters),
  rpc_paginated_supplier_orders: parameters => page(orders, parameters),
};

function page(source: readonly Row[], parameters: Row) {
  const search = normal(parameters.p_search);
  const rows = source.filter(row =>
    (!search || normal([row.name, row.internal_ref, row.customer_name, row.supplier_name, row.sale_number, row.quote_number, row.order_number].join(' ')).includes(search)) &&
    (!parameters.p_category_id || row.category_id === parameters.p_category_id) &&
    (!parameters.p_customer_id || row.customer_id === parameters.p_customer_id) &&
    (!parameters.p_supplier_id || row.supplier_id === parameters.p_supplier_id) &&
    (!parameters.p_status_filter || row.status === parameters.p_status_filter));
  return { rows: rows.slice(0, Number(parameters.p_page_size) || 50), total_count: rows.length, totals: {} };
}
