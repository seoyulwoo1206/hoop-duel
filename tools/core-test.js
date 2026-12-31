// 기본 규칙 검사: 다른 검사들이 놓치던 것(일부러 망가뜨려도 통과하던 것)을 모았다. 득점값·초록 폭·양쪽 공평·연장, 랭크 승급선·별·날짜 바뀜, 대진표 순위, 리그 순위, 다시 연결. 실행: node tools/core-test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), { make } = require('./league-local.js');
let bad = 0; const is = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) bad++; console.log(`${ok ? '통과' : '실패'} · ${name}${ok ? '' : ` | 나온 값 ${JSON.stringify(got)} | 바란 값 ${JSON.stringify(want)}`}`); };

// ── 경기 ──
(() => {
const c={console,Math,JSON,Object,Array};c.window=c;vm.createContext(c);for(const f of['config.js','sim.js','ai.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','src',f),'utf8'),c);
const{Sim:S,CONFIG:C,BTN:B,AI_LEVELS:L,AI_LEVEL_ORDER:O}=c.BB;
// i번 편이 거리 dist에서 게이지 mk로 쏨. gap = 수비까지 거리
const shot=(i,dist,mk,seed,gap,f)=>{const s=S.createMatch({seed});while(s.phase!=='play')S.step(s,[0,0]);const dir=i?1:-1,p=s.players[i],o=s.players[1-i];p.x=S.rimX(1-i)+dir*dist;o.x=gap?p.x-dir*gap:S.rimX(i);Object.assign(s.ball,{holder:i,state:'held',lock:[0,0]});if(f)f(s);const I=b=>i?[0,b]:[b,0],h=Math.round(mk*C.gaugeFill*60);let g=0,info=null;for(let k=0;k<500;k++){S.step(s,I(k<h?B.UP:0));if(k===0)g=p.greenHalf;if(!info&&s.events.some(e=>e.type==='shot'))info=s.lastShotInfo;const e=s.events.find(e=>e.type==='score');if(e)return{s,g,info,pts:e.pts,I};if(info&&s.phase==='over')break}return{s,g,info,pts:0,I}};
const G=C.greenCenter||C.perfectCenter||0.73,many=(i,d,m,gap)=>{let a=[];for(let k=1;k<=40;k++)a.push(shot(i,d,m,k,gap));return a};
const top=(d)=>{let b=0;for(let m=.3;m<1;m+=.03){const r=many(0,d,m).filter(x=>x.info&&x.info.grade==='perfect').length;if(r)return m}return b};
const mN=top(2.5),mF=top(C.threeDist+.6);
for(const i of[0,1])is('득점값 '+i,[[...new Set(many(i,2.5,mN).map(x=>x.pts).filter(Boolean))],[...new Set(many(i,C.threeDist+.6,mF).map(x=>x.pts).filter(Boolean))]],[[2],[3]]);
is('멀수록 초록이 좁음',[1.6,3,5].map(d=>shot(0,d,.5,1).g).every((g,k,a)=>!k||g<a[k-1]),true);
is('양쪽 편이 같음',many(0,4,mN).map(x=>x.info&&x.info.make),many(1,4,mN).map(x=>x.info&&x.info.make));
const P=(m,gap)=>many(0,4,m,gap).map(x=>x.info?x.info.prob:9)[0];is('초록이 나쁜 타이밍보다 잘 들어감, 수비가 붙으면 덜',[P(mN)>P(.2)*1.5,P(mN,.5)<P(mN)],[true,true]);
{const r=many(0,2.5,mN).find(x=>x.pts),s=r.s;s.score=[5,3];while(s.phase==='scored')S.step(s,[0,0]);is('득점 뒤 공은 먹힌 쪽',s.ball.holder,1)}
for(const w of[0,1]){const r=(()=>{for(let k=1;k<60;k++){const s=S.createMatch({seed:k});while(s.phase!=='play')S.step(s,[0,0]);s.score=[4,4];s.clock=.01;S.step(s,[0,0]);S.step(s,[0,0]);const ot=s.overtime&&s.phase==='play'&&s.winner===-1;if(!ot)return'연장 없음';const x=shot(w,2.5,mN,k,0,q=>{q.score=[4,4];q.clock=0;q.overtime=true});if(x.pts){for(let t=0;t<200&&x.s.phase!=='over';t++)S.step(x.s,[0,0]);return[x.s.phase,x.s.winner]}}})();is('동점 연장, 골든골 '+w,r,['over',w])}
{const s=S.createMatch({seed:1,supers:['meteor','meteor']});while(s.phase!=='play')S.step(s,[0,0]);const p=s.players[0];p.superM=1;Object.assign(s.ball,{holder:0,state:'held',lock:[0,0]});let n=0,moved=0;for(let t=0;t<90;t++){const k=s.clock;S.step(s,[t<3?B.SUP:0,0]);if(s.players[0].act==='super'){n++;if(s.clock!==k)moved++}}is('특수기 중 시계',[n>5,moved],[true,0])}
const V=O.filter(k=>k!=='genius').map(k=>L[k]);is('난이도 차례',[O.slice(0,6),V.every((l,k)=>!k||(l.sigmaMul<V[k-1].sigmaMul&&l.reactAdd<V[k-1].reactAdd))],[['rookie','easy','normal','hard','pro','legend'],true]);
})();
// ── 커리어(가짜 시계) ──
(() => {
let T=0;class FD extends Date{constructor(...a){a.length?super(...a):super(T)}static now(){return T}}
const boot=()=>{const m={},c={console,Math,JSON,Object,Array,Date:FD,Promise,localStorage:{getItem:k=>k in m?m[k]:null,setItem:(k,v)=>{m[k]=String(v)}}};c.window=c;vm.createContext(c);for(const f of['config.js','store.js','sim.js','ai.js','career.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','src',f),'utf8'),c);c.BB.Career.reset();return c.BB.Career};
T=+new Date(2026,11,31,12);
{const C=boot(),R=(tier,pts,n)=>C.seasonResult({tier,div:2,season:{pts,log:Array(n).fill('L')}});
 C.SEASON.forEach((Q,t)=>{if(Q.up)is('승급선 '+t,[R(t,Q.up,9),R(t,Q.up-1,9)==='up'],['up',false]);is('잔류선 '+t,[R(t,Q.stay,10),R(t,Q.stay-1,10)],['stay','down']);is('강등 산술 '+t,[R(t,Q.stay-3,9),R(t,Q.stay-4,9)],[null,'down'])})}
{const C=boot(),M=(a,b)=>Object.assign(C.newMatchStats(),{won:a>b,points:a,allowed:b}),L=C.ALL_STAGES;is('별',[1,2,3,5,6].map((g,i)=>C.finish(L[i],M(10+g,10),[]).stars.got),[1,1,2,2,3]);is('첫 승 한 번',C.finish(L[0],M(11,10),[]).firstWin,false);
 const d=C.load();d.cons.coinBoost=2;C.finish(L[0],M(11,10),[]);is('코인 부스터 하나 씀',C.load().cons.coinBoost,1);
 d.level=3;d.xp=C.xpNeed(3)-1;const r=C.finish(L[0],M(11,10),[]);is('레벨업 뒤 남은 경험치',C.load().xp,r.xp-1);
 const D=boot(),b=L.find(s=>s.boss);for(const s of L.filter(s=>s.ci===0&&!s.boss))D.finish(s,M(11,10),[]);is('별이 모자라면 관장 잠김',D.stageStatus(D.ALL_STAGES.find(s=>s.boss)),'needStars');
 const e=D.load();e.level=10;for(let i=0;i<4;i++)D.finish(D.rankOpp(),M(11,10),[]);is('승급은 한 단계, 시즌 비움',[e.rank.tier,e.rank.div,e.rank.season.log.length],[0,2,0])}
{const C=boot(),M=()=>Object.assign(C.newMatchStats(),{won:true,points:20,allowed:5});T=+new Date(2027,0,3,23,59,59);C.finish(C.ALL_STAGES[0],M(),[]);const w=C.weeklyBoard(),day=C.dailyState().date;const n0=C.load().weekly.pts;
 is('해가 바뀐 일요일 밤',[w.week,w.endsIn,day],['2026-12-28',1000,'2027-01-03']);T+=1000;const v=C.weeklyBoard();is('월요일 0시',[v.week,v.me.pts,v.last.pts===n0,C.dailyState().date,Object.keys(C.dailyState().prog).length],['2027-01-04',0,true,'2027-01-04',0]);
 const c0=C.load().coins,p=C.claimWeekly();is('주간 보상 한 번',[C.load().coins-c0===p.coins&&p.coins>0,C.claimWeekly()],[true,null]);
 T=+new Date(2026,11,31,23,59,59);is('12월 31일',[C.today(),C.dailyState().date],['2026-12-31','2026-12-31']);T+=1000;is('1월 1일',C.today(),'2027-01-01')}
{const C=boot(),d=C.load();d.level=10;d.rank.top=5;const M=()=>Object.assign(C.newMatchStats(),{won:true,points:11,allowed:10});let r;for(let i=0;i<4;i++)r=C.finish(C.rankOpp(),M(),[]);is('다시 올라가면 첫 도달 보상 없음',[r.rank.end,r.lines.some(l=>/첫 도달/.test(l.label))],['up',false])}
})();
// ── 대진표 ──
(() => {
const c={console,Math};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'..','src','cup.js'),'utf8'),c);const U=c.BB.Cup;
{const C=U.make('duel',['A','B'],2);U.report(C,'m0',0,1,[1,5]);U.report(C,'m0',1,1,[1,5]);is('이긴 사람이 우승',C.champ,'B')}
const T=(res)=>{const C=U.make('league',['A','B','C'],2);for(let k=0;k<9&&!C.over;k++)for(const m of U.live(C)){const r=res[m.a+m.b]||res[m.b+m.a].map(([x,y])=>[y,x]);for(let g=0;g<r.length;g++)U.report(C,m.id,g,r[g][0]>r[g][1]?0:1,r[g])}return U.table(C).map(x=>x.c).join('')};
// 셋 다 1승 1패. A는 판 차이로 앞서지만 골 득실은 꼴찌
is('판 차이가 골 득실보다 먼저',T({AB:[[1,0],[1,0]],BC:[[9,0],[9,0]],AC:[[1,0],[0,9],[0,9]]}),'ABC');
is('판 차이가 같으면 골 득실',T({AB:[[2,1],[2,1]],BC:[[5,1],[5,1]],AC:[[1,9],[1,9]]}),'CBA');
{const C=U.make('league',['A','B','C','D'],1),W={AB:'B',AC:'A',AD:'A',BC:'B',BD:'D',CD:'C'};for(let k=0;k<9&&!C.over;k++)for(const m of U.live(C)){const w=W[m.a+m.b]||W[m.b+m.a];U.report(C,m.id,0,w===m.a?0:1,w===m.a?[2,1]:[1,2])}const t=U.table(C);is('동률이면 맞대결(시드보다 먼저)',t.map(x=>x.c).slice(0,2),['B','A'])}
})();
// ── 온라인: 끊겼다가 다시 이어짐 ──
(() => {
const c={console,Math,JSON,Object,Array,Infinity};c.window=c;vm.createContext(c);for(const f of['config.js','sim.js','ai.js','netcode.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..','src',f),'utf8'),c);
const N=[0,1].map(me=>c.BB.Netcode.createSession({me,setup:{seed:7},delay:3})),sw=()=>{const x=N.map(n=>n.drain());x[0].forEach(N[1].receive);x[1].forEach(N[0].receive)};
for(let i=0;i<300;i++){N.forEach((n,k)=>n.tick((i*7+k*5>>3)&15));sw()}
for(let i=0;i<60;i++){N.forEach((n,k)=>n.tick((i*3+k>>2)&15));N.forEach(n=>n.drain())} // 끊김: 보낸 것이 모두 사라짐
const h=[0,1].map(i=>N[i].history(N[1-i].S.remConfirmed+1));h[0].forEach(N[1].receive);h[1].forEach(N[0].receive);const f0=N[0].S.frame;
for(let i=0;i<300;i++){N.forEach(n=>n.tick(i>>3&15));sw()}
is('다시 연결: 빠진 입력을 채우고 어긋나지 않게 이어짐',[N[0].S.frame>=f0+250,N[0].S.desync,N[1].S.desync,N[0].history(0).reduce((a,m)=>a+m.b.length,0)===N[0].S.inp[0].length],[true,null,null,true]);
N[0].S.state.score[0]++;for(let i=0;i<150;i++){N.forEach(n=>n.tick(0));sw()}is('두 화면이 어긋나면 알아챔',N[0].S.desync!==null,true);
})();
// ── 리그 순위표 ──
(async () => {
const S=await make({NOW:()=>Date.UTC(2027,0,3,15),CACHE:0}),q=['a','b','c','d'].map(x=>x.repeat(20)),V=[[9,5,3],[9,9,2],[9,5,3],[9,5,2]];
q.forEach((id,i)=>S.env.DB.raw.exec(`INSERT INTO players (id,name,look,at) VALUES ('${id}','${'가나다라'[i]}','jun',0); INSERT INTO standings VALUES ('2027-01-04','${id}',${V[i]},5)`));
const get=async id=>(await S.fetch(new Request('https://x/table?id='+id))).json(),L=await get(q[0]);
is('순서: 승점→득실→승, 같으면 공동 순위',L.rows.map(r=>r.n+r.r),['나1','가2','다2','라4']);is('내 순위도 표와 같음',[(await get(q[0])).me.r,(await get(q[1])).me.r,(await get(q[2])).me.r,(await get(q[3])).me.r],[2,1,2,4]);is('남은 시간',L.endsIn,7*864e5);
console.log(bad ? `\n${bad}개 실패` : '\n모두 통과'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
