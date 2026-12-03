import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import worker from '../worker/src/index.js';
import {LumiReminders} from '../worker/src/reminders.js';
import {voteLifetime, consentLifetime} from '../worker/src/feedback.js';

const origin = 'https://aleksdevhub.github.io';
const token = '321:test';
const msg = '88acc048-529b-4566-ae70-7e19d416c0ab';
function initData(id = 123) {
  const values = {auth_date:String(Math.floor(Date.now()/1000)), user:JSON.stringify({id, first_name:'private name'})};
  const key = createHmac('sha256','WebAppData').update(token).digest();
  const hash = createHmac('sha256',key).update(Object.entries(values).map(([k,v])=>k+'='+v).join('\n')).digest('hex');
  return new URLSearchParams({...values,hash}).toString();
}
function fixture() {
  const db = new DatabaseSync(':memory:');
  const kv = new Map();
  let alarm = null;
  let queue = Promise.resolve();
  const ctx = {
    storage:{
      async get(k) { return kv.get(k); },
      async put(k,v) { kv.set(k,v); },
      async getAlarm() { return alarm; },
      async setAlarm(at) { alarm = at; },
      async deleteAlarm() { alarm = null; },
      sql:{exec(q,...args) {
        const s = db.prepare(q);
        if (!/^\s*SELECT\b/i.test(q)) { s.run(...args); return; }
        return {one:()=>s.get(...args),toArray:()=>s.all(...args)};
      }},
    },
    blockConcurrencyWhile(fn) {
      const current = queue.then(fn);
      queue = current.catch(()=>{});
      return current;
    },
  };
  const names = new Set();
  const payloads = [];
  const env = {
    ALLOWED_ORIGIN:origin, TELEGRAM_BOT_TOKEN:token,
    REMINDERS:{
      idFromName(name) { names.add(name); return name; },
      get() {
        return {fetch(url, opts) {
          payloads.push(JSON.parse(opts.body));
          return new LumiReminders(ctx, env).fetch(new Request(url,opts));
        }};
      },
    },
  };
  const send = (path, method, data, headers = {}) => worker.fetch(new Request('https://api.test'+path,{
    method,headers:{Origin:origin,'Content-Type':'application/json',...headers},
    body:data === undefined ? undefined : JSON.stringify(data),
  }),env);
  return {db, ctx, env, names, payloads, send, getAlarm:()=>alarm, fireAlarm:async()=>{ alarm=null; await new LumiReminders(ctx,env).alarm(); }};
}

test('ratings require trusted origin, strict inputs, signed Telegram caller and explicit grant', async () => {
  const {send,db,payloads,names} = fixture();
  const vote = {initData:initData(),messageId:msg,vote:'down'};
  assert.equal((await send('/feedback','POST',vote,{Origin:'https://other.invalid'})).status,403);
  const options = await send('/feedback','OPTIONS');
  assert.match(options.headers.get('Access-Control-Allow-Methods'),/\bDELETE\b/);
  assert.equal((await send('/feedback','POST',{...vote,initData:'fake'})).status,401);
  assert.equal((await send('/feedback','POST',{...vote,title:'private message'})).status,400);
  assert.equal((await send('/feedback','POST',{...vote,messageId:'private message'})).status,400);
  assert.equal((await send('/feedback','POST',vote)).status,403);
  assert.equal((await send('/feedback/consent','POST',{initData:vote.initData})).status,200);
  assert.equal((await send('/feedback','POST',vote)).status,200);
  assert.equal((await send('/feedback','POST',vote)).status,200);
  assert.equal((await send('/feedback','POST',{...vote,vote:'up'})).status,200);
  assert.equal((await send('/feedback','POST',{...vote,initData:initData(234)})).status,403);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feedback_votes').get().n,1);
  assert.equal(db.prepare('SELECT vote FROM feedback_votes').get().vote,'up');
  assert.deepEqual([...names],['lumi-feedback-ledger-v1']);
  const serialized = JSON.stringify(payloads);
  for (const privateValue of [msg,'initData','private name','private message']) assert.ok(!serialized.includes(privateValue));
  assert.equal((await send('/feedback','DELETE',{initData:vote.initData})).status,200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feedback_votes').get().n,0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feedback_consent').get().n,0);
  assert.equal((await send('/feedback','POST',vote)).status,403);
});

test('vote removal and rate limiting are persistent, no more than 30 changes in a minute', async t => {
  t.mock.method(Date,'now',()=>1800000000000);
  const {send,db} = fixture();
  const auth = {initData:initData()};
  await send('/feedback/consent','POST',auth);
  await send('/feedback','POST',{...auth,messageId:msg,vote:'down'});
  await send('/feedback','POST',{...auth,messageId:msg,vote:null});
  for (let i=0;i<28;i++) assert.equal((await send('/feedback','POST',{...auth,messageId:msg+'-'+i,vote:'down'})).status,200);
  assert.equal((await send('/feedback','POST',{...auth,messageId:msg,vote:'up'})).status,429);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feedback_votes').get().n,28);
});

test('only secret-authenticated aggregate, with small groups suppressed; alarms erase retained data', async t => {
  let now = 1800000000000;
  t.mock.method(Date,'now',()=>now);
  const {send,env,db,getAlarm,fireAlarm} = fixture();
  const summary = headers => send('/feedback/summary','GET',undefined,headers);
  const auth = {Authorization:'Bearer '+'h'.repeat(48),Origin:''};
  assert.equal((await summary(auth)).status,404);
  env.FEEDBACK_SUMMARY_TOKEN = 'h'.repeat(48);
  assert.equal((await summary()).status,401);
  assert.deepEqual(await (await summary(auth)).json(),{ok:true,windowDays:30,insufficientData:true});
  for (let id=1;id<=5;id++) {
    await send('/feedback/consent','POST',{initData:initData(id)});
    await send('/feedback','POST',{initData:initData(id),messageId:msg,vote:id===1?'down':'up'});
  }
  assert.equal(getAlarm(),now+voteLifetime);
  assert.deepEqual(await (await summary(auth)).json(),{ok:true,windowDays:30,insufficientData:false,up:4,down:1});
  now += voteLifetime;
  await fireAlarm();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feedback_votes').get().n,0);
  assert.equal(getAlarm(),now-voteLifetime+consentLifetime);
  now = getAlarm();
  await fireAlarm();
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feedback_consent').get().n,0);
  assert.equal(getAlarm(),null);
});
