const accountId = id => /^\d{1,20}$/.test(String(id ?? ''));
const opaqueId = id => typeof id === 'string' &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id);

export function createFeedbackClient({storage, account, endpoint, initData, fetch: send = globalThis.fetch, onState = () => {}}) {
  const available = Boolean(endpoint && initData && accountId(account));
  const key = 'lumi:reply-feedback:' + account;
  let queue = Promise.resolve();
  let clearing = false;
  let granting = false;
  function mode() {
    if (!available) return 'off';
    try {
      const current = storage.getItem(key);
      return current === 'on' || current === 'erase' ? current : 'off';
    } catch { return 'off'; }
  }
  function change(next) {
    storage.setItem(key, next);
    onState();
  }
  function request(method, body, path = '/feedback') {
    return send(endpoint.replace(/\/$/, '') + path, {
      method,
      credentials: 'omit',
      cache: 'no-store',
      headers: {'Content-Type':'application/json'},
      signal: AbortSignal.timeout?.(8000),
      body: JSON.stringify({initData,...body}),
    }).then(reply => {
      if (!reply.ok) throw Object.assign(Error('Feedback unavailable'), {status:reply.status});
    });
  }
  function serialize(operation) {
    const task = queue.then(operation);
    queue = task.catch(() => {});
    return task;
  }
  function retryErase() {
    if (mode() !== 'erase' || clearing) return Promise.resolve(false);
    clearing = true;
    onState();
    return serialize(async () => {
      if (mode() !== 'erase') return false;
      await request('DELETE', {});
      if (mode() === 'erase') change('off');
      return true;
    }).finally(() => {
      clearing = false;
      onState();
    });
  }
  async function setEnabled(enabled) {
    if (!available) throw Error('Feedback unavailable');
    if (enabled) {
      if (mode() === 'on' || granting) return false;
      if (mode() === 'erase') throw Error('Removal pending');
      // Verify that the setting is writable before granting server-side consent.
      storage.setItem(key, 'off');
      granting = true;
      onState();
      try {
        await serialize(async () => {
          await request('POST', {}, '/feedback/consent');
          try { change('on'); }
          catch (error) {
            // A disappearing, full, or disabled storage must not leave new consent active.
            await request('DELETE', {}).catch(()=>{});
            throw error;
          }
        });
        return true;
      } finally {
        granting = false;
        onState();
      }
    }
    if (mode() === 'on') change('erase');
    return retryErase();
  }
  function vote(messageId, vote) {
    if (mode() !== 'on' || !opaqueId(messageId) || !['up','down',null].includes(vote)) return Promise.resolve(false);
    return serialize(async () => {
      if (mode() !== 'on') return false;
      try {
        await request('POST', {messageId,vote});
        return true;
      } catch (error) {
        if (error.status === 403 && mode() === 'on') change('off');
        throw error;
      }
    });
  }
  return {available, mode, granting:()=>granting, clearing:()=>clearing, vote, setEnabled, retryErase};
}
