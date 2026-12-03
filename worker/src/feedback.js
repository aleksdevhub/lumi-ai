// Separate SQLite Durable Object instance, reusing the existing REMINDERS binding.
// Only keyed pseudonyms, opaque reply identifiers, thumbs and expiry times are persisted.
const day = 86400000;
export const voteLifetime = 30 * day;
export const consentLifetime = 90 * day;
const ledger = 'lumi-feedback-ledger-v1';
const marker = 'lumi-feedback-ledger-v1';
const maxVotes = 1000;
const rateLimit = 30;
const hex = /^[a-f0-9]{64}$/;
export const messageIdPattern = /^[a-zA-Z0-9_-]{8,80}$/;
const reply = (data, status = 200) => Response.json(data, {status});

export function feedbackStub(env) {
  return env.REMINDERS.get(env.REMINDERS.idFromName(ledger));
}

export async function feedbackAlarm(ctx) {
  if (await ctx.storage.get(marker) !== true) return false;
  await ctx.blockConcurrencyWhile(async () => {
    const sql = ctx.storage.sql;
    purge(sql, Date.now());
    await schedule(ctx, sql);
  });
  return true;
}

function prepare(sql) {
  sql.exec('CREATE TABLE IF NOT EXISTS feedback_consent (actor TEXT PRIMARY KEY, expires INTEGER NOT NULL, minute INTEGER NOT NULL DEFAULT 0, used INTEGER NOT NULL DEFAULT 0)');
  sql.exec('CREATE TABLE IF NOT EXISTS feedback_votes (actor TEXT NOT NULL, reply TEXT NOT NULL, vote TEXT NOT NULL, expires INTEGER NOT NULL, PRIMARY KEY (actor, reply))');
  sql.exec('CREATE INDEX IF NOT EXISTS feedback_vote_expiry ON feedback_votes (expires)');
  sql.exec('CREATE INDEX IF NOT EXISTS feedback_consent_expiry ON feedback_consent (expires)');
}

function purge(sql, now) {
  sql.exec('DELETE FROM feedback_votes WHERE expires <= ?', now);
  sql.exec('DELETE FROM feedback_consent WHERE expires <= ?', now);
}

async function schedule(ctx, sql) {
  const {next} = sql.exec('SELECT MIN(expires) AS next FROM (SELECT MIN(expires) AS expires FROM feedback_votes UNION ALL SELECT MIN(expires) AS expires FROM feedback_consent)').one();
  const current = await ctx.storage.getAlarm();
  if (next === null) {
    if (current !== null) await ctx.storage.deleteAlarm();
  } else if (current !== next) {
    await ctx.storage.setAlarm(next);
  }
}

export async function handleFeedbackLedger(request, ctx) {
  if (request.method !== 'POST') return reply({error:'Not found'},404);
  const action = new URL(request.url).pathname;
  const data = await request.json();
  if (!['/feedback/consent','/feedback/revoke','/feedback/vote','/feedback/summary'].includes(action)) return reply({error:'Not found'},404);
  if (action !== '/feedback/summary' && !hex.test(data?.actor ?? '')) return reply({error:'Invalid actor'},400);
  if (action === '/feedback/vote' && (!hex.test(data?.reply ?? '') || !['up','down',null].includes(data?.vote))) return reply({error:'Invalid rating'},400);

  return ctx.blockConcurrencyWhile(async () => {
    const sql = ctx.storage.sql;
    prepare(sql);
    if (await ctx.storage.get(marker) !== true) await ctx.storage.put(marker,true);
    const now = Date.now();
    purge(sql, now);
    const {actor} = data;
    let result;

    if (action === '/feedback/consent') {
      sql.exec('INSERT INTO feedback_consent (actor, expires) VALUES (?,?) ON CONFLICT(actor) DO UPDATE SET expires = excluded.expires', actor, now + consentLifetime);
      result = reply({ok:true});
    } else if (action === '/feedback/revoke') {
      // Remove both ratings and consent / rate-limit metadata. No retained user tombstone.
      sql.exec('DELETE FROM feedback_votes WHERE actor = ?', actor);
      sql.exec('DELETE FROM feedback_consent WHERE actor = ?', actor);
      result = reply({ok:true});
    } else if (action === '/feedback/summary') {
      const row = sql.exec("SELECT COUNT(DISTINCT actor) AS contributors, SUM(CASE WHEN vote = 'up' THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN vote = 'down' THEN 1 ELSE 0 END) AS down FROM feedback_votes").one();
      result = row.contributors < 5
        ? reply({ok:true,windowDays:30,insufficientData:true})
        : reply({ok:true,windowDays:30,insufficientData:false,up:row.up,down:row.down});
    } else {
      const consent = sql.exec('SELECT minute, used FROM feedback_consent WHERE actor = ?', actor).toArray()[0];
      if (!consent) {
        result = reply({error:'Сначала разреши отправку оценок.'},403);
      } else {
        const existing = sql.exec('SELECT vote FROM feedback_votes WHERE actor = ? AND reply = ?', actor, data.reply).toArray()[0];
        const minute = Math.floor(now / 60000);
        const used = consent.minute === minute ? consent.used : 0;
        if ((existing?.vote ?? null) === data.vote) {
          result = reply({ok:true});
        } else if (used >= rateLimit || (data.vote !== null && !existing &&
          sql.exec('SELECT COUNT(*) AS count FROM feedback_votes WHERE actor = ?', actor).one().count >= maxVotes)) {
          result = reply({error:'Слишком много оценок.'},429);
        } else {
          sql.exec('UPDATE feedback_consent SET minute = ?, used = ?, expires = ? WHERE actor = ?', minute, used + 1, now + consentLifetime, actor);
          if (data.vote === null) sql.exec('DELETE FROM feedback_votes WHERE actor = ? AND reply = ?',actor,data.reply);
          else sql.exec('INSERT INTO feedback_votes VALUES (?,?,?,?) ON CONFLICT(actor,reply) DO UPDATE SET vote = excluded.vote, expires = excluded.expires',actor,data.reply,data.vote,now + voteLifetime);
          result = reply({ok:true});
        }
      }
    }
    await schedule(ctx, sql);
    return result;
  });
}
