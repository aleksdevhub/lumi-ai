// One-date reference, not a carrier-confirmed or ongoing timetable.
// Only independently cross-checked factual departure clocks, no scraped content.
const day = '2026-12-04';
const timezone = 'Europe/Moscow';
const begins = Date.parse(day+'T00:00:00+03:00');
const expires = begins + 86400000;
export const referenceRegionId = 'moscow-oblast';
const routeId = referenceRegionId+':b54df735455f8244a5fa';
const stopId = '320e8d4a0afd2572a045';
const directionId = 'af08c4fa893636d4faae';
const urls = [
  'https://domodedovo.busmo.ru/a-31s/',
  'https://goonbus.ru/domodedovo/stanciya-domodedovo-bor',
];
const times = '04:40 05:45 06:10 06:30 07:05 07:35 08:15 09:05 09:50 10:30 11:10 12:10 12:40 13:20 14:05 14:45 15:45 16:10 16:40 17:20 18:10 18:32 18:55 20:10 22:10 23:50'.split(' ');
const routeName = 'Станция Домодедово → д/о «Бор»';

function metadata() {
  return {reference:true, checkedDate:day, serviceFrom:day, serviceThrough:day, timezone,
    referenceScope:'Только №31 • '+routeName,sourceUrl:urls[0],sourceUrls:[...urls]};
}
const route = () => ({id:routeId, number:'31', name:routeName, region:referenceRegionId, ...metadata()});
const answer = (body,status=200) => ({body,status});
const active = now => now>=begins && now<expires;
const normalize = value => String(value || '').toLowerCase().replaceAll('ё','е').trim();
function dateValid(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const stamp=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10)===value;
}

export function referenceRegion(now) {
  return active(now) ? {id:referenceRegionId,name:'Московская область',available:true,...metadata()} : null;
}

export function referenceResponse(url,now) {
  if (!active(now)) return null;
  const path = url.pathname, params = url.searchParams;
  if (path === '/transport/routes' && params.get('region')===referenceRegionId) {
    const query=normalize(params.get('query')).slice(0,100).replace(/^№\s*/,'');
    const matches=!query || normalize('31 '+routeName+' Домодедово Бор').includes(query);
    return answer({routes:matches?[route()]:[],...metadata()});
  }
  if (path.startsWith('/transport/routes/')) {
    let candidate;
    try {candidate=decodeURIComponent(path.slice('/transport/routes/'.length));}
    catch {return null;}
    return candidate===routeId ? answer({route:route(), stops:[
      {id:stopId,name:'Станция Домодедово',directions:[{id:directionId,name:'д/о «Бор»'}]},
    ],...metadata()}) : null;
  }
  if (path !== '/transport/departures' || params.get('routeId')!==routeId) return null;
  if (params.get('stopId')!==stopId || params.get('directionId')!==directionId) {
    return answer({error:'Нет такой остановки или направления.',...metadata()},404);
  }
  const dates=params.getAll('date'), requested=dates[0];
  if (dates.length>1 || (dates.length && !dateValid(requested))) {
    return answer({error:'Укажи существующую дату в формате ГГГГ-ММ-ДД.',...metadata()},400);
  }
  if (requested && requested!==day) {
    return answer({error:'Справочное расписание доступно только на 4 декабря 2026 г.',date:requested,...metadata()},422);
  }
  const rows=times.map(clock=>({time:day+'T'+clock+':00+03:00'}));
  return answer({departures:requested ? rows : rows.filter(x=>Date.parse(x.time)>=now).slice(0,12),date:day,...metadata()});
}
