// What /api/scores and /api/plays have in common. Not an address of its own: it handles no requests.

export class Refusal extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

export const reply = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...extra },
});

export function sameOrigin(request) {
    const origin = request.headers.get('origin');
    return origin ? origin === new URL(request.url).origin : request.headers.get('sec-fetch-site') === 'same-origin';
}

// Reads a small JSON object. `wrong` is what the sender hears if it is anything else.
export async function readBody(request, wrong, max = 2000) {
    if (!/^application\/json\b/i.test(request.headers.get('content-type') || '')) throw new Refusal(415, wrong);
    if (Number(request.headers.get('content-length')) > max) throw new Refusal(400, wrong);
    const text = await request.text();
    if (text.length > max) throw new Refusal(400, wrong);
    let body;
    try { body = JSON.parse(text); } catch { throw new Refusal(400, wrong); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refusal(400, wrong);
    return body;
}

// At most `most` of one kind of request a minute for one visitor. Only a hash of the address and
// the hour is stored, and it is deleted by the next request after the minute is over.
export async function limit(request, env, now, kind, most, message) {
    const who = network(request.headers.get('cf-connecting-ip') || 'local');
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(kind + who + '|' + Math.floor(now / 3_600_000)));
    const key = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
    const [, counted] = await env.DB.batch([
        env.DB.prepare('DELETE FROM post_limits WHERE expires_at <= ?1').bind(now),
        env.DB.prepare('INSERT INTO post_limits (key, count, expires_at) VALUES (?1, 1, ?2) ON CONFLICT (key) DO UPDATE SET count = count + 1 RETURNING count').bind(key, now + 60_000),
    ]);
    if (counted.results[0].count > most) throw new Refusal(429, message);
}

// One home gets a whole IPv6 /64, so its first four groups stand for the visitor.
function network(ip) {
    if (!ip.includes(':')) return ip;
    const [head, tail] = ip.split('::').map((p) => p.split(':').filter(Boolean));
    const all = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail] : head;
    return all.slice(0, 4).join(':');
}
