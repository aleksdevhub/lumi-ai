import test from 'node:test';
import assert from 'node:assert/strict';
import {requestChat} from '../chat-transport.mjs';

test('chat and photo keep JSON and Telegram authorization without a preflight header', async () => {
  for (const path of ['/chat','/chat/photo']) {
    const payload={initData:'synthetic',model:'lumi-flash',messages:[{role:'user',text:'Привет'}]};
    assert.deepEqual(await requestChat('https://example.test/',path,payload,{
      fetcher:async(url, init)=>{
        assert.equal(url,'https://example.test'+path);
        assert.equal(init.method,'POST');
        assert.deepEqual(init.headers,{'Content-Type':'text/plain;charset=UTF-8'});
        assert.deepEqual(JSON.parse(init.body),payload);
        return Response.json({reply:'Ответ'});
      },
    }),{reply:'Ответ'});
  }
});

test('maps Safari network errors and never retries a request automatically', async () => {
  let calls=0;
  await assert.rejects(requestChat('https://example.test','/chat',{},{
    fetcher:async()=>{calls++;throw new TypeError('Load failed')},
  }),/Нет связи с сервером Lumi/);
  assert.equal(calls,1);
});

test('distinguishes model limit, expired session and unreadable server response', async () => {
  for (const [response, expected] of [
    [Response.json({error:'Достигнут лимит модели'},{status:429}),/Достигнут лимит модели/],
    [Response.json({error:'Open LUMI from Telegram to chat'},{status:401}),/открой снова через Telegram/],
    [new Response('<html>',{status:503}),/непонятный ответ/],
  ]) {
    await assert.rejects(requestChat('https://example.test','/chat',{},{
      fetcher:async()=>response,
    }),expected);
  }
});

test('a stuck request times out with a readable error', async () => {
  await assert.rejects(requestChat('https://example.test','/chat',{},{
    timeoutMs:3,
    fetcher:async(_url,{signal})=>new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason))),
  }),/Сервер не ответил вовремя/);
});
