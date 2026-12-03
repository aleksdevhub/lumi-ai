import test from 'node:test';
import assert from 'node:assert/strict';
import {createTransportApi, normalizeTransportQuery, transportFavorites, upcomingTransportTimes} from '../transport.mjs';

const route = {id:'town-a:bus:10',number:'10',name:'Центр — Вокзал'};
const stop = {id:'stop/a',name:'Площадь',directions:[{id:'east',name:'Вокзал'}]};
function fixture(responses) {
  const calls = [];
  return {calls, api:createTransportApi({endpoint:'https://example.test/',fetch:async (url,options)=>{
    calls.push({url,options});
    const response=responses.shift();
    return {ok:Boolean(response),json:async()=>response};
  }})};
}

test('route searches are bounded numbers or identifiers, not personal prose or URL input', () => {
  for (const number of ['123','м1','Т-5','  827к  ']) assert.ok(normalizeTransportQuery(number));
  for (const number of ['', ' ', 'https://x.test', '?region=42', '!']) assert.equal(normalizeTransportQuery(number),'');
});

test('coverage and official HTTPS sources are explicit rather than inferred', async () => {
  const {api,calls}=fixture([{regions:[
    {id:'a',name:'Первый край',sourceUrl:'https://transport.example.net/routes',available:true},
    {id:'b',name:'Второй край',sourceUrl:'javascript:alert(1)',available:false},
  ]}]);
  assert.deepEqual(await api.regions(),[
    {id:'a',name:'Первый край',sourceUrl:'https://transport.example.net/routes',available:true},
    {id:'b',name:'Второй край',sourceUrl:'',available:false},
  ]);
  assert.equal(calls[0].url.pathname,'/transport/regions');
});

test('region, route, stop, and direction query scopes are sent as anonymous requests', async () => {
  const {api,calls}=fixture([{routes:[route,route]},{route,stops:[stop]},
    {departures:[{time:'2026-12-05T13:45:00+05:00'}],timezone:'Asia/Yekaterinburg'}]);
  assert.deepEqual(await api.routes('a',' 10 '),[route]);
  assert.deepEqual(await api.route('a',route.id),{stops:[stop]});
  assert.deepEqual(await api.departures('a',route.id,stop.id,'east'),{
    times:[Date.parse('2026-12-05T08:45:00Z')],timezone:'Asia/Yekaterinburg',
  });
  assert.equal(calls[0].url.searchParams.get('region'),'a');
  assert.equal(calls[1].url.searchParams.get('region'),'a');
  assert.equal(calls[2].url.searchParams.get('stopId'),stop.id);
  assert.equal(calls[2].url.searchParams.get('directionId'),'east');
  assert.ok(calls.every(({options})=>options.credentials==='omit' && options.body===undefined && !options.headers));
});

test('unavailable or malformed schedules fail closed; authenticated results are not required', async () => {
  const {api}=fixture([null,{departures:[{time:'2026-12-05T13:45:00'}],timezone:'Asia/Yekaterinburg'},
    {departures:[],timezone:'not an IANA zone'},{departures:[],timezone:'Europe/Moscow'}]);
  const departures=()=>api.departures('a',route.id,stop.id,'east');
  await assert.rejects(departures());
  await assert.rejects(departures());
  await assert.rejects(departures());
  assert.deepEqual(await departures(),{times:[],timezone:'Europe/Moscow'});
});

test('times exclude expired departures, de-duplicate, sort, and use region timezone and date', () => {
  const now=Date.parse('2026-12-04T18:44:00Z');
  const sameDay=Date.parse('2026-12-04T18:45:00Z'), nextDay=Date.parse('2026-12-04T19:04:00Z');
  const rows=upcomingTransportTimes([nextDay, sameDay-120000,sameDay,sameDay,NaN],'Asia/Yekaterinburg',now);
  assert.deepEqual(rows,[{time:sameDay,day:'',clock:'23:45'},{time:nextDay,day:'5 дек.',clock:'00:04'}]);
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
