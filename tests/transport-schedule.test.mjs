import test from 'node:test';
import assert from 'node:assert/strict';
import {transportResponse} from '../worker/src/transport-schedule.js';

const enabled = {TRANSPORT_DATA_ENABLED:'1'};
const now = Date.parse('2026-12-03T22:15:00+03:00');
const routeKey = '1234567890abcdefabcd';
const routeId = 'moscow:' + routeKey, stopId = 'aaaaaaaaaaaaaaaaaaaa', directionId = 'bbbbbbbbbbbbbbbbbbbb';
const detail = {
  route:{id:routeId, number:'м1', name:'Пример'},
  stops:[{id:stopId, name:'Площадь', directions:[{id:directionId,name:'Музей',times:[
    ...Array.from({length:20},(_,i) => '2026-12-03T07:'+String(i).padStart(2,'0')+':00'),
    '2026-12-03T07:00:00','2026-12-03T27:01:00','2026-12-03T22:14:00','2026-12-03T22:30:00','2026-12-04T00:01:00','2026-12-08T00:01:00',
  ]}]}],
};
const get = (path, env=enabled, at=now) => transportResponse(new URL('https://offline.test'+path),env,at);

test('transport without approved feeds: show official fallback sources but never request remote data or return invented times', async t => {
  t.mock.method(globalThis,'fetch',async () => assert.fail('feature gate should avoid remote data'));
  const r = await get('/transport/regions',{});
  assert.equal(r.status,200);
  assert.deepEqual(r.body.regions.map(({id})=>id),['moscow','moscow-oblast','saint-petersburg']);
  assert.ok(r.body.regions.every(x=>!x.available && x.sourceUrl.startsWith('https://')));
  assert.equal((await get('/transport/routes?region=moscow-oblast',{})).status,503);
});

test('static schedules: fresh licensed dates only; exact region/route namespaces, encoded ids and Moscow rollover',async t => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const path = new URL(url).pathname.split('/transport-data/')[1];
    calls.push(path);
    if (path==='manifest.json') {
      const row = {id:'moscow',name:'Москва',timezone:'Europe/Moscow',from:'2026-12-03',through:'2026-12-05',
        sourceUpdated:'2026-12-02T00:00:00Z',sourceUrl:'https://transport.mos.ru/transport/schedule',licenseUrl:'https://example.test/license'};
      return Response.json({version:1,regions:[row,
        {...row,id:'moscow-oblast',name:'Московская область',sourceUpdated:'2026-11-01T22:00:00Z'},
        {...row,id:'unlicensed',licenseUrl:''}]});
    }
    if (path==='moscow/routes.json') return Response.json([detail.route,{...detail.route,id:'moscow-oblast:'+routeKey}]);
    if (path==='moscow/'+routeKey+'.json') return Response.json(detail);
    assert.fail('Unexpected path: '+path);
  });
  const regions = await get('/transport/regions');
  assert.deepEqual(regions.body.regions.map(x=>[x.id,x.available]),[
    ['moscow',true],['moscow-oblast',false],['saint-petersburg',false],
  ]);
  assert.deepEqual((await get('/transport/routes?region=moscow&query=М1')).body.routes.map(x=>x.id), [routeId]);
  assert.equal((await get('/transport/routes/'+encodeURIComponent(routeId))).body.stops[0].directions[0].id,directionId);
  assert.equal((await get('/transport/routes/%broken')).status,404);
  assert.equal((await get('/transport/routes/'+encodeURIComponent(encodeURIComponent(routeId)))).status,404);
  assert.equal((await get('/transport/routes?region=moscow-oblast')).status,503);
  assert.equal((await get('/transport/routes?region=moscow',enabled,Date.parse('2026-12-06T00:00:00+03:00'))).status,503);
  const x = await get('/transport/departures?routeId='+encodeURIComponent(routeId)+'&stopId='+stopId+'&directionId='+directionId);
  assert.deepEqual(x.body.departures,[{time:'2026-12-03T22:30:00+03:00'},{time:'2026-12-04T00:01:00+03:00'}]);
  assert.equal(x.body.timezone,'Europe/Moscow');
  const dayPath = '/transport/departures?routeId='+encodeURIComponent(routeId)+'&stopId='+stopId+'&directionId='+directionId;
  const full = await get(dayPath+'&date=2026-12-03');
  assert.equal(full.status,200);
  assert.equal(full.body.date,'2026-12-03');
  assert.equal(full.body.serviceFrom,'2026-12-03');
  assert.equal(full.body.serviceThrough,'2026-12-05');
  assert.equal(full.body.departures.length,22,'full list should include earlier trips and not have the 12 item upcoming cap');
  assert.equal(full.body.departures[0].time,'2026-12-03T07:00:00+03:00');
  assert.equal(full.body.departures.at(-1).time,'2026-12-03T22:30:00+03:00');
  assert.deepEqual((await get(dayPath+'&date=2026-12-04')).body.departures,
    [{time:'2026-12-04T00:01:00+03:00'}]);
  assert.deepEqual((await get(dayPath+'&date=2026-12-05')).body.departures,[]);
  for (const date of ['2026-02-30','2026-2-2','','2026-12-03T00:00:00','2026-12-03&date=2026-12-03']) {
    assert.equal((await get(dayPath+'&date='+date)).status,400);
  }
  const unavailableDay = await get(dayPath+'&date=2026-12-06');
  assert.equal(unavailableDay.status,422);
  assert.equal(unavailableDay.body.serviceThrough,'2026-12-05');
  assert.equal((await get('/transport/routes/'+encodeURIComponent(routeId))).body.serviceFrom,'2026-12-03');
  assert.equal(regions.body.regions[0].timezone,'Europe/Moscow');
  assert.deepEqual(calls,['manifest.json','moscow/routes.json','moscow/'+routeKey+'.json']);
});

test('bus 31 reference is bounded to Moscow Dec 4, covers only its outward route, and never fetches', async t => {
  t.mock.method(globalThis,'fetch',async () => assert.fail('reference timetable must not call an upstream service'));
  const opts = {};
  const before = Date.parse('2026-12-03T20:59:59Z');
  const start = Date.parse('2026-12-03T21:00:00Z');
  const last = Date.parse('2026-12-04T20:59:59Z');
  const expired = Date.parse('2026-12-04T21:00:00Z');
  const region = async at => (await get('/transport/regions',opts,at)).body.regions.find(x=>x.id==='moscow-oblast');
  assert.equal((await region(before)).available,false);
  assert.equal((await region(expired)).available,false);
  assert.equal((await region(start)).reference,true);
  assert.equal((await region(last)).reference,true);
  assert.equal((await region(start)).checkedDate,'2026-12-04');
  assert.match((await region(start)).referenceScope,/31/);
  const routesPath='/transport/routes?region=moscow-oblast';
  assert.deepEqual((await get(routesPath+'&query=32',opts,start)).body.routes,[]);
  assert.equal((await get(routesPath+'&query=31',opts,expired)).status,503);
  const routes = await get(routesPath+'&query=31',opts,start);
  assert.equal(routes.body.routes.length,1);
  const route=routes.body.routes[0], detail=await get('/transport/routes/'+encodeURIComponent(route.id),opts,start);
  const [stop]=detail.body.stops, [direction]=stop.directions;
  assert.equal(detail.body.stops.length,1);
  assert.equal(stop.directions.length,1);
  assert.equal(route.reference,true);
  const departPath='/transport/departures?routeId='+encodeURIComponent(route.id)+'&stopId='+stop.id+'&directionId='+direction.id;
  const full=await get(departPath+'&date=2026-12-04',opts,last);
  assert.equal(full.body.reference,true);
  assert.equal(full.body.sourceUrls.length,2);
  assert.equal(full.body.departures.length,26);
  assert.equal(full.body.departures[0].time,'2026-12-04T04:40:00+03:00');
  assert.equal(full.body.departures.at(-1).time,'2026-12-04T23:50:00+03:00');
  assert.equal((await get(departPath+'&date=2026-12-05',opts,last)).status,422);
  assert.equal((await get(departPath+'&date=2026-12-04',opts,expired)).status,503);
  assert.equal((await get(departPath+'&date=2026-02-31',opts,start)).status,400);
  assert.deepEqual((await get(departPath,opts,last)).body.departures,[]);
});
