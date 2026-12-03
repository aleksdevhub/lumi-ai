import {referenceRegion, referenceRegionId, referenceResponse} from './transport-reference-31.js';

// Static timetable only. An independently verified/licensed data branch must be explicitly enabled.
const branch = 'https://raw.githubusercontent.com/aleksdevhub/lumi-ai/transport-data/';
const openRegions = [
  {id:'moscow', name:'Москва', sourceUrl:'https://transport.mos.ru/transport/schedule'},
  {id:'moscow-oblast', name:'Московская область', sourceUrl:'https://mosreg.ru/services/transport/obshchestvennyy-transport/kak-uznat-raspisanie-avtobusov-podmoskovya-onlain-instrukciya-i-poleznye-servisy'},
  {id:'saint-petersburg', name:'Санкт-Петербург', sourceUrl:'https://www.gov.spb.ru/gov/otrasl/c_transport/transportation/raspisanie-dvizheniya/'},
];
const regionPattern = /^[a-z0-9][a-z0-9-]{0,47}$/;
const routePattern = /^([a-z0-9][a-z0-9-]{0,47}):([a-f0-9]{20})$/;
const stopPattern = /^[a-f0-9]{20}$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const clockPattern = /^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
const maxDirectionTimes = 9000;
const maxDailyDepartures = 2000;
const directionPattern = /^[a-f0-9]{20}$/;
const sourcePattern = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(?:[\/?#]|$)/i;
const maxAge = 14 * 86400000;
const cache = new Map(), pending = new Map(), clocks = new Map();
const result = (body,status=200) => ({body,status});
const unavailable = () => result({error:'Проверенное расписание для этого региона пока недоступно.'}, 503);

function safeUrl(value) {
  if (typeof value !== 'string' || value.length > 700 || !sourcePattern.test(value)) return '';
  try {
    const url = new URL(value);
    return !url.username && !url.password && !url.port ? url.href : '';
  } catch { return ''; }
}

function label(value,n=180) {
  return typeof value === 'string' ? value.trim().slice(0,n) : '';
}

async function boundedJson(path, limit) {
  const cached = cache.get(path);
  if (cached && Date.now() - cached.at < (cached.value ? 300000 : 30000)) return cached.value;
  if (pending.has(path)) return pending.get(path);
  const read = (async () => {
    let value = null;
    try {
      const r = await fetch(branch + path, {redirect:'error', signal:AbortSignal.timeout(3500), headers:{Accept:'application/json'}});
      if (r.ok && r.body && Number(r.headers.get('Content-Length') || 0) <= limit) {
        const reader = r.body.getReader(), decoder = new TextDecoder();
        let size = 0, text = '';
        try {
          while (true) {
            const row = await reader.read();
            if (row.done) break;
            size += row.value.length;
            if (size > limit) throw Error('Payload too big');
            text += decoder.decode(row.value,{stream:true});
          }
          value = JSON.parse(text + decoder.decode());
        } finally { await reader.cancel(); }
      }
    } catch { /* Missing or malformed data is not a schedule. */ }
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    cache.set(path,{value,at:Date.now()});
    return value;
  })().finally(() => pending.delete(path));
  pending.set(path,read);
  return read;
}

function clockAt(timestamp, timezone) {
  if (typeof timezone !== 'string' || timezone.length > 64) throw Error('Invalid timezone');
  if (!clocks.has(timezone) && clocks.size >= 100) clocks.delete(clocks.keys().next().value);
  if (!clocks.has(timezone)) clocks.set(timezone,new Intl.DateTimeFormat('sv-SE',{
    timeZone:timezone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit',
    minute:'2-digit', second:'2-digit', hourCycle:'h23', timeZoneName:'longOffset',
  }));
  const parts = clocks.get(timezone).formatToParts(timestamp);
  const f = Object.fromEntries(parts.map(({type,value}) => [type,value]));
  return {date:f.year+'-'+f.month+'-'+f.day, time:f.hour+':'+f.minute+':'+f.second,
    offset:f.timeZoneName.replace(/^GMT/,'') || '+00:00'};
}

function validDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  const timestamp = Date.parse(value + 'T00:00:00Z');
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0,10) === value;
}

function scheduleBounds(info) {
  return {timezone:info.timezone, serviceFrom:info.from, serviceThrough:info.through};
}

function regionMetadata(x, now) {
  const age = now - Date.parse(x?.sourceUpdated);
  const complete = x && regionPattern.test(x.id) && label(x.name) && safeUrl(x.sourceUrl) && safeUrl(x.licenseUrl) &&
    validDate(x.from) && validDate(x.through) && age >= -3600000 && age < maxAge;
  if (!complete) return null;
  try {
    const {date} = clockAt(now,x.timezone);
    return typeof x.timezone === 'string' && date >= x.from && date <= x.through ? x : null;
  } catch { return null; }
}

const normalize = s => s.toLowerCase().replaceAll('ё','е').trim();
function routeLabel(x,region) {
  return x && routePattern.exec(x.id)?.[1] === region && label(x.number,24)
    ? {id:x.id, number:label(x.number,24), name:label(x.name), region} : null;
}

function departTime(local,zone) {
  if (local.length !== 19 || local[10] !== 'T' || !validDate(local.slice(0,10)) || !clockPattern.test(local.slice(11))) return '';
  const asUtc = Date.parse(local + 'Z');
  if (!Number.isFinite(asUtc)) return '';
  const guess = local + clockAt(asUtc,zone).offset;
  const check = clockAt(Date.parse(guess),zone);
  if (check.date + 'T' + check.time === local) return guess;
  // Resolve the common offset shift at a daylight-saving boundary only if
  // the reconstructed local clock still agrees; never invent missing times.
  const actual = local + check.offset;
  const second = clockAt(Date.parse(actual),zone);
  return second.date + 'T' + second.time === local ? actual : '';
}

function departuresForDay(times, date, timezone) {
  // For a date without an offset change, form the timestamps using the
  // offset that applies to its entire civil day. On transition dates,
  // verify each time and omit nonexistent wall-clock times.
  const midnight = Date.parse(date+'T00:00:00Z');
  const offsets = [midnight-14*3600000,midnight,midnight+24*3600000,midnight+38*3600000]
    .map(t=>clockAt(t,timezone).offset);
  const fixedOffset = offsets.every(x=>x===offsets[0]) ? offsets[0] : '';
  const prefix = date+'T';
  const clocks = new Set();
  for (const local of times) {
    if (typeof local !== 'string' || !local.startsWith(prefix) || !clockPattern.test(local.slice(11))) continue;
    clocks.add(local);
    if (clocks.size > maxDailyDepartures) return null;
  }
  return [...clocks].sort().map(local=>fixedOffset ? local+fixedOffset : departTime(local,timezone))
    .filter(Boolean).map(time=>({time}));
}

export async function transportResponse(url, env, now = Date.now()) {
  const path = url.pathname;
  const enabled = env.TRANSPORT_DATA_ENABLED === '1';
  const manifest = enabled ? await boundedJson('manifest.json',65536) : null;
  const regions = new Map();
  if (manifest?.version === 1 && Array.isArray(manifest.regions)) {
    for (const info of manifest.regions.slice(0,100)) {
      const entry = regionMetadata(info,now);
      if (entry) regions.set(entry.id,entry);
    }
  }
  const reference = !regions.has(referenceRegionId) ? referenceRegion(now) : null;
  if (path === '/transport/regions') {
    const fallback = new Map(openRegions.map(x=>[x.id,{...x, timezone:'Europe/Moscow',available:false}]));
    for (const x of regions.values()) fallback.set(x.id,{id:x.id,name:label(x.name),sourceUrl:safeUrl(x.sourceUrl), ...scheduleBounds(x), available:true});
    if (reference) fallback.set(reference.id,reference);
    return result({regions:[...fallback.values()]});
  }
  if (reference) {
    const pilot = referenceResponse(url,now);
    if (pilot) return pilot;
  }
  if (path === '/transport/routes') {
    const region = url.searchParams.get('region') || 'moscow';
    if (!regionPattern.test(region)) return result({error:'Неизвестный регион.'},404);
    if (!regions.has(region)) return unavailable();
    const raw = await boundedJson(region+'/routes.json',524288);
    if (!Array.isArray(raw)) return unavailable();
    const query = normalize((url.searchParams.get('query') || '').slice(0,100));
    const routes = raw.slice(0,2000).map(x=>routeLabel(x,region)).filter(Boolean)
      .filter(x=>!query || normalize(x.number+' '+x.name).includes(query))
      .sort((a,b)=>Number(normalize(b.number)===query)-Number(normalize(a.number)===query));
    return result({routes:routes.slice(0,35)});
  }
  if (path === '/transport/departures' || path.startsWith('/transport/routes/')) {
    const departures = path === '/transport/departures';
    let id;
    try { id = departures ? url.searchParams.get('routeId') : decodeURIComponent(path.slice('/transport/routes/'.length)); }
    catch { return result({error:'Маршрут не найден.'},404); }
    const match = routePattern.exec(id);
    if (!match) return result({error:'Маршрут не найден.'},404);
    const [,,key] = match, region = match[1];
    if (!regions.has(region)) return unavailable();
    const info = regions.get(region);
    const dateParams = departures ? url.searchParams.getAll('date') : [];
    const date = dateParams[0];
    if (dateParams.length > 1 || (dateParams.length && !validDate(date))) {
      return result({error:'Укажи существующую дату в формате ГГГГ-ММ-ДД.'},400);
    }
    if (date && (date < info.from || date > info.through)) {
      return result({error:'На выбранную дату нет проверенного расписания.', date, ...scheduleBounds(info)},422);
    }
    const detail = await boundedJson(region+'/'+key+'.json',2097152);
    const route = routeLabel(detail?.route,region);
    if (!route || route.id !== id || !Array.isArray(detail?.stops)) return result({error:'Маршрут не найден.'},404);
    const stopId = url.searchParams.get('stopId') || '';
    const directionId = url.searchParams.get('directionId') || '';
    if (departures) {
      if (!stopPattern.test(stopId) || !directionPattern.test(directionId)) return result({error:'Выбери остановку и направление.'},400);
      const stop = detail.stops.find(s=>s.id===stopId);
      const direction = stop?.directions?.find(d=>d.id===directionId);
      if (!direction || !Array.isArray(direction.times)) return result({error:'Нет такой остановки или направления.'},404);
      if (date) {
        const rows = direction.times.length <= maxDirectionTimes ?
          departuresForDay(direction.times,date,info.timezone) : null;
        if (!rows) return result({error:'Не удалось загрузить полный список отправлений за день.'},503);
        return result({departures:rows,date,...scheduleBounds(info),sourceUrl:info.sourceUrl});
      }
      const localClock = clockAt(now,info.timezone);
      const nowLocal = localClock.date+'T'+localClock.time;
      const output = [...new Set(direction.times.slice(0,maxDirectionTimes)
        .filter(s=>typeof s==='string' && s>=nowLocal && s.slice(0,10)<=info.through).slice(0,40)
        .map(s=>departTime(s,info.timezone)))]
        .filter(time=>time && Date.parse(time)>=now).sort((a,b)=>Date.parse(a)-Date.parse(b))
        .slice(0,12).map(time=>({time}));
      return result({departures:output, ...scheduleBounds(info), sourceUrl:info.sourceUrl});
    }
    const stops = detail.stops.slice(0,400).filter(s=>stopPattern.test(s.id) && label(s.name) && Array.isArray(s.directions))
      .map(s=>({id:s.id,name:label(s.name),directions:s.directions.filter(d=>directionPattern.test(d.id) && label(d.name))
        .map(d=>({id:d.id,name:label(d.name)}))})).filter(s=>s.directions.length);
    return result({route,stops,...scheduleBounds(info),sourceUrl:info.sourceUrl});
  }
  return result({error:'Not found'},404);
}
