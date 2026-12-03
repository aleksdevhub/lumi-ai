const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0,limit) : '';
const id = value => typeof value === 'string' && value.length <= 160 && value.trim() === value ? value : '';
const validNumber = value => /^[\p{L}\p{N}]+(?:[- ][\p{L}\p{N}]+)*$/u.test(value);

export function validTransportDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const time=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value;
}

function readTimezone(value) {
  const zone=text(value,64);
  if (!zone) return '';
  try {new Intl.DateTimeFormat('ru-RU',{timeZone:zone});return zone;}
  catch {return '';}
}

const regionDateFormatter = timezone => new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'});
function formatDate(formatter, instant) {
  const parts=Object.fromEntries(formatter.formatToParts(instant).map(part=>[part.type,part.value]));
  return parts.year+'-'+parts.month+'-'+parts.day;
}
export function transportDate(timezone, instant=Date.now()) {
  return formatDate(regionDateFormatter(timezone),instant);
}
function nextDate(value) {
  return new Date(Date.parse(value+'T00:00:00Z')+86400000).toISOString().slice(0,10);
}
function serviceBounds(data) {
  const from=validTransportDate(data?.serviceFrom)?data.serviceFrom:'';
  const through=validTransportDate(data?.serviceThrough)?data.serviceThrough:'';
  return from && through && from>through ? {from:'',through:''} : {from,through};
}
const inBounds=(date,{from,through})=>validTransportDate(date) && (!from || date>=from) && (!through || date<=through);
const readableDate=value=>validTransportDate(value) ? value.split('-').reverse().join('.') : '';
const transportRange=({from,through})=>from && through ? 'В источнике есть расписание с '+readableDate(from)+' по '+readableDate(through)+'.' :
  through ? 'В источнике есть расписание до '+readableDate(through)+'.' : from ? 'В источнике есть расписание с '+readableDate(from)+'.' : '';

export function normalizeTransportQuery(value) {
  const result = text(value, 16);
  return result && validNumber(result) ? result : '';
}

function normalizeRoute(row) {
  const routeId = id(row?.id), number = text(row?.number, 18);
  return routeId && number ? {id:routeId, number, name:text(row?.name, 150)} : null;
}

function uniqueItems(rows, normalize, limit) {
  if (!Array.isArray(rows)) throw Error('Transport data unavailable');
  const unique = new Map();
  for (const raw of rows.slice(0,limit)) {
    const row = normalize(raw);
    if (row && !unique.has(row.id)) unique.set(row.id, row);
  }
  if (rows.length && !unique.size) throw Error('Transport data unavailable');
  return [...unique.values()];
}

function publicSource(value) {
  if(typeof value !== 'string' || value.length > 2000)return '';
  try {
    const url=new URL(value);
    if(url.protocol !== 'https:' || url.username || url.password)return '';
    url.hash='';
    return url.href;
  } catch {return '';}
}

export function transportReference(row) {
  if(row?.reference !== true)return null;
  const sourceUrls=Array.isArray(row.sourceUrls) ? [...new Set(row.sourceUrls.slice(0,8).map(publicSource).filter(Boolean))].slice(0,2) : [];
  return {checkedDate:validTransportDate(row.checkedDate)?row.checkedDate:'', sourceUrls, scope:text(row.referenceScope,150)};
}

export function transportReferenceLabel(reference) {
  if(!reference)return '';
  const date=reference.checkedDate && new Intl.DateTimeFormat('ru-RU',{timeZone:'UTC',day:'numeric',month:'long'}).format(Date.parse(reference.checkedDate+'T00:00:00Z'));
  const detail=reference.sourceUrls.length===2 && date ? ' · сопоставлено по двум открытым таблицам '+date : '';
  return 'Справочное расписание'+detail+' · не подтверждено перевозчиком';
}

function normalizeRegion(row) {
  const regionId=id(row?.id), name=text(row?.name,100);
  if (!regionId || !name || typeof row.available !== 'boolean') return null;
  const timezone=readTimezone(row.timezone);
  const reference=transportReference(row);
  return {id:regionId,name,sourceUrl:publicSource(row.sourceUrl),available:row.available && Boolean(timezone),timezone,bounds:serviceBounds(row),
    ...(reference && {reference})};
}

const normalizeDirection = row => id(row?.id) && text(row?.name, 150) ?
  {id:id(row.id), name:text(row.name, 150)} : null;

function normalizeStop(row) {
  const stopId = id(row?.id), name = text(row?.name, 150);
  if (!stopId || !name || !Array.isArray(row?.directions) || !row.directions.length) return null;
  return {id:stopId, name, directions:uniqueItems(row.directions, normalizeDirection, 20)};
}

export function createTransportApi({endpoint, fetch: request = globalThis.fetch} = {}) {
  async function get(path, search = {}) {
    if (!endpoint) throw Error('Transport API unavailable');
    const url = new URL(endpoint.replace(/\/$/,'') + '/transport' + path);
    for (const [key,value] of Object.entries(search)) url.searchParams.set(key,value);
    const response = await request(url,{
      credentials:'omit', cache:'no-store', signal:globalThis.AbortSignal?.timeout?.(9000),
    });
    if (response.status === 422) {
      let bounds={from:'',through:''};
      try {bounds=serviceBounds(await response.json());} catch {}
      throw Object.assign(Error('Date outside available schedule'),{code:'schedule-range',bounds});
    }
    if (!response.ok) throw Error('Transport data unavailable');
    return await response.json();
  }
  return {
    async regions() {
      const data = await get('/regions');
      return uniqueItems(data.regions, normalizeRegion, 120);
    },
    async routes(region, query) {
      const normalized = normalizeTransportQuery(query);
      if (!id(region) || !normalized) throw Error('Enter a route number');
      const data = await get('/routes', {region,query:normalized});
      return uniqueItems(data.routes, normalizeRoute, 40);
    },
    async route(region, routeId) {
      if (!id(region) || !id(routeId)) throw Error('Invalid route');
      const data = await get('/routes/' + encodeURIComponent(routeId), {region});
      if (normalizeRoute(data.route)?.id !== routeId) throw Error('Invalid route details');
      return {stops:uniqueItems(data.stops, normalizeStop, 300),bounds:serviceBounds(data)};
    },
    async departures(region, routeId, stopId, directionId, date) {
      if (![region,routeId,stopId,directionId].every(id) || !validTransportDate(date)) throw Error('Invalid route selection');
      const data = await get('/departures',{region,routeId,stopId,directionId,date});
      const timezone = readTimezone(data.timezone);
      if (data.date !== date || !timezone || !Array.isArray(data.departures)) throw Error('Invalid schedule');
      if (data.departures.some(row => typeof row?.time !== 'string' ||
            !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(row.time) ||
            !Number.isFinite(Date.parse(row.time)))) throw Error('Invalid departure times');
      const times=data.departures.map(row => Date.parse(row.time));
      const format=regionDateFormatter(timezone);
      if (times.some(time => formatDate(format,time) !== date)) throw Error('Departure outside selected day');
      const reference=transportReference(data);
      return {times,timezone,date,bounds:serviceBounds(data),...(reference && {reference}),
        ...(data.reference===false && {reference:null})};
    },
  };
}

export function fullDayTransportTimes(times, timezone) {
  const formatTime = new Intl.DateTimeFormat('ru-RU',{timeZone:timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  return times.filter(Number.isFinite).sort((a,b) => a-b).map(time => ({time,clock:formatTime.format(time)}));
}

function normalizeFavorite(row) {
  const route = normalizeRoute(row?.route), stopId = id(row?.stopId), directionId = id(row?.directionId);
  const stopName = text(row?.stopName,150), directionName = text(row?.directionName,150);
  const region = id(row?.region), regionName = text(row?.regionName,100);
  if (!(region && regionName && route && stopId && directionId && stopName && directionName)) return null;
  return {region,regionName,route,stopId,directionId,stopName,directionName};
}
const favoriteKey = row => JSON.stringify([row.region,row.route.id,row.stopId,row.directionId]);
export function transportFavorites({storage, account}) {
  const key = /^\d{1,20}$/.test(String(account ?? '')) ? 'lumi:transport-favorites:' + account : null;
  function read() {
    if (!key) return [];
    try {
      const rows = JSON.parse(storage.getItem(key) || '[]');
      return Array.isArray(rows) ? rows.slice(0,24).map(normalizeFavorite).filter(Boolean) : [];
    } catch { return []; }
  }
  return {
    available:Boolean(key),read,
    has(selection) { return read().some(row => favoriteKey(row) === favoriteKey(selection)); },
    toggle(selection) {
      const row = normalizeFavorite(selection);
      if (!key || !row) throw Error('Favorites unavailable');
      const rows = read();
      const others = rows.filter(entry => favoriteKey(entry) !== favoriteKey(row));
      const add = rows.length === others.length;
      storage.setItem(key,JSON.stringify(add ? [row,...others].slice(0,24) : others));
      return add;
    },
  };
}

export function mountTransport({root, endpoint, storage, account, toast = () => {}}) {
  const api = createTransportApi({endpoint});
  const favorites = transportFavorites({storage,account});
  const $ = name => root.querySelector('#transport-' + name);
  const form = $('form'), field = $('query'), results = $('routes'), status = $('status');
  const selection = $('selection'), stopInput = $('stop'), directionInput = $('direction');
  const schedule = $('schedule'), scheduleStatus = $('schedule-status'), times = $('times');
  const refresh = $('refresh'), save = $('save'), favoritesView = $('favorites-view'), saved = $('favorites');
  const dateInput=$('date'), todayButton=$('today'), tomorrowButton=$('tomorrow'), coverage=$('coverage');
  let chosenDate='', bounds={from:'',through:''};
  const regionInput=$('region'), regionStatus=$('region-status'), regionRetry=$('region-retry'), source=$('source');
  const regionReference=$('region-reference'), scheduleReference=$('schedule-reference'), scheduleSources=$('schedule-sources');
  const searchButton=form.querySelector('button[type="submit"]');
  let generation = 0, selectedRoute = null, stops = [], departures = null;
  let regions=null, regionLoading=false;
  const currentRegion = () => regions?.find(row=>row.id === regionInput.value);
  const preferenceKey = favorites.available ? 'lumi:transport-region:' + account : null;
  function showRegion(next) {
    ++generation;
    reset();
    chosenDate=next?.available ? transportDate(next.timezone) : '';
    field.disabled=searchButton.disabled=!next?.available;
    const reference=next?.available ? next.reference : null;
    source.hidden=!next?.sourceUrl || Boolean(reference);
    if(next?.sourceUrl && !reference)source.href=next.sourceUrl;
    else source.removeAttribute('href');
    renderReference(regionReference,reference,true);
    regionStatus.textContent=next && !next.available ? 'В LUMI пока нет подтверждённого расписания для этого региона.' : '';
    if(preferenceKey && next)try{storage.setItem(preferenceKey,next.id);}catch{}
  }
  async function loadRegions() {
    if(regions !== null || regionLoading)return;
    regionLoading=true;regionInput.disabled=true;regionRetry.hidden=true;
    regionStatus.textContent='Загружаю список регионов…';
    try {
      regions=await api.regions();
      let active='';
      if(preferenceKey)try{active=storage.getItem(preferenceKey)||'';}catch{}
      pickOptions(regionInput,'Выбери город или регион',regions,active);
      regionInput.disabled=!regions.length;
      showRegion(currentRegion());
      if(!regions.length)regionStatus.textContent='Подключённых регионов пока нет.';
    } catch { regionStatus.textContent='Список регионов пока недоступен.';regionRetry.hidden=false; }
    finally { regionLoading=false; }
  }

  function pickOptions(select, label, rows, selected) {
    select.replaceChildren(new Option(label,''));
    for (const row of rows) select.add(new Option(row.name,row.id));
    if (rows.some(row => row.id === selected)) select.value = selected;
    else if (rows.length === 1) select.value = rows[0].id;
  }
  function selectedStop() { return stops.find(row => row.id === stopInput.value); }
  function currentSelection() {
    const stop = selectedStop();
    const direction = stop?.directions.find(row => row.id === directionInput.value);
    const region=currentRegion();
    return selectedRoute && region?.available && stop && direction ?
      {region:region.id,regionName:region.name,route:selectedRoute,stopId:stop.id,stopName:stop.name,directionId:direction.id,directionName:direction.name} : null;
  }
  function action(label, detail, onClick) {
    const btn = document.createElement('button');
    btn.type='button';
    const title=document.createElement('strong');
    title.textContent=label;
    btn.append(title);
    if (detail) {
      const small=document.createElement('small');small.textContent=detail;btn.append(small);
    }
    btn.onclick=onClick;
    return btn;
  }
  function message(value) { status.textContent=value; }
  function reset() {
    selectedRoute = null; stops = []; departures = null;
    selection.hidden = true; schedule.hidden = true;
    results.replaceChildren(); times.replaceChildren();
    bounds=currentRegion()?.bounds || {from:'',through:''}; coverage.textContent='';
    scheduleStatus.textContent=''; message('');
  }
  function renderReference(container,reference,region=false) {
    container.hidden=!reference;
    container.replaceChildren();
    if(!reference)return;
    const label=document.createElement('p');
    label.textContent=transportReferenceLabel(reference);
    container.append(label);
    if(region){
      const scope=document.createElement('p');
      scope.textContent=reference.scope ? 'Пилот: '+reference.scope+'.' : 'Доступны только отдельные маршруты и даты, не весь регион.';
      container.append(scope);
    }
  }
  function renderReferenceSources(reference) {
    scheduleSources.hidden=!reference?.sourceUrls.length;
    scheduleSources.replaceChildren();
    if(!reference)return;
    for(const url of reference.sourceUrls){
      const item=document.createElement('li'), link=document.createElement('a');
      link.href=url;link.target='_blank';link.rel='noopener noreferrer';
      link.textContent='Таблица '+(scheduleSources.childElementCount+1)+' · '+new URL(url).hostname+' ↗';
      item.append(link);scheduleSources.append(item);
    }
  }
  function renderFavorites() {
    const list = favorites.read();
    favoritesView.hidden = !list.length;
    saved.replaceChildren(...list.map(row => {
      const container=document.createElement('li');
      const open=action(row.route.number+' · '+row.regionName,row.stopName+' → '+row.directionName,()=>{
        const option=regions?.find(region=>region.id===row.region);
        if(!option){toast('Регион этого маршрута пока недоступен.');return;}
        regionInput.value=option.id;
        showRegion(option);
        if(option.available)openRoute(row.route,row);
      });
      const remove=action('×','',()=>{
        try {favorites.toggle(row);renderFavorites();renderSave();}
        catch {toast('Не удалось удалить маршрут из избранного.');}
      });
      remove.setAttribute('aria-label','Убрать из избранного: '+row.route.number+', '+row.stopName+', '+row.directionName);
      container.append(open,remove);
      return container;
    }));
  }
  function renderSave() {
    const current=currentSelection();
    save.hidden=!favorites.available || !current;
    if (save.hidden) return;
    const liked=favorites.has(current);
    save.textContent=liked?'★ В избранном':'☆ В избранное';
    save.setAttribute('aria-pressed',String(liked));
  }
  function renderDates() {
    const region=currentRegion();
    if (!region?.available) return;
    const today=transportDate(region.timezone), tomorrow=nextDate(today);
    dateInput.min=bounds.from;
    dateInput.max=bounds.through;
    dateInput.value=chosenDate;
    todayButton.disabled=!inBounds(today,bounds);
    tomorrowButton.disabled=!inBounds(tomorrow,bounds);
    todayButton.setAttribute('aria-pressed',String(chosenDate===today));
    tomorrowButton.setAttribute('aria-pressed',String(chosenDate===tomorrow));
    coverage.textContent=transportRange(bounds);
  }
  function selectDate(date) {
    chosenDate=date;
    loadSchedule();
  }
  function renderTimes() {
    if (!departures) return;
    const reference=departures.reference === undefined ? currentRegion()?.reference : departures.reference;
    renderReference(scheduleReference,reference);
    renderReferenceSources(reference);
    const day=fullDayTransportTimes(departures.times,departures.timezone);
    const fragment=document.createDocumentFragment();
    for(const row of day){
      const li=document.createElement('li'), time=document.createElement('time');
      time.dateTime=new Date(row.time).toISOString();
      time.textContent=row.clock;
      li.append(time);
      fragment.append(li);
    }
    times.replaceChildren(fragment);
    scheduleStatus.textContent=day.length ? '' : 'На эту дату отправлений по расписанию нет.';
  }
  async function loadSchedule() {
    const ticket=++generation, current=currentSelection();
    departures=null; times.replaceChildren(); renderSave();
    renderReference(scheduleReference,null);
    renderReferenceSources(null);
    schedule.hidden=!current;
    if (!current) return;
    renderDates();
    refresh.disabled=true;
    if (!inBounds(chosenDate,bounds)) {
      scheduleStatus.textContent=chosenDate ? 'На эту дату источник не предоставляет расписание. Выбери другую дату.' : 'Выбери дату для поиска.';
      return;
    }
    scheduleStatus.textContent='Загружаю расписание на весь день…';
    try {
      const fresh=await api.departures(current.region,current.route.id,current.stopId,current.directionId,chosenDate);
      if(ticket!==generation)return;
      if(fresh.bounds.from || fresh.bounds.through){bounds=fresh.bounds;renderDates();}
      departures=fresh;renderTimes();
    } catch (error) {
      if(ticket!==generation)return;
      if(error.code==='schedule-range'){
        if(error.bounds.from || error.bounds.through){bounds=error.bounds;renderDates();}
        scheduleStatus.textContent='На эту дату источник не предоставляет расписание. Выбери другую дату.';
      } else {
        scheduleStatus.textContent='Расписание пока недоступно. Попробуй обновить.';
      }
    } finally { if(ticket===generation)refresh.disabled=false; }
  }
  function chooseStop(selectedDirection) {
    pickOptions(directionInput,'Выбери направление',selectedStop()?.directions || [],selectedDirection);
    directionInput.disabled=!selectedStop();
    loadSchedule();
  }
  async function openRoute(route, favorite) {
    const region=currentRegion();
    if(!region?.available)return;
    const ticket=++generation;
    reset();
    field.value=route.number;
    message('Загружаю остановки…');
    try {
      const data=await api.route(region.id,route.id);
      if(ticket!==generation)return;
      if(!data.stops.length) {message('Для этого маршрута остановки пока недоступны.');return;}
      selectedRoute=route;stops=data.stops;
      if(data.bounds.from || data.bounds.through)bounds=data.bounds;
      $('route-title').textContent=route.number+(route.name?' · '+route.name:'');
      pickOptions(stopInput,'Выбери остановку',stops,favorite?.stopId);
      selection.hidden=false;message('');
      chooseStop(favorite?.directionId);
      if (favorite && (stopInput.value!==favorite.stopId || directionInput.value!==favorite.directionId)) {
        message('Сохранённая остановка или направление изменились. Проверь выбор.');
      }
    } catch {if(ticket===generation)message('Не удалось загрузить остановки. Попробуй поиск ещё раз.');}
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const region=currentRegion();
    if(!region?.available)return;
    const query=normalizeTransportQuery(field.value);
    if(!query){message('Введи номер маршрута, например 123 или м1.');return;}
    const ticket=++generation;
    reset();message('Ищу маршрут…');
    try {
      const routes=await api.routes(region.id,query);
      if(ticket!==generation)return;
      if(!routes.length){message(region.reference ? 'Для этого номера в LUMI пока нет справочного расписания.' : 'Маршрут не найден в базе расписаний. Проверь номер.');return;}
      message('');
      if(routes.length===1){openRoute(routes[0]);return;}
      results.replaceChildren(...routes.map(route=>{
        const li=document.createElement('li');li.append(action(route.number,route.name,()=>openRoute(route)));
        return li;
      }));
      message('Выбери маршрут из списка.');
    } catch {if(ticket===generation)message('Поиск по расписанию пока недоступен. Попробуй позже.');}
  });
  regionInput.onchange=()=>showRegion(currentRegion());
  regionRetry.onclick=loadRegions;
  stopInput.onchange=()=>chooseStop();
  directionInput.onchange=loadSchedule;
  refresh.onclick=loadSchedule;
  dateInput.onchange=()=>selectDate(dateInput.value);
  todayButton.onclick=()=>selectDate(transportDate(currentRegion().timezone));
  tomorrowButton.onclick=()=>selectDate(nextDate(transportDate(currentRegion().timezone)));
  save.onclick=()=>{
    const current=currentSelection();if(!current)return;
    try {
      const added=favorites.toggle(current);renderFavorites();renderSave();
      toast(added?'Маршрут добавлен в избранное.':'Маршрут удалён из избранного.');
    } catch {toast('Не удалось изменить избранное на устройстве.');}
  };
  renderFavorites();
  return {show(){loadRegions();renderFavorites();renderTimes();}};
}
