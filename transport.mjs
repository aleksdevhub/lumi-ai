const text = (value, limit) => typeof value === 'string' ? value.trim().slice(0,limit) : '';
const id = value => typeof value === 'string' && value.length <= 160 && value.trim() === value ? value : '';
const validNumber = value => /^[\p{L}\p{N}]+(?:[- ][\p{L}\p{N}]+)*$/u.test(value);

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

function normalizeRegion(row) {
  const regionId=id(row?.id), name=text(row?.name,100);
  if (!regionId || !name || typeof row.available !== 'boolean') return null;
  let sourceUrl='';
  try {
    const url=new URL(row.sourceUrl);
    if(url.protocol==='https:' && !url.username && !url.password)sourceUrl=url.href;
  } catch {}
  return {id:regionId,name,sourceUrl,available:row.available};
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
      return {stops:uniqueItems(data.stops, normalizeStop, 300)};
    },
    async departures(region, routeId, stopId, directionId) {
      if (![region,routeId,stopId,directionId].every(id)) throw Error('Invalid route selection');
      const data = await get('/departures',{region,routeId,stopId,directionId});
      const timezone = text(data.timezone, 64);
      if (!timezone || !Array.isArray(data.departures)) throw Error('Invalid schedule');
      new Intl.DateTimeFormat('ru-RU',{timeZone:timezone});
      if (data.departures.some(row => typeof row?.time !== 'string' ||
            !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(row.time) ||
            !Number.isFinite(Date.parse(row.time)))) throw Error('Invalid departure times');
      return {times:data.departures.map(row => Date.parse(row.time)),timezone};
    },
  };
}

export function upcomingTransportTimes(times, timezone, now = Date.now()) {
  const formatTime = new Intl.DateTimeFormat('ru-RU',{timeZone:timezone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const formatDay = new Intl.DateTimeFormat('ru-RU',{timeZone:timezone,day:'numeric',month:'short'});
  const today = formatDay.format(now);
  return [...new Set(times.filter(value => Number.isFinite(value) && value >= now))].sort((a,b) => a-b).slice(0,6)
    .map(time => ({time,day:formatDay.format(time) === today ? '' : formatDay.format(time),clock:formatTime.format(time)}));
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
  const regionInput=$('region'), regionStatus=$('region-status'), regionRetry=$('region-retry'), source=$('source');
  const searchButton=form.querySelector('button[type="submit"]');
  let generation = 0, selectedRoute = null, stops = [], departures = null;
  let regions=null, regionLoading=false;
  const currentRegion = () => regions?.find(row=>row.id === regionInput.value);
  const preferenceKey = favorites.available ? 'lumi:transport-region:' + account : null;
  function showRegion(next) {
    ++generation;
    reset();
    field.disabled=searchButton.disabled=!next?.available;
    source.hidden=!next?.sourceUrl;
    if(next?.sourceUrl)source.href=next.sourceUrl;
    else source.removeAttribute('href');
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
    scheduleStatus.textContent=''; message('');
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
  function renderTimes() {
    if (!departures) return;
    const upcoming=upcomingTransportTimes(departures.times,departures.timezone);
    times.replaceChildren(...upcoming.map(row=>{
      const li=document.createElement('li'), time=document.createElement('time');
      time.dateTime=new Date(row.time).toISOString();
      time.textContent=row.clock;
      li.append(time);
      if(row.day){const date=document.createElement('small');date.textContent=row.day;li.append(date);}
      return li;
    }));
    scheduleStatus.textContent=upcoming.length?'':'Ближайших отправлений в расписании нет.';
  }
  async function loadSchedule() {
    const ticket=++generation, current=currentSelection();
    departures=null; times.replaceChildren(); renderSave();
    schedule.hidden=!current;
    if (!current) return;
    refresh.disabled=true;
    scheduleStatus.textContent='Загружаю расписание…';
    try {
      const fresh=await api.departures(current.region,current.route.id,current.stopId,current.directionId);
      if(ticket!==generation)return;
      departures=fresh;renderTimes();
    } catch {
      if(ticket!==generation)return;
      scheduleStatus.textContent='Расписание пока недоступно. Попробуй обновить.';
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
      if(!routes.length){message('Маршрут не найден в базе расписаний. Проверь номер.');return;}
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
