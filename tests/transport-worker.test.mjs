import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.js';

const endpoint='https://lumi.example';
const origin='https://aleksdevhub.github.io';
const env={ALLOWED_ORIGIN:origin};
const get=(path,options={})=>worker.fetch(new Request(endpoint+path,options),env);

test('transport catalog has regional official sources but does not invent an unconfigured schedule', async t => {
  t.mock.method(Date,'now',()=>Date.parse('2026-12-05T00:01:00+03:00'));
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

test('the published one-day reference is searchable over Worker routing and contains exactly the stated day', async t => {
  t.mock.method(Date,'now',()=>Date.parse('2026-12-04T12:15:00+03:00'));
  const opts={headers:{Origin:origin}};
  const regions=await (await get('/transport/regions',opts)).json();
  const region=regions.regions.find(x=>x.id==='moscow-oblast');
  assert.equal(region.reference,true);
  assert.equal(region.checkedDate,'2026-12-04');
  const search=await (await get('/transport/routes?region=moscow-oblast&query=31',opts)).json();
  assert.equal(search.routes.length,1);
  const route=search.routes[0];
  const detail=await (await get('/transport/routes/'+encodeURIComponent(route.id),opts)).json();
  const stop=detail.stops[0], direction=stop.directions[0];
  const query=new URLSearchParams({routeId:route.id,stopId:stop.id,directionId:direction.id,date:'2026-12-04'});
  const schedule=await (await get('/transport/departures?'+query,opts)).json();
  assert.equal(schedule.departures.length,26);
  assert.equal(schedule.departures[0].time,'2026-12-04T04:40:00+03:00');
  assert.equal(schedule.departures.at(-1).time,'2026-12-04T23:50:00+03:00');
  assert.equal(schedule.sourceUrls.length,2);
  query.set('date','2026-12-05');
  assert.equal((await get('/transport/departures?'+query,opts)).status,422);
});
