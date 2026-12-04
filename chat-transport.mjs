/**
 * A plain-text media type carries the same JSON envelope without a CORS
 * preflight. Responses still require CORS and the Worker validates initData.
 * No retry here: a lost response doesn't mean a model didn't run.
 */
export async function requestChat(endpoint, path, payload, {
  fetcher = globalThis.fetch,
  timeoutMs = 105_000,
} = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response, raw;
    try {
      response = await fetcher(endpoint.replace(/\/$/, '') + path, {
        method: 'POST',
        headers: {'Content-Type': 'text/plain;charset=UTF-8'},
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      raw = await response.text();
    } catch (error) {
      if (controller.signal.aborted) {
        throw new Error('Сервер не ответил вовремя. Попробуй ещё раз.', {cause:error});
      }
      throw new Error('Нет связи с сервером Lumi. Проверь интернет или попробуй другую сеть.', {cause:error});
    }
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error('Сервер Lumi вернул непонятный ответ. Попробуй чуть позже.'); }
    if (response.status === 401) throw new Error('Сессия истекла или не подтверждена. Закрой Lumi и открой снова через Telegram.');
    if (!response.ok) throw new Error(typeof data?.error === 'string' && data.error.trim() ? data.error : 'Не удалось получить ответ от Lumi.');
    return data;
  } finally { clearTimeout(timeout); }
}
