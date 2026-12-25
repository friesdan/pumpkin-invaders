// Which game do people play most? One row per game and device in the D1 table plays.
//   GET  /api/plays                                    -> { since, games: [{ game, players, plays, minutes, playsPerPlayer }] }
//   POST /api/plays { game, visitor, event: 'start' }           a run began: one more play
//   POST /api/plays { game, visitor, event: 'end', seconds }    seconds really played since the last one
// `visitor` is a random id the device made up for itself. It never leaves this function again.
import { Refusal, reply, sameOrigin, readBody, limit } from '../_shared/http.js';

const GAMES = ['original', 'opus', 'opus2', 'muse2', 'gemini', 'astra', 'fable', 'sol', 'glm', 'muse'];
const SINCE = '2026-12-25';
const LONGEST = 2 * 60 * 60;   // seconds one 'end' can add; board.js stops a run's clock there too
const EVENTS = 60;             // a minute for one address: a household of quick restarts, not a script

export async function onRequest({ request, env }) {
    try {
        if (request.method === 'GET') return await totals(env);
        if (request.method === 'POST') return await count(request, env);
        return reply({ error: 'This address only counts plays.' }, 405, { allow: 'GET, POST' });
    } catch (e) {
        if (e instanceof Refusal) return reply({ error: e.message }, e.status, e.status === 429 ? { 'retry-after': '60' } : {});
        console.error('plays:', e && e.message);
        return reply({ error: 'The play counter is not answering right now. Please try again.' }, 503);
    }
}

async function totals(env) {
    const { results } = await env.DB.prepare('SELECT game, COUNT(*) AS players, SUM(plays) AS plays, SUM(seconds) AS seconds FROM plays GROUP BY game').all();
    const found = new Map(results.map((r) => [r.game, r]));
    return reply({
        since: SINCE,
        games: GAMES.map((game) => {
            const { players = 0, plays = 0, seconds = 0 } = found.get(game) || {};
            return { game, players, plays, minutes: Math.round(seconds / 6) / 10, playsPerPlayer: players ? Math.round(plays / players * 10) / 10 : 0 };
        }),
    });
}

async function count(request, env) {
    if (!sameOrigin(request)) throw new Refusal(403, 'Plays are only counted from the game page.');
    const { game, visitor, event, seconds } = await readBody(request, 'That did not arrive in the right form.');
    if (typeof game !== 'string' || !GAMES.includes(game)) throw new Refusal(400, 'There is no game with that name.');
    if (typeof visitor !== 'string' || !/^[A-Za-z0-9-]{8,64}$/.test(visitor)) throw new Refusal(400, 'That visitor is not valid.');
    if (event !== 'start' && event !== 'end') throw new Refusal(400, 'That event is not valid.');
    if (event === 'end' && !(Number.isInteger(seconds) && seconds >= 0)) throw new Refusal(400, 'That time is not valid.');

    const now = Date.now();
    await limit(request, env, now, 'plays|', EVENTS, 'That is a lot of plays at once.');
    if (event === 'start') {
        await env.DB.prepare('INSERT INTO plays (game, visitor, plays, seconds, first_at, last_at) VALUES (?1, ?2, 1, 0, ?3, ?3) ON CONFLICT (game, visitor) DO UPDATE SET plays = plays + 1, last_at = ?3')
            .bind(game, visitor, now).run();
    } else {
        // Time without a counted play belongs to nobody, so this never makes a row.
        await env.DB.prepare('UPDATE plays SET seconds = seconds + ?3, last_at = ?4 WHERE game = ?1 AND visitor = ?2')
            .bind(game, visitor, Math.min(seconds, LONGEST), now).run();
    }
    return reply({ ok: true });
}
