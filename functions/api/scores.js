// The shared high-score boards. One board per game, kept in the D1 database bound as DB.
//   GET  /api/scores?game=opus                      -> { scores: [{ rank, name, score, date }] }
//   POST /api/scores { game, name, score, runId }   -> { rank, scores }
import { Refusal, reply, sameOrigin, readBody, limit } from '../_shared/http.js';

// Highest score each game accepts. Every game is endless, so these are far above what the
// scoring allows in a very long run, and only stop nonsense.
//   original: 100 or 500 x combo, combo has no limit; about 400,000 for a perfect set of 3 levels
//   opus:     up to 1,800 a pumpkin (x12), chains and bosses; about 250,000 for a perfect hour
//   gemini:   up to 1,400 a pumpkin (x4), bosses (1,500 + 250 x wave) x 4
//   astra:    up to 1,000 a pumpkin (x10), 12,000 a boss; about 25,000 a wave
//   fable:    up to 5,400 a pumpkin (x9), bosses (5,000 + 1,500 x round) x 9; about 100,000 a wave
//   sol:      up to 800 a pumpkin (x8), 9,600 a boss
//   glm:      not finished when this was written, so left wide open
// This list also decides which games have a board: the table takes any name.
const CEILING = { original: 100e6, opus: 100e6, opus2: 1e9, muse2: 1e9, gemini: 50e6, astra: 50e6, fable: 100e6, sol: 50e6, glm: 1e9, muse: 1e9 };

const TOP = 20, SAVES = 10; // SAVES: new scores a minute for one visitor

export async function onRequest({ request, env }) {
    try {
        if (request.method === 'GET') return await list(request, env);
        if (request.method === 'POST') return await save(request, env);
        return reply({ error: 'This address only reads and saves scores.' }, 405, { allow: 'GET, POST' });
    } catch (e) {
        if (e instanceof Refusal) return reply({ error: e.message }, e.status, e.status === 429 ? { 'retry-after': '60' } : {});
        console.error('scores:', e && e.message);
        return reply({ error: 'The score board is not answering right now. Please try again.' }, 503);
    }
}

async function list(request, env) {
    const game = new URL(request.url).searchParams.get('game');
    checkGame(game);
    return reply({ scores: await top(env, game) });
}

async function save(request, env) {
    if (!sameOrigin(request)) throw new Refusal(403, 'Scores can only be saved from the game page.');
    const { game, name, score, runId } = await readBody(request, 'That score did not arrive in the right form.');
    checkGame(game);
    if (typeof runId !== 'string' || !/^[A-Za-z0-9-]{16,64}$/.test(runId)) throw new Refusal(400, 'That game run is not valid.');
    if (!Number.isInteger(score) || score < 1 || score > CEILING[game]) throw new Refusal(400, 'That score is not valid.');
    if (typeof name !== 'string') throw new Refusal(400, 'Please type a name.');
    const clean = cleanName(name);
    if (!clean) throw new Refusal(400, 'Please type a name.');
    if ([...clean].length > 20) throw new Refusal(400, 'Please use 20 characters or fewer.');
    if (isSlur(clean)) throw new Refusal(400, 'Let’s keep it friendly. Please pick another name.');

    // The same run sent twice (a lost answer, a double tap) gets the first result back.
    let row = await findRun(env, runId);
    if (!row) {
        const now = Date.now();
        await limit(request, env, now, '', SAVES, 'That is a lot of saves at once. Wait a minute, then try again.');
        await env.DB.prepare('INSERT INTO scores (game, name, score, run_id, created_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (run_id) DO NOTHING')
            .bind(game, clean, score, runId, now).run();
        row = await findRun(env, runId);
    }
    if (row.game !== game) throw new Refusal(400, 'That game run is not valid.');
    const ahead = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE game = ?1 AND (score > ?2 OR (score = ?2 AND (created_at < ?3 OR (created_at = ?3 AND id < ?4))))')
        .bind(row.game, row.score, row.created_at, row.id).first('n');
    return reply({ rank: ahead + 1, scores: await top(env, game) });
}

const findRun = (env, runId) => env.DB.prepare('SELECT id, game, score, created_at FROM scores WHERE run_id = ?1').bind(runId).first();

async function top(env, game) {
    const { results } = await env.DB.prepare('SELECT name, score, created_at AS date FROM scores WHERE game = ?1 ORDER BY score DESC, created_at, id LIMIT ?2').bind(game, TOP).all();
    return results.map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, date: r.date }));
}

function checkGame(game) {
    if (typeof game !== 'string' || !Object.hasOwn(CEILING, game)) throw new Refusal(400, 'There is no board for that game.');
}

// ---- names ---------------------------------------------------------------------------------
// SAME RULES as in /board.js, line for line. Change both together.
// (No lookbehind: a regex with one stops the whole page script on iPhones before iOS 16.4.)
/* name rules start */
const HIDDEN = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\u034F\u115F\u1160\u17B4\u17B5\u180B-\u180F\u2800\u3164\uFE00-\uFE0F\uFFA0\u{E0100}-\u{E01EF}]/u;
// The joiner and the style mark are invisible too, but some emoji fall apart without them.
function drop(c, last, next) {
    if (c === '\u200D') return !(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F]/u.test(last) && /\p{Extended_Pictographic}/u.test(next));
    if (c === '\uFE0F') return !/[\p{Extended_Pictographic}#*0-9]/u.test(last);
    return HIDDEN.test(c);
}
function cleanName(text) {
    const kept = [];
    [...text.replace(/\s+/gu, ' ')].forEach((c, i, all) => { if (!drop(c, kept[kept.length - 1] || '', all[i + 1] || '')) kept.push(c); });
    return kept.join('').normalize('NFC').replace(/(\p{M}{3})\p{M}+/gu, '$1').replace(/ +/g, ' ').trim().replace(/^[\p{M}\s]+$/u, '');
}
/* name rules end */

// A short list, not a full filter. ANYWHERE is matched inside a name with spaces and signs
// removed, so it only holds strings that no ordinary word contains. WORD must stand alone.
const ANYWHERE = /(?<!s)nigg(?:er|a|uh)|faggot|kikes|wetback|towelhead|raghead|trann(?:y|ies)|retard/;
const WORD = /^(?:fags?|coons?|spics?|chinks?|gooks?|pakis?|kykes?|niggs?)$/;
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', '@': 'a', $: 's', '!': 'i', '|': 'i' };
function isSlur(name) {
    const plain = name.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
        .replace(/(^|[^a-z0-9])\d+(?![a-z0-9])/g, '$1') // a number on its own is a number, not letters
        .replace(/[013457@$!|]/g, (c) => LEET[c]).replace(/([a-z])\1{2,}/g, '$1$1');
    return ANYWHERE.test(plain.replace(/[^a-z]/g, '')) || plain.split(/[^a-z]+/).some((w) => WORD.test(w));
}
