/* Offline contract regressions: no live AI calls; model replies are scripted. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import worker from '../worker/src/index.js';

const env = {TELEGRAM_BOT_TOKEN: 'offline-fixture-only', GEMINI_API_KEY: 'offline-fixture-only', ALLOWED_ORIGIN: 'https://offline.test'};
let fixtureId = 8234000;
const message = (role, text) => ({role, text});
const user = text => message('user', text);

function signedInitData() {
  const params = new URLSearchParams({
    auth_date: String(Math.floor(Date.now() / 1000)),
    user: JSON.stringify({id: ++fixtureId}),
  });
  const check = [...params].sort().map(row => row.join('=')).join('\n');
  const secret = createHmac('sha256', 'WebAppData').update(env.TELEGRAM_BOT_TOKEN).digest();
  params.set('hash', createHmac('sha256', secret).update(check).digest('hex'));
  return String(params);
}

async function chat(messages, extra = {}) {
  const result = await worker.fetch(new Request('https://offline.test/chat', {
    method: 'POST',
    headers: {'Content-Type': 'application/json', Origin: env.ALLOWED_ORIGIN},
    body: JSON.stringify({messages, model: 'lumi-flash', initData: signedInitData(), ...extra}),
  }), env);
  return {status: result.status, body: await result.json()};
}

function provider(t, script) {
  let index = 0;
  const failures = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(new URL(url).hostname, 'generativelanguage.googleapis.com',
      'Offline suite cannot access external services');
    const step = script[index++];
    assert.ok(step, 'Unexpected model call');
    try {
      const parts = step(JSON.parse(init.body));
      return Response.json({candidates: [{content: {parts}}]});
    } catch (error) {
      failures.push(error);
      throw error;
    }
  });
  t.after(() => {
    if (failures.length) throw failures[0];
    assert.equal(index, script.length, 'Unexpected number of model calls');
  });
}

const system = payload => payload.systemInstruction.parts[0].text;

test('answer eval: correction retains context and honors the latest instruction', async t => {
  const latest = 'Исправление: нужно шесть коробок. Ответь одним предложением.';
  provider(t, [payload => {
    assert.match(system(payload), /при исправлении условий используй последнее уточнение/iu);
    assert.deepEqual(payload.contents.map(x => [x.role, x.parts[0].text]), [
      ['user', 'Есть четыре коробки. В каждой по семь карандашей.'],
      ['model', 'Итого 28 карандашей.'],
      ['user', latest],
    ]);
    return [{text: 'В шести коробках 42 карандаша.'}];
  }]);
  assert.deepEqual(await chat([
    user('Есть четыре коробки. В каждой по семь карандашей.'),
    message('assistant', 'Итого 28 карандашей.'), user(latest),
  ]), {status: 200, body: {reply: 'В шести коробках 42 карандаша.'}});
});

const calcCall = {functionCall: {
  id: 'fixture-calc', name: 'calculate', args: {expressions: ['1840 * (1 - 0.15)', '1 / 0']},
}};
function verifyCalculator(payload) {
  const result = payload.contents.at(-1).parts[0].functionResponse;
  assert.equal(result.id, 'fixture-calc');
  assert.equal(result.name, 'calculate');
  assert.deepEqual(result.response.calculations.map(x => x.result), [1564, null]);
  assert.equal(payload.toolConfig.functionCallingConfig.mode, 'NONE');
}

test('answer eval: actual calculator results are attached to the responding model call', async t => {
  provider(t, [payload => {
    assert.match(system(payload), /перепроверь итог калькулятором/iu);
    assert.ok(payload.tools[0].functionDeclarations.some(tool => tool.name === 'calculate'));
    return [calcCall];
  }, payload => {
    verifyCalculator(payload);
    return [{text: 'После скидки: 1 564 ₽.'}];
  }]);
  assert.deepEqual(await chat([user('Сколько будет стоить товар за 1840 рублей со скидкой 15%?')]),
    {status: 200, body: {reply: 'После скидки: 1 564 ₽.'}});
});

test('answer eval: without final model text, preserve computed facts', async t => {
  provider(t, [() => [calcCall], payload => {
    verifyCalculator(payload);
    return [];
  }]);
  const result = await chat([user('Посчитай стоимость со скидкой 15% от 1840 ₽.')]);
  assert.equal(result.status, 200);
  assert.match(result.body.reply, /= 1564/);
  assert.doesNotMatch(result.body.reply, /1 \/ 0/);
});

test('answer eval: a strict JSON request rejects incomplete model output', async t => {
  provider(t, [payload => {
    assert.equal(payload.generationConfig.responseMimeType, 'application/json');
    assert.equal(payload.tools, undefined);
    return [{text: '{"итог":'}];
  }]);
  const result = await chat([user('Верни только валидный JSON с ключом «итог».')]);
  assert.equal(result.status, 502);
  assert.match(result.body.error, /некорректный JSON/iu);
  assert.ok(!Object.hasOwn(result.body, 'reply'));
});

test('answer eval: explicit web lookup does not return an unverified answer', async t => {
  provider(t, [payload => {
    assert.equal(payload.toolConfig.functionCallingConfig.mode, 'ANY');
    return [{text: 'Я проверил: выставка откроется в пятницу.'}];
  }]);
  const result = await chat([user('Найди в интернете дату открытия выставки керамики.')]);
  assert.equal(result.status, 200);
  assert.match(result.body.reply, /не удалось подобрать источник/iu);
  assert.ok(!Object.hasOwn(result.body, 'sources'));
  assert.doesNotMatch(result.body.reply, /пятницу/iu);
});

