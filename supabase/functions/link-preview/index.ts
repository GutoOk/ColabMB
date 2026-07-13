// ColabMB — Edge Function: link-preview
// Busca metadados Open Graph (título, descrição, imagem) de um link para a aba
// Anexos. O frontend tem fallback local (heurísticas) caso esta função não
// esteja publicada ou falhe — publicá-la é opcional, mas melhora as miniaturas.
//
// Publicar (uma vez, com a conta dona do projeto cyemkwhlcnrewxebxxus):
//   npx supabase functions deploy link-preview --project-ref cyemkwhlcnrewxebxxus

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

async function hasAuthenticatedUser(req: Request): Promise<boolean> {
  const authorization = req.headers.get("authorization");
  const baseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!authorization?.toLowerCase().startsWith("bearer ") || !baseUrl || !anonKey) return false;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 3000);
  try {
    const res = await fetch(`${baseUrl}/auth/v1/user`, {
      signal: ctrl.signal,
      headers: { Authorization: authorization, apikey: anonKey },
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function pick(html: string, patterns: RegExp[]): string | null {
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return m[1].trim();
  }
  return null;
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ");
}

async function readTextLimited(res: Response, maxBytes = 300_000): Promise<string> {
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    const remaining = maxBytes - total;
    chunks.push(value.byteLength > remaining ? value.slice(0, remaining) : value);
    total += Math.min(value.byteLength, remaining);
    if (value.byteLength > remaining) { await reader.cancel(); break; }
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(concat(chunks, total));
}

function concat(chunks: Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { out.set(chunk, offset); offset += chunk.byteLength; }
  return out;
}

function isPrivateIp(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (v.includes(":")) {
    return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd")
      || /^fe[89ab]/.test(v) || v.startsWith("2001:db8:");
  }
  const p = v.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  return p[0] === 0 || p[0] === 10 || p[0] === 127 || p[0] >= 224
    || (p[0] === 100 && p[1] >= 64 && p[1] <= 127)
    || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31)
    || (p[0] === 192 && p[1] === 168) || (p[0] === 198 && (p[1] === 18 || p[1] === 19));
}

async function assertPublicUrl(raw: string): Promise<URL> {
  const u = new URL(raw);
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new Error("URL não permitida");
  if (u.hostname.toLowerCase() === "localhost") throw new Error("Host não permitido");
  const literal = u.hostname.replace(/^\[|\]$/g, "");
  if (/^[\d.]+$/.test(literal) || literal.includes(":")) {
    if (isPrivateIp(literal)) throw new Error("Host não permitido");
    return u;
  }
  const addresses = [
    ...await Deno.resolveDns(u.hostname, "A").catch(() => [] as string[]),
    ...await Deno.resolveDns(u.hostname, "AAAA").catch(() => [] as string[]),
  ];
  if (!addresses.length || addresses.some(isPrivateIp)) throw new Error("Host não permitido");
  return u;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Método não permitido" }), {
      status: 405,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
  if (!await hasAuthenticatedUser(req)) {
    return new Response(JSON.stringify({ error: "Autenticação necessária" }), {
      status: 401,
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
  try {
    const { url } = await req.json();
    let target = await assertPublicUrl(url);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    let res: Response;
    try {
      for (let redirects = 0; ; redirects++) {
        res = await fetch(target, {
          signal: ctrl.signal,
          redirect: "manual",
          headers: { "User-Agent": "Mozilla/5.0 (compatible; ColabMB-LinkPreview/1.0)" },
        });
        if (res.status < 300 || res.status >= 400) break;
        if (redirects >= 4) throw new Error("Redirecionamentos demais");
        const location = res.headers.get("location");
        if (!location) throw new Error("Redirecionamento inválido");
        target = await assertPublicUrl(new URL(location, target).toString());
      }
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) throw new Error(`Fonte respondeu HTTP ${res.status}`);
    const ctype = res.headers.get("content-type")?.toLowerCase() ?? "";
    if (ctype.startsWith("image/")) {
      return new Response(JSON.stringify({ kind: "image", image: target.toString() }), {
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }
    if (!ctype.includes("html")) {
      return new Response(JSON.stringify({}), {
        headers: { ...CORS, "Content-Type": "application/json" },
      });
    }

    const html = await readTextLimited(res);
    const meta = (prop: string) => pick(html, [
      new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']`, "i"),
      new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`, "i"),
    ]);

    const title = meta("og:title") ?? meta("twitter:title")
      ?? pick(html, [/<title[^>]*>([^<]*)<\/title>/i]);
    const description = meta("og:description") ?? meta("twitter:description") ?? meta("description");
    let image = meta("og:image") ?? meta("twitter:image");
    if (image && !/^https?:\/\//.test(image)) {
      image = new URL(image, res.url || target).toString();
    }

    return new Response(JSON.stringify({
      title: title ? decodeEntities(title) : null,
      description: description ? decodeEntities(description) : null,
      image: image ?? null,
    }), { headers: { ...CORS, "Content-Type": "application/json" } });
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message ?? e) }), {
      status: 200, // erro tratável: o cliente cai no fallback local
      headers: { ...CORS, "Content-Type": "application/json" },
    });
  }
});
