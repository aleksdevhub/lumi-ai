import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';

const endpoint='https://lumi.example';
const origin='https://aleksdevhub.github.io';
const env={ALLOWED_ORIGIN:origin};
const get=(path,options={})=>worker.fetch(new Request(endpoint+path,options),env);

test('transport catalog has regional official sources but does not invent an unconfigured schedule', async () => {
  const regions=await get('/transport/regions',{headers:{Origin:origin}});
  assert.equal(regions.status,200);
  assert.equal(regions.headers.get('Access-Control-Allow-Origin'),origin);
  const payload=await regions.json();
  assert.ok(payload.regions.some(region=>region.id==='moscow-oblast' && region.available===false && region.sourceUrl.startsWith('https://')));
  const routes=await get('/transport/routes?region=moscow-oblast&query=123');
  assert.equal(routes.status,503);
  assert.ok(!('routes' in await routes.json()));
});

test('public transport endpoint supports native reads without opening other Origins or writes', async () => {
  assert.equal((await get('/transport/regions')).status,200);
  assert.equal((await get('/transport/regions',{headers:{Origin:'https://else.invalid'}})).status,403);
  assert.equal((await get('/transport/regions',{method:'POST'})).status,405);
});
