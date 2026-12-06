import {zeroViewport} from './zero-viewport.mjs?v=1';
import {requestChat} from './chat-transport.mjs?v=1';
import {mountTransport} from './transport.mjs?v=3';
import {createNewsMarks, newsMarkLimit, newsMarkUrl, pendingBookmark} from './news-marks.mjs?v=2';
import {copyReplyText, createReplyRatings} from './reply-actions.mjs?v=2';
import {createFeedbackClient} from './feedback-client.mjs?v=1';
import {createNeuralReplySpeech} from './reply-neural.mjs?v=1';
import {newsImageUrl} from './news-media.mjs?v=2';
import {newsSourceLimit, newsSourceCatalog, connectedNewsSource, normalizeNewsSource, createNewsSourcePreferences, mergePersonalNews} from './news-sources.mjs?v=1';
import {weatherRequest, imageRequest} from './intents.mjs?v=nova-reliability-1';
import {normalizePersonalMemory, personalMemoryEntryLimit, personalMemoryKey, personalMemoryLimit, rememberRequest} from './personal-memory.mjs?v=1';
import {communicationStyles, dailyTopicLimit, normalizeDailyTopics, normalizePersonality, replyLanguages} from './assistant-settings.mjs?v=1';
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const tg = window.Telegram?.WebApp; tg?.ready(); tg?.expand();
  const API_ENDPOINT=window.LUMI_API_URL||'';
  const iconPaths={bus:'<rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 10h16M7 18v3m10-3v3M8 14h.01M16 14h.01"/>',shortcut:'<rect x="4" y="3" width="16" height="18" rx="4"/><path d="M8 12h8m-4-4v8"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2.2 2.2m9.6 9.6L19 19M5 19l2.2-2.2m9.6-9.6L19 5"/><circle cx="12" cy="12" r="7"/>',home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',chat:'<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8A8.5 8.5 0 0 1 8.7 4a8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8z"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3L19 5"/>',map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15m6-12v15"/>',note:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8m-8 4h8"/>',news:'<path d="M4 4h16v16H4z"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5m4-1v5l3 2"/>',mic:'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/>',send:'<path d="M12 19V5m-7 7 7-7 7 7"/>',arrow:'<path d="M7 17 17 7M7 7h10v10"/>',spark:'<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2z"/><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2z"/>',search:'<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>'};
  Object.assign(iconPaths, {
    copy: '<rect x="3" y="7" width="13" height="14" rx="3"/><path d="M8 7V6a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3h-2"/>',
    speaker: '<path d="M11 5 6 9H3v6h3l5 4V5ZM15 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    up: '<path d="M7 10v10H3V10h4Zm0 10h10.3a2 2 0 0 0 2-1.6l1.5-6a2 2 0 0 0-2-2.4H15V6a2 2 0 0 0-2-2l-1 4-5 5"/>',
    down: '<g transform="rotate(180 12 12)"><path d="M7 10v10H3V10h4Zm0 10h10.3a2 2 0 0 0 2-1.6l1.5-6a2 2 0 0 0-2-2.4H15V6a2 2 0 0 0-2-2l-1 4-5 5"/></g>',
    moon: '<path d="M20.9 13.3A9 9 0 0 1 10.7 3.1a9 9 0 1 0 10.2 10.2Z"/>',
    weather: '<path d="M7 18h11a4 4 0 0 0 0-8h-1.5a5 5 0 0 0-9.6 1.1A3.5 3.5 0 0 0 7 18Z"/>',
    forward: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
    bookmark: '<path d="M6 4h12v17l-6-4-6 4z"/>',
    heart: '<path d="M20.8 8.6c0 3.4-3.4 6.3-8.8 10.1C6.6 14.9 3.2 12 3.2 8.6a4.4 4.4 0 0 1 8.8-1 4.4 4.4 0 0 1 8.8 1z"/>',
    edit: '<path d="m14 5 5 5M4 20l5-1L20 8l-5-5L4 14z"/>',
  });
  function svgIcon(name){return `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${iconPaths[name]||iconPaths.spark}</svg>`}
  function setIcon(el,name){if(el)el.innerHTML=svgIcon(name)}
  $$('[data-icon]').forEach(element => setIcon(element, element.dataset.icon));
  setIcon($('.send'),'send');setIcon($('.voice'),'mic');
  const storage = { read(k, fallback=[]) { try { return JSON.parse(localStorage.getItem('lumi:'+k)) ?? fallback; } catch { return fallback; } }, write(k,v) { localStorage.setItem('lumi:'+k,JSON.stringify(v)); } };
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  const themeOptions = $('#theme-options');
  const themeModes = ['light', 'dark', 'auto'];
  const palettes = ['lava', 'deep-forest', 'ink-midnight', 'retro-terminal'];
  const themeRoot = document.documentElement;
  const validMode = mode => themeModes.includes(mode) ? mode : 'light';
  const validPalette = palette => palettes.includes(palette) ? palette : 'lava';
  let themeMode = validMode(themeRoot.dataset.themeMode);
  let palette = validPalette(themeRoot.dataset.palette);
  function applyTheme() {
    const isLight = themeMode === 'auto' ? !systemTheme.matches : themeMode === 'light';
    themeRoot.dataset.themeMode = themeMode;
    themeRoot.dataset.theme = isLight ? 'light' : 'dark';
    themeRoot.dataset.palette = palette;
    themeOptions.querySelector('[value="' + themeMode + '"]').checked = true;
    setIcon($('#quick-theme span'), isLight ? 'moon' : 'sun');
    const background = getComputedStyle(themeRoot).getPropertyValue('--paper').trim();
    $('meta[name="theme-color"]').content = background;
    try {
      tg?.setHeaderColor(background);
      tg?.setBackgroundColor(background);
      tg?.setBottomBarColor?.(background);
    } catch {}
  }
  function setTheme(mode) {
    themeMode = validMode(mode);
    applyTheme();
    try { localStorage.setItem('lumi:theme', themeMode); }
    catch { toast('Не удалось сохранить тему на устройстве'); }
  }
  applyTheme();
  systemTheme.addEventListener('change', () => { if (themeMode === 'auto') applyTheme(); });
  themeOptions.addEventListener('change', event => setTheme(event.target.value));
  $('#quick-theme').onclick = () => setTheme(themeRoot.dataset.theme === 'light' ? 'dark' : 'light');
  const modelLabels = {'lumi-1': 'Lumi 1.0', 'lumi-flash': 'Lumi 1.1 Flash', 'lumi-nova': 'Lumi 1.2 Nova'};
  let selectedModel = storage.read('selectedModelV2', 'lumi-nova');
  if (!Object.hasOwn(modelLabels, selectedModel)) selectedModel = 'lumi-nova';
  const prefix = 'lumi:dialog:';
  const uid = () => crypto.randomUUID();
  const legacy = storage.read('messages');
  const legacyId = '00000000-0000-4000-8000-000000000001';
  function dialogMessages(id) { return storage.read('dialog:' + id); }
  function saveDialog(id, messages) { storage.write('dialog:' + id, messages.slice(-100)); }
  if (legacy.length) {
    if (!localStorage.getItem(prefix + legacyId)) {
      saveDialog(legacyId, legacy.map(m => ({...m, id: uid()})));
    }
    localStorage.removeItem('lumi:messages');
  }
  let dialogId = storage.read('activeDialog', null) || (legacy.length ? legacyId : uid());
  storage.write('activeDialog', dialogId);
  const pending = new Set();
  const drafts = new Map();
  const removedDialogs = new Set(storage.read('removedDialogs'));
  function dialogIds() {
    return Object.keys(localStorage).filter(key => key.startsWith(prefix)).map(key => key.slice(prefix.length)).filter(id => !removedDialogs.has(id));
  }
  function recentList(container, limit) {
    const query = container.id === 'recent-chats' ? ($('#recent-search')?.value || '').trim().toLocaleLowerCase('ru-RU') : '';
    container.replaceChildren();
    const rows = dialogIds().map(id => {
      const ms = dialogMessages(id);
      const first = ms.find(m => m.role === 'user');
      const title = storage.read('dialogTitles', {})[id] || first?.text || 'Фото';
      const matches = !query || title.toLocaleLowerCase('ru-RU').includes(query) || ms.some(message => String(message.text || '').toLocaleLowerCase('ru-RU').includes(query));
      return {id, title, at: ms.at(-1)?.at || 0, matches};
    }).filter(item => item.matches).sort((a,b) => b.at - a.at);
    const visibleRows = query ? rows : rows.slice(0, limit);
    let lastDate = '';
    for (const item of visibleRows) {
      if (container.id === 'recent-chats') {
        const itemDate = new Date(item.at);
        const today = new Date();
        const yesterday = new Date(today);
        yesterday.setDate(today.getDate() - 1);
        const dateKey = itemDate.toLocaleDateString('ru-RU');
        const todayKey = today.toLocaleDateString('ru-RU');
        const yesterdayKey = yesterday.toLocaleDateString('ru-RU');
        const dateLabel = dateKey === todayKey ? 'Сегодня' : dateKey === yesterdayKey ? 'Вчера' : itemDate.toLocaleDateString('ru-RU', {day:'numeric', month:'long'});
        if (dateLabel !== lastDate) {
          const heading = document.createElement('h4');
          heading.className = 'chat-date-heading';
          heading.textContent = dateLabel;
          container.append(heading);
          lastDate = dateLabel;
        }
      }
      const b = document.createElement('button');
      b.className = 'dialog-link';
      b.textContent = item.title;
      b.setAttribute('aria-current', String(dialogId === item.id));
      b.onclick = () => openDialog(item.id);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'dialog-remove icon-button';
      remove.setAttribute('aria-label', 'Удалить чат: ' + item.title);
      remove.title = 'Удалить чат';
      remove.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg>';
      remove.onclick = () => deleteDialog(item.id);
      const row = document.createElement('div');
      row.className = 'dialog-row';
      const rename = document.createElement('button');
      rename.type='button'; rename.className='zero-rename'; rename.textContent='⋯'; rename.title='Переименовать чат'; rename.setAttribute('aria-label','Переименовать чат');
      rename.onclick=()=>{ const value=prompt('Название чата',item.title); if(value?.trim()){const titles=storage.read('dialogTitles',{}); titles[item.id]=value.trim().slice(0,100); storage.write('dialogTitles',titles); recentList(container,limit);}};
      row.append(b, rename, remove);
      container.append(row);
    }
    if (!rows.length) {
      const empty = document.createElement('p');
      empty.className = 'sidebar-empty';
      empty.textContent = query ? 'Ничего не найдено.' : 'Здесь появятся твои чаты.';
      container.append(empty);
    }
  }
  function openDialog(id) {
    if (preparingPhoto || capture) return toast('Сначала закончи запись или подготовку вложения');
    if (id !== dialogId) {
      replySpeech.stop();
      drafts.set(dialogId, {text: input.value, photo: draftPhoto});
      dialogId = id;
      storage.write('activeDialog', id);
      input.value = drafts.get(id)?.text || '';
      showPhoto(drafts.get(id)?.photo || null);
      resizeInput();
      if (voicePanel.open) voicePanel.close();
      window.speechSynthesis?.cancel();
    }
    show('chat');
    renderChat();
    syncComposer();
  }
  function syncComposer() {
    input.disabled = pending.has(dialogId);
    $('.send').disabled = input.disabled;
    $('#attach-photo').disabled = preparingPhoto || input.disabled;
  }
  $$('[data-new-chat]').forEach(button => button.onclick = () => openDialog(dialogMessages(dialogId).length || input.value || draftPhoto ? uid() : dialogId));
  const date = new Date();
  function refreshEditorialDate() {
    const now = new Date();
    const hour = now.getHours();
    $('#home-salutation').textContent = hour < 6 ? 'Доброй ночи' : hour < 12 ? 'Доброе утро' : hour < 18 ? 'Добрый день' : 'Добрый вечер';
    const calendar = {day: 'numeric', month: 'long'};
    $('#home-date').textContent = 'Сегодня, ' + now.toLocaleDateString('ru-RU', calendar);
    $('#digest-date').textContent = now.toLocaleDateString('ru-RU', {...calendar, weekday: 'long'});
  }
  function updateConnectionLabel() {
    const label = $('#connection-label');
    label.textContent = navigator.onLine ? 'Online' : 'Offline';
    label.toggleAttribute('data-offline', !navigator.onLine);
  }
  refreshEditorialDate();
  updateConnectionLabel();
  window.addEventListener('online', updateConnectionLabel);
  window.addEventListener('offline', updateConnectionLabel);
  $('#day-long-date').textContent = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long'}).format(date).toUpperCase();
  const profileForm = $('#profile-form');
  const telegramId = tg?.initDataUnsafe?.user?.id;
  const personalityKey = 'personality:' + (personalMemoryKey(telegramId) ? String(telegramId) : 'guest');
  if (telegramId) {
    const idField = $('#profile-telegram-id');
    idField.value = String(telegramId);
    idField.closest('label').hidden = false;
  }
  function renderProfile() {
    const {name = '', city = ''} = storage.read('profile', {});
    const displayName = name || tg?.initDataUnsafe?.user?.first_name || '';
    $('#profile-display-name').value = displayName;
    $('#profile-age').value = storage.read('profile', {}).age || '';
    $('#home-title').textContent = displayName ? 'Привет, ' + displayName : 'Привет, я Lumi';
    $('#profile-city').value = city;
    $('#profile-name').textContent = displayName || 'Твой профиль';
    $('#profile-initial').textContent = (Array.from(displayName)[0] || 'L').toLocaleUpperCase('ru-RU');
    $('#profile-location').textContent = city;
    $('.profile-city-line').hidden = !city;
    $('#sidebar-profile-name').textContent = displayName || 'Твой профиль';
    $('#sidebar-profile-initial').textContent = (Array.from(displayName)[0] || 'L').toLocaleUpperCase('ru-RU');
  }
  profileForm.addEventListener('submit', event => {
    event.preventDefault();
    try {
      storage.write('profile', {name: $('#profile-display-name').value.trim(), age: $('#profile-age').value, city: $('#profile-city').value.trim()});
      renderProfile();
      toast('Профиль сохранён');
    } catch { toast('Не удалось сохранить профиль на устройстве'); }
  });
  renderProfile();
  $('#edit-profile').onclick = () => $('#profile-display-name').focus();
  $('#open-device-data').onclick = () => {
    const details = $('#data-settings');
    details.open = true;
    details.querySelector('summary').focus({preventScroll: true});
    details.scrollIntoView({block: 'nearest'});
  };
  const viewport = window.visualViewport;
  let restingHeight = 0;
  let restingWidth = 0;
  function fitViewport() {
    if (viewport && viewport.scale !== 1) return;
    const height = viewport?.height || window.innerHeight;
    const editing = document.activeElement?.matches('textarea, input:not([type="checkbox"], [type="radio"], [type="file"])');
    if (!editing || restingWidth !== window.innerWidth) restingHeight = height;
    restingWidth = window.innerWidth;
    const expandedHeight = Math.max(restingHeight, window.innerHeight, tg?.viewportStableHeight || 0);
    document.documentElement.style.setProperty('--visible-height', height + 'px');
    $('.app-shell').classList.toggle('keyboard-open', Boolean(editing && expandedHeight - height > 120));
  }
  viewport?.addEventListener('resize', fitViewport);
  window.addEventListener('resize', fitViewport);
  document.addEventListener('focusin', fitViewport);
  document.addEventListener('focusout', () => requestAnimationFrame(fitViewport));
  fitViewport();
  const menu = $('#menu');
  const modelPicker = $('#model-picker');
  const novaOption = $('#nova-option');
  let novaAvailable = false;
  let novaCheck;
  let modelTrigger;
  function checkNova() {
    if (!API_ENDPOINT || !tg?.initData || novaCheck) return;
    novaCheck = fetch(API_ENDPOINT.replace(/\/$/, '') + '/models', {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({initData: tg.initData}),
    })
      .then(result => result.ok ? result.json() : null)
      .then(status => {
        if (status) novaAvailable = status.novaAvailable === true;
        $('#intro-form [value="lumi-nova"]').disabled = !novaAvailable;
        novaOption.hidden = !novaAvailable && selectedModel !== 'lumi-nova';
        novaOption.querySelector('input').disabled = !novaAvailable;
      })
      .catch(() => {})
      .finally(() => { novaCheck = null; });
  }
  function renderModel() {
    $$('[data-model-label]').forEach(label => { label.textContent = modelLabels[selectedModel]; });
    $('#open-model').setAttribute('aria-label', 'Выбрать модель: ' + modelLabels[selectedModel]);
    modelPicker.querySelector('input[value="' + selectedModel + '"]').checked = true;
  }
  renderModel();
  modelPicker.querySelector('form').addEventListener('submit', () => {
    const selected = modelPicker.querySelector('input:checked');
    if (!selected || selected.disabled) return;
    selectedModel = selected.value;
    renderModel();
    try { storage.write('selectedModelV2', selectedModel); } catch {}
  });
  $$('[data-model]').forEach(button => button.addEventListener('click', () => {
    modelTrigger = button;
    renderModel();
    checkNova();
    modelPicker.showModal();
    tg?.BackButton?.show();
  }));
  modelPicker.addEventListener('close', () => {
    modelTrigger?.focus();
    if (current === activeTab) tg?.BackButton?.hide();
  });
  modelPicker.addEventListener('click', event => {
    if (event.target === modelPicker) modelPicker.close();
  });
  const menuButton = $('#open-menu');
  const drawerSearch = $('#history-search-bar');
  const drawerSearchToggle = $('#history-search-toggle');
  const drawerSearchInput = $('#recent-search');
  const drawerMore = $('#history-drawer-more');
  function resetDrawerSearch() {
    drawerSearch.hidden = true;
    drawerSearchToggle.setAttribute('aria-expanded', 'false');
    drawerSearchInput.value = '';
    $('#clear-recent-search').hidden = true;
  }
  function openHistoryMenu() {
    if (menu.open) return;
    this.setAttribute('aria-expanded', 'true');
    resetDrawerSearch();
    drawerMore.open = false;
    drawerSearch.hidden = false;
    drawerSearchToggle.setAttribute('aria-expanded','true');
    const list = $('#recent-chats');
    recentList(list, 12);
    list.scrollTop = 0;
    menu.showModal();
    tg?.BackButton?.show();
  }
  drawerSearchToggle.addEventListener('click', () => {
    if (drawerSearch.hidden) {
      drawerSearch.hidden = false;
      drawerSearchToggle.setAttribute('aria-expanded', 'true');
      drawerSearchInput.focus();
    } else {
      resetDrawerSearch();
      recentList($('#recent-chats'), 12);
      drawerSearchToggle.focus();
    }
  });
  menuButton.addEventListener('click', openHistoryMenu);
  $('#home-history').addEventListener('click', openHistoryMenu);
  $('#close-menu').addEventListener('click', () => menu.close());
  $('#recent-search').addEventListener('input', () => {
    $('#clear-recent-search').hidden = !$('#recent-search').value;
    recentList($('#recent-chats'), 12);
  });
  $('#clear-recent-search').addEventListener('click', () => {
    $('#recent-search').value = '';
    $('#clear-recent-search').hidden = true;
    recentList($('#recent-chats'), 12);
    $('#recent-search').focus();
  });
  menu.addEventListener('close', () => {
    for (const trigger of [menuButton, $('#home-history')]) trigger.setAttribute('aria-expanded', 'false');
    if (current === activeTab) tg?.BackButton?.hide();
  });
  menu.addEventListener('click', event => {
    if (event.target === menu && event.clientX > menu.getBoundingClientRect().right) menu.close();
  });
  let current = 'home', activeTab = 'home', toastTimer;
  const tabs = $$('[data-tab]');
  const topbar = $('.topbar');
  const backStack = [];
  const transport = mountTransport({root:$('#transport'),endpoint:API_ENDPOINT,
    storage:localStorage,account:tg?.initData ? telegramId : null,toast});
  const goBack = () => show(backStack.pop() || activeTab, false);
  function show(id, remember = true) {
    if (menu.open) menu.close();
    if (id === current) return;
    if (current === 'chat') replySpeech.stop();
    const isTab = tabs.some(tab => tab.dataset.tab === id);
    if (isTab) {
      activeTab = id;
      backStack.length = 0;
    } else if (remember) {
      backStack.push(current);
    }
    current = id;
    refreshEditorialDate();
    topbar.hidden = id !== 'chat';
    $$('.view').forEach(view => view.classList.toggle('active', view.id === id));
    tabs.forEach(tab => {
      const selected = tab.dataset.tab === activeTab;
      tab.classList.toggle('active', selected);
      if (selected) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    document.querySelector('main').scrollTop = 0;
    const back = $('#' + id + ' [data-back] span:last-child');
    if (back) back.textContent = 'Назад';
    if (id === 'history') renderHistory();
    if (id === 'notes') renderNotes();
    if (id === 'day') renderTasks();
    if (id === 'news') loadNews();
    if (id === 'home') loadNews('all', {quiet: true});
    if (id === 'personality') renderPersonality();
    if (id === 'daily') loadDailySettings();
    if (id === 'transport') transport.show();
    if (isTab) tg?.BackButton?.hide();
    else tg?.BackButton?.show();
  }
  function toast(msg){const el=$('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300)}
  tabs.forEach(button => button.addEventListener('click', () => show(button.dataset.tab)));
  $$('[data-open]').forEach(button => button.addEventListener('click', () => {
    show(button.dataset.open);
    if (button.dataset.open === 'chat') renderChat();
  }));
  $$('[data-back]').forEach(button => button.addEventListener('click', goBack));

  function fillOptions(select, options) {
    select.replaceChildren(...Object.entries(options).map(([value, label]) => new Option(label, value)));
  }

  const personalityForm = $('#personality-form');
  const readPersonality = () => normalizePersonality(storage.read(personalityKey, {style: 'friendly'}));
  const toneOptions = $('#tone-options');
  const lengthOptions = $('#length-options');
  const humorOption = $('#reply-humor');
  const lengthInstructions = {
    short: 'Отвечай кратко, выделяй главное.',
    normal: '',
    detailed: 'Отвечай подробно, добавляй примеры, где это полезно.',
  };
  const replyStyleKey = 'replyStyle';
  function renderReplyStyle() {
    const {length = 'normal', humor = true} = storage.read(replyStyleKey, {});
    toneOptions.querySelector('[value="' + (readPersonality().style === 'concise' ? 'professional' : readPersonality().style) + '"]').checked = true;
    (lengthOptions.querySelector('[value="' + CSS.escape(length) + '"]') || lengthOptions.querySelector('[value="normal"]')).checked = true;
    humorOption.checked = humor;
  }
  function readReplyPreferences() {
    const {length = 'normal', humor = true} = storage.read(replyStyleKey, {});
    const instructions = [
      Object.hasOwn(lengthInstructions, length) ? lengthInstructions[length] : '',
      humor ? 'Лёгкий юмор допустим, когда он уместен.' : 'Избегай шуток и юмора.',
    ].filter(Boolean).join(' ');
    const custom = storage.read('replyPrefs', '').slice(0, 500 - instructions.length - 1);
    return [instructions, custom].filter(Boolean).join('\n');
  }
  toneOptions.addEventListener('change', event => {
    try { storage.write(personalityKey, {...readPersonality(), style: event.target.value}); }
    catch { toast('Не удалось сохранить тон'); renderReplyStyle(); }
  });
  function saveReplyStyle() {
    try { storage.write(replyStyleKey, {length: lengthOptions.querySelector(':checked').value, humor: humorOption.checked}); }
    catch { toast('Не удалось сохранить настройки ответов'); renderReplyStyle(); }
  }
  lengthOptions.addEventListener('change', saveReplyStyle);
  humorOption.addEventListener('change', saveReplyStyle);
  renderReplyStyle();
  fillOptions($('#personality-style'), communicationStyles);
  fillOptions($('#personality-language'), replyLanguages);
  function renderPersonality() {
    const values = readPersonality();
    for (const [name, value] of Object.entries(values)) personalityForm.elements.namedItem(name).value = value;
  }
  personalityForm.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const values = normalizePersonality(Object.fromEntries(new FormData(personalityForm)));
      storage.write(personalityKey, values);
      renderPersonality();
      renderReplyStyle();
      toast('Личность LUMI сохранена');
    } catch { toast('Не удалось сохранить личность на устройстве.'); }
  });

  const dailyForm = $('#daily-form');
  const dailyFields = dailyForm.querySelector('fieldset');
  const dailyTopicInput = $('#daily-topic');
  const dailyAdd = $('#daily-add-topic');
  const dailyReload = $('#daily-reload');
  const dailyStatus = $('#daily-status');
  let dailyTopics = [];
  let dailyBusy = false;
  let dailyReady = false;
  fillOptions($('#daily-style'), communicationStyles);
  const zoneExamples = {0:'Лондон зимой', 120:'Калининград', 180:'Москва', 240:'Самара', 300:'Екатеринбург', 420:'Новосибирск', 480:'Иркутск', 540:'Якутск', 600:'Владивосток', 720:'Камчатка'};
  const zones = {};
  for (let minutes = -720; minutes <= 840; minutes += 15) {
    const abs = Math.abs(minutes);
    const value = (minutes < 0 ? '-' : '+') + [Math.floor(abs / 60), abs % 60].map(number => String(number).padStart(2, '0')).join(':');
    zones[value] = 'UTC' + value + (zoneExamples[minutes] ? ' · ' + zoneExamples[minutes] : '');
  }
  fillOptions($('#daily-offset'), zones);

  function setDailyStatus(message) {
    dailyStatus.textContent = message;
    dailyStatus.hidden = !message;
  }

  function renderDailyTopics() {
    const list = $('#daily-topics');
    list.replaceChildren();
    dailyAdd.disabled = dailyTopics.length >= dailyTopicLimit;
    dailyTopicInput.disabled = dailyAdd.disabled;
    for (const topic of dailyTopics) {
      const row = document.createElement('li');
      const label = document.createElement('span');
      label.textContent = topic;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '×';
      button.setAttribute('aria-label', 'Убрать тему: ' + topic);
      button.onclick = () => {
        dailyTopics = dailyTopics.filter(value => value !== topic);
        renderDailyTopics();
      };
      row.append(label, button);
      list.append(row);
    }
  }

  function addDailyTopic() {
    const topic = dailyTopicInput.value.trim();
    if (!topic) return true;
    const topics = normalizeDailyTopics([...dailyTopics, topic]);
    if (topics.length === dailyTopics.length) {
      setDailyStatus(dailyTopics.length === dailyTopicLimit ? 'Можно добавить до трёх тем.' : 'Эта тема уже есть.');
      return false;
    }
    dailyTopics = topics;
    dailyTopicInput.value = '';
    renderDailyTopics();
    setDailyStatus('');
    return true;
  }
  dailyAdd.onclick = addDailyTopic;
  dailyTopicInput.addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); addDailyTopic(); }
  });

  function renderDaily(settings) {
    for (const name of ['time', 'offset', 'style', 'emoji']) dailyForm.elements.namedItem(name).value = settings[name];
    dailyForm.elements.namedItem('enabled').checked = settings.enabled;
    dailyTopics = normalizeDailyTopics(settings.topics);
    dailyTopicInput.value = '';
    renderDailyTopics();
    $('#daily-summary').textContent = settings.enabled ? settings.time : 'Выкл.';
  }

  async function syncDaily(settings) {
    if (!API_ENDPOINT || !tg?.initData) {
      setDailyStatus('Чтобы получать сводку, открой LUMI из Telegram.');
      return;
    }
    if (dailyBusy) return;
    dailyBusy = true;
    dailyFields.disabled = true;
    dailyReload.hidden = true;
    setDailyStatus(settings ? 'Сохраняю…' : 'Загружаю настройки…');
    try {
      const reply = await fetch(API_ENDPOINT.replace(/\/$/, '') + '/daily/settings', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({initData: tg.initData, settings}),
      });
      const status = await reply.json();
      if (!reply.ok) throw new Error(status.error);
      renderDaily(status);
      dailyReady = true;
      setDailyStatus(settings ? 'Настройки сохранены.' : '');
    } catch (error) {
      setDailyStatus(error.message || 'Не удалось загрузить настройки LUMI Daily.');
      dailyReload.hidden = dailyReady;
    } finally {
      dailyBusy = false;
      dailyFields.disabled = !dailyReady;
    }
  }

  function loadDailySettings() {
    if (!dailyBusy) { dailyReady = false; void syncDaily(); }
  }
  dailyReload.onclick = loadDailySettings;
  dailyForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!dailyReady || !addDailyTopic()) return;
    const fields = Object.fromEntries(new FormData(dailyForm));
    const enabled = dailyForm.elements.namedItem('enabled').checked;
    if (enabled && !dailyTopics.length) {
      setDailyStatus('Добавь хотя бы одну тему, чтобы включить сводку.');
      dailyTopicInput.focus();
      return;
    }
    void syncDaily({...fields, enabled, topics:dailyTopics});
  });

  const photoFile = $('#photo-file');
  const preview = $('#photo-preview');
  let draftPhoto = null;
  let preparingPhoto = false;
  function showPhoto(photo) {
    draftPhoto = photo;
    preview.hidden = !photo;
    const image = preview.querySelector('img');
    if (photo) image.src = photo.thumb;
    else image.removeAttribute('src');
  }
  function jpeg(image, limit, quality) {
    const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  }
  $('#attach-photo').onclick = () => photoFile.click();
  $('#remove-photo').onclick = () => showPhoto(null);
  photoFile.onchange = async () => {
    const file = photoFile.files[0];
    photoFile.value = '';
    if (!file) return;
    if (file.size > 24 * 1024 * 1024) return toast('Выбери фото до 24 МБ');
    preparingPhoto = true;
    $('#attach-photo').disabled = true;
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      let data = jpeg(image, 1600, 0.8);
      if (data.length > 1500000) data = jpeg(image, 1080, 0.65);
      if (!data.startsWith('data:image/jpeg;base64,') || data.length > 1500000) throw Error();
      showPhoto({data: data.split(',')[1], thumb: jpeg(image, 180, 0.62)});
    } catch {
      toast('Не удалось открыть фото. Попробуй JPEG или PNG.');
    } finally {
      URL.revokeObjectURL(url);
      preparingPhoto = false;
      $('#attach-photo').disabled = input.disabled;
    }
  };
  $('#chat-form').addEventListener('submit', event => {
    event.preventDefault();
    if (capture?.committed) return toast('Дождись ответа на голосовую реплику.');
    if (preparingPhoto) return toast('Фото готовится…');
    const caption = input.value.trim();
    if (input.disabled || (!caption && !draftPhoto)) return;
    if (caption.length > 4000) return toast('Сообщение должно быть короче 4001 символа');
    const photo = draftPhoto;
    showPhoto(null);
    input.value = '';
    resizeInput();
    sendMessage(caption, false, photo);
  });
  const input = $('#chat-input');
  function resizeInput() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 120) + 'px';
  }
  input.addEventListener('input', resizeInput);
  function promptInChat(text) {
    show('chat');
    if (input.disabled) return toast('Дождись ответа или открой новый чат.');
    input.value = input.value.trim() ? input.value + '\n' + text : text;
    resizeInput();
    input.focus({preventScroll: true});
  }
  $$('[data-home-prompt]').forEach(button => button.addEventListener('click', () => promptInChat(button.dataset.homePrompt)));
  $$('.suggestions [data-prompt]').forEach(button => button.addEventListener('click', () => {
    input.value = button.dataset.prompt;
    input.focus();
    resizeInput();
  }));
  const sourceMarker = '\n\nИсточники · ';
  function separateSources(text) {
    const index = text.lastIndexOf(sourceMarker);
    if (index < 0) return {body:text};
    const [stamp,...lines] = text.slice(index+sourceMarker.length).split('\n');
    if (!/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(stamp) || lines.length % 2) return {body:text};
    const links = [];
    for (let i=0;i<lines.length;i+=2) {
      try {
        const url=new URL(lines[i+1]);
        if(url.protocol!=='https:') return {body:text};
        links.push({title:lines[i],url:url.href});
      } catch {return {body:text};}
    }
    return {body:text.slice(0,index),stamp,links};
  }
  function attachSources(row,details) {
    if(!details.links?.length) return;
    const block=document.createElement('div');
    block.className='sources';
    block.textContent='Источники · '+new Date(details.stamp).toLocaleString('ru-RU');
    for (const {title,url} of details.links) {
      const link=document.createElement('a');
      link.textContent=title;link.href=url;link.target='_blank';link.rel='noopener noreferrer';
      block.append(link);
    }
    row.append(block);
  }

  const forecastMarker = '\n\nПрогноз LUMI · ';
  function replyDetails(text) {
    const details = separateSources(text);
    const marker = details.body.lastIndexOf(forecastMarker);
    if (marker < 0) return details;
    try {
      const cards = JSON.parse(details.body.slice(marker + forecastMarker.length));
      if (Array.isArray(cards) && cards.length <= 7) return {...details, body: details.body.slice(0, marker), cards};
    } catch {}
    return details;
  }

  const conditions = [
    [0, '☀', 'Ясно'], [2, '⛅', 'Переменная облачность'], [3, '☁', 'Облачно'],
    [48, '≋', 'Туман'], [57, '☂', 'Морось'], [67, '☂', 'Дождь'],
    [77, '❄', 'Снег'], [82, '☂', 'Ливень'], [86, '❄', 'Снегопад'], [99, 'ϟ', 'Гроза'],
  ];
  function appendForecast(row, cards) {
    if (!cards?.length) return;
    const grid = document.createElement('div');
    grid.className = 'chat-forecast';
    for (const card of cards) {
      if (!card || typeof card.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(card.date)) continue;
      const [, symbol, label] = conditions.find(([limit]) => Number.isFinite(card.code) && card.code <= limit) || [0, '—', ''];
      const tile = document.createElement('article');
      tile.className = 'forecast-tile';
      const day = document.createElement('small');
      day.textContent = new Date(card.date + 'T12:00:00Z').toLocaleDateString('ru-RU', {weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'});
      const temp = document.createElement('strong');
      const degrees = value => Number.isFinite(value) ? value + '°' : '—';
      const range = degrees(card.min) + ' / ' + degrees(card.max);
      temp.textContent = symbol + ' ' + (Number.isFinite(card.temperature) ? degrees(card.temperature) : range);
      const info = document.createElement('span');
      info.textContent = label;
      const extra = document.createElement('small');
      extra.textContent = [
        ...(Number.isFinite(card.temperature) ? [range] : []),
        ...(Number.isFinite(card.feels) ? ['Ощущается ' + degrees(card.feels)] : []),
        ...(Number.isFinite(card.rain) ? ['Осадки ' + card.rain + '%'] : []),
      ].join(' · ');
      tile.append(day, temp, info, extra);
      grid.append(tile);
    }
    row.append(grid);
  }

  let recentPosition;
  async function getWeatherPosition() {
    if (recentPosition && Date.now() - recentPosition.time < 300000) return recentPosition.coords;
    const manager = tg?.LocationManager;
    const coords = await new Promise(resolve => {
      let timer;
      function finish(result) {
        clearTimeout(timer);
        if (!result || !Number.isFinite(result.latitude) || !Number.isFinite(result.longitude)) return resolve(null);
        resolve({latitude: Number(result.latitude.toFixed(2)), longitude: Number(result.longitude.toFixed(2))});
      }
      function browserLocation() {
        if (!navigator.geolocation) return finish(null);
        navigator.geolocation.getCurrentPosition(position => finish(position.coords), () => finish(null), {timeout: 7000, maximumAge: 300000});
      }
      timer = setTimeout(() => finish(null), 12000);
      if (!tg?.initData || !tg.isVersionAtLeast?.('8.0') || !manager) return browserLocation();
      try {
        const get = () => {
          if (!manager.isLocationAvailable) return browserLocation();
          try { manager.getLocation(finish); } catch { browserLocation(); }
        };
        if (manager.isInited) get();
        else manager.init(get);
      } catch { browserLocation(); }
    });
    if (coords) recentPosition = {coords, time: Date.now()};
    return coords;
  }

  async function generatedThumbnail(base64) {
    if (typeof base64 !== 'string' || !base64.startsWith('/9j/') || base64.length > 5000000) throw Error('Сервер вернул неподдерживаемое изображение.');
    const image = new Image();
    image.src = 'data:image/jpeg;base64,' + base64;
    await image.decode();
    let scaled = jpeg(image, 620, 0.8);
    if (scaled.length > 99000) scaled = jpeg(image, 480, 0.63);
    if (scaled.length > 99000) scaled = jpeg(image, 360, 0.55);
    if (scaled.length > 99000) throw Error('Изображение слишком большое для истории.');
    return scaled;
  }
  const memoryKey='webNotes:'+(tg?.initDataUnsafe?.user?.id || 'guest');
  const enabledKey=memoryKey+':enabled';
  const memoryEnabled=$('#web-memory');
  memoryEnabled.checked=storage.read(enabledKey,true);
  function refreshNotes() {
    const notes=storage.read(memoryKey);
    $('#web-count').textContent='Сохранено страниц: '+notes.length;
    const list=$('#web-list');
    list.replaceChildren();
    for(const n of notes) {
      const row=document.createElement('p');
      row.textContent=n.title+' · '+new Date(n.date).toLocaleDateString('ru-RU')+' — '+n.excerpt;
      list.append(row);
    }
  }
  function relatedNotes(text) {
    if(!memoryEnabled.checked) return [];
    const words=(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)||[]).map(w=>w.slice(0,6));
    return storage.read(memoryKey).map(note=>{
      const content=(note.title+' '+note.excerpt+' '+note.url).toLowerCase();
      return {note,score:words.filter(w=>content.includes(w)).length};
    }).filter(item=>item.score).sort((a,b)=>b.score-a.score).slice(0,3).map(item=>item.note);
  }
  memoryEnabled.onchange=()=>storage.write(enabledKey,memoryEnabled.checked);
  $('#forget-web').onclick=()=>{storage.write(memoryKey,[]);refreshNotes();};
  refreshNotes();
  const prefs = $('#reply-prefs');
  prefs.value=storage.read('replyPrefs','');
  $('#save-prefs').onclick=()=>{storage.write('replyPrefs',prefs.value.trim());toast('Предпочтения сохранены');};
  const personalKey = tg?.initData ? personalMemoryKey(telegramId) : null;
  const personalList = $('#personal-memory-list');
  const personalNotes = () => personalKey ? normalizePersonalMemory(storage.read(personalKey)) : [];

  function renderPersonalMemory() {
    const notes = personalNotes();
    personalList.replaceChildren();
    $('#personal-memory-empty').hidden = notes.length > 0;
    for (const note of notes) {
      const row = document.createElement('li');
      const text = document.createElement('span');
      text.textContent = note;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Забыть';
      remove.setAttribute('aria-label', 'Забыть запись: ' + note);
      remove.onclick = () => {
        try {
          storage.write(personalKey, personalNotes().filter(item => item !== note));
          renderPersonalMemory();
          toast('Запись удалена из памяти');
        } catch { toast('Не удалось удалить запись'); }
      };
      row.append(text, remove);
      personalList.append(row);
    }
  }

  function savePersonalMemory(note) {
    if (!personalKey) return 'Для памяти открой LUMI из Telegram.';
    if (!note) return 'Напиши, например: «Луми, запомни: примеры кода показывай на JavaScript».';
    if (note.length > personalMemoryEntryLimit) return 'Запись должна быть не длиннее 200 символов.';
    const notes = personalNotes();
    if (notes.some(item => item.toLocaleLowerCase('ru') === note.toLocaleLowerCase('ru'))) return 'Это уже есть в памяти.';
    if (notes.length >= personalMemoryLimit) return 'Память заполнена. Удали одну запись в настройках.';
    try {
      storage.write(personalKey, [...notes, note]);
      renderPersonalMemory();
      return 'Запомнила. Запись есть в настройках LUMI.';
    } catch { return 'Не удалось сохранить запись на устройстве.'; }
  }
  $('#personal-memory').hidden = !personalKey;
  renderPersonalMemory();
  window.addEventListener('storage', event => {
    if (personalKey && event.key === 'lumi:' + personalKey) renderPersonalMemory();
  });

  const replyRatings = createReplyRatings({storage:localStorage,account:tg?.initData ? telegramId : null});
  const feedbackToggle = $('#reply-feedback-enabled');
  const feedbackRetry = $('#reply-feedback-retry');
  const feedbackStatus = $('#reply-feedback-status');
  const feedback = createFeedbackClient({
    storage:localStorage, account:telegramId, initData:tg?.initData, endpoint:API_ENDPOINT,
    onState:renderFeedbackSettings,
  });
  function renderFeedbackSettings() {
    const mode = feedback.mode();
    feedbackToggle.checked = mode === 'on' || feedback.granting();
    feedbackToggle.disabled = !feedback.available || mode === 'erase' || feedback.granting();
    feedbackRetry.hidden = mode !== 'erase' || feedback.clearing();
    feedbackStatus.textContent = !feedback.available ? 'Отправка оценок доступна только в Telegram.' :
      feedback.granting() ? 'Включаю отправку оценок…' :
      mode === 'erase' ? feedback.clearing() ? 'Удаляю оценки с сервера…' : 'Отправка выключена. Серверное удаление ещё не подтверждено.' : '';
  }
  function feedbackEraseFailed() {
    renderFeedbackSettings();
    toast('Не удалось удалить отправленные оценки. Можно повторить в настройках.');
  }
  feedbackToggle.addEventListener('change',async () => {
    try {
      const enable = feedbackToggle.checked;
      const changed = await feedback.setEnabled(enable);
      if (!enable && changed) toast('Отправленные оценки удалены.');
    } catch {
      renderFeedbackSettings();
      if (feedback.mode() === 'erase') feedbackEraseFailed();
      else toast('Не удалось изменить настройку отправки оценок.');
    }
  });
  feedbackRetry.addEventListener('click',() => {
    feedback.retryErase().then(changed => { if (changed) toast('Отправленные оценки удалены.'); }).catch(feedbackEraseFailed);
  });
  window.addEventListener('online',() => { feedback.retryErase().catch(()=>{}); });
  window.addEventListener('storage',() => renderFeedbackSettings());
  renderFeedbackSettings();
  feedback.retryErase().catch(()=>{});

  const replySpeech = createNeuralReplySpeech({
    requestAudio: API_ENDPOINT && tg?.initData ? async (text,voice,signal) => {
      const fetchController = new AbortController();
      const cancel = () => fetchController.abort();
      signal.addEventListener('abort',cancel,{once:true});
      if (signal.aborted) cancel();
      const timer = setTimeout(cancel,12000);
      try {
        const result = await fetch(API_ENDPOINT.replace(/\/$/,'') + '/speak', {
          method:'POST', headers:{'Content-Type':'application/json'}, signal:fetchController.signal,
          body:JSON.stringify({initData:tg.initData,voice,text}),
        });
        if (!result.ok || !result.headers.get('Content-Type')?.startsWith('audio/')) throw Error('Neural voice unavailable');
        return await result.arrayBuffer();
      } finally {
        clearTimeout(timer);
        signal.removeEventListener('abort',cancel);
      }
    } : undefined,
    onChange: (activeId, stage) => {
      setVoiceAudioMode(activeId ? 'playback' : 'auto');
      for (const button of $$('[data-reply-speech]')) paintReplySpeech(button, button.dataset.replySpeech, activeId, stage);
    },
    onFallback: () => toast('Нейроголос недоступен. Использую голос устройства.'),
    onError: reason => toast(reason === 'unsupported' ? 'На этом устройстве озвучка недоступна.' : 'Не удалось озвучить этот ответ.'),
  });

  function paintReplySpeech(button,id,activeId = replySpeech.current(),stage = replySpeech.status()) {
    const active = id === activeId;
    const loading = active && stage === 'loading';
    const label = active ? 'Остановить озвучку' : 'Озвучить ответ';
    button.setAttribute('aria-pressed',String(active));
    button.setAttribute('aria-label',label);
    button.title = loading ? 'Готовлю озвучку. Нажми, чтобы отменить.' : label;
    button.toggleAttribute('data-reply-loading',loading);
    setIcon(button,active ? 'stop' : 'speaker');
  }

  function replyAction(label,icon,activate) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'reply-tool';
    button.title = label;
    button.setAttribute('aria-label',label);
    setIcon(button,icon);
    button.onclick = activate;
    return button;
  }

  function replyTurn(row,item,details) {
    const turn = document.createElement('div');
    turn.className = 'reply-turn';
    const tools = document.createElement('div');
    tools.className = 'reply-tools';
    tools.setAttribute('role','group');
    tools.setAttribute('aria-label','Действия с ответом');
    if (details.body?.trim()) {
      tools.append(replyAction('Скопировать ответ','copy',async () => {
        const links = details.links?.map(link => link.title + ': ' + link.url);
        const text = details.body + (links?.length ? '\n\nИсточники:\n' + links.join('\n') : '');
        toast(await copyReplyText(text) ? 'Ответ скопирован' : 'Не удалось скопировать ответ.');
      }));
    }
    const group = document.createElement('div');
    group.className = 'reply-rating';
    group.setAttribute('role','group');
    group.setAttribute('aria-label','Оценить ответ');
    const rate = value => {
      try {
        const rating = replyRatings.toggle(item.id,value);
        up.setAttribute('aria-pressed',String(rating === 'up'));
        down.setAttribute('aria-pressed',String(rating === 'down'));
        feedback.vote(item.id,rating).catch(error => {
          if (feedback.mode() === 'on') toast('Оценка сохранена на устройстве, отправить её не удалось.');
          else if (error.status === 403) toast('Оценка сохранена на устройстве. Отправку можно снова включить в настройках.');
        });
      } catch { toast('Не удалось сохранить оценку.'); }
    };
    const up = replyAction('Хороший ответ','up',() => rate('up'));
    const down = replyAction('Плохой ответ','down',() => rate('down'));
    const rating = replyRatings.get(item.id);
    up.setAttribute('aria-pressed',String(rating === 'up'));
    down.setAttribute('aria-pressed',String(rating === 'down'));
    group.append(up,down);
    tools.append(group);
    if (details.body?.trim()) {
      const speak = replyAction('Озвучить ответ','speaker',() => {
        if (voicePanel.open || capture) return;
        replySpeech.toggle(item.id,details.body,storage.read('voiceChoice','female'));
      });
      speak.dataset.replySpeech = item.id;
      paintReplySpeech(speak,item.id);
      tools.append(speak);
    }
    turn.append(row,tools);
    return turn;
  }

  const chatDayFormat = new Intl.DateTimeFormat('ru', {day:'numeric', month:'long'});
  function renderChat() {
    const list = dialogMessages(dialogId);
    $('#welcome').hidden = list.length > 0;
    const box = $('#messages');
    box.replaceChildren();
    let lastDay;
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    for (const item of list.slice(-30)) {
      const timestamp = new Date(item.at ?? NaN);
      const day = Number.isFinite(timestamp.getTime()) ? timestamp.toDateString() : null;
      if (day && day !== lastDay) {
        const label = document.createElement('div');
        label.className = 'chat-day';
        label.textContent = day === today.toDateString() ? 'Сегодня' :
          day === yesterday.toDateString() ? 'Вчера' : chatDayFormat.format(timestamp);
        box.append(label);
        lastDay = day;
      }
      const row = document.createElement('div');
      row.className = 'message ' + (item.role === 'assistant' ? 'system' : 'user');
      row.setAttribute('role','group');
      row.setAttribute('aria-label',item.role === 'assistant' ? 'Сообщение Lumi' : 'Твоё сообщение');
      const details=item.role==='assistant'?replyDetails(item.text):{body:item.text};
      row.textContent = details.body;
      appendForecast(row, details.cards);
      attachSources(row,details);
      if (item.thumb?.startsWith('data:image/jpeg;base64,')) {
        const image = new Image();
        image.className = 'chat-photo';
        image.alt = item.role === 'assistant' ? 'Изображение, созданное LUMI' : 'Прикреплённое фото';
        image.src = item.thumb;
        if (item.role === 'assistant') {
          image.classList.add('generated-photo');
          const download = document.createElement('a');
          download.className = 'image-download';
          download.href = item.thumb;
          download.download = 'lumi-' + item.id + '.jpg';
          download.textContent = 'Скачать изображение';
          row.append(image, download);
        } else row.prepend(image);
      }
      box.append(item.role === 'assistant' ? replyTurn(row,item,details) : row);
    }
    const scroll = $('#chat-scroll');
    if (pending.has(dialogId)) {
      const waiting = document.createElement('div');
      waiting.className='message system waiting-turn'; waiting.textContent='Думаю…'; box.append(waiting);
    }
    scroll.scrollTop = scroll.scrollHeight;
  }
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function revealReply(row, item) {
    const scroll = $('#chat-scroll');
    const details=replyDetails(item.text);
    const letters = Array.from(details.body);
    const duration = Math.min(400, letters.length * 5);
    const start = performance.now();
    const text = document.createTextNode('');
    row.replaceChildren(text);
    row.setAttribute('aria-busy', 'true');
    let shown = 0;
    function frame(now) {
      if (!row.isConnected) return;
      const follow = scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop < 48;
      const immediate = reducedMotion.matches || document.hidden || current !== 'chat';
      const count = immediate || !duration ? letters.length :
        Math.min(letters.length, 1 + Math.floor(letters.length * (now - start) / duration));
      if (count > shown) text.appendData(letters.slice(shown, count).join(''));
      shown = Math.max(shown, count);
      if (follow) scroll.scrollTop = scroll.scrollHeight;
      if (shown < letters.length) requestAnimationFrame(frame);
      else {
        row.removeAttribute('aria-busy');
        attachSources(row,details);
        const parent = row.parentNode;
        const after = row.nextSibling;
        parent.insertBefore(replyTurn(row,item,details),after);
        if (follow) scroll.scrollTop = scroll.scrollHeight;
      }
    }
    frame(start);
  }

  function modelHistory(messages, count, replyLimit = 4000) {
    return messages.filter(m => m.role === 'user' || m.role === 'assistant').slice(-count).map(m => ({
      role: m.role, text: (m.role === 'assistant' ? replyDetails(m.text).body.slice(0, replyLimit) : m.text) || (m.thumb ? 'Фото' : ''),
    }));
  }
  function recentArticleSources(messages) {
    for (const message of messages.slice(-8).reverse()) {
      if (message.role !== 'assistant') continue;
      const details = replyDetails(message.text);
      if (!details.cards && details.links?.length) return details.links.slice(0, 6);
    }
    return [];
  }

  async function sendMessage(text, session, photo = null, prepared = null, {articleUrl} = {}) {
    const target = dialogId;
    if (pending.has(target)) return;
    const memoryNote = photo ? null : rememberRequest(text);
    if (memoryNote !== null) {
      const message = savePersonalMemory(memoryNote);
      toast(message);
      if (activeVoice(session)) voiceState('ready', message);
      return;
    }
    const messages = dialogMessages(target);
    messages.push({id: uid(), role: 'user', text, at: Date.now(), ...(photo && {thumb: photo.thumb})});
    try { saveDialog(target, messages); } catch { input.value=text; showPhoto(photo); toast('На устройстве недостаточно места для сообщения'); return; }
    scheduleSync();
    renderChat();
    const box = $('#messages');
    box.lastElementChild?.classList.add('new-turn');
    const row = document.createElement('div');
    row.className = 'message system new-turn';
    box.append(row);
    if (!API_ENDPOINT) {
      row.textContent = 'Сервер LUMI ещё не настроен. Сообщение сохранено на этом устройстве.';
      return;
    }
    row.innerHTML = 'Думаю<span class="waiting-dots" aria-hidden="true"><i>.</i><i>.</i><i>.</i></span>';
    const scroll = $('#chat-scroll');
    scroll.scrollTop = scroll.scrollHeight;
    pending.add(target);
    input.disabled = true;
    $('#attach-photo').disabled = true;
    $('.send').disabled = true;
    try {
      let data = prepared;
      if (prepared?.replyError) throw new Error(prepared.replyError);
      if (!data) {
        const nova = selectedModel === 'lumi-nova';
        const payload = {
          initData: tg?.initData || '',
          preferences: readReplyPreferences(),
          personality: readPersonality(),
          model: selectedModel,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          memory: relatedNotes(text),
          personalMemory: personalNotes(),
          previousSources: recentArticleSources(messages),
          messages: nova ? modelHistory(messages, 24, 10000) : modelHistory(messages, 16),
        };
        if (articleUrl) {
          // Reuse the server's explicit article reader without showing a slash command in chat.
          payload.newsContext = await readNewsContext(articleUrl);
          payload.messages.at(-1).text = '/прочитай ' + articleUrl + '\n' +
            'Разбери эту публикацию подробно по-русски. Объясни, что произошло, дай контекст и почему это важно. ' +
            'Сравни версии, если в публикации есть разные точки зрения, и отдели факты от предположений. ' +
            'Если публикация недоступна или в ней не хватает данных, скажи об этом и не выдумывай подробности.';
        }
        const weather = !articleUrl && !photo && weatherRequest(text);
        if (weather && !weather.city) {
          row.textContent = 'Определяю местоположение…';
          payload.coords = await getWeatherPosition();
          if (!payload.coords) payload.weatherCity = storage.read('profile', {}).city || '';
          row.textContent = 'Получаю прогноз…';
        } else if (!articleUrl && !photo && imageRequest(text)?.prompt) {
          row.textContent = 'Создаю изображение…';
        }
        const maxPayload = nova ? 72000 : 23500;
        const encoder = new TextEncoder();
        while (payload.messages.length > 1 && encoder.encode(JSON.stringify(payload)).length > maxPayload) {
          payload.messages.shift();
        }
        if (photo) payload.photo = photo.data;
        const path = photo ? '/chat/photo' : '/chat';
        data = await requestChat(API_ENDPOINT, path, payload);
      }
      if (typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('Модель не вернула ответ.');
      if (data.usedFallback && dialogId === target) toast('Nova временно недоступна. Ответ подготовила запасная модель.');
      const historyNow = dialogMessages(target);
      if (!historyNow.some(m => m.id === messages.at(-1).id)) return;
      if(memoryEnabled.checked && data.note?.url && data.note.excerpt) {
        try {
          const notes=storage.read(memoryKey).filter(n=>n.url!==data.note.url);
          storage.write(memoryKey,[data.note,...notes].slice(0,40));
          refreshNotes();
        } catch {toast('Не удалось сохранить страницу на устройстве');}
      }
      let savedReply=data.reply;
      if (Array.isArray(data.weather?.cards)) savedReply += forecastMarker + JSON.stringify(data.weather.cards);
      const thumb = data.image ? await generatedThumbnail(data.image) : null;
      if(data.sources?.length && data.checkedAt) {
        savedReply+=sourceMarker+data.checkedAt+'\n'+data.sources.map(s=>s.title.replace(/\s+/g,' ')+'\n'+s.url).join('\n');
      }
      const assistant = {id: uid(), role: 'assistant', text: savedReply, at: Date.now(), ...(thumb && {thumb})};
      historyNow.push(assistant);
      saveDialog(target, historyNow);
      scheduleSync();
      if (dialogId !== target) return;
      if (row.isConnected && !session && !data.sources?.length && !data.weather && !thumb) revealReply(row, assistant);
      else { pending.delete(target); renderChat(); }
      if (activeVoice(session)) speak(data.reply, session);
    } catch (error) {
      if (dialogId === target && !row.isConnected) { $('.waiting-turn')?.remove(); $('#messages').append(row); }
      row.textContent = error.message || 'Не удалось связаться с LUMI. Попробуй ещё раз.';
      if (photo && row.isConnected && dialogId === target) {
        showPhoto(photo);
        input.value = text;
        resizeInput();
      }
      if (activeVoice(session)) voiceState('ready', row.textContent);
      return {error:row.textContent};
    } finally {
      pending.delete(target);
      syncComposer();
    }
  }
  renderChat();
  const voicePanel = $('#voice-panel');
  const voiceStatus = $('#voice-status');
  const voiceStart = $('#voice-start');
  const voiceSend = $('#voice-send');
  const voicePlay = $('#voice-play');
  const voiceChoice = $('#voice-gender');
  const audio = $('#voice-audio');
  const microphone = $('#voice');
  let capture = null;
  let voiceSession = null;
  let audioUrl = '';
  let voiceBuffer = null;
  let activeSound = null;
  let spokenText = '';
  let deviceSpeech = false;
  let speechHint = '';
  const savedVoice = storage.read('voiceChoice', 'female');
  if (['female', 'male', 'system'].includes(savedVoice)) voiceChoice.value = savedVoice;
  voiceChoice.addEventListener('change', () => {
    try { storage.write('voiceChoice', voiceChoice.value); } catch {}
  });

  function voiceState(state, message) {
    voicePanel.dataset.state = state;
    voiceStatus.textContent = message;
    voiceStart.hidden = state === 'listening' || state === 'waiting';
    if (state !== 'listening') voiceSend.hidden = true;
    voicePlay.textContent = state === 'speaking' ? 'Остановить' : 'Воспроизвести';
  }

  function setVoiceAudioMode(type) {
    try {
      const session = navigator.audioSession;
      if (session && session.type !== type) session.type = type;
    } catch {}
  }

  function resetPlayback() {
    stopBufferedPlayback();
    audio.pause();
    audio.removeAttribute('src');
    window.speechSynthesis?.cancel();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = '';
    voiceBuffer = null;
    spokenText = '';
    speechHint = '';
    voicePlay.hidden = true;
    setVoiceAudioMode('auto');
  }

  function activeVoice(session) {
    return !!session && session === voiceSession && voicePanel.open;
  }

  function finishPlayback(resume = false) {
    const session = voiceSession;
    if (activeVoice(session) && voicePanel.dataset.state === 'speaking') {
      setVoiceAudioMode('auto');
      voiceState('ready', speechHint || 'Ответ сохранён в чате.');
      if (resume && !session.manualTurns) setTimeout(() => {
        if (activeVoice(session) && voicePanel.dataset.state === 'ready') toggleRecording(session, true);
      }, 450);
    }
  }

  audio.addEventListener('ended', () => finishPlayback(true));

  function stopBufferedPlayback() {
    if (!activeSound) return;
    const source = activeSound;
    activeSound = null;
    source.onended = null;
    source.stop();
    source.disconnect();
  }

  async function playReply() {
    const session = voiceSession;
    if (!activeVoice(session) || !spokenText || capture) return;
    if (voicePanel.dataset.state === 'speaking') {
      stopBufferedPlayback();
      audio.pause();
      window.speechSynthesis?.cancel();
      finishPlayback();
      return;
    }
    // The recorder has released its microphone tracks before a reply can play.
    setVoiceAudioMode('playback');
    try {
      if (deviceSpeech) {
        if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) throw Error();
        const utterance = new SpeechSynthesisUtterance(spokenText);
        utterance.lang = /[а-яё]/i.test(spokenText) ? 'ru-RU' : 'en-US';
        const locale = utterance.lang.slice(0, 2);
        const voices = speechSynthesis.getVoices().filter(v => v.lang.toLowerCase().startsWith(locale));
        utterance.voice = voices.find(v => /enhanced|premium|natural|улучш/i.test(v.name)) || voices[0] || null;
        utterance.onstart = () => { if (activeVoice(session)) voiceState('speaking', 'Фонарик говорит…'); };
        utterance.onend = () => { if (activeVoice(session)) finishPlayback(true); };
        utterance.onerror = ({error}) => {
          if (activeVoice(session) && !['interrupted', 'canceled'].includes(error)) {
            setVoiceAudioMode('auto');
            voiceState('ready', 'Не удалось воспроизвести голос. Ответ есть в чате.');
          }
        };
        speechSynthesis.speak(utterance);
      } else if (voiceBuffer && session.audioContext?.state === 'running') {
        const source = session.audioContext.createBufferSource();
        source.buffer = voiceBuffer;
        source.connect(session.audioContext.destination);
        source.onended = () => {
          if (activeSound !== source) return;
          activeSound = null;
          source.disconnect();
          finishPlayback(true);
        };
        source.start();
        activeSound = source;
        voiceState('speaking', 'Фонарик говорит…');
      } else {
        audio.currentTime = 0;
        await audio.play();
        if (activeVoice(session) && !audio.paused) voiceState('speaking', 'Фонарик говорит…');
      }
    } catch {
      if (activeVoice(session)) {
        setVoiceAudioMode('auto');
        voiceState('ready', 'Нажми «Воспроизвести». Ответ есть в чате.');
      }
    }
  }

  voicePlay.addEventListener('click', playReply);

  async function speak(text, session) {
    if (!activeVoice(session)) return;
    resetPlayback();
    const plain = text.replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
      .replace(/https?:\/\/\S+/gi, '').replace(/[*#\x60_]/g, '').replace(/\s+/g, ' ').trim();
    if (!plain) { voiceState('ready', 'Ответ сохранён в чате.'); return; }
    const voice = voiceChoice.value;
    deviceSpeech = voice === 'system';
    const excerpt = plain.length > 450 && !deviceSpeech;
    spokenText = excerpt ? plain.slice(0, 450).replace(/\s+\S*$/, '').trim() : plain;
    speechHint = excerpt ? 'Озвучено начало. Полный ответ в чате.' : '';
    if (!deviceSpeech) {
      voiceState('waiting', 'Готовлю озвучку…');
      try {
        const result = await fetch(API_ENDPOINT.replace(/\/$/, '') + '/speak', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          signal: session.signal,
          body: JSON.stringify({initData: tg?.initData || '', voice, text: spokenText}),
        });
        if (!result.ok || !result.headers.get('Content-Type')?.startsWith('audio/')) throw Error();
        const sound = await result.blob();
        if (!activeVoice(session)) return;
        audioUrl = URL.createObjectURL(sound);
        audio.src = audioUrl;
        if (session.audioContext?.state === 'running' && typeof session.audioContext.decodeAudioData === 'function') {
          const buffer = await session.audioContext.decodeAudioData(await sound.arrayBuffer()).catch(() => null);
          if (!activeVoice(session)) return;
          voiceBuffer = buffer;
        }
      } catch {
        if (!activeVoice(session)) return;
        deviceSpeech = true;
        speechHint = 'Нейроголос недоступен. Использую голос устройства.';
      }
    }
    voiceState('ready', speechHint || 'Ответ сохранён в чате.');
    voicePlay.hidden = false;
    await playReply();
  }

  function releaseCapture(turn) {
    if (capture !== turn) return;
    clearTimeout(turn.timer);
    stopSpeechDetection(turn);
    turn.stream?.getTracks().forEach(track => track.stop());
    capture = null;
  }

  async function finishCapture(turn, chunks) {
    if (capture !== turn) return;
    clearTimeout(turn.timer);
    stopSpeechDetection(turn);
    turn.stream.getTracks().forEach(track => track.stop());
    turn.stream = null;
    const blob = new Blob(chunks, {type: chunks.find(chunk => chunk.type)?.type || turn.recorder.mimeType || turn.mimeType});
    const inform = message => activeVoice(turn.session) ? voiceState('ready', message) : toast(message);
    try {
      if (blob.size < 80) throw Error('Telegram вернул пустую запись. Нажми «Говорить» и повтори фразу.');
      if (blob.size > 670000) throw Error('Запись слишком большая. Скажи чуть короче.');
      if (activeVoice(turn.session)) voiceState('waiting', 'Фонарик слушает запись и готовит ответ…');
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const signature = new TextDecoder().decode(bytes.subarray(0, 12));
      const mimeType = signature.startsWith('RIFF') && signature.endsWith('WAVE') ? 'audio/wav'
        : signature.slice(4, 8) === 'ftyp' ? 'audio/mp4'
        : signature.startsWith('OggS') ? 'audio/ogg'
        : bytes[0] === 0x1a && bytes[1] === 0x45 ? 'audio/webm'
        : blob.type.split(';')[0].toLowerCase().replace(/^video\//, 'audio/');
      if (!mimeType) throw Error('Telegram не указал формат записи. Попробуй начать запись заново.');
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
      }
      const result = await fetch(API_ENDPOINT.replace(/\/$/, '') + '/transcribe', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: turn.controller.signal,
        body: JSON.stringify({
          initData: tg?.initData || '',
          mimeType,
          audioBase64: btoa(binary),
          conversation: true,
          model: turn.model,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          history: modelHistory(dialogMessages(dialogId), 8).map(message => ({...message, text: message.text.slice(0, 1200)})),
          previousSources: recentArticleSources(dialogMessages(dialogId)),
          preferences: readReplyPreferences(),
          personality: readPersonality(),
          personalMemory: personalNotes(),
        }),
      });
      const data = await result.json().catch(() => ({}));
      if (!result.ok || typeof data.transcript !== 'string' || !data.transcript.trim()) {
        throw Error(data.error || 'Не удалось распознать речь.');
      }
      if (capture !== turn) return;
      if (activeVoice(turn.session)) voiceState('waiting', 'Фонарик думает…');
      releaseCapture(turn);
      await sendMessage(data.transcript, turn.session, null, data.reply || data.replyError ? data : null);
      if (activeVoice(turn.session) && voiceStatus.textContent === 'Фонарик думает…') {
        voiceState('ready', 'Проверь ответ в чате.');
      }
    } catch (error) {
      if (capture === turn && !turn.controller.signal.aborted) inform(error.message || 'Не удалось обработать запись.');
    } finally {
      releaseCapture(turn);
    }
  }

  function submitCapture(turn) {
    if (capture !== turn || turn.recorder.state !== 'recording') return;
    turn.committed = true;
    if (!turn.heardSpeech) turn.session.manualTurns = true;
    stopSpeechDetection(turn);
    turn.recorder.stop();
  }

  function stopSpeechDetection(turn) {
    clearInterval(turn.silenceTimer);
    turn.inputNode?.disconnect();
    turn.inputNode = null;
    turn.silentOutput?.disconnect();
    turn.silentOutput = null;
  }

  function detectEndOfSpeech(turn) {
    const context = turn.session.audioContext;
    if (!context || context.state === 'closed') return false;
    try {
      const analyser = context.createAnalyser();
      if (typeof analyser.getFloatTimeDomainData !== 'function') return false;
      analyser.fftSize = 1024;
      turn.inputNode = context.createMediaStreamSource(turn.stream);
      turn.inputNode.connect(analyser);
      if (context.createGain) {
        turn.silentOutput = context.createGain();
        turn.silentOutput.gain.value = 0;
        analyser.connect(turn.silentOutput);
        turn.silentOutput.connect(context.destination);
      }
      const samples = new Float32Array(analyser.fftSize);
      let noise = 0.004, activeFrames = 0, lastSpeech = 0;
      const started = performance.now();
      turn.silenceTimer = setInterval(() => {
        if (capture !== turn || turn.recorder.state !== 'recording') return;
        const now = performance.now();
        if (context.state === 'running') {
          analyser.getFloatTimeDomainData(samples);
          const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
          if (rms > Math.min(0.04, Math.max(0.006, noise * 2.1))) {
            activeFrames++;
            if (activeFrames >= 2 || lastSpeech) {
              lastSpeech = now;
              turn.heardSpeech = true;
            }
          } else {
            activeFrames = 0;
            if (!lastSpeech) noise = noise * 0.9 + Math.min(rms, 0.02) * 0.1;
          }
        }
        if (lastSpeech && now - lastSpeech >= 780) return submitCapture(turn);
        if (!lastSpeech && now - started >= 1800) voiceSend.hidden = false;
        if (!lastSpeech && now - started >= 7300 && !turn.automatic) {
          submitCapture(turn);
        } else if (!lastSpeech && now - started >= 9500 && turn.automatic) {
          releaseCapture(turn);
          if (turn.recorder.state === 'recording') turn.recorder.stop();
          if (activeVoice(turn.session)) voiceState('ready', 'Нажми «Говорить», когда будешь готов продолжить.');
        }
      }, 65);
      return true;
    } catch {
      stopSpeechDetection(turn);
      return false;
    }
  }

  async function toggleRecording(session, automatic = false) {
    if (!activeVoice(session) || capture || pending.has(dialogId)) return;
    const inform = message => activeVoice(session) && voiceState('ready', message);
    if (!API_ENDPOINT) return inform('Сервер LUMI недоступен.');
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      return inform('Запись с микрофона недоступна в этом браузере.');
    }
    const turn = {controller: new AbortController(), session, model: selectedModel, automatic};
    capture = turn;
    resetPlayback();
    voiceState('waiting', 'Запрашиваю доступ к микрофону…');
    try {
      try {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (Context && !session.audioContext) session.audioContext = new Context();
        if (session.audioContext?.state === 'suspended') session.audioContext.resume().catch(() => {});
      } catch {}
      const ios = tg?.platform === 'ios' || /iPhone|iPad|iPod/i.test(navigator.userAgent);
      turn.stream = await navigator.mediaDevices.getUserMedia({audio: ios ? true : {echoCancellation: true, noiseSuppression: true, channelCount: 1}});
      if (capture !== turn) { turn.stream.getTracks().forEach(track => track.stop()); return; }
      const formats = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus'];
      if (ios) formats.unshift('audio/mp4');
      else formats.push('audio/mp4');
      const mimeType = formats.find(type => MediaRecorder.isTypeSupported?.(type));
      turn.mimeType = mimeType || '';
      let recorder;
      try {
        recorder = new MediaRecorder(turn.stream, {...(mimeType && {mimeType}), audioBitsPerSecond: 48000});
      } catch { recorder = new MediaRecorder(turn.stream); }
      turn.recorder = recorder;
      const chunks = [];
      recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
      recorder.onstop = () => finishCapture(turn, chunks);
      recorder.onerror = () => {
        if (capture !== turn) return;
        releaseCapture(turn);
        inform('Ошибка записи. Попробуй ещё раз.');
      };
      recorder.start();
      const canDetect = detectEndOfSpeech(turn);
      turn.timer = setTimeout(() => submitCapture(turn), canDetect ? 25000 : 7300);
      voiceSend.hidden = canDetect;
      voiceState('listening', 'Слушаю. После паузы отвечу автоматически.');
    } catch (error) {
      if (capture !== turn) return;
      releaseCapture(turn);
      inform(error.name === 'NotAllowedError' ? 'Telegram не дал доступ к микрофону.' : 'Не удалось включить микрофон.');
    }
  }

  microphone.addEventListener('click', () => {
    if (capture || pending.has(dialogId)) return toast('Дождись текущего ответа.');
    replySpeech.stop();
    input.blur();
    voiceSession = new AbortController();
    voiceState('ready', 'Нажми «Говорить» и задай вопрос.');
    voicePanel.showModal();
    tg?.BackButton?.show();
    toggleRecording(voiceSession);
  });
  voicePanel.addEventListener('close', () => {
    if (voicePanel.open) return;
    if (capture && capture.session === voiceSession && !capture.committed) {
      const turn = capture;
      turn.controller.abort();
      releaseCapture(turn);
      if (turn.recorder?.state === 'recording') turn.recorder.stop();
    }
    voiceSession?.abort();
    resetPlayback();
    voiceSession?.audioContext?.close().catch(() => {});
    voiceSession = null;
    if (current === activeTab) tg?.BackButton?.hide();
  });
  $('#voice-close').addEventListener('click', () => voicePanel.close());
  $('#voice-read').addEventListener('click', () => voicePanel.close());
  voiceStart.addEventListener('click', () => toggleRecording(voiceSession));
  voiceSend.addEventListener('click', () => { if (capture) submitCapture(capture); });
  function renderTasks(){const tasks=storage.read('tasks'); const preview=$('#zero-task-list'); if(preview){preview.replaceChildren(); $('#zero-task-count').textContent=tasks.filter(t=>t.done).length+' из '+tasks.length; if(!tasks.length){const empty=document.createElement('p');empty.className='zero-task-empty';empty.textContent='Пока нет задач';preview.append(empty);} tasks.slice(0,3).forEach(t=>{const row=document.createElement('div');row.className='zero-task';const label=document.createElement('span');label.textContent=t.text;if(t.done)label.style.textDecoration='line-through';const check=document.createElement('button');check.type='button';check.textContent=t.done?'✓':'○';check.setAttribute('aria-label','Отметить задачу');check.onclick=()=>{t.done=!t.done;storage.write('tasks',tasks);renderTasks()};row.append(label,check);preview.append(row);});}const list=$('#tasks-list');list.innerHTML='';$('#day-count').textContent=tasks.length?`Выполнено: ${tasks.filter(t=>t.done).length} из ${tasks.length}`:'Нет дел';if(!tasks.length){list.innerHTML='<div class="empty">Планов пока нет. Добавь то, о чём хочется помнить.</div>';return;}tasks.forEach(t=>{const row=document.createElement('div');row.className='entry task-entry'+(t.done?' done':'');row.innerHTML=`<button class="check" aria-label="Отметить план">${t.done?'✓':''}</button><span></span><button class="remove" aria-label="Удалить">×</button>`;row.querySelector('span').textContent=t.text;row.querySelector('.check').onclick=()=>{t.done=!t.done;storage.write('tasks',tasks);renderTasks()};row.querySelector('.remove').onclick=()=>{storage.write('tasks',tasks.filter(x=>x.id!==t.id));renderTasks()};list.append(row);});}
  $('#task-form').addEventListener('submit',e=>{e.preventDefault();const input=$('#task-input'),text=input.value.trim();if(!text)return;const tasks=storage.read('tasks');tasks.unshift({id:Date.now(),text,done:false});storage.write('tasks',tasks);input.value='';renderTasks()});renderTasks();
  function renderNotes(){const notes=storage.read('notes');const list=$('#notes-list');list.innerHTML='';if(!notes.length){list.innerHTML='<div class="empty">Здесь появятся сохранённые заметки.</div>';return;}notes.forEach(n=>{const row=document.createElement('div');row.className='entry';row.innerHTML='<span></span><button aria-label="Удалить заметку">×</button>';row.querySelector('span').textContent=n.text;const small=document.createElement('small');small.textContent=new Date(n.at).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});row.querySelector('span').append(small);row.querySelector('button').onclick=()=>{storage.write('notes',notes.filter(x=>x.id!==n.id));renderNotes()};list.append(row);});}
  $('#note-form').addEventListener('submit',e=>{e.preventDefault();const input=$('#note-input'),text=input.value.trim();if(!text)return;const notes=storage.read('notes');notes.unshift({id:Date.now(),text,at:Date.now()});storage.write('notes',notes);input.value='';renderNotes();toast('Заметка сохранена')});renderNotes();
  const pcStatus = $('#pc-status');
  const pcUserKey = 'sync:' + (tg?.initDataUnsafe?.user?.id || 'guest');
  let connection = storage.read(pcUserKey, null);
  let running = false, syncTimer, syncAgain = false;
  const acknowledged = new Set();
  function pcControls() {
    $('#pc-forget').hidden = !connection;
    $('#pc-code').parentElement.hidden = !!connection;
  }
  function disconnectPC() {
    clearTimeout(syncTimer);
    connection = null;
    localStorage.removeItem('lumi:' + pcUserKey);
    acknowledged.clear();
    $('#pc-code').value = '';
    pcStatus.textContent = 'Синхронизация выключена.';
    pcControls();
  }
  function scheduleSync() {
    if (!connection) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncPC, 800);
  }
  async function syncPC() {
    if (running) { syncAgain = true; return; }
    if (!tg?.initData) { pcStatus.textContent = 'Открой LUMI через Telegram.'; return; }
    const session = connection || {code:$('#pc-code').value.trim(), after:0};
    if (!/^[0-9a-f]{48}$/i.test(session.code)) {pcStatus.textContent='Введи код из файла pair.txt на ПК.'; return;}
    connection = session;
    running = true;
    pcStatus.textContent = 'Подключаюсь к ПК…';
    try {
      const upload = [];
      for (const id of dialogIds()) {
        for (const m of dialogMessages(id)) {
          if (!acknowledged.has(m.id)) upload.push({...m, dialog:id});
        }
      }
      let pos = 0, more;
      do {
        const batch = [];
        let size = 0;
        while (pos < upload.length && batch.length < 50) {
          if (removedDialogs.has(upload[pos].dialog)) { pos++; continue; }
          const next = new TextEncoder().encode(JSON.stringify(upload[pos])).length;
          if (batch.length && size + next > 145000) break;
          batch.push(upload[pos++]); size += next;
        }
        const res = await fetch(API_ENDPOINT.replace(/\/$/,'')+'/dialogs/sync',{
          method:'POST', headers:{'Content-Type':'application/json','X-Lumi-Pair':session.code},
          body:JSON.stringify({initData:tg.initData,after:session.after,items:batch})
        });
        if (connection !== session) return;
        const data = await res.json();
        if (!res.ok) {
          if(res.status===403) disconnectPC();
          throw Error(data.error || 'Синхронизация временно недоступна.');
        }
        let visibleChanged = false;
        for (const {dialog,seq,...message} of data.rows) {
          session.after = seq;
          if (removedDialogs.has(dialog)) continue;
          const local = dialogMessages(dialog);
          if (!local.some(m => m.id === message.id)) {
            local.push(message);
            local.sort((a,b)=>a.at-b.at);
            saveDialog(dialog, local);
            if (dialog===dialogId) visibleChanged=true;
          }
          acknowledged.add(message.id);
        }
        for (const m of batch) acknowledged.add(m.id);
        storage.write(pcUserKey, session);
        if(visibleChanged && !pending.has(dialogId)) renderChat();
        more = data.more;
      } while (connection===session && (pos < upload.length || more));
      $('#pc-code').value='';
      pcStatus.textContent='Сохранено в SQL Server · '+new Date().toLocaleTimeString('ru-RU');
      if(current==='history') renderHistory();
      if(menu.open) recentList($('#recent-chats'),12);
    } catch (error) {
      pcStatus.textContent=error.message || 'Компьютер сейчас недоступен.';
      if(!storage.read(pcUserKey,null)) connection=null;
    } finally {
      running=false; pcControls();
      if(syncAgain){syncAgain=false;scheduleSync();}
    }
  }
  $('#pc-forget').onclick=disconnectPC;
  $('#pc-sync').onclick=syncPC;
  document.addEventListener('visibilitychange',()=>{if(!document.hidden) scheduleSync();});
  pcControls();
  scheduleSync();
  function renderHistory(){ recentList($('#history-list'), Infinity); }
  function deleteDialog(id, confirmed = false) {
    if (pending.has(id) || (id === dialogId && (preparingPhoto || capture))) {
      toast('Сначала дождись завершения текущего действия');
      return;
    }
    if (!confirmed && !confirm('Удалить этот чат с устройства? Копия в SQL Server, если она есть, сохранится.')) return;
    try {
      storage.write('removedDialogs', [...removedDialogs, id]);
    } catch {
      toast('Не удалось сохранить удаление на устройстве');
      return;
    }
    removedDialogs.add(id);
    try { replyRatings.forget(dialogMessages(id).map(item=>item.id)); } catch {}
    localStorage.removeItem(prefix + id);
    drafts.delete(id);
    if (id === dialogId) {
      replySpeech.stop();
      dialogId = uid();
      storage.write('activeDialog', dialogId);
      input.value = '';
      showPhoto(null);
      resizeInput();
      if (voicePanel.open) voicePanel.close();
      window.speechSynthesis?.cancel();
      renderChat();
      syncComposer();
    }
    renderHistory();
    if (menu.open) recentList($('#recent-chats'), 12);
    const list = menu.open ? $('#recent-chats') : $('#history-list');
    (list.querySelector('.dialog-link') || (menu.open ? $('#close-menu') : $('#history [data-new-chat]'))).focus();
    toast('Чат удалён с устройства');
  }
  function clearDialogs() {
    replySpeech.stop();
    disconnectPC();
    const ids = dialogIds();
    try { replyRatings.forget(ids.flatMap(id=>dialogMessages(id).map(item=>item.id))); } catch {}
    for (const id of ids) localStorage.removeItem(prefix + id);
    drafts.clear();
    dialogId = uid();
    storage.write('activeDialog', dialogId);
    input.value = ''; showPhoto(null); resizeInput();
    renderChat(); renderHistory(); syncComposer();
  }
  $('#clear-history').onclick = () => {
    if (confirm('Удалить все чаты на этом устройстве и отключить синхронизацию?')) clearDialogs();
  };
  $('#clear-data').onclick = () => {
    if (!confirm('Удалить профиль, чаты, заметки, планы и память LUMI на этом устройстве?')) return;
    clearDialogs();
    localStorage.removeItem('lumi:'+memoryKey); localStorage.removeItem('lumi:'+enabledKey); memoryEnabled.checked=true; refreshNotes();
    if (personalKey) localStorage.removeItem('lumi:' + personalKey);
    localStorage.removeItem('lumi:' + personalityKey);
    renderPersonalMemory();
    prefs.value='';
    for (const key of ['tasks','notes','replyPrefs',replyStyleKey,'profile']) localStorage.removeItem('lumi:'+key);
    renderTasks(); renderNotes(); renderProfile(); renderReplyStyle(); toast('Локальные данные удалены');
  };
  function openMaps(url) {
    if (tg?.initData && tg.openLink) tg.openLink(url);
    else window.open(url, '_blank', 'noopener,noreferrer');
  }
  $('#map-form').addEventListener('submit', event => {
    event.preventDefault();
    const query = $('#map-query').value.trim();
    if (query) openMaps('https://yandex.ru/maps/?' + new URLSearchParams({text: query}));
  });
  for (const tile of $$('.map-tile')) tile.addEventListener('click', event => {
    if (!tg?.initData || !tg.openLink) return;
    event.preventDefault();
    openMaps(tile.href);
  });
  const locateButton = $('#locate');
  locateButton.addEventListener('click', locateWeather);
  async function locateWeather() {
    locateButton.disabled = true;
    $('#weather-place').textContent = 'Определяю местоположение…';
    try {
      const coords = await getWeatherPosition();
      if (!coords) {
        $('#weather-place').textContent = 'Нет доступа к геопозиции';
        return;
      }
      const params = new URLSearchParams({
        ...coords, current: 'temperature_2m,apparent_temperature,weather_code',
        daily: 'temperature_2m_max,temperature_2m_min', timezone: 'auto',
      });
      const response = await fetch('https://api.open-meteo.com/v1/forecast?' + params);
      if (!response.ok) throw Error();
      const {current: weather, daily} = await response.json();
      const degrees = value => Math.round(value) + '°';
      const temperature = degrees(weather.temperature_2m);
      const feels = degrees(weather.apparent_temperature);
      const [, symbol, condition] = conditions.find(([limit]) => weather.weather_code <= limit);
      $('#temperature').textContent = temperature;
      $('#weather-place').textContent = 'Рядом с тобой';
      $('#weather-detail').textContent = condition + ' · Ощущается как ' + feels + ' · ' + degrees(daily.temperature_2m_min[0]) + ' / ' + degrees(daily.temperature_2m_max[0]);
      $('#weather-icon').textContent = symbol;
      $('#home-weather-place').textContent = 'Рядом с тобой';
      $('#home-weather-status').textContent = temperature + ', ' + condition.toLocaleLowerCase('ru-RU');
      $('#home-temperature').textContent = temperature;
      $('#home-feels').textContent = 'Ощущается как ' + feels;
    } catch {
      $('#weather-place').textContent = 'Прогноз временно недоступен';
    } finally { locateButton.disabled = false; }
  }
  $('#zero-digest').addEventListener('click',()=>{ $('#news-list').scrollIntoView({behavior:'smooth',block:'start'}); });
  const newsTopics = {world: 'Мир', technology: 'Технологии', sport: 'Спорт', culture: 'Культура'};
  const newsCache = new Map(), newsRequests = new Map();
  const relativeTime = new Intl.RelativeTimeFormat('ru', {numeric: 'auto'});
  const newsList = $('#news-list');
  let newsCategory = 'for-you', newsRender = 0;
  const newsMarks = createNewsMarks({id: tg?.initData ? telegramId : null,
    cloud: tg?.isVersionAtLeast?.('6.9') === false ? null : tg?.CloudStorage, storage: localStorage});
  let marksState = newsMarks?.cached(), marksLoad, marksLoaded = false;
  const pendingNewsMarks = new Map();
  function fetchNews(category) {
    const cached = newsCache.get(category);
    if (cached && Date.now() - cached.at < 300000) return Promise.resolve(cached.items);
    if (newsRequests.has(category)) return newsRequests.get(category);
    const params = new URLSearchParams({category, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone});
    const request = fetch(API_ENDPOINT.replace(/\/$/, '') + '/news?' + params)
      .then(async response => {
        if (!response.ok) throw Error('Источник временно недоступен.');
        const data = await response.json();
        if (category !== 'all' && category !== 'world' && data.category !== category) throw Error('Категории пока недоступны на сервере.');
        const items = data.items.flatMap(item => {
          try {
            const url = new URL(item.url);
            if (url.protocol !== 'https:' || typeof item.title !== 'string' || !Number.isFinite(Date.parse(item.date))) return [];
            const topic = Object.hasOwn(newsTopics, item.topic) ? item.topic : 'world';
            return category === 'all' || topic === category ? [{...item, topic, url: url.href}] : [];
          } catch { return []; }
        });
        newsCache.set(category, {at: Date.now(), items});
        return items;
      })
      .finally(() => newsRequests.delete(category));
    newsRequests.set(category, request);
    return request;
  }
  function newsTime(date) {
    const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(date)) / 60000));
    if (minutes < 60) return relativeTime.format(-minutes, 'minute');
    if (minutes < 1440) return relativeTime.format(-Math.floor(minutes / 60), 'hour');
    return new Date(date).toLocaleDateString('ru-RU', {day: 'numeric', month: 'short'});
  }
  function newsNode(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content) node.textContent = content;
    return node;
  }
  const personalNews = $('#news-personal');
  const personalInfo = $('#news-personal-info');
  const personalPills = $('#news-source-pills');
  const personalEdit = $('#news-sources-edit');
  const personalEditor = $('#news-sources-editor');
  const personalStatus = $('#news-sources-status');
  const personalOptions = $('#news-source-options');
  const personalInput = $('#news-source-input');
  const personalSave = $('#news-sources-save');
  const personalCancel = $('#news-sources-cancel');
  const personalAdd = $('#news-source-add');
  const preferences = createNewsSourcePreferences({
    id: tg?.initData ? tg.initDataUnsafe?.user?.id : null,
    cloud: tg?.isVersionAtLeast?.('6.9') ? tg.CloudStorage : null,
    storage: {getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value)},
  });
  const sourceRequests = new Map(), sourceCache = new Map();
  let selectedSources = null, readSources;
  let sourceDraft = new Set(), sourceSaving = false;

  function setSourceStatus(message = '') {
    personalStatus.textContent = message;
    personalStatus.hidden = !message;
  }
  function showSourceEditor(open) {
    personalEditor.hidden = !open;
    personalEdit.setAttribute('aria-expanded', String(open));
    if (open) {
      sourceDraft = new Set(selectedSources);
      personalInput.value = '';
      renderSourceOptions();
      personalInput.focus();
    }
  }
  function renderSourceOptions() {
    const names = [...new Set([...Object.keys(newsSourceCatalog), ...sourceDraft])];
    personalOptions.replaceChildren(...names.map(name => {
      const connected = connectedNewsSource(name);
      const label = newsNode('label', 'news-source-choice');
      const input = newsNode('input');
      input.type = 'checkbox';
      input.checked = sourceDraft.has(name);
      input.disabled = sourceSaving;
      const copy = newsNode('span', '', connected?.name || '@' + name);
      copy.append(newsNode('small', '', connected ? '@' + name + ' · Лента редакции' : 'Только ссылка'));
      input.onchange = () => {
        if (input.checked && sourceDraft.size >= newsSourceLimit) {
          input.checked = false;
          setSourceStatus('Можно добавить не более ' + newsSourceLimit + ' каналов.');
          return;
        }
        if (input.checked) sourceDraft.add(name);
        else sourceDraft.delete(name);
        setSourceStatus();
      };
      label.append(input, copy);
      return label;
    }));
  }
  function addTypedSource() {
    const name = normalizeNewsSource(personalInput.value);
    if (!name) {
      setSourceStatus('Укажи публичный @канал или ссылку t.me. Ссылки-приглашения не подходят.');
      return false;
    }
    if (!sourceDraft.has(name) && sourceDraft.size >= newsSourceLimit) {
      setSourceStatus('Можно добавить не более ' + newsSourceLimit + ' каналов.');
      return false;
    }
    sourceDraft.add(name);
    personalInput.value = '';
    renderSourceOptions();
    setSourceStatus(connectedNewsSource(name) ? 'Канал выбран. Нажми «Сохранить».' :
      'Добавлен в список как ссылка. Карточек этого канала пока нет.');
    return true;
  }
  personalAdd.onsubmit = event => {
    event.preventDefault();
    addTypedSource();
  };
  personalEdit.onclick = () => {
    setSourceStatus();
    showSourceEditor(personalEditor.hidden);
  };
  personalCancel.onclick = () => {
    setSourceStatus();
    showSourceEditor(false);
    personalEdit.focus();
  };
  personalSave.onclick = async () => {
    if (sourceSaving || !preferences || selectedSources === null) return;
    if (personalInput.value.trim() && !addTypedSource()) return;
    const next = [...sourceDraft];
    sourceSaving = true;
    personalSave.disabled = personalCancel.disabled = personalEdit.disabled = true;
    personalAdd.querySelectorAll('input,button').forEach(node => { node.disabled = true; });
    personalOptions.querySelectorAll('input').forEach(node => { node.disabled = true; });
    setSourceStatus('Сохраняю список…');
    try {
      await preferences.save(next);
      selectedSources = next;
      showSourceEditor(false);
      if (newsCategory === 'for-you') {
        setSourceStatus('Каналы сохранены.');
        loadNews('for-you');
      }
    } catch {
      setSourceStatus('Не удалось сохранить список. Попробуй ещё раз.');
    } finally {
      sourceSaving = false;
      personalSave.disabled = personalCancel.disabled = personalEdit.disabled = false;
      personalAdd.querySelectorAll('input,button').forEach(node => { node.disabled = false; });
      personalOptions.querySelectorAll('input').forEach(node => { node.disabled = false; });
      if (newsCategory === 'for-you' && personalEditor.hidden) personalEdit.focus();
    }
  };

  function renderSourceHeader() {
    const names = selectedSources || [];
    personalEdit.hidden = !preferences || selectedSources === null;
    personalEdit.textContent = names.length ? 'Мои каналы' : 'Добавить каналы';
    personalInfo.textContent = !preferences
      ? 'Открой LUMI в Telegram, чтобы настроить ленту своего аккаунта.'
      : selectedSources === null ? 'Загружаю список каналов…'
      : names.length ? 'Новости из лент редакций, которые ты выбрал.'
      : 'Выбери каналы, которые читаешь. LUMI не запрашивает список твоих подписок.';
    personalPills.hidden = !names.length;
    personalPills.replaceChildren(...names.map(name => {
      const entry = newsNode('li');
      const connected = connectedNewsSource(name);
      const link = newsNode('a', '', '@' + name);
      link.href = 'https://t.me/' + name;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.title = connected ? 'Открыть канал: ' + connected.name : 'Открыть канал в Telegram';
      if (typeof tg?.openTelegramLink === 'function') link.onclick = event => {
        event.preventDefault();
        tg.openTelegramLink(link.href);
      };
      entry.append(link);
      return entry;
    }));
  }

  function fetchPublisherNews(source) {
    const cached = sourceCache.get(source);
    if (cached && Date.now() - cached.at < 300000) return Promise.resolve(cached.items);
    if (sourceRequests.has(source)) return sourceRequests.get(source);
    const params = new URLSearchParams({source});
    const request = fetch(API_ENDPOINT.replace(/\/$/, '') + '/news?' + params)
      .then(async response => {
        if (!response.ok) throw Error('Source unavailable');
        const data = await response.json();
        if (data.source !== source || !Array.isArray(data.items)) throw Error('Source unavailable');
        const publisher = connectedNewsSource(source);
        const items = data.items.flatMap(item => {
          try {
            const url = new URL(item.url);
            if (url.protocol !== 'https:' || typeof item.title !== 'string' || !Number.isFinite(Date.parse(item.date))) return [];
            return [{...item, sourceName: publisher.name, topic: publisher.topic, url: url.href}];
          } catch { return []; }
        });
        sourceCache.set(source, {at: Date.now(), items});
        return items;
      })
      .finally(() => sourceRequests.delete(source));
    sourceRequests.set(source, request);
    return request;
  }

  function sourceRetry(label) {
    const retry = newsNode('button', 'digest-action', label);
    retry.type = 'button';
    retry.onclick = () => loadNews('for-you');
    return retry;
  }

  async function loadPersonalNews(isCurrent) {
    renderSourceHeader();
    if (!preferences) {
      newsList.replaceChildren();
      return;
    }
    if (selectedSources === null) {
      try {
        readSources ||= preferences.load().finally(() => { readSources = null; });
        const saved = await readSources;
        if (!isCurrent()) return;
        selectedSources = saved;
        renderSourceHeader();
      } catch {
        if (!isCurrent()) return;
        personalInfo.textContent = 'Не удалось прочитать сохранённые каналы.';
        newsList.replaceChildren(sourceRetry('Повторить'));
        return;
      }
    }
    if (!selectedSources.length) {
      newsList.replaceChildren(newsNode('p', 'empty', 'Здесь будут новости из выбранных каналов.'));
      return;
    }
    const supported = selectedSources.filter(connectedNewsSource);
    if (!supported.length) {
      newsList.replaceChildren(newsNode('p', 'empty', 'У этих каналов пока нет подключённой ленты. Их можно открыть по ссылкам выше.'));
      return;
    }
    const results = await Promise.allSettled(supported.map(fetchPublisherNews));
    if (!isCurrent()) return;
    const available = results.filter(result => result.status === 'fulfilled');
    const cards = mergePersonalNews(available.map(result => result.value));
    const nodes = cards.map(newsCard);
    if (available.length < results.length) {
      nodes.unshift(newsNode('p', 'empty', available.length ? 'Часть лент временно недоступна.' : 'Ленты временно недоступны.'), sourceRetry('Обновить ленту'));
    } else if (!cards.length) {
      nodes.push(newsNode('p', 'empty', 'Пока нет свежих новостей из выбранных источников.'));
    }
    newsList.replaceChildren(...nodes);
  }
  const newsDiscussions = new Map();
  let contextSnapshot = {at: 0, items: []};
  let contextRequest;
  async function readNewsContext(address) {
    const url = new URL(address);
    if (url.origin !== 'https://lenta.ru' || !/^\/news\//.test(url.pathname)) return;
    if (Date.now() - contextSnapshot.at > 120000) {
      contextRequest ||= (async () => {
        try {
          const endpoint = 'https://raw.githubusercontent.com/aleksdevhub/lumi-ai/news-context/latest.json';
          const aborter = new AbortController();
          const timer = setTimeout(() => aborter.abort(), 2800);
          try {
            const response = await fetch(endpoint, {signal: aborter.signal, credentials: 'omit', referrerPolicy: 'no-referrer'});
            if (!response.ok) return;
            const data = await response.text();
            if (data.length > 200000) return;
            const items = JSON.parse(data);
            if (Array.isArray(items)) contextSnapshot.items = items.slice(0,240);
          } finally { clearTimeout(timer); }
        } catch { /* The server can still read the selected article or use its own context. */ }
        finally { contextSnapshot.at = Date.now(); }
      })().finally(() => { contextRequest = null; });
      await contextRequest;
    }
    const canonical = url.origin + url.pathname;
    const match = contextSnapshot.items.find(row => row?.url === canonical && typeof row.title === 'string' &&
      typeof row.snippet === 'string' && row.snippet.length >= 60 &&
      Math.abs(Date.now() - Date.parse(row.date)) < 7 * 86400000);
    if (match) return {url:canonical, title:match.title.slice(0,200), snippet:match.snippet.slice(0,240), date:match.date};
  }

  async function discussNews(item) {
    if (current !== 'news') return;
    if (!tg?.initData) return toast('Открой LUMI в Telegram, чтобы обсудить новость.');
    if (preparingPhoto || capture) return toast('Сначала закончи запись или подготовку вложения');
    const ongoing = newsDiscussions.get(item.url);
    if (ongoing && pending.has(ongoing)) return openDialog(ongoing);
    // Keep an unrelated conversation and any text/photo draft intact.
    const target = dialogMessages(dialogId).length || input.value || draftPhoto || pending.has(dialogId) ? uid() : dialogId;
    openDialog(target);
    newsDiscussions.set(item.url, target);
    try {
      const title = Array.from(item.title.replace(/\s+/gu, ' ').trim()).slice(0, 360).join('');
      await sendMessage('Расскажи подробнее: «' + title + '»\n' + item.url, false, null, null, {articleUrl: item.url});
    } finally {
      if (newsDiscussions.get(item.url) === target) newsDiscussions.delete(item.url);
    }
  }
  function newsMarkActive(url,kind) {
    return pendingNewsMarks.get(url)?.get(kind)?.enabled ??
      Boolean(kind === 'like' ? marksState?.liked.has(url) : marksState?.saved.has(url));
  }

  function paintNewsMark(button, url, kind) {
    const active = newsMarkActive(url,kind);
    const busy = Boolean(pendingNewsMarks.get(url)?.has(kind));
    button.setAttribute('aria-pressed',String(active));
    button.toggleAttribute('data-saving',busy);
    if(kind==='like'){let count=button.querySelector('.zero-like-count');if(!count){count=document.createElement('span');count.className='zero-like-count';button.append(count);}count.textContent=active?'1':'0';count.title='Твоя реакция';}
    button.title = kind === 'like' ? (active ? 'Убрать лайк' : 'Поставить лайк') :
      (active ? 'Убрать из сохранённых' : 'Сохранить новость');
  }

  function paintNewsMarks(changedUrl) {
    for (const button of newsList.querySelectorAll('[data-news-mark]')) {
      const url = button.closest('[data-news-story]').dataset.newsStory;
      if (!changedUrl || url === changedUrl) paintNewsMark(button,url,button.dataset.newsMark);
    }
  }

  function loadMarks() {
    if (marksLoaded || !newsMarks) return Promise.resolve(marksState);
    marksLoad ||= newsMarks.load().then(state => {
      marksState = state;
      marksLoaded = true;
      paintNewsMarks();
      return state;
    }).finally(() => { marksLoad = null; });
    return marksLoad;
  }

  function renderSavedNews(focusIndex) {
    const merged = new Map(marksState?.saved || []);
    for (const [url, pending] of pendingNewsMarks) {
      const change = pending.get('save');
      if (change) {
        if (change.enabled) merged.set(url,change.snapshot);
        else merged.delete(url);
      }
    }
    const items = [...merged.values()].sort((a,b) => b.savedAt - a.savedAt);
    newsList.replaceChildren(...(items.length ? items.map(newsCard) :
      [newsNode('p','empty','Здесь будут новости, которые ты сохранишь. Нажми на закладку на любой карточке.')]));
    if (Number.isInteger(focusIndex)) {
      const buttons = newsList.querySelectorAll('[data-news-mark="save"]');
      (buttons[Math.min(focusIndex,buttons.length-1)] || $('[data-category="saved"]')).focus({preventScroll:true});
    }
  }

  async function toggleNewsMark(kind,item,button) {
    if (!newsMarks) return toast('Открой LUMI в Telegram, чтобы ставить лайки и сохранять новости.');
    const url = newsMarkUrl(item.url);
    if (!url) return;
    const pending = pendingNewsMarks.get(url) || new Map();
    const previous = pending.get(kind);
    const enabled = !newsMarkActive(url,kind);
    const snapshot = kind === 'save' && enabled ? pendingBookmark(item) : null;
    if (kind === 'save' && enabled && !snapshot) return toast('Не удалось сохранить карточку.');
    const change = previous || {};
    Object.assign(change,{enabled,snapshot,item});
    pending.set(kind,change);
    pendingNewsMarks.set(url,pending);
    paintNewsMarks(url);
    if (kind === 'save' && current === 'news' && newsCategory === 'saved') {
      const index = [...newsList.querySelectorAll('[data-news-mark="save"]')].indexOf(button);
      renderSavedNews(index >= 0 ? index : undefined);
    }
    if (previous) return; // A second tap changes the queued choice immediately.
    let committed = false;
    try {
      await loadMarks().catch(() => {}); // The state preview never waits for the account store.
      const state = marksState ||= {liked:new Set(),saved:new Map()};
      const actual = () => kind === 'like' ? state.liked.has(url) : state.saved.has(url);
      let wrote = false;
      while (actual() !== change.enabled) {
        const enable = change.enabled;
        if (enable && state.liked.size + state.saved.size >= newsMarkLimit) {
          return toast('Место для отметок закончилось. Убери одну из старых отметок.');
        }
        const updated = await newsMarks.set(kind,change.item,enable);
        wrote = true;
        if (kind === 'like') {
          if (enable) state.liked.add(url);
          else state.liked.delete(url);
        } else {
          if (enable) state.saved.set(url,updated.saved.get(url));
          else state.saved.delete(url);
        }
      }
      committed = true;
      if (wrote && kind === 'save') toast(actual() ? 'Добавлено в «Сохранённое»' : 'Убрано из «Сохранённого»');
    } catch {
      toast('Не удалось изменить отметку. Попробуй ещё раз.');
    } finally {
      pending.delete(kind);
      if (!pending.size) pendingNewsMarks.delete(url);
      if (!committed && kind === 'save' && current === 'news' && newsCategory === 'saved') renderSavedNews();
      paintNewsMarks(url);
    }
  }

  function newsMarkButton(kind, item, url) {
    const button = newsNode('button','digest-action digest-mark');
    button.type = 'button';
    button.dataset.newsMark = kind;
    button.setAttribute('aria-label',kind === 'like' ? 'Нравится' : 'Закладка');
    setIcon(button,kind === 'like' ? 'heart' : 'bookmark');
    paintNewsMark(button,url,kind);
    button.onclick = () => toggleNewsMark(kind,item,button);
    return button;
  }

  function newsCard(item, index) {
    const card = newsNode('article', 'digest-card');
    const body = newsNode('div', 'digest-body');
    const art = newsNode('div', 'digest-art');
    art.setAttribute('aria-hidden', 'true');
    art.append(newsNode('b', '', String(index + 1).padStart(2, '0')));
    const artIcon = newsNode('span');
    setIcon(artIcon, index % 2 ? 'sun' : 'bookmark');
    art.append(artIcon);
    const coverUrl = newsImageUrl(item.imageUrl);
    if (coverUrl) {
      const cover = newsNode('img', 'digest-cover');
      cover.alt = '';
      cover.loading = 'lazy';
      cover.decoding = 'async';
      cover.referrerPolicy = 'no-referrer';
      cover.addEventListener('load', () => art.classList.add('digest-art--covered'), {once: true});
      cover.addEventListener('error', () => cover.remove(), {once: true});
      art.append(cover);
      cover.src = coverUrl;
    }
    const copy = newsNode('div', 'digest-copy');
    const meta = newsNode('div', 'digest-meta');
    meta.append(newsNode('b', '', item.sourceName || newsTopics[item.topic]), newsNode('span', '', newsTime(item.date)));
    const title = newsNode('h2');
    const link = newsNode('a', '', item.title);
    link.href = item.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    title.append(link);
    const action = newsNode('button', 'digest-action', 'Обсудить');
    action.type = 'button';
    action.onclick = () => discussNews(item);
    const actions = newsNode('div','digest-card-actions');
    action.classList.add('zero-discuss');
    const url = newsMarkUrl(item.url);
    if (url) {
      card.dataset.newsStory = url;
      const marks = newsNode('div','digest-marks');
      marks.append(newsMarkButton('like',item,url), newsMarkButton('save',item,url));
      actions.append(marks);
    }
    actions.append(action);
    copy.append(meta,title);
    if(typeof item.summary==='string' && item.summary.trim())copy.append(newsNode('p','zero-news-summary',item.summary));
    body.append(art,copy);
    card.append(body,actions);
    return card;
  }
  async function loadNews(category = newsCategory, {quiet = false} = {}) {
    const render = quiet ? newsRender : ++newsRender;
    const isCurrent = () => !quiet && render === newsRender && newsCategory === category;
    if (!quiet) {
      personalNews.hidden = category !== 'for-you';
      $('#zero-brief').hidden = category !== 'for-you';
      if (personalNews.hidden) {
        showSourceEditor(false);
        setSourceStatus();
      }
      newsList.setAttribute('aria-busy', 'true');
      newsList.replaceChildren(newsNode('p','empty',category === 'saved' ? 'Загружаю сохранённые…' : 'Загружаю новости…'));
      if (category !== 'saved') loadMarks().catch(() => { /* An unavailable account store must not block the feeds. */ });
    }
    try {
      if (category === 'saved') {
        if (!newsMarks) {
          if (isCurrent()) newsList.replaceChildren(newsNode('p','empty','Открой LUMI в Telegram, чтобы увидеть свои сохранённые новости.'));
          return;
        }
        if (isCurrent() && (marksState || pendingNewsMarks.size)) renderSavedNews();
        try { await loadMarks(); }
        catch (error) { if (!marksState && !pendingNewsMarks.size) throw error; }
        if (isCurrent()) renderSavedNews();
        return;
      }
      if (category === 'for-you') return await loadPersonalNews(isCurrent);
      const items = await fetchNews(category);
      if (category === 'all') {
        const badge = $('#home-news-count');
        const today = new Date().toDateString();
        const count = items.filter(item => new Date(item.date).toDateString() === today).length;
        badge.hidden = count === 0;
        badge.textContent = count + ' за сегодня';
      }
      if (isCurrent()) {
        newsList.replaceChildren(...(items.length ? items.map(newsCard) : [newsNode('p', 'empty', 'В этой категории пока нет свежих новостей.')]));
      }
    } catch (error) {
      if (isCurrent()) {
        const retry = newsNode('button', 'digest-action', category === 'saved' ? 'Повторить' : 'Обновить ленту');
        retry.type = 'button';
        retry.onclick = () => loadNews(category);
        const message = category === 'saved' ? 'Не удалось загрузить сохранённые новости.' :
          error.message === 'Категории пока недоступны на сервере.' ? error.message : 'Не удалось загрузить новости.';
        newsList.replaceChildren(newsNode('p', 'empty', message), retry);
      }
    } finally {
      if (isCurrent()) newsList.setAttribute('aria-busy', 'false');
    }
  }
  const filters = $$('[data-category]');
  for (const button of filters) button.onclick = () => {
    if (newsCategory === button.dataset.category) return;
    newsCategory = button.dataset.category;
    for (const filter of filters) filter.setAttribute('aria-pressed', String(filter === button));
    loadNews();
  };
  loadNews('all', {quiet: true});
  const shortcutButtons = $$('[data-home-shortcut]');
  const shortcutSupported = tg?.initData && tg?.isVersionAtLeast?.('8.0') && typeof tg.addToHomeScreen === 'function';
  let shortcutStatus = shortcutSupported ? 'unknown' : 'unsupported';

  function updateShortcut(status) {
    shortcutStatus = status;
    shortcutButtons.forEach(button => {
      const label = button.querySelector('[data-shortcut-label]');
      if (status === 'added') label.textContent = 'Ярлык добавлен';
      else label.textContent = button.classList.contains('home-install') ? 'На главный экран' : 'Добавить на главный экран';
    });
  }

  shortcutButtons.forEach(button => button.addEventListener('click', () => {
    if (shortcutStatus === 'added') return toast('LUMI уже есть на домашнем экране.');
    if (shortcutStatus === 'unsupported') return toast('Ярлык доступен в поддерживаемых мобильных версиях Telegram.');
    try { tg.addToHomeScreen(); } catch { toast('Telegram не смог добавить ярлык на этом устройстве.'); }
  }));

  if (shortcutSupported) {
    tg.onEvent?.('homeScreenAdded', () => updateShortcut('added'));
    try { tg.checkHomeScreenStatus?.(updateShortcut); } catch {}
  }

  function updateFullscreen() {
    document.documentElement.classList.toggle('telegram-fullscreen', tg?.isFullscreen === true);
    fitViewport();
  }

  if (tg?.initData && tg?.isVersionAtLeast?.('8.0')) {
    tg.onEvent?.('fullscreenChanged', updateFullscreen);
    tg.onEvent?.('safeAreaChanged', updateFullscreen);
    tg.onEvent?.('contentSafeAreaChanged', updateFullscreen);
    updateFullscreen();
    if (!tg.isFullscreen) {
      try { tg.requestFullscreen?.(); } catch {}
    }
  }

  tg?.BackButton?.onClick(() => {
    if (voicePanel.open) voicePanel.close();
    else if (modelPicker.open) modelPicker.close();
    else if (menu.open) menu.close();
    else if (!$('#zero-exact-frame').hidden) zeroEvent('lumi-zero-back');
    else if (current==='settings' && settingsFromZero) returnFromSettings();
    else goBack();
  });
  const intro = $('#onboarding');
  const introForm = $('#intro-form');
  if (!storage.read('profile', null) && !storage.read('introSeen', false)) {
    introForm.elements.name.value = tg?.initDataUnsafe?.user?.first_name || '';
    introForm.elements.model.value = selectedModel === 'lumi-nova' ? 'lumi-flash' : selectedModel;
    checkNova();
    intro.showModal();
  }
  $('#skip-intro').onclick = () => intro.close();
  intro.addEventListener('close', () => { try { storage.write('introSeen', true); } catch {} });
  introForm.addEventListener('submit', event => {
    event.preventDefault();
    const name = introForm.elements.name.value.trim();
    if (!name) { introForm.elements.name.value = ''; introForm.reportValidity(); return; }
    try {
      storage.write('profile', {name, age: introForm.elements.age.value, city: ''});
      selectedModel = introForm.elements.model.value;
      storage.write('selectedModelV2', selectedModel);
      renderProfile();
      renderModel();
      intro.close();
    } catch { toast('Не удалось сохранить профиль на устройстве'); }
  });
  // Zero uses the original standalone layout. The existing Mini App remains
  // the host for authenticated requests, persistence and advanced tools.
  const zeroFrame = $('#zero-exact-frame');
  const zeroBack = $('#zero-exact-return');
  let settingsFromZero=false;
  function returnFromSettings() {
    if(settingsFromZero){showZero();return;}
    goBack();
  }
  $('#zero-settings-back').onclick=returnFromSettings;
  $$('[data-zero-news-settings]').forEach(button=>button.onclick=()=>{
    showZero();
    zeroFrame.contentWindow?.dispatchEvent(new CustomEvent('lumi-zero-news-settings',{detail:button.dataset.zeroNewsSettings}));
  });
  function updateZeroViewport() {
    const {embedded,top,bottom}=zeroViewport(tg);
    const visible=embedded && !zeroFrame.hidden;
    document.body.classList.toggle('zero-telegram-open',visible);
    zeroFrame.style.setProperty('--zero-top', top+'px');
    zeroFrame.style.setProperty('--zero-bottom', bottom+'px');
    document.body.style.setProperty('--zero-settings-top', top+'px');
    document.body.style.setProperty('--zero-settings-bottom', bottom+'px');
    if(visible) {
      const color=themeRoot.dataset.theme==='dark'?'#000000':'#f2f2f2';
      document.body.style.setProperty('--zero-surface',color);
      try {tg.setHeaderColor(color);tg.setBackgroundColor(color);tg.setBottomBarColor?.(color);} catch {}
    }
  }
  for(const name of ['fullscreenChanged','safeAreaChanged','contentSafeAreaChanged','viewportChanged']) {
    tg?.onEvent?.(name, updateZeroViewport);
  }
  new MutationObserver(updateZeroViewport).observe(themeRoot,{attributes:true,attributeFilter:['data-theme']});
  function zeroEvent(type) {
    zeroFrame.contentWindow?.dispatchEvent(new Event(type));
  }
  function showZero() {
    zeroBack.hidden = true;
    settingsFromZero=false;
    if (!zeroFrame.hasAttribute('src')) zeroFrame.src = './zero-exact.html?v=settings-1';
    zeroFrame.hidden = false;
    updateZeroViewport();
    tg?.BackButton?.hide();
    zeroEvent('lumi-zero-refresh');
  }
  function zeroNavigateLegacy(section) {
    if (!['settings','chat','profile','daily'].includes(section)) return;
    zeroFrame.hidden = true;
    updateZeroViewport();
    applyTheme();
    zeroBack.hidden = false;
    settingsFromZero=section==='settings';
    show(section);
    if(settingsFromZero) {
      document.querySelector('main').scrollTop=0;
      tg?.BackButton?.show();
    }
    if(section==='chat') renderChat();
  }
  zeroBack.onclick = showZero;
  const zeroPrefs = 'zero:prefs:' + (tg?.initData && telegramId ? telegramId : 'web');
  let zeroSourcesChange;
  let zeroNewsOriginal = new Map();
  function zeroCard(item, subscribed) {
    const id = newsMarkUrl(item.url);
    if (!id) return null;
    const topic = /\b(?:gta|gaming|steam|xbox|playstation)\b|\u0432\u0438\u0434\u0435\u043e\u0438\u0433\u0440|\u0438\u0433\u0440\u043e\u0432\u0430\u044f/iu;
    const ai = /\b(?:ai|gpt|gemini|llm)\b|\u043d\u0435\u0439\u0440\u043e\u0441\u0435\u0442|\u0438\u0441\u043a\u0443\u0441\u0441\u0442\u0432\u0435\u043d\u043d\u044b\u0439 \u0438\u043d\u0442\u0435\u043b\u043b\u0435\u043a\u0442/iu;
    const cat = topic.test(item.title) ? 'Игры' : ai.test(item.title) ? 'ИИ' :
      item.topic === 'technology' ? 'Технологии' : newsTopics[item.topic] || 'Мир';
    return {id, cat, title:item.title, desc:item.summary || '', img:newsImageUrl(item.imageUrl),
      source:item.sourceName || new URL(item.url).hostname.replace(/^www\./,''), when:newsTime(item.date), subscribed};
  }
  function zeroMarks(items) {
    return {
      liked:Object.fromEntries(items.filter(item=>newsMarkActive(item.id,'like')).map(item=>[item.id,true])),
      saved:Object.fromEntries(items.filter(item=>newsMarkActive(item.id,'save')).map(item=>[item.id,true])),
    };
  }
  window.LumiZero = Object.freeze({
    snapshot() {
      const chats = dialogIds().map(id=>{
        const entries=dialogMessages(id);
        const first=entries.find(x=>x.role==='user');
        const date=new Date(entries.at(-1)?.at || 0);
        const yesterday=new Date(); yesterday.setDate(yesterday.getDate()-1);
        const group=date.toDateString()===new Date().toDateString()?'Сегодня':date.toDateString()===yesterday.toDateString()?'Вчера':'Раньше';
        return {id,group,title:storage.read('dialogTitles',{})[id]||first?.text?.slice(0,55)||'Фото',at:+date,
          messages:entries.filter(m=>m.role==='user'||m.role==='assistant').map(m=>({u:m.role==='user',t:m.text||'',photo:m.thumb||''}))};
      }).sort((a,b)=>b.at-a.at);
      return {embedded:zeroViewport(tg).embedded,active:dialogId,chats,dark:themeRoot.dataset.theme==='dark',
        name:storage.read('profile',{}).name || tg?.initDataUnsafe?.user?.first_name || '',
        tasks:storage.read('tasks').map(x=>({t:x.text,done:x.done})),notes:storage.read('notes').map(x=>x.text)};
    },
    legacy:zeroNavigateLegacy,
    theme(dark) {setTheme(dark?'dark':'light');},
    get(key,fallback) {return storage.read(zeroPrefs+':'+key,fallback);},
    put(key,value) {storage.write(zeroPrefs+':'+key,value);},
    task(action,arg) {
      const entries=storage.read('tasks');
      if(action==='add')entries.push({id:uid(),text:arg.slice(0,500),done:false});
      if(action==='toggle'&&entries[arg])entries[arg].done=!entries[arg].done;
      if(action==='remove'&&entries[arg])entries.splice(arg,1);
      storage.write('tasks',entries);renderTasks();
    },
    note(action,arg) {
      const entries=storage.read('notes');
      if(action==='add')entries.unshift({id:uid(),text:arg.slice(0,4000),at:Date.now()});
      if(action==='remove'&&entries[arg])entries.splice(arg,1);
      storage.write('notes',entries);renderNotes();
    },
    open(id) {if(!id||dialogIds().includes(id))openDialog(id||uid());},
    rename(id,title) {
      if(!dialogIds().includes(id))return;
      const titles=storage.read('dialogTitles',{});
      titles[id]=title.slice(0,100);storage.write('dialogTitles',titles);
    },
    remove(id) {if(dialogIds().includes(id))deleteDialog(id,true);},
    async send(text) {
      if(!tg?.initData)throw Error('Открой LUMI в Telegram, чтобы отправить сообщение.');
      const result=await sendMessage(text,false);
      if(result?.error)throw Error(result.error);
    },
    async discuss(card,text,conversation=[]) {
      if(!tg?.initData)throw Error('Открой LUMI в Telegram, чтобы обсудить новость.');
      const item=zeroNewsOriginal.get(card.id);
      if(!item)throw Error('Новость больше не найдена.');
      const messages=conversation.slice(-8).filter(x=>typeof x.t==='string').map(x=>({role:x.u?'user':'assistant',text:x.t.slice(0,1200)}));
      messages.push({role:'user',text:'/прочитай '+item.url+'\n'+text.slice(0,1600)});
      const data=await requestChat(API_ENDPOINT,'/chat',{initData:tg.initData,model:selectedModel,
        preferences:readReplyPreferences(),personality:readPersonality(),messages,
        timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,newsContext:await readNewsContext(item.url)});
      if(typeof data.reply!=='string'||!data.reply.trim()) throw Error('Модель не вернула ответ.');
      return data.reply;
    },
    catalog:Object.entries(newsSourceCatalog).map(([id,x])=>[id,x.name]),
    marks:zeroMarks,
    async mark(kind,card) {
      if(!newsMarks)throw Error('Открой LUMI в Telegram для лайков и закладок.');
      const item=zeroNewsOriginal.get(card.id);
      if(!item)throw Error('Новость больше не найдена.');
      await toggleNewsMark(kind,item);
    },
    async source(raw,remove) {
      if(!preferences)throw Error('Открой LUMI в Telegram, чтобы управлять каналами.');
      const id=normalizeNewsSource(raw);
      if(!id)throw Error('Укажи @имя или ссылку на публичный Telegram-канал.');
      if(zeroSourcesChange)return zeroSourcesChange;
      zeroSourcesChange=(async()=>{
        const old=selectedSources??await preferences.load();
        const next=remove?old.filter(x=>x!==id):[...new Set([...old,id])];
        if(next.length>newsSourceLimit)throw Error('Доступно до '+newsSourceLimit+' каналов.');
        await preferences.save(next);selectedSources=next;renderSourceHeader();return next;
      })().finally(()=>{zeroSourcesChange=null;});
      return zeroSourcesChange;
    },
    async news() {
      const publicLoad=fetchNews('all');
      let sourceError='';
      const marksPromise=loadMarks().catch(()=>{});
      const sourcesPromise=preferences ? preferences.load().catch(()=>{sourceError='Не удалось загрузить список твоих каналов.';return selectedSources||[];}) : Promise.resolve([]);
      const sources=await sourcesPromise;
      if(!sourceError)selectedSources=sources;
      const publishers=Promise.allSettled(sources.filter(connectedNewsSource).map(fetchPublisherNews));
      const [all, subscribed]=await Promise.all([Promise.allSettled([publicLoad]),publishers,marksPromise]);
      const sub=mergePersonalNews(subscribed.flatMap(res=>res.status==='fulfilled'?[res.value]:[]));
      if(subscribed.some(res=>res.status==='rejected'))sourceError='Часть каналов временно недоступна.';
      const publicRows=all[0].status==='fulfilled'?all[0].value:[];
      const saved=[...(marksState?.saved?.values()||[])];
      if(!publicRows.length&&!sub.length&&!saved.length&&all[0].status==='rejected')throw all[0].reason;
      const subIds=new Set(sub.map(it=>newsMarkUrl(it.url)));
      const original=new Map([...saved,...publicRows,...sub].map(it=>[newsMarkUrl(it.url),it]));
      zeroNewsOriginal=original;
      const items=[...original.values()].map(it=>zeroCard(it,subIds.has(newsMarkUrl(it.url)))).filter(Boolean)
        .sort((a,b)=>Date.parse(original.get(b.id).date)-Date.parse(original.get(a.id).date));
      return {items,sources,sourceError,...zeroMarks(items)};
    },
    async weather() {
      await locateWeather();
      return {temperature:$('#temperature').textContent,place:$('#weather-place').textContent,detail:$('#weather-detail').textContent};
    },
    maps(query) {openMaps('https://yandex.ru/maps/?'+new URLSearchParams({text:query.slice(0,500)}));},
  });
  const startZero=()=>showZero();
  if(intro.open)intro.addEventListener('close',startZero,{once:true});
  else startZero();
})();
