// اتصال مشفّر بين جهاز المعلم وأجهزة الطلاب عبر وسطاء MQTT عامين.
const BROKERS=window.TEST_BROKERS||["wss://broker.emqx.io:8084/mqtt","wss://broker.hivemq.com:8884/mqtt","wss://test.mosquitto.org:8081/mqtt","wss://mqtt.eclipseprojects.io:443/mqtt"];
const enc=new TextEncoder(),dec=new TextDecoder(),EC={name:"ECDSA",namedCurve:"P-256"},SIG={name:"ECDSA",hash:"SHA-256"};
const b64=u=>btoa(String.fromCharCode(...new Uint8Array(u))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=/g,"");
const unb64=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
const rnd=n=>b64(crypto.getRandomValues(new Uint8Array(n)));
const sha=async u=>new Uint8Array(await crypto.subtle.digest("SHA-256",u));
const $=id=>document.getElementById(id);
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const ar=s=>String(s).replace(/(\d)\.(\d)/g,"$1٫$2").replace(/%/g,"٪").replace(/\d/g,d=>"٠١٢٣٤٥٦٧٨٩"[d]);
// نص الأسئلة من ملفنا نحن؛ الأسماء لا تمر من هنا أبدًا.
const math=s=>ar(s).replace(/</g,"&lt;").replace(/\{([^/}]+)\/([^}]+)\}/g,'<span class="fr"><span>$1</span><span>$2</span></span>');

async function openRoom(k){
  const raw=unb64(k),key=await crypto.subtle.importKey("raw",raw,"AES-GCM",false,["encrypt","decrypt"]);
  const h=await sha(raw),base="rv4/"+[...h.slice(0,12)].map(x=>x.toString(16).padStart(2,"0")).join("");
  return{base,
    async seal(o){const iv=crypto.getRandomValues(new Uint8Array(12));const c=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv},key,enc.encode(JSON.stringify(o))));return b64([...iv,...c])},
    async open(s){const u=unb64(s);return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:u.slice(0,12)},key,u.slice(12))))}};
}
// يتصل بكل الوسطاء معًا: يكفي أن يعمل واحد منها عند الطرفين.
function link(room,topic,onMsg,onStatus,onUp){
  const cs=BROKERS.map(u=>{const c=mqtt.connect(u,{clientId:"r"+rnd(9),clean:true,reconnectPeriod:3000,connectTimeout:10000,keepalive:30});
    c.on("connect",()=>{c.subscribe(topic,()=>onUp&&onUp());onStatus(cs.filter(x=>x.connected).length||1)});
    c.on("close",()=>onStatus(cs.filter(x=>x.connected).length));c.on("error",()=>{});
    c.on("message",async(t,p)=>{let m;try{m=await room.open(p.toString())}catch{return}onMsg(m)});return c});
  return async(sub,o,retain)=>{const s=await room.seal(o);for(const c of cs)if(c.connected)c.publish(room.base+sub,s,{retain:!!retain})};
}
// ذاكرة التبويب وحده: تبقى بعد تحديث الصفحة ولا تنتقل إلى من يمسح الرمز بعده على الجهاز نفسه.
const tab={get(k){try{return JSON.parse(sessionStorage.getItem(k))}catch{return null}},set(k,v){try{sessionStorage.setItem(k,JSON.stringify(v))}catch{}}};
const scoreOf=a=>[...a].filter(x=>x==="0").length;
const doneOf=a=>[...a].filter(x=>x!=="-").length;
const N=QUESTIONS.length,ALL=QUESTIONS.map((_,i)=>i);
// يختار الأسئلة بالتساوي من الدروس المحددة، ويبقي ترتيبها كما في الكتاب.
function pickQs(les,cnt){
  const by=les.map(l=>ALL.filter(i=>QUESTIONS[i].l===l)),out=[];
  for(let r=0;r<5;r++)for(const b of by)if(b[r]!=null&&(!cnt||out.length<cnt))out.push(b[r]);
  return out.sort((a,b)=>a-b);
}
const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return ar(String(s/60|0).padStart(2,"0")+":"+String(s%60).padStart(2,"0"))};
const lessonsIn=qs=>LESSONS.map((name,l)=>({name,l,qs:qs.filter(i=>QUESTIONS[i].l===l)})).filter(x=>x.qs.length);
const right=(a,qs)=>qs.filter(i=>a[i]==="0").length;
// ترتيب الخيارات واحد عند الجميع كي تتطابق الحروف بين شاشة المعلم وجوالات الطلاب.
const LET=["أ","ب","ج","د"];
function order(q){const r=[0,1,2,3];let s=(q+7)*2654435761>>>0;for(let i=3;i;i--){s=Math.imul(s^(s>>>15),2246822507)+q+1>>>0;const j=(s>>>9)%(i+1);[r[i],r[j]]=[r[j],r[i]]}return r}
// أسماء الفصول بترتيبها في رابط الطلاب الموحد.
const CLASSES=["أول متوسط أ","أول متوسط ب"];
addEventListener("hashchange",()=>location.reload());
