import { useEffect, useRef, useState, type FocusEvent, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useApp } from '../context/AppContext';
import { useWindowManager } from '../context/WindowManagerContext';
import { ManagementNavigationContext } from '../context/ManagementNavigationContext';
import { DesktopWindow } from './DesktopWindow';
import { Modal } from './Modal';
import { PageContainer } from './PageContainer';
import type { Route } from './Shell';

const pages = {
  dashboard: 'nav.dashboard',
  articles: 'nav.articles',
  master_catalog: 'nav.masterCatalog',
  stock: 'nav.stock',
  sales: 'nav.sales',
  online_orders: 'nav.onlineOrders',
  cash_history: 'nav.cashHistory',
  coffre: 'nav.coffre',
  reports: 'nav.reports',
  ipm: 'nav.ipm',
  warranties: 'nav.warranties',
  money_transfer: 'nav.moneyTransfer',
  representatives: 'nav.representatives',
  settings: 'nav.settings',
} as const;

type Page = keyof typeof pages;
type Editable = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const group = 'management';
const windowId = (page: Page) => `${group}:${page}`;

function isManagementPage(route: string): route is Page {
  return Object.prototype.hasOwnProperty.call(pages, route);
}

export function managementRouteFromWindowId(id: string): Page | undefined {
  if (!id.startsWith(`${group}:`)) return undefined;
  const page = id.slice(group.length + 1);
  return isManagementPage(page) ? page : undefined;
}

function editableField(target: EventTarget): Editable | undefined {
  if (!(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement)) return undefined;
  if (target.matches('input:is([type="search"], [type="button"], [type="submit"], [type="hidden"])')
    || target.closest('.w-page-search, [role="search"], header:not([role="dialog"])')) return undefined;
  return target;
}

function fieldValue(field: Editable) {
  return field instanceof HTMLInputElement && (field.type === 'checkbox' || field.type === 'radio')
    ? String(field.checked) : field.value;
}

function ManagementPageWindow({ page, desktop, active, children, onActivate, onClose }: {
  page: Page;
  desktop: boolean;
  active: boolean;
  children: ReactNode;
  onActivate: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { currentSite } = useApp();
  const { minimize } = useWindowManager();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const originals = useRef(new WeakMap<Editable, string>());
  const edited = useRef(new Map<Editable, string>());
  const editedDialogs = useRef(new Set<HTMLElement>());
  const content = useRef<HTMLDivElement>(null);
  const hasBeenWindowed = useRef(desktop);
  if (desktop) hasBeenWindowed.current = true;
  const protectEdits = hasBeenWindowed.current;

  const remember = (event: FocusEvent) => {
    const field = editableField(event.target);
    if (field && !originals.current.has(field)) originals.current.set(field, fieldValue(field));
  };

  const trackChange = (event: FormEvent) => {
    const field = editableField(event.target);
    if (!field) return;
    const original = originals.current.get(field);
    if (original !== undefined && original === fieldValue(field)) edited.current.delete(field);
    else edited.current.set(field, original ?? '');
  };

  const hasChanges = () => {
    if (content.current?.querySelector('[data-unsaved-changes="true"]')) return true;
    for (const [field, original] of edited.current) {
      if (field.isConnected && fieldValue(field) !== original) return true;
      edited.current.delete(field);
      originals.current.delete(field);
    }
    for (const dialog of editedDialogs.current) {
      if (dialog.isConnected) return true;
      editedDialogs.current.delete(dialog);
    }
    return false;
  };

  useEffect(() => {
    if (!protectEdits) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!hasChanges()) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [protectEdits]);

  const id = windowId(page);
  return (
    <DesktopWindow id={id} title={t(pages[page])}
      titleDetail={page === 'coffre' || page === 'stock' ? currentSite?.name : undefined} inline={!desktop} active={active}
      minW={320} minH={280} groupId={group} startMaximized
      onActivate={onActivate} onClose={() => hasChanges() ? setConfirmOpen(true) : onClose()}>
      <div ref={content} className={desktop ? 'management-window-content' : 'contents'}
        onFocusCapture={protectEdits ? remember : undefined} onChangeCapture={protectEdits ? trackChange : undefined}
        onClickCapture={protectEdits ? event => {
          if (!(event.target instanceof Element) || !event.target.closest('[role="option"]')) return;
          const dialog = event.target.closest<HTMLElement>('[role="dialog"]');
          if (dialog) editedDialogs.current.add(dialog);
        } : undefined}>
        <PageContainer className={desktop ? 'management-window-page' : 'contents'}>
          {children}
        </PageContainer>
      </div>
      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Saisie en cours" layer="top" focusOnOpen
        footer={<>
          <button className="btn-secondary" type="button" onClick={() => setConfirmOpen(false)}>Revenir à la saisie</button>
          <button className="btn-secondary" type="button" onClick={() => { setConfirmOpen(false); minimize(id); }}>Réduire et garder la saisie</button>
          <button className="btn-primary" type="button" onClick={onClose}>Fermer quand même</button>
        </>}>
        <p>Des champs ont été modifiés dans cette fenêtre. Réduis-la pour reprendre la saisie plus tard.</p>
      </Modal>
    </DesktopWindow>
  );
}

export function ManagementWorkspace({ route, navigation, desktop, suspended, canOpen, onNavigate, views }: {
  route: Route;
  navigation: number;
  desktop: boolean;
  suspended: boolean;
  canOpen: (page: Page) => boolean;
  onNavigate: (route: Route) => void;
  views: Record<Page, ReactNode>;
}) {
  const { windows, restore, minimizeGroup } = useWindowManager();
  const [open, setOpen] = useState<Page[]>([]);
  const requests = useRef(new Map<Page, number>());
  const activePage = isManagementPage(route) && canOpen(route) ? route : undefined;
  if (activePage) requests.current.set(activePage, navigation);

  useEffect(() => {
    if (desktop && suspended) minimizeGroup(group);
  }, [desktop, suspended, minimizeGroup]);

  useEffect(() => {
    if (!desktop || !activePage) return;
    setOpen(previous => previous.includes(activePage) ? previous : [...previous, activePage]);
    restore(windowId(activePage));
  }, [activePage, desktop, navigation, restore]);

  const visiblePages = !desktop && activePage && !open.includes(activePage) ? [...open, activePage] : open;

  const close = (page: Page) => {
    setOpen(previous => previous.filter(entry => entry !== page));
    if (page !== activePage) return;
    const front = windows.filter(entry => entry.groupId === group && entry.id !== windowId(page) && !entry.minimized)
      .sort((a, b) => b.zIndex - a.zIndex)[0];
    const next = front && managementRouteFromWindowId(front.id);
    if (next) onNavigate(next);
    else if (page !== 'dashboard') onNavigate('dashboard');
  };

  return <>{visiblePages.filter(canOpen).map(page => (
    <ManagementNavigationContext.Provider key={page} value={requests.current.get(page) ?? 0}>
      <ManagementPageWindow page={page} desktop={desktop} active={page === activePage}
        onActivate={() => { if (page !== activePage) onNavigate(page); }} onClose={() => close(page)}>
        {views[page]}
      </ManagementPageWindow>
    </ManagementNavigationContext.Provider>
  ))}</>;
}
