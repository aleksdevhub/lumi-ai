import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
const html=readFileSync(new URL('../zero-exact.html',import.meta.url),'utf8');

test('Zero ships the approved unmodified CSS', ()=>{
  const css=html.match(/<style>[\s\S]*?<\/style>/u)[0];
  assert.equal(createHash('sha256').update(css).digest('hex'),'483b93825f821f96e7668aeb7916207d0ee0dfe7d5bb80e8ef7fbce34ec159c9');
});

test('Zero renders real data through its host with escaped dynamic text', async ()=>{
  const source=html.match(/<script>([\s\S]*?)<\/script>/u)[1];
  const main={scrollTop:0,scrollHeight:100};
  const root={innerHTML:'',querySelector:()=>main};
  const calls=[];
  const story={id:'https://example.com/news',title:'<img src=x>',desc:'<b>not markup</b>',cat:'ИИ',source:'Редакция',when:'сегодня'};
  const api={
    snapshot:()=>({name:'<Алекс>',active:'dialog-id',dark:false,chats:[],tasks:[],notes:[]}),
    get:(_key,value)=>value,
    news:async()=>({items:[story],sources:[],liked:{},saved:{}}),
    send:async text=>{calls.push(text);},
  };
  runInNewContext(source,{window:{parent:{LumiZero:api},addEventListener(){}},
    document:{getElementById:()=>root},FormData:class{get(){return 'Проверка';}}});
  assert.match(root.innerHTML,/Привет, &lt;Алекс&gt;!/);
  const click=(a,k)=>root.onclick({target:{closest:()=>({dataset:{a,k}})}});
  click('page','Лента');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(root.innerHTML,/&lt;img src=x&gt;/);
  assert.doesNotMatch(root.innerHTML,/<img src=x>/);
  click('page','AI');
  await root.onsubmit({preventDefault(){},target:{dataset:{f:'chat'}}});
  assert.deepEqual(calls,['Проверка']);
});
