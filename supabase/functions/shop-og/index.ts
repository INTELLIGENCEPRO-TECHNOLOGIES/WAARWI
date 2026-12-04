import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

const FALLBACK_IMAGE = 'https://bomiqqqfjpeyvvnwphgi.supabase.co/storage/v1/object/public/brand-logos/waarwi-og-default.png';
const PLATFORM_NAME = 'WAARWI';
const PLATFORM_DESC = 'WAARWI — Plateforme Business 2.0 made in Sénégal';
const SHOP_ORIGIN = 'https://app.waarwi.com';

const htmlHeaders = {
  ...corsHeaders,
  'Content-Type': 'text/html; charset=utf-8',
  'X-Robots-Tag': 'noindex',
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildHtml(opts: {
  title: string;
  description: string;
  image: string;
  url: string;
}): string {
  const title = escapeHtml(opts.title);
  const desc = escapeHtml(opts.description);
  const img = escapeHtml(opts.image);
  const url = escapeHtml(opts.url);
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta name="robots" content="noindex" />
<title>${title}</title>
<meta property="og:type" content="website" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="${desc}" />
<meta property="og:image" content="${img}" />
<meta property="og:url" content="${url}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="${title}" />
<meta name="twitter:description" content="${desc}" />
<meta name="twitter:image" content="${img}" />
</head>
<body>
<p>${desc}</p>
<p><a href="${url}">Ouvrir la boutique</a></p>
</body>
</html>`;
}

function platformResponse(shopUrl: string): Response {
  return new Response(
    buildHtml({ title: PLATFORM_NAME, description: PLATFORM_DESC, image: FALLBACK_IMAGE, url: shopUrl }),
    { status: 200, headers: htmlHeaders },
  );
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  const slug = new URL(req.url).searchParams.get('slug') || '';
  if (!slug || slug.length > 120) return platformResponse(SHOP_ORIGIN);
  const shopUrl = `${SHOP_ORIGIN}/shop/${encodeURIComponent(slug)}`;

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const { data, error } = await supabase.rpc('get_public_shop_metadata', { p_slug: slug });
    if (error || !data || typeof data.title !== 'string') return platformResponse(shopUrl);

    const tagline = typeof data.description === 'string' ? data.description : `${data.title} sur WAARWI`;
    const logo = typeof data.image_url === 'string' && data.image_url ? data.image_url : FALLBACK_IMAGE;
    return new Response(
      buildHtml({ title: data.title, description: tagline, image: logo, url: shopUrl }),
      { status: 200, headers: htmlHeaders },
    );
  } catch {
    return platformResponse(shopUrl);
  }
});
