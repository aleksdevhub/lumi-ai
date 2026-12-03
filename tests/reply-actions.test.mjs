import test from 'node:test';
import assert from 'node:assert/strict';
import {copyReplyText, createReplyRatings, createReplySpeech} from '../reply-actions.mjs';

test('ratings toggle and switch privately, persist, and are forgotten selectively', () => {
  const values = new Map();
  const storage = {getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
  const user = createReplyRatings({storage,account:123});
  const other = createReplyRatings({storage,account:456});
  assert.equal(user.get('first'),null);
  assert.equal(user.toggle('first','up'),'up');
  assert.equal(other.get('first'),null);
  assert.equal(user.toggle('first','down'),'down');
  assert.equal(createReplyRatings({storage,account:123}).get('first'),'down');
  assert.equal(user.toggle('first','down'),null);
  assert.equal(user.get('first'),null);
  user.toggle('first','up');
  user.toggle('second','down');
  user.forget(['first']);
  assert.equal(user.get('first'),null);
  assert.equal(user.get('second'),'down');
});

test('a failed rating write does not appear saved', () => {
  const storage = {getItem(){return '[]';},setItem(){throw Error('Storage unavailable');}};
  const ratings = createReplyRatings({storage,account:123});
  assert.throws(()=>ratings.toggle('first','up'),/Storage unavailable/);
  assert.equal(ratings.get('first'),null);
});

test('modern clipboard writes exact displayed content', async () => {
  let copied;
  const navigator = {clipboard:{async writeText(text){copied=text;}}};
  assert.equal(await copyReplyText('Текст\nсо строками.', {navigator}),true);
  assert.equal(copied,'Текст\nсо строками.');
});

test('clipboard falls back to a temporary selection and restores focus', async () => {
  const events=[];
  const field={style:{},focus(){events.push('selectable');},select(){},setSelectionRange(){},remove(){events.push('removed');}};
  const document={body:{append(){events.push('inserted');}},activeElement:{focus(){events.push('restored');}},
    createElement(){return field;},execCommand(cmd){assert.equal(cmd,'copy');assert.equal(field.value,'Ответ');return true;}};
  const navigator = {clipboard:{async writeText(){throw Error('Denied');}}};
  assert.equal(await copyReplyText('Ответ',{navigator,document}),true);
  assert.deepEqual(events,['inserted','selectable','removed','restored']);
});

function speechHarness() {
  const calls = [], changes = [], errors = [];
  let cancels = 0;
  const localVoice = {name:'Yuri',lang:'ru-RU',localService:true};
  const window = {
    SpeechSynthesisUtterance: class {constructor(text){this.text=text;}},
    speechSynthesis:{speak(utterance){calls.push(utterance);}, cancel(){cancels++;},
      getVoices(){return [{name:'Remote',lang:'ru-RU',localService:false},localVoice];}},
  };
  return {calls,changes,errors,localVoice,cancels:()=>cancels,
    speech:createReplySpeech({window,onChange:id=>changes.push(id),onError:error=>errors.push(error)})};
}

test('speech reads one answer in bounded chunks, without links, and uses an available matching voice', () => {
  const {speech,calls,changes,errors,localVoice} = speechHarness();
  const phrase = 'Первый текст длинного ответа, который должен быть произнесён.';
  const source = '# Ответ\n**' + phrase.repeat(10) + '** [источник](https://a.example) https://b.example';
  assert.equal(speech.toggle('first',source,'male'),true);
  assert.equal(speech.current(),'first');
  assert.equal(calls[0].lang,'ru-RU');
  assert.equal(calls[0].voice,localVoice);
  while (speech.current()) calls.at(-1).onend();
  assert.ok(calls.length > 1);
  assert.ok(calls.every(call=>call.text.length <= 220));
  assert.ok(calls.every(call=>!/https|\*|#/.test(call.text)));
  assert.match(calls.map(call=>call.text).join(' '),/источник/);
  assert.deepEqual(changes,['first',null]);
  assert.deepEqual(errors,[]);
});

test('stale speech events cannot cancel the newly chosen reply', () => {
  const {speech,calls,changes,errors,cancels} = speechHarness();
  speech.toggle('first','Первый ответ');
  const first = calls[0];
  speech.toggle('second','Second answer');
  assert.equal(calls[1].lang,'en-US');
  first.onerror({error:'interrupted'});
  first.onend();
  assert.equal(speech.current(),'second');
  assert.equal(speech.toggle('second','Second answer'),false);
  assert.equal(speech.current(),null);
  assert.equal(cancels(),2);
  assert.deepEqual(changes,['first',null,'second',null]);
  assert.deepEqual(errors,[]);
});
