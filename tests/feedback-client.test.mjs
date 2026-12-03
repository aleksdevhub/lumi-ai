import test from 'node:test';
import assert from 'node:assert/strict';
import {createFeedbackClient} from '../feedback-client.mjs';

const id = 'be3d8059-9b43-4115-84ec-e4afa401a695';
function deferred() {
  let resolve;
  const promise = new Promise(done => {resolve=done;});
  return {resolve,promise};
}
function fixture() {
  const values = new Map(), calls = [];
  let respond = async () => ({ok:true});
  const options = {
    storage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},
    account:123,
    endpoint:'https://lumi.example/',
    initData:'signed Telegram authorization',
    fetch:async (url,req) => {
      calls.push({path:new URL(url).pathname,method:req.method,body:JSON.parse(req.body)});
      return respond(url,req);
    }
  };
  return {options,calls,respondWith:r=>{respond=r;},client:createFeedbackClient(options)};
}
const fullBody = body => ({initData:'signed Telegram authorization',...body});

test('default/local-only, guests, and non-opaque ids never send votes', async () => {
  const {client,calls,options} = fixture();
  for (const guest of [client,createFeedbackClient({...options,account:null}),createFeedbackClient({...options,initData:''})]) {
    assert.equal(await guest.vote(id,'up'),false);
  }
  assert.deepEqual(calls,[]);
  await client.setEnabled(true);
  assert.equal(await client.vote('text of a chat reply','up'),false);
  assert.deepEqual(calls,[{path:'/feedback/consent',method:'POST',body:fullBody({})}]);
});

test('opt-in is not granted locally until server receipt; subsequent choices send only auth, UUID and vote', async () => {
  const {client,calls,respondWith,options} = fixture();
  const waiting = deferred();
  respondWith(()=>waiting.promise);
  const grant = client.setEnabled(true);
  assert.equal(await client.vote(id,'up'),false);
  assert.equal(client.mode(),'off');
  assert.equal(client.granting(),true);
  waiting.resolve({ok:true});
  await grant;
  const same = createFeedbackClient(options), other = createFeedbackClient({...options,account:456});
  assert.equal(same.mode(),'on');
  assert.equal(other.mode(),'off');
  assert.equal(await same.vote(id,'down'),true);
  assert.equal(await same.vote(id,null),true);
  assert.deepEqual(calls,[
    {path:'/feedback/consent',method:'POST',body:fullBody({})},
    {path:'/feedback',method:'POST',body:fullBody({messageId:id,vote:'down'})},
    {path:'/feedback',method:'POST',body:fullBody({messageId:id,vote:null})},
  ]);
});

test('withdrawal skips queued votes, waits for in-flight vote and issues authenticated deletion', async () => {
  const {client,calls,respondWith} = fixture();
  await client.setEnabled(true);
  const waiting = deferred();
  respondWith((_,req)=>req.method === 'POST' ? waiting.promise : Promise.resolve({ok:true}));
  const running = client.vote(id,'down');
  await Promise.resolve();
  const pending = client.vote(id,'up');
  const erased = client.setEnabled(false);
  assert.equal(client.mode(),'erase');
  assert.equal(await client.vote(id,null),false);
  waiting.resolve({ok:true});
  assert.equal(await running,true);
  assert.equal(await pending,false);
  assert.equal(await erased,true);
  assert.equal(client.mode(),'off');
  assert.deepEqual(calls,[
    {path:'/feedback/consent',method:'POST',body:fullBody({})},
    {path:'/feedback',method:'POST',body:fullBody({messageId:id,vote:'down'})},
    {path:'/feedback',method:'DELETE',body:fullBody({})},
  ]);
});

test('failed deletion stays locally off and can be retried after reopen', async () => {
  const {client,calls,respondWith,options} = fixture();
  await client.setEnabled(true);
  respondWith(async () => ({ok:false,status:500}));
  await assert.rejects(client.setEnabled(false),/unavailable/);
  const reopened = createFeedbackClient(options);
  assert.equal(reopened.mode(),'erase');
  await assert.rejects(reopened.setEnabled(true),/pending/i);
  assert.equal(await reopened.vote(id,'up'),false);
  respondWith(async () => ({ok:true}));
  await reopened.retryErase();
  assert.equal(reopened.mode(),'off');
  assert.deepEqual(calls.map(c=>c.method),['POST','DELETE','DELETE']);
});

test('a remote revocation pauses sharing until another explicit opt-in', async () => {
  const {client,calls,respondWith} = fixture();
  await client.setEnabled(true);
  respondWith(async () => ({ok:false,status:403}));
  await assert.rejects(client.vote(id,'up'),/unavailable/);
  assert.equal(client.mode(),'off');
  assert.equal(await client.vote(id,'down'),false);
  assert.deepEqual(calls.map(c=>c.path),['/feedback/consent','/feedback']);
});
