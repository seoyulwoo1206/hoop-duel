// virtual clock + fake PeerJS + several browsers
const fs=require('fs'),vm=require('vm'),R=process.env.SRC||require('path').join(__dirname,'..','src')+'/',N=R;
module.exports=function world(){
 let T=1.8e12,q=[],id=0;const peers=new Map(),blocked=new Set();
 const at=(f,ms,o)=>{const t={id:++id,t:T+Math.max(0,ms||0),f,o,every:0};q.push(t);return t.id;};
 const drain=async()=>{for(let i=0;i<4;i++)await new Promise(r=>setImmediate(r));};
 const run=async(ms)=>{const end=T+ms;for(;;){q=q.filter(t=>!(t.o&&t.o.dead));q.sort((a,b)=>a.t-b.t||a.id-b.id);const t=q[0];if(!t||t.t>end)break;q.shift();T=Math.max(T,t.t);if(t.every)q.push(Object.assign({},t,{t:T+t.every}));t.f();await drain();}T=end;await drain();};
 class Em{constructor(){this.h={};}on(e,f){(this.h[e]=this.h[e]||[]).push(f);}emit(e,a){(this.h[e]||[]).slice().forEach(f=>f(a));}}
 class Conn extends Em{constructor(p,peer,m){super();this.owner=p;this.peer=peer;this.metadata=m;this.open=false;}
  send(m){if(!this.open)throw Error('closed');const o=this.other,s=JSON.stringify(m);log.push([this.owner.id.slice(12,16),o.owner.id.slice(12,16),m.t,m.k||'']);const due=Math.max(this.due||0,T+rnd(30));this.due=due;at(()=>{if(o.open&&!o.owner.destroyed)o.emit('data',JSON.parse(s));},due-T);}
  close(){if(this.dead)return;this.dead=true;const was=this.open;this.open=false;if(was)this.emit('close');const o=this.other;if(o)at(()=>o.close(),30);}}
 const log=[];const rnd=(b)=>api.fuzz?b*(0.2+Math.random()*api.fuzz):b;
 const mkPeer=(W)=>class Peer extends Em{constructor(id,opt){super();this.id=id;this.destroyed=false;this.disconnected=false;this.cs=[];this.W=W;at(()=>{if(this.destroyed)return;const x=peers.get(id);if(x&&!x.destroyed&&x!==this)return this.emit('error',{type:'unavailable-id'});peers.set(id,this);this.emit('open',id);},100);}
  connect(to,o){const c=new Conn(this,to,o&&o.metadata);this.cs.push(c);c.at=T;made.push(c);const meta=JSON.parse(JSON.stringify(c.metadata||{}));at(()=>{if(this.destroyed)return;const p=peers.get(to);if(!p||p.destroyed){this.emit('error',{type:'peer-unavailable',message:'Could not connect to peer '+to});return;}
    for(const k of ['fq','fk','fn','fc'])if(meta[k])log.push([this.id.slice(12,16),to.slice(12,16),'~'+k,meta[k]]);
    const d=new Conn(p,this.id,meta);d.other=c;c.other=d;p.cs.push(d);p.emit('connection',d);at(()=>c.emit('iceStateChanged','x'),20);
    if(!blocked.size)at(()=>{if(c.dead||d.dead||this.destroyed||p.destroyed)return;c.open=d.open=true;c.emit('open');d.emit('open');},rnd(60));},rnd(50));return c;}
  reconnect(){}destroy(){this.destroyed=true;if(peers.get(this.id)===this)peers.delete(this.id);for(const c of this.cs)c.close();}};
 const chans=[];
 function browser(code){const map=new Map(),wins=[];const br={map,wins};
  const st=(m)=>({getItem:k=>m.has(k)?m.get(k):null,setItem(k,v){m.set(k,String(v));},removeItem(k){m.delete(k);}});
  br.open=(ver,search,party,ses)=>{const W={toasts:[],dead:false,ses:ses||new Map()};const el={};const mk=(i)=>el[i]||(el[i]={id:i,innerHTML:'',textContent:'',value:'',dataset:{},l:{},c:new Set(),classList:{toggle(k,v){v?el[i].c.add(k):el[i].c.delete(k);},contains:k=>el[i].c.has(k),add(){},remove(){}},addEventListener(t,f){this.l[t]=f;}});
   class FD extends Date{constructor(...a){super(...(a.length?a:[T]));}static now(){return T;}}
   class BC{constructor(n){this.n=n;this.b=br;chans.push(this);this.W=W;}postMessage(d){for(const c of chans)if(c!==this&&c.b===br&&c.n===this.n)at(()=>c.onmessage&&c.onmessage({data:d}),5,c.W);}}
   const c={console,Math,JSON,Object,Array,Date:FD,Promise,Map,Set,Uint8Array,Uint32Array,TextEncoder,TextDecoder,URLSearchParams,crypto:globalThis.crypto,confirm:()=>true,navigator:{},history:{replaceState(){}},BroadcastChannel:BC,
    setTimeout:(f,ms)=>at(f,ms,W),clearTimeout:i=>{q=q.filter(t=>t.id!==i);},setInterval:(f,ms)=>{const i=at(f,ms,W);q.find(t=>t.id===i).every=ms;return i;},clearInterval(){},
    location:{hostname:'x.io',search:search||'',origin:'http://x.io',pathname:'/'},localStorage:st(map),sessionStorage:st(W.ses),addEventListener(t,f){(W['on'+t]=f);},document:{hidden:false,getElementById:mk,querySelector:()=>mk('card'),querySelectorAll:()=>[],addEventListener(){}}};
   c.window=c;c.Peer=W.Peer=mkPeer(W);vm.createContext(c);const load=(f,d)=>vm.runInContext(fs.readFileSync(d+f,'utf8'),c,{filename:f});load('store.js',R);c.BB.Online={loadLib:async()=>{},ICE:{}};
   if(code&&!map.has('hd_friends'))map.set('hd_friends',JSON.stringify({on:true,code,tok:'t'.repeat(16),friends:[],out:[]}));
   load('friends.js',ver==='new'?N:R);W.F=c.BB.Friends;W.F.cb.toast=o=>W.toasts.push(o.text);W.F.cb.me=()=>({n:'P'+(code||'').slice(0,4),l:'jun',s:'menu'});
   if(party){load('cup.js',R);c.BB.AppR={CHARS:{jun:1}};c.BB.Screens={portraits(){}};c.BB.Audio={sfx(){}};c.BB.League={on:false,dot:false,render(){}};load('party.js',ver==='new'?N:R);const app=W.app={screen:'menu',name:'P'+(code||'').slice(0,4),oChar:'jun',online:{}};W.el=mk;
     const t0=c.BB.Party.toast;const went=c.BB.Party.init({app,store:()=>'2',go(s){app.screen=s;c.BB.Party.render();},setName(){},leaveSeries(){},startSeries(){W.series=(W.series||0)+1;}});const ct=W.F.cb.toast;W.F.cb.toast=o=>{W.toasts.push(o.text);ct(o);};if(went)app.screen='online';W.P=c.BB.Party;W.P.render();
     W.click=(box,d)=>{const b={disabled:false,dataset:d,blur(){},closest(s){return s==='button'?b:{dataset:{n:d.n}};}};mk(box).l.click({target:b});};}
   else if(W.F.on)W.F.start();
   W.close=()=>{if(W.onpagehide)W.onpagehide();W.dead=true;for(const x of chans.slice())if(x.W===W)chans.splice(chans.indexOf(x),1);};
   W.st=()=>({fr:W.F.friends.map(f=>f.c+':'+f.k.slice(0,3)+(W.F.online(f.c)?'+':'-')).join(),out:W.F.out.length,in:W.F.inbox.length});return W;};return br;}
 const made=[];const api={kill:(W)=>{W.dead=true;for(const [k,p] of peers)if(p.W===W){p.destroyed=true;peers.delete(k);}},dials:(code)=>made.filter((c)=>c.owner.id.endsWith(code)),browser,run,log,blocked,fuzz:0,now:()=>T};return api;
};
