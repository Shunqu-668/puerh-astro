// Offline checks for the two public forms. The outbound adapter is injected in every test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createInquiryHandler } from '../functions/api/inquiry.js';

const site='https://puerhdirect.ru', target=site+'/api/inquiry';
const fixture={CF_ACCOUNT_ID:'0'.repeat(32),EMAIL_TO:'info@puerhdirect.ru',EMAIL_API_TOKEN:'local-only'};
const env={...fixture};
const time=Date.now();
let now=time;
const contact={
  'Request reference':randomUUID(), startedAt:String(time-1500),
  'Request type':'Запрос с сайта', Page:site+'/contact/', 'Request entry':'catalog',
  'Order type':'Оптовая закупка','Quote for':'Цена партии и образцы',
  Name:'Тест QA',email:'buyer+qa@example.invalid', Delivery:'Прошу рассчитать доставку',
  Destination:'Город QA', 'Postal code':'00000',
  'Inquiry topic':'Расчёт стоимости партии чая',
  Product:'Панда Бин · 2024 · Шу Пуэр · 357 г', SKU:'2024-ripe-puerh-cake-pandabing',
  'Items and quantities':'Панда Бин · 2024 · Шу Пуэр · 357 г (2024-ripe-puerh-cake-pandabing) — 3 блина\nГАБА «Рубин» (other-tea-gaba-hongbaoshigaba) — количество уточню',
  Message:'Просьба проверить цену.\nСначала образцы.',Article:site+'/blog/kak-vybrat-obraztsy-kitayskogo-chaya/',
  'Article channel':'Канал VK',Material:'vk_channel',
};
const sample={
  'Request reference':randomUUID(),startedAt:String(time-6000),'Request type':'Запрос образцов',
  Page:site+'/sample/','Request entry':'product','Order type':'Под своей маркой','Quote for':'Платные образцы',
  Name:'QA',Phone:'+1 202 555 0100','Selected samples':'other-tea-gaba-gabachagao — Чайный экстракт ГАБА в кубиках\n2017-ripe-puerh-cake-xiongfeng7571-xiongfeng — Сюнфэн 7571 · 2017',
};
function form(fields){
  const body=new FormData();
  for(const [key,val] of Object.entries(fields)) if(val!==undefined) body.set(key,val);
  return body;
}
function req(fields,options={}){
  return new Request(options.url || target,{method:options.method||'POST',headers:{Origin:site,'sec-fetch-site':'same-origin',...options.headers},body:options.method==='GET'?undefined:options.body??form(fields)});
}
function receipt(override={}){
  return {success:true,errors:[],result:{message_id:'<test-1@example.invalid>',delivered:[env.EMAIL_TO],queued:[],permanent_bounces:[],suppressed_recipients:[],...override}};
}
const json = (v, status=200)=>new Response(JSON.stringify(v),{status});
let sent=[];
function handler(mock=()=>json(receipt())){
  return createInquiryHandler({clock:()=>now,sendFetch:async(url,opts)=>{
    assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+env.CF_ACCOUNT_ID+'/email/sending/send');
    assert.equal(opts.method,'POST');assert.equal(opts.redirect,'manual');assert.equal(opts.headers.Authorization,'Bearer '+env.EMAIL_API_TOKEN);
    const payload=JSON.parse(opts.body);
    assert.equal(payload.to,'info@puerhdirect.ru');
    assert.ok(!('cc' in payload) && !('bcc' in payload));
    sent.push(payload);
    return mock(payload);
  }});
}
let checked=0;
async function call(h,fields,status,options={},config=env){
  const resp=await h({request:req(fields,options),env:config});
  assert.equal(resp.status,status,'unexpected result for '+fields['Request type']+': expected '+status);
  assert.match(resp.headers.get('Cache-Control'),/no-store/);
  const data=await resp.json();
  if(status===200){
    assert.equal(data.requestId,fields['Request reference']);
    assert.deepEqual(Object.keys(data).sort(),['ok','requestId','status']);
  }else assert.deepEqual(data,{ok:false});
  assert.doesNotMatch(JSON.stringify(data),/example\.invalid|local-only|QA|Phone|@/);
  checked++;
  return data;
}
let h=handler();
const ids=await Promise.all([call(h,contact,200),call(h,contact,200)]);
assert.equal(ids[0].status,'delivered');
assert.equal(sent.length,1);
await call(h,{...contact,Message:'different'},409);
await call(h,contact,200);
assert.equal(sent.length,1);
const lifetime=[];
const onClose=handler();
const invoke=()=>onClose({request:req(sample),env,waitUntil:promise=>lifetime.push(promise)});
const closed=await Promise.all([invoke(),invoke()]);
assert.equal(lifetime.length,1,'A duplicate must not schedule a second send');
assert.equal((await lifetime[0]).status,'delivered');
assert.ok(closed.every(r=>r.status===200));
assert.equal(sent.length,2);
const notice=sent[0];
assert.equal(notice.to,env.EMAIL_TO);assert.equal(notice.reply_to,contact.email);
assert.equal(notice.from,'inquiry@puerhdirect.ru');
assert.equal(notice.subject,'Новый запрос с puerhdirect.ru ['+contact['Request reference']+']');
for(const k of ['Request reference','Order type','Quote for','Delivery','Destination','Postal code','Name','email','Material','Article','Article channel'])assert.ok(notice.text.includes(contact[k]),k);
assert.match(notice.text,/3 блина/);assert.match(notice.text,/Рубин/);
assert.doesNotMatch(notice.text,/botcheck|startedAt|local-only|access_key/);
assert.equal(notice.html,undefined);
assert.equal((await call(handler(()=>json(receipt({delivered:[],queued:[env.EMAIL_TO]}))),sample,200)).status,'accepted');
assert.equal(sent.at(-1).reply_to,undefined);assert.equal(sent.at(-1).subject,'Новый запрос образцов с puerhdirect.ru ['+sample['Request reference']+']');
assert.ok(sent.at(-1).text.includes('7571')&&sent.at(-1).text.includes('экстракт')&&sent.at(-1).text.includes(sample.Phone));
const beforeRedirect=sent.length;
await call(handler(()=>Response.redirect('https://example.invalid/no-mail',307)),sample,503);
assert.equal(sent.length,beforeRedirect+1,'Never follow a mail redirect');
let before=sent.length;
for(const change of [
  {Name:'   '},{email:''},{email:'bad@@example.org'},{email:'one@example.org\nCc: two@example.org'},{Phone:'567'},
  {botcheck:'on'},{startedAt:String(time-1)},{startedAt:'abc'},{startedAt:String(time-900)},
  {'Request reference':'Invalid'},{'Order type':'invalid'},{'Request entry':'user@unknown.invalid'},
  {'Quote for':'unknown'},{Material:'user@example.invalid'},{'Article channel':'unsupported'},
  {Article:site+'/blog/test/?personal=1'},{Page:site+'/contact/?name=private'},
  {Page:site+'/sample/'},{subject:'user input'},{to:'customer@example.invalid'},{from:'e@example.invalid'},
  {reply_to:'e@example.invalid'},{cc:'e@example.invalid'},{redirect:'https://example.invalid'},
  {Message:'я'.repeat(2001)},{Message:new Blob(['X'])},{SKU:'another-tea'},
  {'Items and quantities':contact['Items and quantities']+'\nInvalid item'},
  {'Selected samples':'a — t'},
])await call(handler(),{...contact,...change},400);
for(const selected of ['', 'not formatted', 'a — first\na — second',Array.from('abcdef',s=>s+' — item').join('\n')])
  await call(handler(),{...sample,'Selected samples':selected},400);
const dupe=form(contact);dupe.append('Name','second');await call(handler(),contact,400,{body:dupe});
await call(handler(),contact,405,{method:'GET'});
await call(handler(),contact,415,{body:'{}'});
await call(handler(),{...contact,Message:'a'.repeat(65537)},413);
for(const options of [{url:target+'?x=1'},{url:'https://preview.example.invalid/api/inquiry'},{headers:{Origin:'https://example.invalid'}},{headers:{'sec-fetch-site':'cross-site'}}])
  await call(handler(),contact,403,options);
for(const key of Object.keys(env))await call(handler(),contact,503,{}, {...env,[key]:''});
for (const form of [contact,sample]) {
  await call(handler(), form, 503, {}, {...env, EMAIL_TO:'forwarding-destination@example.invalid'});
  await call(handler(), form, 503, {}, {...env, EMAIL_TO:'info@puerhdirect.ru,other@example.invalid'});
}
assert.equal(sent.length,before);
for(const [overrides,expected] of [[{},'configured'],[{EMAIL_TO:'other@example.invalid'},'destination-mismatch'],[{EMAIL_API_TOKEN:''},'unavailable']]){
  const check=await handler()({request:req(contact,{method:'GET'}),env:{...env,...overrides}});
  assert.equal(check.status,405);
  assert.equal(check.headers.get('x-inquiry-state'),expected);
  assert.deepEqual(await check.json(),{ok:false});
}
assert.equal(sent.length,before,'The configuration check must not send any mail');
{
  const calls=[];
  let answer = json({success:true,result:{recipient_mode:'verified_only',usage:{over_quota:false}}});
  const service = createInquiryHandler({clock:()=>now,sendFetch:async (url,options)=>{
    calls.push([url,options.method,options.redirect,options.body,Object.keys(options.headers)]);
    return answer;
  }});
  const check=(url=target,method='HEAD',flag='mail',config=env)=>service({
    request:new Request(url,{method,headers:{'x-inquiry-check':flag}}),env:config,
  });
  for(const args of [[target+'?x=1'],[target,'GET'],[target,'HEAD','other'],[target,'HEAD','mail',{}]]) {
    assert.equal((await check(...args)).status,405);
  }
  assert.equal(calls.length,0);
  for(const res of await Promise.all([check(),check()])){
    assert.equal(res.headers.get('x-inquiry-state'),'service-verified-only');
    assert.equal(await res.text(),'');
    assert.equal(res.status,405);
  }
  assert.deepEqual(calls,[['https://api.cloudflare.com/client/v4/accounts/'+env.CF_ACCOUNT_ID+'/email/sending/limits','GET','manual',undefined,['Authorization']]]);
  now+=16*60_000;
  answer=json({errors:[{message:'private'}]},403);
  assert.equal((await check()).headers.get('x-inquiry-state'),'service-denied');
  assert.equal(calls.length,2);
  now-=16*60_000;
}
for(const [code,expected] of [[10208,'recipient-restricted'],[10205,'address-suppressed'],[10204,'sender-unavailable'],[10102,'provider-denied'],[10101,'authentication-failed'],['10208','recipient-restricted'],[10203,'sending-disabled']]){
  const check=await handler(()=>json({errors:[{code,message:'Private test message'}]},403))({request:req(sample),env});
  assert.equal(check.status,503);
  assert.equal(check.headers.get('x-inquiry-state'),expected);
  assert.deepEqual(await check.json(),{ok:false});
  assert.doesNotMatch(JSON.stringify(Object.fromEntries(check.headers)),/Private test message|@/);
}
for(const bad of [
  receipt({queued:[env.EMAIL_TO]}),receipt({delivered:[]}),receipt({delivered:['not-inbox@example.invalid']}),
  receipt({permanent_bounces:[env.EMAIL_TO]}),receipt({suppressed_recipients:[env.EMAIL_TO]}),
  receipt({message_id:null}),{success:true},{ok:true},{...receipt(),success:false},{...receipt(),errors:[{code:1}]}
])await call(handler(()=>json(bad)),sample,504);
for(const mock of [()=>{throw new Error('timeout');},()=>new Response('invalid'),()=>json({},502)]){
  const h=handler(mock);before=sent.length;
  await call(h,sample,504);await call(h,sample,504);
  assert.equal(sent.length,before+1,'uncertain outcome must not immediately be sent twice');
}
let first=true;
h=handler(()=>{if(first){first=false;return json({},403);}return json(receipt());});
await call(h,sample,503);await call(h,sample,200);
h=handler();before=sent.length;
for(let n=0;n<12;n++) await call(h,contact,200);
await call(h,contact,429);assert.equal(sent.length,before+1);
now+=61000;
await call(h,contact,200);assert.equal(sent.length,before+1);
for(const type of [contact,sample]){
  // Previously deployed clients and new duration-based clients.
  for(const startedAt of [time-25*3600000,time+90000]) await call(handler(),{...type,startedAt:String(startedAt)},200);
  h=handler();before=sent.length;
  await call(h,type,200);
  now+=16*60000;
  await call(h,type,200);assert.equal(sent.length,before+1,'Avoid a repeat after the old window expires');
  now=time;
  const current={...type,startedAt:undefined,elapsedMs:'30000'};
  for(const offset of [-120_000,120_000,25*3600_000]){
    now=time+offset;h=handler();before=sent.length;
    await call(h,current,200);
    await call(h,{...current,elapsedMs:'86400000',Material:undefined,Article:undefined,'Article channel':undefined},200);
    assert.equal(sent.length,before+1);
    await call(h,{...current,Message:'edited'},409);
  }
  now=time;
  for(const elapsedMs of ['0','1','999','-222','1.23','86400001','abc',undefined])await call(handler(),{...current,elapsedMs},400);
  await call(handler(),{...current,startedAt:String(time-5000)},400);
  let attempts=0;
  h=handler(()=>{if(++attempts===1)throw Error('offline');return json(receipt());});
  await call(h,current,504);await call(h,current,504);assert.equal(attempts,1);
  const retry={headers:{'x-inquiry-retry':'checked'}};
  await Promise.all([call(h,current,200,retry),call(h,current,200,retry)]);
  await call(h,current,200,retry);assert.equal(attempts,2);
}
if(fs.existsSync('dist/contact/index.html')){
  assert.deepEqual(JSON.parse(fs.readFileSync('dist/_routes.json','utf8')),{version:1,include:['/api/inquiry'],exclude:[]});
  for(const page of ['contact','sample','privacy']){
    const text=fs.readFileSync('dist/'+page+'/index.html','utf8');
    assert.doesNotMatch(text,/web3forms|access_key/i);
    if(page!=='privacy')assert.match(text,/action="\/api\/inquiry"/);
  }
  for(const file of fs.readdirSync('dist/_astro').filter(f=>f.endsWith('.js'))){
    assert.doesNotMatch(fs.readFileSync('dist/_astro/'+file,'utf8'),/web3forms|EMAIL_API_TOKEN|CF_ACCOUNT_ID|EMAIL_TO|\/email\/sending\/send/i);
  }
}
for (const what of ['Цена для себя','Платные образцы','Цена и образцы']) {
  await call(handler(),{...contact,'Request reference':randomUUID(),'Order type':'Для себя','Quote for':what},200);
  assert.match(sent.at(-1).text,/Для себя/);
}
await call(handler(),{...contact,'Request reference':randomUUID(),'Order type':'Для себя','Quote for':'Оптовая цена'},400);
await call(handler(),{...contact,'Request reference':randomUUID(),'Quote for':'Цена для себя'},400);
console.log(JSON.stringify({checked,disconnectLifetimeVerified:true,simulatedProviderCalls:sent.length,realEmailSends:0,customerDataUsed:false,passed:true}));
