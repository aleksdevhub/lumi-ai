const ratingLimit = 800;
const validId = id => typeof id === 'string' && id.length > 0 && id.length <= 128;
const validRating = value => value === 'up' || value === 'down';

export function createReplyRatings({storage, account}) {
  const identity = typeof account === 'number' && Number.isSafeInteger(account) && account > 0 ? String(account) :
    typeof account === 'string' && /^\d{1,20}$/.test(account) ? account : 'device';
  const key = 'lumi:reply-ratings:' + identity;
  let cachedRaw;
  let cached = new Map();
  function read() {
    try {
      const raw = storage.getItem(key) || '[]';
      if (raw !== cachedRaw) {
        const pairs = JSON.parse(raw);
        cached = new Map(Array.isArray(pairs) ? pairs.filter(pair => Array.isArray(pair) &&
          validId(pair[0]) && validRating(pair[1])).slice(-ratingLimit) : []);
        cachedRaw = raw;
      }
      return cached;
    } catch { /* Missing or malformed read should not prevent rendering the conversation. */ }
    return new Map();
  }
  function save(entries) {
    storage.setItem(key, JSON.stringify([...entries].slice(-ratingLimit)));
  }
  return {
    get(id) { return read().get(id) || null; },
    toggle(id, value) {
      if (!validId(id) || !validRating(value)) throw TypeError('Invalid reply rating');
      const entries = new Map(read());
      const next = entries.get(id) === value ? null : value;
      entries.delete(id);
      if (next) entries.set(id, next);
      save(entries);
      return next;
    },
    forget(ids) {
      const entries = new Map(read());
      let changed = false;
      for (const id of ids) changed = entries.delete(id) || changed;
      if (changed) save(entries);
    },
  };
}

export async function copyReplyText(text, {navigator = globalThis.navigator, document = globalThis.document} = {}) {
  if (typeof text !== 'string' || !text.trim()) return false;
  try {
    if (typeof navigator?.clipboard?.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* Use the selection fallback on restricted WebViews. */ }
  if (!document?.body || typeof document.execCommand !== 'function') return false;
  const selection = document.getSelection?.();
  const ranges = selection ? Array.from({length:selection.rangeCount}, (_,i) => selection.getRangeAt(i).cloneRange()) : [];
  const active = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.tabIndex = -1;
  field.style.cssText = 'position:fixed;inset:0 auto auto 0;width:1px;height:1px;opacity:0;font-size:16px;pointer-events:none';
  document.body.append(field);
  try {
    field.focus({preventScroll:true});
    field.select();
    field.setSelectionRange(0,field.value.length);
    return document.execCommand('copy') === true;
  } catch { return false; }
  finally {
    field.remove();
    try {
      active?.focus?.({preventScroll:true});
      if (ranges.length && selection) {
        selection.removeAllRanges();
        for (const range of ranges) selection.addRange(range);
      }
    } catch { /* A previous node can disappear if the view was rerendered. */ }
  }
}

export function speechText(value) {
  return String(value || '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g,'$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g,'$1')
    .replace(/(?:https?:\/\/|www\.)[^\s<>()]+/gi,'')
    .replace(/^\s{0,3}(?:[#>*+-]+|\d+[.)])\s+/gm,'')
    .replace(/[`*_~|]+/g,' ')
    .replace(/\s+/g,' ').trim();
}

export function speechChunks(text, limit = 220) {
  const parts = [];
  let remaining = text;
  while (remaining.length > limit) {
    const head = remaining.slice(0,limit);
    const boundary = Math.max(head.lastIndexOf('. '),head.lastIndexOf('? '),head.lastIndexOf('! '),head.lastIndexOf('; '));
    let end = boundary > 65 ? boundary + 1 : head.lastIndexOf(' ');
    if (end < 1) end = limit;
    // Do not split UTF-16 surrogate pairs at the hard limit.
    if (/[\uD800-\uDBFF]$/.test(remaining.slice(0,end))) end--;
    parts.push(remaining.slice(0,end).trim());
    remaining = remaining.slice(end).trimStart();
  }
  if (remaining) parts.push(remaining);
  return parts;
}

function speechVoice(synthesis, locale, choice) {
  const voices = (synthesis.getVoices?.() || []).filter(voice =>
    voice.localService !== false && voice.lang?.toLowerCase().startsWith(locale.split('-')[0]));
  const preferred = choice === 'female' ? /milen[ao]|katya|irina|svetlana|al[iy]ona|samantha|victoria|karen|tessa|female/i :
    choice === 'male' ? /yuri|pavel|dmitr|alexei|nikolai|alex|daniel|fred|\bmale\b/i : null;
  return voices.find(voice => preferred?.test(voice.name || '')) ||
    voices.find(voice => voice.default) || voices[0];
}

export function createReplySpeech({window = globalThis.window, onChange = ()=>{}, onError = ()=>{}} = {}) {
  let playback = null;
  const synthesis = window?.speechSynthesis;
  function finish(state, kind) {
    if (playback !== state) return;
    playback = null;
    onChange(null);
    if (kind) onError(kind);
  }
  function stop() {
    if (!playback) return;
    finish(playback);
    try { synthesis?.cancel(); } catch { /* It may already have stopped. */ }
  }
  function playChunk(state) {
    if (playback !== state) return;
    const text = state.parts[state.index++];
    if (!text) return finish(state);
    try {
      const utterance = new window.SpeechSynthesisUtterance(text);
      state.utterance = utterance;
      utterance.lang = state.locale;
      if (state.voice) utterance.voice = state.voice;
      utterance.onend = () => { if (state.utterance === utterance) playChunk(state); };
      utterance.onerror = event => {
        if (state.utterance === utterance) finish(state,
          ['canceled','interrupted'].includes(event?.error) ? null : 'playback');
      };
      synthesis.speak(utterance);
    } catch { finish(state,'playback'); }
  }
  function toggle(id, content, voiceChoice = 'system') {
    if (playback?.id === id) { stop(); return false; }
    stop();
    const text = speechText(content);
    if (!text || !validId(id)) { onError('empty'); return false; }
    if (!synthesis || typeof window?.SpeechSynthesisUtterance !== 'function') {
      onError('unsupported'); return false;
    }
    const locale = /[\p{Script=Cyrillic}]/u.test(text) ? 'ru-RU' : 'en-US';
    let voice;
    try { voice = speechVoice(synthesis,locale,voiceChoice); } catch { /* Default system voice. */ }
    const state = {id,locale,voice,parts:speechChunks(text),index:0,utterance:null};
    playback = state;
    onChange(id);
    playChunk(state); // The first chunk is issued synchronously during the user's tap.
    return playback === state;
  }
  return {current:()=>playback?.id || null,toggle,stop};
}
