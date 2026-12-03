import {createReplySpeech, speechChunks, speechText} from './reply-actions.mjs?v=2';

const neuralLimit = 460; // Below the existing authenticated /speak route's 480-character limit.

function closeContext(context) {
  try { Promise.resolve(context.close()).catch(() => {}); } catch {}
}

export function createNeuralReplySpeech({window = globalThis.window, requestAudio, onChange = ()=>{},
  onError = ()=>{}, onFallback = ()=>{}} = {}) {
  let active = null;
  let stage = 'idle';
  const notify = (id, next) => { stage = next; onChange(id,next); };
  const device = createReplySpeech({window,
    onChange:id=>notify(id,id ? 'playing' : 'idle'),onError,
  });
  const current = () => active?.id || device.current();

  function dispose(state) {
    state.controller.abort();
    if (state.source) {
      try { state.source.stop(); } catch {}
      try { state.source.disconnect(); } catch {}
      state.source = null;
    }
    closeContext(state.context);
  }

  function stop() {
    const state = active;
    if (state) {
      active = null;
      dispose(state);
      notify(null,'idle');
    } else device.stop();
  }

  function playBuffer(state, buffer) {
    return new Promise((resolve,reject) => {
      const source = state.context.createBufferSource();
      state.source = source;
      source.buffer = buffer;
      source.connect(state.context.destination);
      const signal = state.controller.signal;
      const clean = () => {
        source.onended = null;
        if (state.source === source) state.source = null;
        try { source.disconnect(); } catch {}
        signal.removeEventListener('abort',cancel);
      };
      const cancel = () => {
        try { source.stop(); } catch {}
        clean();
        resolve(false);
      };
      source.onended = () => { clean(); resolve(true); };
      signal.addEventListener('abort',cancel,{once:true});
      if (signal.aborted) return cancel();
      try { source.start(); }
      catch (error) { clean(); reject(error); }
    });
  }

  function waitForUnlock(unlocked, signal) {
    return new Promise((resolve,reject) => {
      const finish = (error) => {
        clearTimeout(timer);
        signal.removeEventListener('abort',cancel);
        if (error) reject(error);
        else resolve();
      };
      const cancel = () => finish(Error('Playback canceled'));
      const timer = setTimeout(() => finish(Error('Audio did not start')),3500);
      if (signal.aborted) return cancel();
      signal.addEventListener('abort',cancel,{once:true});
      unlocked.then(() => finish(),finish);
    });
  }

  async function run(state, unlocked) {
    let index = 0;
    const fetchChunk = async position => {
      try { return {bytes:await requestAudio(state.chunks[position],state.voice,state.controller.signal)}; }
      catch (error) { return {error}; }
    };
    try {
      await waitForUnlock(unlocked,state.controller.signal);
      if (active !== state) return;
      let next = fetchChunk(0);
      while (active === state && index < state.chunks.length) {
        const result = await next;
        if (active !== state) return;
        if (result.error || !result.bytes) throw Error('Neural voice unavailable');
        const buffer = await state.context.decodeAudioData(result.bytes);
        if (active !== state) return;
        notify(state.id,'playing');
        const finished = playBuffer(state,buffer);
        // Prepare just one chunk ahead to avoid a long pause between sentences.
        next = index+1 < state.chunks.length ? fetchChunk(index+1) : null;
        if (!await finished) return;
        index++;
        if (active === state && next) notify(state.id,'loading');
      }
      if (active === state) stop();
    } catch {
      if (active !== state) return;
      const remainder = state.chunks.slice(index).join(' ');
      stop();
      if (remainder) {
        onFallback();
        device.toggle(state.id,remainder,state.voice);
      }
    }
  }

  function toggle(id, content, voice = 'female') {
    if (id && current() === id) { stop(); return false; }
    stop();
    const text = speechText(content);
    if (!text || typeof id !== 'string' || !id || id.length > 128) { onError('empty'); return false; }
    const Context = window?.AudioContext || window?.webkitAudioContext;
    if (voice === 'system') return device.toggle(id,text,voice);
    const selected = voice === 'male' ? 'male' : 'female';
    if (!Context || typeof requestAudio !== 'function') {
      onFallback();
      return device.toggle(id,text,selected);
    }
    let context;
    try {
      context = new Context();
      const state = {id,voice:selected,chunks:speechChunks(text,neuralLimit),context,controller:new AbortController(),source:null};
      active = state;
      notify(id,'loading');
      // Resume from the actual tap, before any network promise.
      const unlocked = context.state === 'running' ? Promise.resolve() : Promise.resolve(context.resume());
      void run(state,unlocked);
      return true;
    } catch {
      if (active) stop();
      else if (context) closeContext(context);
      onFallback();
      return device.toggle(id,text,selected);
    }
  }

  return {current, status:()=>stage, toggle, stop};
}
