import test from 'node:test';
import assert from 'node:assert/strict';
import {createNeuralReplySpeech} from '../reply-neural.mjs';

const settle = () => new Promise(resolve=>setImmediate(resolve));

function audioDevice() {
  const calls = {sources:[], spoken:[], contexts:[], order:[]};
  const window = {
    AudioContext: class {
      constructor() {this.state='suspended';this.destination={};calls.contexts.push(this);}
      resume() {calls.order.push('resume'); this.state='running';return Promise.resolve();}
      close() {this.state='closed';return Promise.resolve();}
      async decodeAudioData(bytes) { return bytes; }
      createBufferSource() {
        const source = {
          connect(){},disconnect(){},start(){source.started=true;},stop(){source.stopped=true;},
          finish(){source.onended?.();},
        };
        calls.sources.push(source);
        return source;
      }
    },
    SpeechSynthesisUtterance: class {constructor(text){this.text=text;}},
    speechSynthesis: {getVoices(){return [];},speak(utterance){calls.spoken.push(utterance.text);},cancel(){}},
  };
  return {window,calls};
}

test('a tap unlocks audio, then uses the selected neural voice and loads one segment ahead', async () => {
  const {window,calls} = audioDevice();
  const requests = [];
  const transitions = [];
  const controller = createNeuralReplySpeech({window,onChange:(...state)=>transitions.push(state),requestAudio:async (text,voice)=>{
    calls.order.push('fetch');
    requests.push({text,voice});
    return new ArrayBuffer(16);
  }});
  const text = ('Русский ответ для проверки, дополненный ещё одним предложением. ').repeat(9);
  controller.toggle('a',text+' https://example.com/hidden','male');
  assert.equal(controller.status(),'loading');
  assert.deepEqual(calls.order,['resume']);
  await settle();
  assert.equal(controller.status(),'playing');
  assert.equal(calls.sources[0].started,true);
  assert.equal(requests.length,2);
  assert.ok(requests.every(x=>x.text.length <= 460 && x.voice === 'male' && !x.text.includes('https:')));
  assert.equal(calls.sources.length,1);
  calls.sources[0].finish();
  await settle();
  calls.sources[1].finish();
  await settle();
  assert.equal(controller.current(),null);
  assert.equal(calls.contexts[0].state,'closed');
  assert.deepEqual(transitions[0],['a','loading']);
  assert.deepEqual(transitions.at(-1),[null,'idle']);
  assert.deepEqual(calls.spoken,[]);
});

test('second tap cancels a pending neural request without talking after cancellation', async () => {
  const {window,calls} = audioDevice();
  let signal;
  let done;
  const controller = createNeuralReplySpeech({window,requestAudio:(_text,_voice,s)=>{
    signal=s;return new Promise(resolve=>{done=resolve;});
  }});
  controller.toggle('a','Ответ.');
  await settle();
  assert.equal(controller.current(),'a');
  controller.toggle('a','Ответ.');
  assert.equal(signal.aborted,true);
  assert.equal(controller.status(),'idle');
  done(new ArrayBuffer(1));
  await settle();
  assert.equal(calls.sources.length,0);
  assert.equal(calls.spoken.length,0);
});

test('network failure falls back to local voice and explicit system mode never calls neural synthesis', async () => {
  const {window,calls} = audioDevice();
  let failures = 0, requests = 0;
  const controller = createNeuralReplySpeech({window,onFallback:()=>failures++,requestAudio:async ()=>{
    requests++;
    throw new Error('offline');
  }});
  controller.toggle('a','Голос устройства.');
  await settle();
  assert.equal(failures,1);
  assert.equal(controller.current(),'a');
  assert.deepEqual(calls.spoken,['Голос устройства.']);
  controller.toggle('b','Системный режим.','system');
  await settle();
  assert.deepEqual(calls.spoken,['Голос устройства.','Системный режим.']);
  assert.equal(requests,1);
});
