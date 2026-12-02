import { scenario } from './scenario';

type Row = Record<string, unknown>;
const uid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;

export const tenantId = uid(1);
export const userId = uid(2);
export const siteId = uid(3);
const registerId = uid(4);
const secondaryRegisterId = uid(6);
const tertiaryRegisterId = uid(7);
const cashierId = uid(8);
const ownerActivityId = uid(9);
const isPlatform = scenario === 'plateforme';
const activity = scenario === 'pharmacie' ? 'Pharmacie' : scenario === 'garanties' ? 'Électroménager' : 'Commerce général';

export const demoEmail = 'recette@waarwi.example';
export const demoPassword = 'waarwi-recette';
const today = new Date().toISOString();
const date = (days = 0) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const lastWeek = `${date(-5)}T09:30:00Z`;
const scope = { tenant_id: tenantId, site_id: siteId, is_active: true };
const profile = {
  ...scope, id: userId, email: demoEmail, full_name: 'Administrateur de démonstration',
  role: isPlatform ? 'super_admin' : 'admin', tenant_id: isPlatform ? null : tenantId,
  site_access_mode: 'all', default_site_id: siteId,
};
const cashier = { ...scope, id: cashierId, full_name: 'Équipe caisse · Recette', email: 'caisse@waarwi.example', role: 'cashier' };
const tenant = {
  id: tenantId, owner_user_id: userId, name: 'Waarwi Démonstration',
  legal_name: 'Waarwi Démonstration · Données fictives', business_type: 'grocery',
  email: demoEmail, phone: '', currency: 'XOF', status: 'active', approval_status: 'approved',
  business_activity_type_id: ownerActivityId, business_activity_type_name: activity,
  public_slug: 'recette-visuelle',
  is_active: true, plan: 'pro', subscription_status: 'active',
  enabled_modules: ['dashboard', 'pos', 'cash_history', 'articles', 'stock', 'tiers', 'sales', 'billing', 'supplier_orders',
    'online_orders', 'accounting', 'settings', 'reports', 'vault', 'money_transfer', 'ipm'],
  settings: { shared_articles: true, shared_customers: true, shared_suppliers: true },
};

const categories = ['Épicerie', 'Boissons', 'Entretien', 'Hygiène', 'Maison', 'Produits frais', 'Papeterie']
  .map((name, i) => ({ ...scope, id: uid(20 + i), code: `CAT-${i + 1}`, name, parent_id: null, track_stock: true }));
const products = [
  ['Riz parfumé 5 kg', 3800, 8, 0, 18], ['Huile végétale 1 L', 1500, 14, 0, 0],
  ['Eau minérale 1,5 L', 400, 36, 1], ['Jus de bissap 33 cl', 600, 15, 1],
  ['Liquide vaisselle citron 750 ml', 1950, 10, 2], ['Lessive poudre 500 g', 1000, 0, 2],
  ['Savon doux 100 g', 650, 3, 3], ['Essuie-tout 2 rouleaux', 1300, 12, 4],
  ['Lait entier 1 L', 1000, 27, 5], ['Œufs frais – plateau de 30', 2950, 5, 5],
  ['Papier A4 500 feuilles', 3500, 11, 6], ['Cahier 96 pages', 800, 4, 6],
] as const;
export const articles = products.map(([name, price, quantity, category, vatRate = 18], i) => ({
  ...scope, id: uid(50 + i), name, internal_ref: `ART-${String(i + 1).padStart(3, '0')}`,
  oem_ref: '', supplier_ref: '', image_url: null, category_id: categories[category].id,
  category_name: categories[category].name, sale_price: price, purchase_price: Math.round(price * .7),
  vat_rate: vatRate,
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
  user_id: userId, source: i % 2 ? 'invoice' : 'pos', created_at: today, cash_session_id: uid(150),
  representative_id: uid(215 + i % 2), rep_commission: { amount: total * .02 }, discount: 0,
  doc_header: { warranty: '12 mois', imei: `RECETTE-${i + 1}`, delivery_date: date() },
}));
const quotes = [{ ...scope, id: uid(110), quote_number: 'DEV-RC-001', customer_id: customers[2].id,
  customer_name: customers[2].name, customers: { name: customers[2].name }, total: 23700, status: 'draft',
  user_id: userId, created_at: today }];
const orders = [{ ...scope, id: uid(120), order_number: 'CF-RC-001', supplier_id: suppliers[1].id,
  supplier_name: suppliers[1].name, suppliers: { name: suppliers[1].name }, total: 187500, paid: 90000,
  status: 'partial', user_id: userId, created_at: today, expected_date: date(3) }, {
  ...scope, id: uid(121), order_number: 'CF-RC-002', supplier_id: suppliers[0].id,
  supplier_name: suppliers[0].name, suppliers: { name: suppliers[0].name }, total: 92800, paid: 0,
  status: 'draft', user_id: userId, created_at: today, expected_date: date(7),
}];
const returns = ['avoir', 'cash'].map((refund_method, i) => ({ ...scope, id: uid(124 + i),
  sale_id: sales[i].id, sale_number: sales[i].sale_number, customer_id: customers[i].id,
  customer_name: customers[i].name, return_number: `RET-RC-00${i + 1}`, status: 'approved',
  refund_method, reason: 'Retour de démonstration', total: 3800, credit_used: 0, user_id: userId, created_at: today,
}));
const payments = sales.map(({ id, paid, customers, sale_number }, i) => ({
  ...scope, id: uid(130 + i), sale_id: id, cash_session_id: uid(150), amount: paid, method_name: 'Espèces', created_at: today,
  sales: { site_id: siteId, customers, sale_number, user_id: userId, cash_session_id: uid(150) },
}));
const cash = {
  ...scope, id: uid(150), user_id: userId, cash_register_id: registerId, register_name: 'Caisse principale',
  register_code: 'C01', status: 'open', opening_amount: 25000, opened_at: today, closed_at: null,
  site_name: 'Magasin principal', cashier_name: profile.full_name,
};
const cashRegisters = [
  { ...scope, id: registerId, code: 'C01', name: 'Caisse principale', is_default: true,
    status: scenario === 'caisses' ? 'free' : 'mine', operator_name: scenario === 'caisses' ? null : profile.full_name },
  { ...scope, id: secondaryRegisterId, code: 'C02', name: 'Caisse de l’accueil et des services',
    is_default: false, status: 'free', operator_name: null },
  { ...scope, id: tertiaryRegisterId, code: 'C03', name: 'Caisse de renfort', is_default: false, status: 'free', operator_name: null },
];
const historicalCash = [
  { ...cash, id: uid(151), user_id: cashierId, cashier_name: cashier.full_name, cash_register_id: secondaryRegisterId,
    register_name: cashRegisters[1].name, register_code: 'C02', opened_at: lastWeek, closed_at: `${date(-5)}T18:45:00Z`,
    status: 'closed', opening_amount: 15000, closing_amount: 112600, counted_cash: 112600, theoretical_amount: 112600, variance: 0 },
  { ...cash, id: uid(152), opened_at: `${date(-2)}T08:00:00Z`, closed_at: `${date(-2)}T16:00:00Z`,
    status: 'closed', opening_amount: 10000, closing_amount: 52600, counted_cash: 52000, theoretical_amount: 52600, variance: -600 },
];
const sessions = scenario === 'caisses' ? historicalCash : [cash, ...historicalCash];
const financial = {
  ca_net: sales.reduce((sum, sale) => sum + sale.total, 0),
  ventes_validees: sales.reduce((sum, sale) => sum + sale.total, 0),
  encaissements: payments.reduce((sum, payment) => sum + payment.amount, 0),
  nb_ventes: sales.length, marge_brute: 53200, taux_marge: 27.4, taux_marque: 27.4, cogs_net: 141150, charges_exploitation: 3500,
  resultat_exploitation: 49700, depenses_session: 3500,
};

const onlineOrders = ['nouvelle', 'en_preparation', 'livree'].map((status, i) => ({ ...scope,
  id: uid(220 + i), order_number: `WEB-RC-00${i + 1}`, customer_name: customers[i + 1].name,
  customer_email: '', customer_phone: '', customer_address: 'Dakar', delivery_address: 'Dakar',
  delivery_mode: i ? 'livraison' : 'retrait', payment_mode: i ? 'mobile_money' : 'especes',
  payment_status: i === 2 ? 'paye' : 'non_paye', subtotal: 7600, delivery_fee: i ? 2000 : 0,
  total: i ? 9600 : 7600, created_at: today, updated_at: today, status,
}));
const shopSettings = { ...scope, id: uid(228), is_active: true, shop_name: 'Boutique de démonstration',
  tagline: 'Catalogue fictif de la recette visuelle', theme: 'premium_minimal',
  address: 'Dakar', delivery_modes: ['retrait', 'livraison'], payment_modes: ['especes'], show_stock: true,
  show_references: true, low_stock_threshold: 3, show_perks: false, show_waarwi_badge: true,
  card_density: 'comfortable', section_order: [], appearance_config: {}, footer_text: 'Données fictives',
};
const representatives = [
  { ...scope, id: uid(215), code: 'REP-A', first_name: 'Awa', last_name: 'Démo', status: 'actif' },
  { ...scope, id: uid(216), code: 'REP-B', first_name: 'Moussa', last_name: 'Démo', status: 'actif' },
];
const warrantyRows = sales.map((sale, i) => ({ ...sale, site_name: cash.site_name, user_name: profile.full_name,
  imei: sale.doc_header.imei, warranty: sale.doc_header.warranty, delivery_date: date(),
  warranty_status: 'active', representative: representatives[i % 2].first_name,
}));
const accountingAccounts = [
  { id: uid(250), code: '4110000', name: 'Clients de démonstration', class: 4 },
  { id: uid(251), code: '5210000', name: 'Banque de démonstration', class: 5 },
  { id: uid(252), code: '5710000', name: 'Caisse de démonstration', class: 5 },
  { id: uid(253), code: '7010000', name: 'Ventes de marchandises', class: 7 },
].map(account => ({ ...scope, ...account, account_type: 'general' }));
const accountingJournals = [
  { code: 'VE', name: 'Ventes' }, { code: 'AC', name: 'Achats' }, { code: 'CA', name: 'Caisse' },
  { code: 'BQ', name: 'Banque' }, { code: 'OD', name: 'Opérations diverses' },
].map((journal, i) => ({ ...scope, ...journal, id: uid(270 + i), active: true, revision: 1 }));
const journalEntries = sales.slice(0, 3).map((sale, i) => ({ ...scope,
  id: uid(280 + i), entry_number: `VE-RC-00${i + 1}`, journal_type: 'VE', journal_code: 'VE',
  description: `Vente fictive ${sale.sale_number}`, entry_date: date(), document_ref: sale.sale_number,
  total_debit: sale.total, total_credit: sale.total, status: i === 2 ? 'draft' : 'posted', created_at: today,
}));
const accountingLines = journalEntries.flatMap((entry, i) => [
  { ...scope, id: uid(290 + i * 2), journal_entry_id: entry.id, entry_id: entry.id, account_id: accountingAccounts[0].id,
    account_code: accountingAccounts[0].code, account_name: accountingAccounts[0].name,
    debit: entry.total_debit, credit: 0, label: entry.description, created_at: today },
  { ...scope, id: uid(291 + i * 2), journal_entry_id: entry.id, entry_id: entry.id, account_id: accountingAccounts[3].id,
    account_code: accountingAccounts[3].code, account_name: accountingAccounts[3].name,
    debit: 0, credit: entry.total_credit, label: entry.description, created_at: today },
]);
const insurer = { ...scope, id: uid(310), code: 'IPM-RC', nom: 'IPM de démonstration', delai_paiement_jours: 30 };
const agreement = { ...scope, id: uid(311), organisme_id: insurer.id, nom: 'Convention de démonstration',
  taux_couverture: 80, date_debut: date(-30), date_fin: date(365), ipm_organismes: { nom: insurer.nom } };
const beneficiary = { ...scope, id: uid(312), organisme_id: insurer.id, convention_id: agreement.id,
  customer_id: customers[1].id, matricule: 'IPM-RC-001', statut: 'actif', date_fin_couverture: date(365),
  customers: { name: customers[1].name, phone: '' }, ipm_organismes: { nom: insurer.nom }, ipm_conventions: { nom: agreement.nom }, created_at: today };
const transferPoint = { ...scope, id: uid(320), code: 'PT-RC-01', name: 'Guichet de démonstration', status: 'active', currency: 'XOF' };
const transferServices = ['Portefeuille mobile A', 'Portefeuille mobile B'].map((name, i) => ({ ...scope,
  id: uid(321 + i), name, code: `MOBILE-${i + 1}`, status: 'active', currency: 'XOF', type: 'mobile_money' }));
const transferAccounts = [
  { ...scope, id: uid(324), service_point_id: transferPoint.id, service_id: null, currency: 'XOF', type: 'cash', label: 'Espèces', balance: 140000 },
  ...transferServices.map((service, i) => ({ ...scope, id: uid(325 + i), service_point_id: transferPoint.id,
    service_id: service.id, currency: 'XOF', type: 'uv', label: service.name, balance: 50000 + i * 25000 })),
];

export const fixtures: Record<string, readonly Row[]> = {
  profiles: [profile, cashier],
  tenants: [tenant],
  business_activity_types: [{ id: ownerActivityId, name: activity, is_active: true }],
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
  quote_items: [{ ...scope, id: uid(111), quote_id: quotes[0].id, article_id: articles[0].id,
    name: articles[0].name, quantity: 3, unit_price: articles[0].sale_price, discount: 0, total: 3 * articles[0].sale_price }],
  sale_returns: returns,
  supplier_orders: orders,
  supplier_order_items: orders.map((order, i) => ({ ...scope, id: uid(238 + i), order_id: order.id,
    article_id: articles[i].id, item_name: articles[i].name, name: articles[i].name, quantity: 12,
    quantity_received: i ? 0 : 4, unit_price: articles[i].purchase_price, total: 12 * articles[i].purchase_price })),
  online_orders: onlineOrders,
  shop_settings: [shopSettings],
  online_order_items: onlineOrders.map((order, i) => ({ ...scope, id: uid(230 + i), order_id: order.id,
    article_id: articles[0].id, article_name: articles[0].name, internal_ref: articles[0].internal_ref,
    quantity: 2, unit_price: articles[0].sale_price, line_total: 7600, created_at: today })),
  online_order_status_history: onlineOrders.map((order, i) => ({ ...scope, id: uid(234 + i), order_id: order.id,
    old_status: null, new_status: order.status, note: 'Historique fictif', created_at: today })),
  sales_representatives: representatives,
  rep_commission_settings: [{ ...scope, enabled: true, commission_type: 'pct_ca', commission_base: 'ttc', rate: 2, fixed_amount: 0 }],
  sale_payments: payments,
  sale_items: sales.map((sale, i) => ({ id: uid(180 + i), sale_id: sale.id, article_id: articles[i].id,
    name: articles[i].name, quantity: 4, unit_price: articles[i].sale_price, discount: 0,
    total: 4 * articles[i].sale_price, purchase_cost: articles[i].purchase_price })),
  payment_methods: [
    { ...scope, id: uid(160), name: 'Espèces', code: 'CASH', payment_type: 'cash', sort_order: 1 },
    { ...scope, id: uid(161), name: 'Mobile Money', code: 'MOBILE', payment_type: 'mobile', sort_order: 2 },
  ],
  cash_registers: cashRegisters,
  cash_register_settings: [{ ...scope, multi_enabled: true, enabled: true }],
  cash_register_assignments: [{ ...scope, id: uid(153), cash_register_id: secondaryRegisterId, user_id: cashierId }],
  cash_sessions: sessions,
  cash_movements: [{ ...scope, id: uid(170), kind: 'expense', amount: 3500, note: 'Consommables (exemple)', reason: '', created_at: today, user_id: userId, cash_session_id: cash.id }],
  accounts: accountingAccounts,
  accounting_journals: accountingJournals,
  journal_entries: journalEntries,
  journal_lines: accountingLines,
  ipm_organismes: [insurer],
  ipm_conventions: [agreement],
  ipm_beneficiaires: [beneficiary],
  ipm_ventes: [{ ...scope, id: uid(313), sale_id: sales[0].id, organisme_id: insurer.id, beneficiaire_id: beneficiary.id,
    date_vente: date(), part_client: 1000, part_ipm: 4000, montant_total: 5000, statut: 'en_attente', created_at: today }],
  mt_init_status: [{ ...scope, id: uid(319), status: 'valide', initialized_at: lastWeek }],
  mt_service_points: [transferPoint],
  mt_services: transferServices,
  mt_accounts: transferAccounts,
  mt_service_point_services: transferServices.map(service => ({ service_id: service.id, service_point_id: transferPoint.id, tenant_id: tenantId })),
  mt_operations: [{ ...scope, id: uid(329), service_point_id: transferPoint.id, service_id: transferServices[0].id,
    type: 'depot', amount: 15000, commission: 200, currency: 'XOF', reference: 'TRF-RC-001', status: 'validee',
    operated_at: today, operated_by: userId, validated_by: userId }],
  plans: [{ id: uid(200), name: 'Professionnel', code: 'pro', is_active: true, price_monthly: 25000, price_yearly: 250000 }],
  document_settings: [{ ...scope, id: uid(240), doc_type: 'invoice', warranty_terms: 'Garantie fictive de 12 mois.' }],
};

const normal = (value: unknown) => String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const demoCompanies = [{ ...tenant, created_at: lastWeek, last_active_at: today, plan_expires_at: date(4) }, {
  ...tenant, id: uid(340), name: 'Maison Marchande Fictive', status: 'pending', approval_status: 'pending',
  created_at: today, last_active_at: null, plan_expires_at: null,
}];
const demoEvents = [{ id: uid(342), action: 'tenant.create', tenant_id: tenant.id, tenants: { name: tenant.name }, created_at: lastWeek }];

export function adminReadAction(action: string, parameters: Row) {
  switch (action) {
    case 'list': return { users: [profile, cashier] };
    case 'platform_overview': return { tenants_total: 2, tenants_active: 1, tenants_pending: 1, tenants_suspended: 0,
      users_total: 2, mrr: 25000, by_plan: { pro: 2 }, expiring_soon: [demoCompanies[0]], recent_events: demoEvents };
    case 'list_tenants': return { tenants: demoCompanies };
    case 'list_plans': return { plans: fixtures.plans };
    case 'list_messages': return { messages: [] };
    case 'list_events': return { events: demoEvents };
    case 'list_expiring_tenants': return { tenants: [demoCompanies[0]] };
    case 'tenant_activity_overview': return { activity: [{ tenant_id: tenant.id, tenant_name: tenant.name, plan: 'pro',
      last_active_at: today, total_sales: sales.length, total_articles: articles.length, total_users: 2, created_at: lastWeek }] };
    case 'tenant_detail': return { tenant: demoCompanies.find(company => company.id === parameters.tenant_id) ?? null,
      users: [cashier], subscriptions: [], events: [], usage: { articles: articles.length, sites: 2, users: 2 } };
    case 'get_auto_suspend_settings': return { auto_suspend_enabled: false, auto_suspend_grace_days: 7 };
    case 'get_login_config': return fixtures.platform_login_config[0];
    case 'get_landing_config': return {};
    default: return undefined;
  }
}

function inReportPeriod(day: string, parameters: Row) {
  return (!parameters.p_site_id || parameters.p_site_id === siteId)
    && (!parameters.p_from || day >= String(parameters.p_from).slice(0, 10))
    && (!parameters.p_to || day <= String(parameters.p_to).slice(0, 10));
}

const articleReportRows = articles.slice(0, 4).map(article => {
  const quantity = 4;
  const ca = quantity * article.sale_price;
  const cout = quantity * article.purchase_price;
  return { article_id: article.id, article_name: article.name, quantite_vendue: quantity, quantite_retournee: 0,
    ca, cout, marge: ca - cout, taux_marge: (ca - cout) / ca * 100 };
});

function cashReport(parameters: Row) {
  const focused = (!parameters.p_cash_register_id || parameters.p_cash_register_id === registerId)
    && (!parameters.p_user_id || parameters.p_user_id === userId)
    && (!parameters.p_cash_session_id || parameters.p_cash_session_id === cash.id);
  const scopeInfo = { includes_unassigned: !parameters.p_cash_register_id && !parameters.p_cash_session_id };
  if (!inReportPeriod(date(), parameters) || !focused) return { scope: scopeInfo, par_caisse: [], par_caissier: [] };
  const entrees = financial.encaissements;
  const sorties = financial.charges_exploitation;
  const net = entrees - sorties;
  const totals = { nb_sessions: 1, entrees, sorties, net };
  return { ...financial, scope: scopeInfo, fonds_ouverture: cash.opening_amount,
    reglements_clients: entrees, encaissements_reels: entrees, depenses_payees: sorties,
    total_entrees: entrees, total_sorties: sorties, solde_theorique: cash.opening_amount + net,
    par_caisse: [{ bucket: 'register', cash_register_id: registerId, ...totals }],
    par_caissier: [{ bucket: 'operator', user_id: userId, name: profile.full_name, ...totals }],
    par_mode: [{ method: 'Espèces', entrees, sorties, net }],
    par_jour: [{ date: date(), entrees, sorties, solde: net }],
    articles: articleReportRows.map(row => ({ name: row.article_name, qty: row.quantite_vendue, revenue: row.ca, cost: row.cout })),
  };
}

function reportTotals(rows: readonly Row[], keys: readonly string[]) {
  return Object.fromEntries(keys.map(key => [key, rows.reduce((sum, row) => sum + Number(row[key] ?? 0), 0)]));
}

function customerReport(parameters: Row) {
  const inPeriod = inReportPeriod(date(), parameters);
  const rows = customers.map((customer, index) => {
    const sale = sales[index];
    const activity = { nb_ventes: 1, ca_ht: sale.total, ca_net: sale.total, encaissements: sale.paid };
    const balance = Math.max(customer.balance, sale.total - sale.paid);
    return { customer_id: customer.id, name: customer.name, status: inPeriod ? 'active' : 'prior_only', is_shared: true,
      ...(inPeriod ? activity : { solde_anterieur: balance }), solde_a_date: balance, montant_du: balance, credit_disponible: 0 };
  });
  return { asOf: parameters.p_to || date(), rows, totals: reportTotals(rows, ['ca_net', 'ca_ht', 'encaissements', 'montant_du', 'credit_disponible']), balances_scope: 'global' };
}

function supplierReport(parameters: Row) {
  const inPeriod = inReportPeriod(date(), parameters);
  const rows = suppliers.map(supplier => {
    const ordersForSupplier = orders.filter(order => order.supplier_id === supplier.id && order.status !== 'draft');
    const achats = ordersForSupplier.reduce((sum, order) => sum + order.total, 0);
    const reglements = ordersForSupplier.reduce((sum, order) => sum + order.paid, 0);
    const dette = Math.max(-supplier.balance, achats - reglements);
    const activity = { nb_commandes: ordersForSupplier.length, total_achats: achats, reglements };
    return { supplier_id: supplier.id, name: supplier.name, is_shared: true, status: inPeriod ? 'active' : 'prior_only',
      ...(inPeriod ? activity : { dette_anterieure: dette }), dette_a_date: dette };
  });
  return { asOf: parameters.p_to || date(), rows, totals: reportTotals(rows, ['total_achats', 'reglements', 'dette_anterieure', 'dette_a_date']) };
}

function expenseReport(parameters: Row) {
  if (!inReportPeriod(date(), parameters)) return { total: 0, count: 0 };
  const amount = financial.charges_exploitation;
  return { total: amount, count: 1, par_categorie: [{ category: 'Fournitures et consommables', count: 1, amount }],
    par_mode: [{ method: 'Espèces', count: 1, amount }], detail: [{ date: date(), category: 'Fournitures et consommables',
      method: 'Espèces', site: cash.site_name, label: 'Consommables (exemple)', amount_paid: amount }] };
}

function tiersBalanceReport(parameters: Row) {
  const customerBalances = customers.map(({ id, name, balance }) => ({ id, name, net: balance, due: Math.max(0, balance), credit: Math.max(0, -balance) }));
  const supplierBalances = suppliers.map(({ id, name, balance }) => ({ id, name, net: balance, due: Math.max(0, -balance), advance: Math.max(0, balance) }));
  return { asOf: parameters.p_as_of || date(), customers: customerBalances, suppliers: supplierBalances, balances_scope: 'global',
    totals: { customers: reportTotals(customerBalances, ['due', 'credit']), suppliers: reportTotals(supplierBalances, ['due', 'advance']) } };
}

function previewSalePrice(parameters: Row) {
  const lines = Array.isArray(parameters.p_items) ? parameters.p_items as Row[] : [];
  const bases = lines.map(line => ({
    amount: Number(line.quantity ?? 0) * Number(line.unit_price ?? 0) - Number(line.discount ?? 0),
    rate: articles.find(article => article.id === line.article_id)?.vat_rate ?? 0,
  }));
  const subtotal = bases.reduce((sum, line) => sum + line.amount, 0);
  const discounted = Math.max(0, subtotal - Number(parameters.p_discount ?? 0));
  const enabled = scenario === 'tva';
  if (!enabled) return { enabled, subtotal, ht: discounted, vat: 0, ttc: discounted };

  const cents = (amount: number) => Math.round(amount * 100);
  const htCents = cents(discounted);
  const groups = new Map<number, number>();
  for (const line of bases) groups.set(line.rate, (groups.get(line.rate) ?? 0) + line.amount);
  let running = 0;
  let usedCents = 0;
  let vatCents = 0;
  // Each fixed demo rate receives its share of the HT discount before VAT is applied.
  for (const [rate, groupBase] of [...groups.entries()].sort(([a], [b]) => a - b)) {
    running += groupBase;
    const allocated = subtotal > 0 ? Math.round(running / subtotal * htCents) : 0;
    vatCents += Math.round((allocated - usedCents) * rate / 100);
    usedCents = allocated;
  }
  return { enabled, subtotal, ht: htCents / 100, vat: vatCents / 100, ttc: (htCents + vatCents) / 100 };
}

export const demoReadRpc: Record<string, (parameters: Row) => unknown> = {
  get_financial_summary: () => financial,
  get_cash_report: cashReport,
  get_sales_by_article: parameters => inReportPeriod(date(), parameters) ? articleReportRows : [],
  get_customers_report: customerReport,
  get_suppliers_report: supplierReport,
  get_expenses_report: expenseReport,
  get_tiers_balance: tiersBalanceReport,
  get_session_financial_summary: () => financial,
  dashboard_stock_counts: () => ({ low_stock_count: 2, out_of_stock_count: 1 }),
  cash_pos_context: () => ({ multi_enabled: true, is_elevated: true, can_open: true,
    my_session: scenario === 'caisses' ? null : cash, registers: cashRegisters }),
  my_operational_cash_session: () => ({ multi_enabled: true, session: scenario === 'caisses' ? null : cash }),
  get_cash_register_labels: () => cashRegisters,
  get_cash_scope_options: parameters => ({ multi: true, elevated: true, user_id: userId, registers: cashRegisters,
    cashiers: [profile, cashier].map(operator => ({ id: operator.id, name: operator.full_name })),
    sessions: sessions.filter(session => !parameters.p_cash_register_id || session.cash_register_id === parameters.p_cash_register_id) }),
  rpc_paginated_cash_sessions: parameters => ({ ...page(sessions, parameters),
    stats: { open_count: scenario === 'caisses' ? 0 : 1, closed_count: historicalCash.length, variance_count: 1 } }),
  list_accounting_journals: () => accountingJournals,
  get_accounting_vault_accounts: () => [],
  get_public_shop_catalog: parameters => parameters.p_slug === tenant.public_slug ? {
    tenant, site: fixtures.sites[0], settings: shopSettings, articles: articles.map(article => ({ ...article,
      stock_qty: article.quantity, description: 'Article fictif du catalogue de démonstration.' })), categories,
    featured_ids: [articles[0].id, articles[1].id],
  } : null,
  get_vault_report: () => ({ vault_id: uid(301), prior_balance: 250000, total_in: 35000, total_out: 0,
    balance: 285000, total_movements: 1, breakdown: [{ kind: 'cash_deposit', direction: 'in', total: 35000 }],
    movements: [{ id: uid(302), effective_at: today, kind: 'cash_deposit', direction: 'in', amount: 35000,
      balance_before: 250000, balance_after: 285000, reference: 'CFR-RC-001', note: 'Versement fictif', created_by_name: profile.full_name }] }),
  get_tenant_effective_limits: () => ({}),
  tenant_usage: () => ({ articles: articles.length }),
  touch_tenant_activity: () => null,
  read_active_return_request: () => null,
  preview_sale_price: previewSalePrice,
  rpc_paginated_articles: parameters => page(articles, parameters),
  rpc_paginated_stock: parameters => page(articles.map(a => ({ ...a, article_id: a.id })), parameters),
  rpc_paginated_invoices: parameters => page(sales, parameters),
  rpc_paginated_quotes: parameters => page(quotes, parameters),
  rpc_paginated_returns: parameters => page(returns, parameters),
  rpc_paginated_sales: parameters => page(sales, parameters),
  rpc_paginated_supplier_orders: parameters => page(orders, parameters),
  rpc_paginated_warranties: parameters => ({ ...page(warrantyRows, parameters), stats: { active_count: warrantyRows.length },
    site_options: [{ id: siteId, name: cash.site_name }] }),
};

function page(source: readonly Row[], parameters: Row) {
  const search = normal(parameters.p_search);
  const rows = source.filter(row =>
    (!search || normal([row.name, row.internal_ref, row.customer_name, row.supplier_name, row.sale_number, row.quote_number, row.order_number, row.register_name, row.cashier_name].join(' ')).includes(search)) &&
    (!parameters.p_category_id || row.category_id === parameters.p_category_id) &&
    (!parameters.p_customer_id || row.customer_id === parameters.p_customer_id) &&
    (!parameters.p_supplier_id || row.supplier_id === parameters.p_supplier_id) &&
    (!parameters.p_cash_register_id || row.cash_register_id === parameters.p_cash_register_id) &&
    (!parameters.p_user_id || row.user_id === parameters.p_user_id) &&
    (!parameters.p_refund_method || (parameters.p_refund_method === 'not_avoir' ? row.refund_method !== 'avoir' : row.refund_method === parameters.p_refund_method)) &&
    (!parameters.p_status_filter || parameters.p_status_filter === 'all' || (row.warranty_status ?? row.status) === parameters.p_status_filter));
  const size = Number(parameters.p_page_size) || 50;
  const offset = Math.max(0, (Number(parameters.p_page) - 1) || 0) * size;
  return { rows: rows.slice(offset, offset + size), total_count: rows.length, totals: {} };
}
