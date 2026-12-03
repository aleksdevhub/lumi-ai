import test from 'node:test';
import assert from 'node:assert/strict';
import {createTransportApi, normalizeTransportQuery, transportFavorites, fullDayTransportTimes, transportDate, validTransportDate, transportReference, transportReferenceLabel} from '../transport.mjs';

const route = {id:'town-a:bus:10',number:'10',name:'Центр — Вокзал'};
const stop = {id:'stop/a',name:'Площадь',directions:[{id:'east',name:'Вокзал'}]};
function fixture(responses) {
  const calls = [];
  return {calls, api:createTransportApi({endpoint:'https://example.test/',fetch:async (url,options)=>{
    calls.push({url,options});
    const response=responses.shift(), status=response?.fixtureStatus || (response ? 200 : 503);
    return {ok:status===200,status,json:async()=>response};
  }})};
}

test('route searches are bounded numbers or identifiers, not personal prose or URL input', () => {
  for (const number of ['123','м1','Т-5','  827к  ']) assert.ok(normalizeTransportQuery(number));
  for (const number of ['', ' ', 'https://x.test', '?region=42', '!']) assert.equal(normalizeTransportQuery(number),'');
});

test('coverage and official HTTPS sources are explicit rather than inferred', async () => {
  const {api,calls}=fixture([{regions:[
    {id:'a',name:'Первый край',sourceUrl:'https://transport.example.net/routes',available:true,timezone:'Asia/Yekaterinburg'},
    {id:'b',name:'Второй край',sourceUrl:'javascript:alert(1)',available:false},
  ]}]);
  assert.deepEqual(await api.regions(),[
    {id:'a',name:'Первый край',sourceUrl:'https://transport.example.net/routes',available:true,timezone:'Asia/Yekaterinburg',bounds:{from:'',through:''}},
    {id:'b',name:'Второй край',sourceUrl:'',available:false,timezone:'',bounds:{from:'',through:''}},
  ]);
  assert.equal(calls[0].url.pathname,'/transport/regions');
});

test('region, route, stop, and direction query scopes are sent as anonymous requests', async () => {
  const {api,calls}=fixture([{routes:[route,route]},{route,stops:[stop],serviceFrom:'2026-12-04',serviceThrough:'2026-12-07'},
    {departures:[{time:'2026-12-05T13:45:00+05:00'}],timezone:'Asia/Yekaterinburg',date:'2026-12-05'}]);
  assert.deepEqual(await api.routes('a',' 10 '),[route]);
  assert.deepEqual(await api.route('a',route.id),{stops:[stop],bounds:{from:'2026-12-04',through:'2026-12-07'}});
  assert.deepEqual(await api.departures('a',route.id,stop.id,'east','2026-12-05'),{
    times:[Date.parse('2026-12-05T08:45:00Z')],timezone:'Asia/Yekaterinburg',date:'2026-12-05',bounds:{from:'',through:''},
  });
  assert.equal(calls[0].url.searchParams.get('region'),'a');
  assert.equal(calls[1].url.searchParams.get('region'),'a');
  assert.equal(calls[2].url.searchParams.get('stopId'),stop.id);
  assert.equal(calls[2].url.searchParams.get('directionId'),'east');
  assert.equal(calls[2].url.searchParams.get('date'),'2026-12-05');
  assert.ok(calls.every(({options})=>options.credentials==='omit' && options.body===undefined && !options.headers));
});

test('unavailable, malformed, wrong-day schedules fail closed; empty valid day is distinguished', async () => {
  const date='2026-12-05';
  const {api}=fixture([null,{departures:[{time:'2026-12-05T13:45:00'}],date,timezone:'Asia/Yekaterinburg'},
    {departures:[],date,timezone:'not an IANA zone'},{departures:[{time:'2026-12-05T21:59:00Z'}],date,timezone:'Europe/Moscow'},
    {departures:[],date:'2026-12-06',timezone:'Europe/Moscow'},{departures:[],date,timezone:'Europe/Moscow'}]);
  const departures=()=>api.departures('a',route.id,stop.id,'east',date);
  for(let i=0;i<5;i++) await assert.rejects(departures());
  assert.deepEqual(await departures(),{times:[],timezone:'Europe/Moscow',date,bounds:{from:'',through:''}});
});

test('coverage error returns published date bounds instead of fabricated times', async () => {
  const {api}=fixture([{fixtureStatus:422,serviceFrom:'2026-12-06',serviceThrough:'2026-12-30'}]);
  await assert.rejects(api.departures('a',route.id,stop.id,'east','2026-12-05'),
    {code:'schedule-range',bounds:{from:'2026-12-06',through:'2026-12-30'}});
});

test('local civil date follows region timezone and validates calendar dates', () => {
  const instant=Date.parse('2026-12-04T20:04:00Z');
  assert.equal(transportDate('Europe/Moscow',instant),'2026-12-04');
  assert.equal(transportDate('Asia/Yekaterinburg',instant),'2026-12-05');
  assert.equal(validTransportDate('2028-02-29'),true);
  assert.equal(validTransportDate('2026-02-29'),false);
  assert.equal(validTransportDate('2026-2-2'),false);
});

test('full-day display includes earlier departures, duplicates and more than six records', () => {
  const first=Date.parse('2026-12-04T19:04:00Z');
  const times=Array.from({length:10},(_,i)=>first+3600000*i).reverse();
  const rows=fullDayTransportTimes([...times,first,NaN],'Asia/Yekaterinburg');
  assert.equal(rows.length,11);
  assert.deepEqual(rows.slice(0,2),[{time:first,clock:'00:04'},{time:first,clock:'00:04'}]);
  assert.equal(rows.at(-1).clock,'09:04');
});

test('favorites are isolated by signed account and distinguish matching route numbers across regions', () => {
  const m=new Map(),storage={getItem:k=>m.get(k),setItem:(k,v)=>m.set(k,v)};
  const first=transportFavorites({storage,account:77});
  const other=transportFavorites({storage,account:79});
  const guest=transportFavorites({storage,account:null});
  const favorite={region:'one',regionName:'Первый край',route,stopId:stop.id,stopName:stop.name,
    directionId:'east',directionName:'Вокзал'};
  const elsewhere={...favorite,region:'two',regionName:'Второй край'};
  assert.equal(first.toggle(favorite),true);
  assert.equal(first.toggle(elsewhere),true);
  assert.equal(first.has(favorite),true);
  assert.deepEqual(other.read(),[]);
  assert.equal(guest.available,false);
  assert.throws(()=>guest.toggle(favorite));
  assert.equal(first.toggle(favorite),false);
  assert.deepEqual(first.read(),[elsewhere]);
});

test('public reference sources are clearly labeled, date-localized and de-duplicated', () => {
  const sources=['https://first.example/page#details','https://first.example/page#second','javascript:alert(1)',
    'https://login:password@untrusted.example/', 'https://second.example/table'];
  const reference=transportReference({reference:true, checkedDate:'2026-12-04', sourceUrls:sources, referenceScope:'Только №31'});
  assert.deepEqual(reference,{checkedDate:'2026-12-04', sourceUrls:['https://first.example/page','https://second.example/table'],scope:'Только №31'});
  assert.equal(transportReferenceLabel(reference),
    'Справочное расписание · сопоставлено по двум открытым таблицам 4 декабря · не подтверждено перевозчиком');
});

test('missing source URLs and invalid dates cannot create a two-source comparison claim', () => {
  const ref = transportReference({reference:true, checkedDate:'2026-02-31', sourceUrls:['https://one.example/']});
  assert.equal(ref.checkedDate,'');
  assert.equal(transportReferenceLabel(ref), 'Справочное расписание · не подтверждено перевозчиком');
  assert.equal(transportReference({reference:false}),null);
  assert.equal(transportReferenceLabel(null),'');
});

test('public reference metadata and exact-day limits are preserved through the schedule client', async () => {
  const date='2026-12-04';
  const ref={reference:true, checkedDate:date, referenceScope:'Только №31',sourceUrls:['https://first.example/', 'https://second.example/']};
  const {api}=fixture([
    {regions:[{id:'p',name:'Пилотный край',available:true,timezone:'Europe/Moscow',serviceFrom:date,serviceThrough:date,...ref}]},
    {departures:[{time:date+'T06:45:00+03:00'}],date,timezone:'Europe/Moscow',serviceFrom:date,serviceThrough:date,...ref},
  ]);
  const [region]=await api.regions(), schedule=await api.departures('p','31','1','out',date);
  assert.deepEqual(region.reference,schedule.reference);
  assert.deepEqual(schedule.bounds,{from:date,through:date});
  assert.equal(schedule.times.length,1);
});
