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

test('Telegram fullscreen keeps Zero below native controls and above the iPhone home indicator',async()=>{
  const {zeroViewport}=await import('../zero-viewport.mjs');
  assert.deepEqual(zeroViewport({}),{embedded:false,top:0,bottom:0});
  assert.deepEqual(zeroViewport({initData:'fixture',platform:'ios',isFullscreen:true,
    safeAreaInset:{top:59,bottom:34},contentSafeAreaInset:{top:38,bottom:5}}),
    {embedded:true,top:97,bottom:39});
  assert.deepEqual(zeroViewport({initData:'fixture',platform:'ios',isFullscreen:true}),
    {embedded:true,top:92,bottom:20});
  assert.deepEqual(zeroViewport({initData:'fixture',platform:'ios',isFullscreen:false}),
    {embedded:true,top:0,bottom:0});
});

test('all Zero settings entry points use the live settings and no palette picker exists',()=>{
  const shell=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  assert.match(shell, /id="zero-settings-back"/u);
  for(const id of ['theme-options','tone-options','length-options','data-settings','reply-settings','pc-settings','daily-summary','model-picker']){
    assert.ok(shell.includes('id="'+id+'"'),id);
  }
  assert.doesNotMatch(shell,/id="palette-options"|name="palette"/u);
  assert.equal((html.match(/B\('legacy','settings',I\('settings'\)/gu)||[]).length,3);
  assert.match(html,/B\(k==='settings'\?'legacy':'sheet'/u);
  assert.doesNotMatch(html,/B\('sheet','settings'/u);
});
