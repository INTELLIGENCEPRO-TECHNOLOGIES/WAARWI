import { createClient } from '@supabase/supabase-js';
import { adminReadAction, demoEmail, demoPassword, demoReadRpc, fixtures, userId } from './fixtures';
import { resetSession } from './scenario';

type Row = Record<string, unknown>;
const previewOrigin = 'https://waarwi-recette.invalid';
const storageKey = 'waarwi:recette:session';
const signedOut = 'signed-out';

const now = Math.floor(Date.now() / 1000);
const tokenPart = (value: object) => btoa(JSON.stringify(value)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const demoToken = [
  tokenPart({ alg: 'HS256', typ: 'JWT' }),
  tokenPart({ sub: userId, aud: 'authenticated', role: 'authenticated', iat: now, exp: now + 3600 * 24 * 365 }),
  'recette',
].join('.');
const demoUser = {
  id: userId, aud: 'authenticated', role: 'authenticated', email: demoEmail,
  created_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
};
const session = { user: demoUser, access_token: demoToken, token_type: 'bearer', refresh_token: 'recette',
  expires_at: now + 3600 * 24 * 365, expires_in: 3600 * 24 * 365 };

const address = new URL(location.href);
const mode = address.searchParams.get('recette');
if (mode === 'connexion' || resetSession) {
  address.searchParams.delete('recette');
  history.replaceState(history.state, '', address);
}
const initialSession = JSON.stringify(session);
function readStoredSession() {
  try { return localStorage.getItem(storageKey); } catch { return null; }
}
function storeSession(value: string) {
  try { localStorage.setItem(storageKey, value); } catch { /* the demo still works in this tab */ }
}
let memory = mode === 'connexion' ? signedOut : resetSession ? initialSession : readStoredSession() || initialSession;
if (resetSession) storeSession(memory);
const storage = {
  getItem(key: string) {
    if (key !== storageKey) return null;
    return memory === signedOut ? null : memory;
  },
  setItem(key: string, value: string) {
    if (key !== storageKey) return;
    memory = value;
    storeSession(value);
  },
  removeItem(key: string) {
    if (key !== storageKey) return;
    memory = signedOut;
    storeSession(signedOut);
  },
};

const error = (message: string, status: number) => Response.json({ code: 'recette_visuelle', message }, { status });
const readOnly = () => error('Cette recette contient des données fictives et ne permet pas d’enregistrer de modifications.', 403);

function valueAt(row: Row, key: string): unknown {
  return key.split('.').reduce<unknown>((v, part) => v && typeof v === 'object' ? (v as Row)[part] : null, row);
}

function matches(value: unknown, operation: string): boolean {
  if (operation.startsWith('not.')) return !matches(value, operation.slice(4));
  const separator = operation.indexOf('.');
  const op = operation.slice(0, separator);
  const query = operation.slice(separator + 1);
  switch (op) {
    case 'eq': return String(value) === query;
    case 'neq': return String(value) !== query;
    case 'is': return query === 'null' ? value == null : String(value) === query;
    case 'in': return query.slice(1, -1).split(',').some(item => item.replace(/^"|"$/g, '') === String(value));
    case 'lt': return value != null && String(value) < query;
    case 'lte': return value != null && String(value) <= query;
    case 'gt': return value != null && String(value) > query;
    case 'gte': return value != null && String(value) >= query;
    case 'ilike': return String(value ?? '').toLocaleLowerCase('fr').includes(query.replace(/["%]/g, '').toLocaleLowerCase('fr'));
    default: return true;
  }
}

function tableResponse(name: string, url: URL, request: Request) {
  const controls = new Set(['select', 'order', 'limit', 'offset']);
  const rows = (fixtures[name] || []).filter(row => [...url.searchParams].every(([key, condition]) => {
    if (controls.has(key)) return true;
    if (key === 'or') return condition.slice(1, -1).split(',').some(clause => {
      const split = clause.indexOf('.');
      return matches(valueAt(row, clause.slice(0, split)), clause.slice(split + 1));
    });
    return matches(valueAt(row, key), condition);
  }));
  const order = (url.searchParams.get('order') || '').split(',').filter(Boolean);
  rows.sort((a, b) => {
    for (const criterion of order) {
      const [key, direction] = criterion.split('.');
      const result = String(a[key] ?? '').localeCompare(String(b[key] ?? ''), 'fr', { numeric: true });
      if (result) return direction === 'desc' ? -result : result;
    }
    return 0;
  });
  const offset = Number(url.searchParams.get('offset') || 0);
  const limit = Number(url.searchParams.get('limit') || rows.length);
  const selected = rows.slice(offset, offset + limit);
  const range = selected.length ? `${offset}-${offset + selected.length - 1}/${rows.length}` : `*/${rows.length}`;
  const headers = { 'Content-Range': range };
  if (request.method === 'HEAD') return new Response(null, { headers });
  return Response.json(request.headers.get('accept')?.includes('object+json') ? selected[0] ?? null : selected, { headers });
}

async function demoFetch(input: RequestInfo | URL, init?: RequestInit) {
  const request = new Request(input, init);
  if (request.signal.aborted) throw request.signal.reason;
  const url = new URL(request.url);
  if (url.origin !== previewOrigin) return readOnly();

  if (url.pathname === '/auth/v1/token' && request.method === 'POST') {
    const credentials = await request.json() as Row;
    return credentials.email === demoEmail && credentials.password === demoPassword
      ? Response.json(session)
      : error('Utilisez le compte fictif de la recette visuelle.', 400);
  }
  if (url.pathname === '/auth/v1/logout' && request.method === 'POST') return new Response(null, { status: 204 });
  if (url.pathname === '/auth/v1/user' && request.method === 'GET') return Response.json(demoUser);
  if (url.pathname === '/functions/v1/admin-users' && request.method === 'POST') {
    const parameters = await request.json() as Row;
    const action = String(parameters.action ?? '');
    const response = adminReadAction(action, parameters);
    return response === undefined
      ? Response.json({ error: 'Enregistrement désactivé dans la recette visuelle.' }, { status: 403 })
      : Response.json(response);
  }

  const rpc = url.pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/)?.[1];
  if (rpc && Object.hasOwn(demoReadRpc, rpc)) {
    const parameters = request.method === 'POST' ? await request.json() : Object.fromEntries(url.searchParams);
    return Response.json(demoReadRpc[rpc](parameters ?? {}));
  }
  const table = url.pathname.match(/^\/rest\/v1\/([a-z0-9_]+)$/)?.[1];
  if (table && (request.method === 'GET' || request.method === 'HEAD')) return tableResponse(table, url, request);

  return readOnly();
}

// A few app screens call this Edge Function with fetch directly. Intercept only
// the synthetic preview host and leave ordinary static browser requests alone.
const fetchNative = window.fetch.bind(window);
window.fetch = (input, init) => {
  const requestUrl = input instanceof Request ? input.url : String(input);
  if (new URL(requestUrl, location.href).origin === previewOrigin) return demoFetch(input, init);
  return fetchNative(input, init);
};

export const supabase = createClient(previewOrigin, 'recette-visuelle', {
  global: { fetch: demoFetch },
  auth: { storageKey, storage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
});

// The preview has no realtime connection; these channels can never open a socket.
supabase.channel = ((topic: string) => {
  const channel = {
    topic,
    on: () => channel,
    subscribe: (callback?: (status: string) => void) => {
      callback?.('SUBSCRIBED');
      return channel;
    },
  };
  return channel;
}) as unknown as typeof supabase.channel;
supabase.removeChannel = async () => 'ok';
