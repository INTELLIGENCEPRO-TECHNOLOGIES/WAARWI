import base64
import datetime as dt
import json
import os
import re
import subprocess
import tempfile
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import parse_qs, urljoin, urlsplit
from urllib.request import urlopen

from playwright.sync_api import Error as PlaywrightError, sync_playwright

PROFILE = 'ffffffff-0000-4000-8000-000000000001'
TENANT = 'ffffffff-0000-4000-8000-000000000002'
STORE = 'ffffffff-0000-4000-8000-000000000003'
NOW = dt.datetime.now(dt.timezone.utc).isoformat()
EXPIRES = 3000000000
tenant = dict(id=TENANT, name='Magasin de recette', owner_user_id=PROFILE, is_active=True,
              approval_status='approved', status='active', subscription_status='active', billing_cycle='lifetime',
              business_type='auto_parts', business_activity_type_name='Électroménager',
              enabled_modules=['dashboard','pos','cash_history','coffre','vault','articles','master_catalog','stock','tiers','sales','billing','supplier_orders','online_orders','accounting','settings','reports','ipm','warranties','representatives','money_transfer'])
profile = dict(id=PROFILE, tenant_id=TENANT, email='recette@example.test', full_name='Équipe de recette',
               role='admin', site_access_mode='all', default_site_id=STORE)
sites = [dict(id=STORE, tenant_id=TENANT, name='Magasin principal', code='PRIN', is_active=True, is_warehouse=False),
         dict(id=STORE[:-1]+'4', tenant_id=TENANT, name='Magasin secondaire', code='SEC', is_active=True, is_warehouse=False)]
sites.extend(dict(sites[0], id=f'fffffff0-0000-4000-8000-{n:012}', name=f'Magasin {n:02}', code=f'MG{n:02}')
             for n in range(3, 11))
articles = [dict(id=f'ffffffff-0000-4000-8000-{n:012}', tenant_id=TENANT, name=f'{name} – Pièce de rechange',
                 internal_ref=f'ART-{n:03}', oem_ref=f'FAB-{n:03}', barcode=str(n), brand='Waarwi',
                 is_active=True, unit='Pièce', track_stock=True, stock_min=5, stock_quantity=27, sale_price=34750+int(n), purchase_price=21440,
                 stock_levels=[{'qty': 27, 'quantity': 27, 'site_id': STORE}])
            for n, name in enumerate(['Filtre à huile','Kit frein avant','Courroie','Filtre à air','Plaquettes','Bougie','Ampoule','Pompe'], 101)]
long_article_name = 'Kit complet de distribution renforcée avec pompe à eau pour véhicule utilitaire diesel'
articles[0].update(name=long_article_name, sale_price=225000)
short_article_name = 'Pose'
articles[1].update(name=short_article_name, track_stock=False, sale_price=150000)
profile['full_name'] = 'Responsable des opérations et de l’administration commerciale de recette'
sites[0]['name'] = 'Magasin principal de la direction régionale de Kaolack – Dépôt et showroom'
sales = [dict(id='ffffffff-0000-4000-8000-000000000200', site_id=STORE, user_id=PROFILE, tenant_id=TENANT,
              status='paid', sale_number='V-000200', total=1250000, amount_paid=1250000, paid_amount=1250000,
              created_at=NOW, accounting_status='accounted', customers={'name':'Client de recette'}, sale_payments=[])]
session = dict(id='ffffffff-0000-4000-8000-000000000300', site_id=STORE, tenant_id=TENANT, user_id=PROFILE,
               status='open', opened_at=NOW, opening_amount=45000, cashier_id=PROFILE, opened_by=PROFILE, profiles={'full_name':'Équipe de recette'})
data = {
    'stock_levels':[dict(article_id=a['id'],quantity=27,site_id=STORE) for a in articles],
    'profiles':[profile], 'tenants':[tenant], 'sites':sites, 'articles':articles,
    'sales':sales, 'sale_payments':[dict(id='receipt-pwa', amount=1250000, method_name='Espèces', created_at=NOW, sales=sales[0])],
    'cash_sessions':[session], 'cash_movements':[], 'customers':[dict(id=PROFILE, name='Client de recette', balance=52500)],
    'suppliers':[dict(id=PROFILE, name='Fournisseur de recette', balance=48500)],
    'payment_methods':[dict(id=PROFILE, name='Espèces', is_active=True, payment_type='cash')],
    'representatives':[dict(id=PROFILE, code='REP01', name='Représentant de recette', is_active=True)],
}
rpc = {
    'cash_pos_context':dict(multi_enabled=True,is_elevated=True,can_open=True,registers=[],my_session=dict(session)),
    'get_financial_summary':dict(ca_net=1275580, marge_brute=238400, taux_marge=19, charges_exploitation=32000, resultat_exploitation=206400),
    'get_session_financial_summary':dict(ca_net=623480, encaissements=600000, marge_brute=89200),
    'dashboard_stock_counts':dict(out_of_stock_count=3,low_stock_count=8,articles_count=130),
    'search_articles_paginated':articles,
    'rpc_paginated_articles':dict(rows=articles,total_count=len(articles),totals=dict(in_stock=len(articles),out_stock=0,low_stock=0)),
    'rpc_paginated_invoices':dict(rows=[dict(sales[0], customer_name='Client de recette avec un libellé long')],
                                 total_count=1, totals=dict(sum_total=1250000,sum_paid=1250000)),
}
rpc['get_vault_report'] = dict(vault_id=STORE,balance=250000,total_in=250000,total_out=0,
    previous_balance=0,prior_balance=0,total_count=0,breakdown=[],movements=[])
rpc['rpc_paginated_supplier_orders'] = dict(rows=[dict(id=STORE, order_number='BC-0001', status='sent',
    total=150000,paid=25000,supplier_id=PROFILE,supplier_name='Fournisseur de recette',created_at=NOW)],
    filtered_count=1,all_count=1,status_counts={'sent':1},payment_counts={'partial':1})

user = dict(id=PROFILE, email=profile['email'], aud='authenticated', role='authenticated', app_metadata={}, user_metadata={})
enc = lambda obj: base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip('=')
token = '.'.join([enc({'alg':'HS256'}),enc(dict(sub=PROFILE,role='authenticated',exp=EXPIRES)), 'fixture'])
auth = dict(access_token=token, token_type='bearer', refresh_token='fixture', expires_at=EXPIRES,
            expires_in=3600, user=user)


PREVIEW = os.environ['WAARWI_PREVIEW_URL']
HOST = urlsplit(PREVIEW).hostname


def detect_project():
    with urlopen(PREVIEW, timeout=25) as response:
        markup = response.read().decode()
    script = re.search(r'<script[^>]+src="([^"]+/index-[^"]+\.js)"', markup)
    assert script, 'Application absente de la page d’aperçu'
    expected = os.environ.get('WAARWI_EXPECTED_ASSET')
    assert not expected or script[1] == expected, (script[1], expected)
    with urlopen(urljoin(PREVIEW, script[1]), timeout=25) as response:
        bundle = response.read().decode()
    assert 'Réduire et garder la saisie' in bundle, 'Version des fenêtres absente du bundle'
    refs = sorted(set(re.findall(r'https://([a-z]{20})\.supabase\.co', bundle)))
    assert refs, 'Projet API non identifié dans le build Netlify'
    print('Aperçu Netlify vérifié, module des fenêtres présent', flush=True)
    return refs


def intercept(route):
    req = route.request
    url = urlsplit(req.url)
    headers = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*',
               'Access-Control-Allow-Methods': 'GET,HEAD,POST,OPTIONS',
               'Access-Control-Expose-Headers': 'Content-Range'}
    if url.path.startswith(('/rest/v1/', '/auth/v1/', '/functions/v1/')):
        if req.method == 'OPTIONS':
            return route.fulfill(status=204, headers=headers)
        if url.path.endswith('/user'):
            return route.fulfill(json=user, headers=headers)
        if url.path.endswith('/token'):
            return route.fulfill(json=auth, headers=headers)
        name = url.path.rsplit('/', 1)[-1]
        rows = rpc.get(name, []) if '/rpc/' in url.path else data.get(name, [])
        if isinstance(rows, list):
            args = parse_qs(url.query)
            by_id = args.get('id', [''])[0]
            if by_id.startswith('eq.'):
                rows = [r for r in rows if str(r.get('id')) == by_id[3:]]
            headers['Content-Range'] = f'0-{len(rows)-1}/{len(rows)}' if rows else '*/0'
            if 'vnd.pgrst.object' in req.headers.get('accept', ''):
                rows = rows[0] if rows else None
        if req.method == 'HEAD':
            return route.fulfill(status=200, headers=headers)
        return route.fulfill(json=rows, headers=headers)
    if url.scheme == 'chrome' or (
        url.hostname in {HOST, 'fonts.googleapis.com', 'fonts.gstatic.com'} and req.method in {'GET', 'HEAD'}
    ):
        return route.continue_()
    return route.abort()


def open_section(page, name):
    sidebar = page.locator('.waarwi-sidebar-layout:visible nav')
    sidebar.get_by_role('button', name=name, exact=True).last.click()


def check_catalog_label(page, width):
    if width < 1024:
        page.locator('.neo-shell-mobile-menu:visible').click()
    parent = 'nav' if width >= 1024 else 'mnav'
    label = page.locator(f'[aria-controls="{parent}-section-nav-catalogStock"] span')
    label.wait_for(state='visible')
    assert label.evaluate("""el => {
        const text = document.createRange();
        text.selectNodeContents(el);
        const bounds = text.getBoundingClientRect();
        const button = el.closest('button').getBoundingClientRect();
        return text.getClientRects().length === 1 && bounds.right <= button.right + 1 &&
               bounds.left >= button.left - 1 && getComputedStyle(el).whiteSpace === 'nowrap';
    }"""), f'Libellé Catalogue & Stock à {width} px'
    if width < 1024:
        page.keyboard.press('Escape')
        page.locator('.float-sidebar-panel').wait_for(state='hidden')


def check_dashboard_toolbar(page):
    page.set_viewport_size({'width': 1280, 'height': 900})
    toolbar = page.locator('.dashboard-toolbar:visible')
    profile_button = toolbar.locator('.dashboard-toolbar-profile > button')
    profile_button.click()
    zoom = toolbar.get_by_role('group', name='Zoom de l’interface', exact=True)
    increase = zoom.get_by_role('button', name='Augmenter le zoom', exact=True)
    increase.click()
    increase.click()
    zoom.get_by_text('120 %', exact=True).wait_for()
    assert toolbar.evaluate("""bar => {
        const center = el => {
            const box = el.getBoundingClientRect();
            return box.top + box.height / 2;
        };
        const row = [...bar.querySelectorAll('.dashboard-toolbar-controls button[aria-pressed], .neo-desktop-site-trigger, .dashboard-toolbar-profile > button')].map(center);
        const within = (line, box) => line.left >= box.left - 1 && line.right <= box.right + 1;
        return row.length === 4 && Math.max(...row) - Math.min(...row) < 2 &&
            document.querySelector('.sidebar-aside').getBoundingClientRect().width >= 240 &&
            ['.dashboard-toolbar-site-name', '.dashboard-toolbar-user-name'].every(selector => {
                const el = bar.querySelector(selector);
                const range = document.createRange();
                range.selectNodeContents(el);
                return [...range.getClientRects()].every(line =>
                    within(line, el.getBoundingClientRect()) && within(line, bar.getBoundingClientRect()));
            });
    }"""), 'Période, Session, magasin et profil sur la même rangée avec le menu ouvert'
    zoom.get_by_role('button', name=re.compile('Rétablir à 100')).click()
    scrim = toolbar.locator('.dashboard-profile-panel').locator('xpath=preceding-sibling::div[1]')
    box = scrim.bounding_box()
    scrim.click(position={'x': box['width'] * .6, 'y': box['height'] * .5})
    print('Barre du tableau de bord alignée à 1280 px et 120 %, menu vertical déplié', flush=True)


def check_installed_app(page):
    page.bring_to_front()
    page.wait_for_function(
        """() => navigator.platform.startsWith('Win') &&
           ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'].some(mode => matchMedia('(display-mode:' + mode + ')').matches)"""
    )
    print('Chrome a lancé une PWA installée sur Windows', flush=True)
    page.set_viewport_size({'width': 1536, 'height': 960})
    page.locator('.neo-shell main').wait_for()
    dashboard = page.get_by_role('region', name='Tableau de bord', exact=True)
    dashboard.wait_for(state='visible')
    assert dashboard.get_attribute('data-maximized') == 'true'
    stores = dashboard.locator('.dashboard-finance .dashboard-store-scroll')
    stores.locator('tbody tr').last.wait_for()
    assert stores.locator('tbody tr').count() == len(sites)
    assert stores.evaluate("""el => {
        const header = el.querySelector('thead');
        const y = header.getBoundingClientRect().top;
        el.scrollTop = el.scrollHeight;
        const valid = el.scrollTop > 0 && Math.abs(header.getBoundingClientRect().top - y) <= 1;
        el.scrollTop = 0;
        return valid;
    }"""), 'Les magasins doivent défiler sous leur en-tête dans la carte Rentabilité'
    print(f'Carte Rentabilité et liste défilante de {len(sites)} magasins vérifiées', flush=True)
    activity = dashboard.locator('.dashboard-activity tbody')
    activity.get_by_text('V-000200', exact=True).wait_for()
    assert 'REG' not in activity.inner_text()
    assert dashboard.evaluate("""el => {
        const activity = el.querySelector('.dashboard-activity').getBoundingClientRect();
        const cash = el.querySelector('.dashboard-cash').getBoundingClientRect();
        return Math.abs(cash.height - activity.height) < 1;
    }"""), 'Cartes Activités et Mouvements de caisse de hauteurs différentes'

    check_dashboard_toolbar(page)
    open_section(page, 'Journal des ventes')
    sales_window = page.get_by_role('region', name='Journal des ventes', exact=True)
    sales_window.get_by_text('V-000200', exact=True).last.wait_for()
    sales_window.get_by_role('button', name='Répartir les fenêtres', exact=True).click()
    sales_window.locator('.waarwi-sales-list button').wait_for()
    sales_window.locator('.cursor-w-resize').wait_for()
    actual_width = sales_window.bounding_box()['width']
    handle = sales_window.locator('.cursor-w-resize').bounding_box()
    x, y = handle['x'] + handle['width'] / 2, handle['y'] + 80
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + actual_width - 420, y, steps=6)
    page.mouse.up()
    page.wait_for_function("""() => Math.abs(document.querySelector('[data-management-window][aria-label="Journal des ventes"]')
        .getBoundingClientRect().width - 420) <= 5""", timeout=4000)
    assert sales_window.locator('.management-window-content').evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    sales_window.get_by_role('button', name='Fermer', exact=True).click()
    sales_window.wait_for(state='detached')
    print('Journal des ventes et tableau de bord contrôlés en mode multi-fenêtre avec redimensionnement', flush=True)

    page.set_viewport_size({'width': 1536, 'height': 960})
    dashboard.get_by_role('button', name='Réduire', exact=True).click()

    open_section(page, 'Articles')
    articles_win = page.get_by_role('region', name='Articles', exact=True)
    articles_win.wait_for()
    assert articles_win.get_attribute('data-maximized') == 'true'
    open_section(page, 'Stock')
    stock_win = page.get_by_role('region', name='Stock', exact=True)
    stock_win.wait_for()
    assert stock_win.get_attribute('data-maximized') == 'true'
    stock_win.get_by_role('button', name='Répartir les fenêtres', exact=True).click()
    page.wait_for_function(
        """() => {
           const a = document.querySelector('[data-management-window][aria-label="Articles"]');
           const b = document.querySelector('[data-management-window][aria-label="Stock"]');
           if (!a || !b) return false;
           const l = a.getBoundingClientRect(), r = b.getBoundingClientRect();
           return l.width > 0 && r.width > 0 && l.right < r.left && l.y === r.y;
        }"""
    )
    print('Articles et Stock maximisés puis répartis côte à côte', flush=True)

    page.locator('.neo-shell-profile:visible').last.click()
    page.locator('.neo-shell-popover:visible').get_by_role('button', name='Paramètres', exact=True).click()
    settings = page.get_by_role('region', name='Paramètres', exact=True)
    settings.get_by_role('button', name='Identification', exact=True).click()
    field = settings.locator('section').filter(
        has=page.get_by_role('heading', name='Identification', exact=True)).locator('input').first
    field.fill('Saisie Windows à conserver')
    settings.get_by_role('button', name='Fermer', exact=True).click()
    confirmation = page.get_by_role('dialog', name='Saisie en cours')
    confirmation.get_by_role('button', name='Réduire et garder la saisie', exact=True).click()
    settings.wait_for(state='hidden')
    page.get_by_role('navigation', name='Fenêtres réduites').get_by_role(
        'button', name='Paramètres', exact=True).click()
    assert field.input_value() == 'Saisie Windows à conserver'
    settings.get_by_role('button', name='Fermer', exact=True).click()
    confirmation.get_by_role('button', name='Fermer quand même', exact=True).click()
    settings.wait_for(state='detached')
    print('Avertissement à la fermeture et saisie conservée après restauration', flush=True)

    page.set_viewport_size({'width': 820, 'height': 1180})
    page.locator('[data-tablet-rail] .waarwi-sidebar-layout').wait_for()
    open_section(page, 'Tableau de bord')
    page.locator('.dashboard-compact').wait_for()
    size = page.evaluate("""() => ({
        width: innerWidth,
        body: document.body.scrollWidth,
        rail: document.querySelector('.waarwi-sidebar-layout').getBoundingClientRect().width,
        columns: getComputedStyle(document.querySelector('.dashboard-compact')).gridTemplateColumns.split(' ').length,
        font: parseFloat(getComputedStyle(document.querySelector('main')).fontSize)
    })""")
    assert size['width'] == size['body'] == 820 and size['rail'] == 72
    assert size['columns'] == 2 and size['font'] >= 16
    print(f'Tablette à 820 px vérifiée dans la PWA installée. {size}', flush=True)

    open_section(page, 'Articles')
    name_field = page.get_by_role('textbox', name=f'Désignation de {long_article_name}', exact=True)
    name_field.wait_for()
    assert name_field.input_value() == long_article_name
    assert name_field.evaluate('el => el.scrollHeight <= el.clientHeight + 1 && el.clientWidth >= 180')
    short = page.get_by_role('textbox', name=f'Désignation de {short_article_name}', exact=True)
    price = page.get_by_role('spinbutton', name=f'Prix de vente de {short_article_name}', exact=True)
    assert price.input_value() == '150000'
    resize = page.get_by_role('button', name='Redimensionner la colonne Prix de vente', exact=True)
    width = resize.evaluate('el => el.parentElement.getBoundingClientRect().width')
    resize.press('ArrowRight')
    page.wait_for_function("""width => {
        const handle = document.querySelector('button[aria-label="Redimensionner la colonne Prix de vente"]');
        return handle.parentElement.getBoundingClientRect().width > width + 10;
    }""", arg=width)
    assert short.evaluate("""el => {
        const s = getComputedStyle(el);
        const field = el.getBoundingClientRect();
        const top = parseFloat(s.paddingTop) + parseFloat(s.borderTopWidth);
        const row = el.closest('tr');
        const center = e => {
            const box = e.getBoundingClientRect();
            return box.top + box.height / 2;
        };
        return Math.abs(top + parseFloat(s.lineHeight) / 2 - field.height / 2) < 1.5 &&
            Math.abs(center(el) - center(row.querySelector('.article-list-price'))) < 1.5 &&
            Math.abs(center(el) - center([...row.querySelectorAll('.article-service-badge, .article-stock-compact-service')].find(node => node.getClientRects().length))) < 1.5;
    }"""), 'Désignation et badge Service centrés avec le champ de prix'
    assert page.locator('.waarwi-article-edit-table').evaluate("""table =>
        ['Stock', 'Actions'].every(label => {
            const nodes = document.createTreeWalker(table.tHead, NodeFilter.SHOW_TEXT);
            while (nodes.nextNode()) {
                const node = nodes.currentNode;
                if (node.textContent.trim() !== label) continue;
                const range = document.createRange();
                range.selectNodeContents(node);
                return range.getClientRects().length === 1;
            }
            return false;
        })
    """), 'Titres Stock et Actions sur une ligne'
    resize.press('Home')
    assert not page.locator('.article-guide:visible').count()
    print('Désignation centrée, prix 150000 et redimensionnement contrôlés à 820 px', flush=True)

    page.set_viewport_size({'width': 1440, 'height': 900})
    open_section(page, 'Caisse')
    cards = page.locator('.neo-pos-catalogue-grid')
    cards.get_by_text(long_article_name, exact=True).wait_for()
    cols = lambda: cards.evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length")
    standard = cols()
    card_zoom = page.get_by_role('button', name='Zoom des cartes produits', exact=True)
    card_zoom.click()
    page.get_by_role('option', name='Zoom compact', exact=True).click()
    assert cards.get_attribute('data-card-zoom') == 'compact'
    assert cols() > standard
    cards.get_by_text(long_article_name, exact=True).click()
    basket = page.get_by_role('complementary',name='Panier',exact=True)
    line = basket.locator('.neo-pos-cart-line').filter(has_text=long_article_name)
    line.wait_for()
    assert line.evaluate("""el => {
        const name = el.querySelector('.neo-pos-cart-line-select').getBoundingClientRect();
        const values = el.querySelector('.neo-pos-cart-line-values').getBoundingClientRect();
        return name.bottom <= values.top + 1 && name.width >= el.clientWidth - 36;
    }""")
    qty = line.get_by_title('Quantité',exact=True)
    qty.fill('2')
    qty.press('Tab')
    line.get_by_text(re.compile(r'450\s000 FCFA')).wait_for()
    print('Cartes adaptatives et panier à deux rangées contrôlés sous Windows', flush=True)

    original = page.evaluate('parseFloat(getComputedStyle(document.documentElement).fontSize)')
    page.locator('.neo-shell-profile:visible').last.click()
    zoom = page.get_by_role('group',name='Zoom de l’interface',exact=True)
    zoom.get_by_role('button',name='Augmenter le zoom',exact=True).click()
    page.wait_for_function('zoom => Math.abs(parseFloat(getComputedStyle(document.documentElement).fontSize)/zoom - 1.1) < .02', arg=original)
    assert zoom.get_by_text('110 %',exact=True).is_visible()
    assert line.get_by_text(re.compile(r'450\s000 FCFA')).is_visible()
    assert card_zoom.inner_text().strip() == 'Zoom compact'
    zoom.get_by_role('button',name=re.compile('Rétablir à 100')).click()
    assert abs(page.evaluate('parseFloat(getComputedStyle(document.documentElement).fontSize)') - original) < .1
    page.mouse.click(12, 123)
    print('Zoom général et zoom des cartes indépendants dans la PWA installée', flush=True)


@contextmanager
def temporary_install_policy():
    import winreg

    path = r'Software\Policies\Google\Chrome'
    name = 'WebAppInstallForceList'
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, path) as key:
        try:
            previous = winreg.QueryValueEx(key, name)
        except FileNotFoundError:
            previous = None
        policy = json.dumps([{'url': PREVIEW, 'default_launch_container': 'window',
                              'create_desktop_shortcut': True}])
        winreg.SetValueEx(key, name, 0, winreg.REG_SZ, policy)
        try:
            yield
        finally:
            if previous is None:
                winreg.DeleteValue(key, name)
            else:
                winreg.SetValueEx(key, name, 0, previous[1], previous[0])


def installed_shortcut_id():
    command = r'''
        $shell = New-Object -ComObject WScript.Shell
        $directories = @([Environment]::GetFolderPath('DesktopDirectory'), [Environment]::GetFolderPath('StartMenu'))
        Get-ChildItem -Path $directories -Filter '*WAARWI*.lnk' -Recurse -ErrorAction SilentlyContinue |
            ForEach-Object { $shell.CreateShortcut($_.FullName).Arguments }
    '''
    deadline = time.monotonic() + 55
    while time.monotonic() < deadline:
        process = subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', command],
                                 capture_output=True, text=True, timeout=8)
        app_id = re.search(r'--app-id[= ]+"?([a-p]{32})', process.stdout)
        if app_id:
            return app_id[1]
        time.sleep(2)
    raise AssertionError('Aucun raccourci Waarwi créé par Chrome sous Windows')


def find_app_page(context, attempts=36):
    observed = []
    for _ in range(attempts):
        observed = []
        for page in context.pages:
            if page.is_closed() or urlsplit(page.url).hostname != HOST:
                continue
            try:
                state = page.evaluate("""() => ({
                    platform: navigator.platform,
                    modes: ['browser', 'standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay']
                      .filter(mode => matchMedia('(display-mode:' + mode + ')').matches)
                })""")
            except PlaywrightError:
                continue
            if state['platform'].startswith('Win') and any(mode != 'browser' for mode in state['modes']):
                print(f'Fenêtre applicative Windows reconnue. {state}', flush=True)
                return page
            observed.append(state)
        if context.pages:
            context.pages[0].wait_for_timeout(250)
    print(f'Fenêtres observées par Chrome. {observed}', flush=True)
    return None


def check_layout_widths(page):
    for theme in ('light', 'dark'):
        page.evaluate("(theme) => localStorage.setItem('waarwi:theme', theme)", theme)
        page.reload(wait_until='domcontentloaded')
        page.locator('.neo-shell main').wait_for()
        page.wait_for_function("(theme) => document.documentElement.dataset.theme === theme", arg=theme)
        for width in (390, 768, 820, 1024, 1280, 1536, 1920, 2560):
            page.set_viewport_size({'width': width, 'height': 950})
            page.wait_for_function(
                """width => {
                   const wrap = document.querySelector('.waarwi-sidebar-layout');
                   if (!wrap || innerWidth !== width) return false;
                   const rail = wrap.getBoundingClientRect().width;
                   return width < 640 ? rail === 0 : width < 1024 ? rail === 72 : rail === 260;
                }""", arg=width
            )
            assert page.evaluate(
                "() => document.body.scrollWidth <= innerWidth && document.documentElement.scrollWidth <= innerWidth"
            ), (width, theme, 'défilement horizontal du document')
            if width in (390, 820, 1920):
                check_catalog_label(page, width)
        print(f'PWA installée en mode {theme}. Huit largeurs vérifiées', flush=True)


def check_polished_controls(page):
    page.set_viewport_size({'width': 1280, 'height': 950})
    open_section(page, 'Coffre')
    coffre = page.get_by_role('region', name='Coffre', exact=True)
    toolbar = coffre.locator('.waarwi-vault-toolbar')
    toolbar.get_by_role('button', name='Imprimer', exact=True).wait_for()
    assert coffre.locator('.waarwi-window-title-detail').inner_text() == sites[0]['name']
    assert not coffre.locator('h1:visible').count()
    assert toolbar.evaluate("""el=>{
        const bounds=el.getBoundingClientRect();
        const buttons=[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
        return buttons.length===7 && buttons.every(r=>r.left>=bounds.left-1 && r.right<=bounds.right+1) &&
            new Set(buttons.map(r=>Math.round(r.top+r.height/2))).size===1;
    }""")
    open_section(page, 'Achats')
    achats = page.get_by_role('region', name='Achats', exact=True)
    field = achats.get_by_role('searchbox')
    field.click()
    assert field.evaluate("""el=>[el,el.parentElement].every(e=>getComputedStyle(e).outlineStyle==='none') &&
                               el.parentElement.getBoundingClientRect().width<290""")
    button = achats.get_by_role('button', name='Nouvelle commande', exact=True)
    assert button.evaluate("el=>getComputedStyle(el).boxShadow!=='none'")
    badge = achats.locator('.waarwi-purchase-badge:visible').first
    assert badge.evaluate("""el=>{
        const s=getComputedStyle(el);
        return s.boxShadow!=='none' && parseFloat(s.borderTopLeftRadius)<el.getBoundingClientRect().height/2;
    }""")
    print('Coffre sur une ligne et Achats avec recherche compacte, boutons et badges en relief', flush=True)


def main():
    assert os.name == 'nt', 'Ce test exige une installation Windows'
    refs = detect_project()
    chrome_candidates = [Path(os.environ.get(var, 'C:/Program Files')) / 'Google/Chrome/Application/chrome.exe'
                         for var in ('ProgramFiles', 'ProgramFiles(x86)')]
    chrome = next((candidate for candidate in chrome_candidates if candidate.is_file()), None)
    assert chrome, 'Chrome complet introuvable sur le poste Windows'
    with tempfile.TemporaryDirectory(prefix='waarwi-pwa-win-', ignore_cleanup_errors=True) as directory, sync_playwright() as playwright:
        profile_dir = Path(directory)
        context = playwright.chromium.launch_persistent_context(
            str(profile_dir), executable_path=str(chrome), headless=False, timeout=45000,
            args=['--enable-devtools-pwa-handler', '--lang=en-US'], locale='fr-FR',
            reduced_motion='reduce',
        )
        context.set_default_timeout(12000)
        context.route('**/*', intercept)
        context.route_web_socket('**/*', lambda websocket: websocket.close())
        context.add_init_script(
            f"""if (location.hostname === {json.dumps(HOST)}) {{
                 for (const ref of {json.dumps(refs)})
                     localStorage.setItem('sb-' + ref + '-auth-token', {json.dumps(json.dumps(auth))});
                 if (!localStorage.getItem('waarwi:theme')) localStorage.setItem('waarwi:theme', 'light');
             }}"""
        )
        first_page = context.pages[0]
        first_page.goto(PREVIEW, wait_until='load')
        first_page.locator('.neo-shell').wait_for()
        first_page.wait_for_function("""async () => !!(await navigator.serviceWorker.ready).active""")
        control = context.new_cdp_session(first_page)
        print(control.send('Browser.getVersion')['product'], flush=True)

        try:
            control.send('PWA.install', {'manifestId': PREVIEW, 'installUrlOrBundleUrl': PREVIEW})
        except PlaywrightError as error:
            print(f'Installation par le protocole Chrome indisponible. {error}', flush=True)
            with temporary_install_policy():
                policy_page = context.new_page()
                policy_page.goto('chrome://policy/')
                policy_page.get_by_role('button', name='Reload policies', exact=True).click()
                app_id = installed_shortcut_id()
                policy_page.close()
                print('Raccourci de la PWA confirmé sous Windows', flush=True)
                subprocess.Popen([str(chrome), '--user-data-dir=' + str(profile_dir),
                                  '--profile-directory=Default', '--app-id=' + app_id])
                app_page = find_app_page(context)
                assert app_page, 'La fenêtre installée par stratégie Windows est introuvable'
                check_installed_app(app_page)
                check_layout_widths(app_page)
                check_polished_controls(app_page)
        else:
            try:
                print('Installation de la PWA enregistrée par Chrome', flush=True)
                control.send('PWA.changeAppUserSettings', {'manifestId': PREVIEW, 'displayMode': 'standalone'})
                control.send('PWA.launch', {'manifestId': PREVIEW})
                app_page = find_app_page(context)
                if not app_page:
                    control.send('PWA.openCurrentPageInApp', {'manifestId': PREVIEW})
                    app_page = find_app_page(context, attempts=60)
                assert app_page, 'La fenêtre installée par Chrome est introuvable'
                check_installed_app(app_page)
                check_layout_widths(app_page)
                check_polished_controls(app_page)
            finally:
                control.send('PWA.uninstall', {'manifestId': PREVIEW})
        context.close()


if __name__ == '__main__':
    main()
