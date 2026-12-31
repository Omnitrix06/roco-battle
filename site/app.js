import {createEngine,keys,labels,natures,names} from './battle.js'
const $=s=>document.querySelector(s), root=$('#app'),modal=$('#modal')
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const glyphs={plus:'M12 5v14M5 12h14',arrow:'M4 12h16m-6-6 6 6-6 6',swap:'M3 8h17l-4-4M21 16H4l4 4',edit:'M14 6l4 4m-15 11 5-1L21 7l-4-4L4 16Z',back:'M9 5 3 11l6 6M4 11h10a6 6 0 0 1 6 6v2',down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',up:'M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4',close:'M5 5l14 14M5 19 19 5',star:'M12 3l3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1Z',time:'M3 11A9 9 0 1 1 5 18M3 5v6h6m3-4v6l4 2',check:'M4 12l5 5L20 6',tune:'M4 7h4m4 0h8M4 17h9m4 0h3M8 4h4v6H8zm5 10h4v6h-4z',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',save:'M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6',flag:'M5 21V4q4-3 8 0t7 0v10q-4 3-8 0t-7 0',shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6Z',bolt:'M13 2 4 14h7v8l9-12h-7Z'}
const icon=k=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${glyphs[k]}"/></svg>`
const btn=(act,s,c='',extra='')=>`<button type="button" data-act="${esc(act)}" class="${c}" ${extra}>${s}</button>`
const color={'电':'#bb820a','火':'#dd6034','翼':'#428fb2','水':'#2c84ce','地':'#b67548','冰':'#188eab','萌':'#c45a93','光':'#b38410','机械':'#576c9a','毒':'#965fc7','龙':'#6557cb','幻':'#8857c9','恶':'#755291','虫':'#799326','草':'#40935c','幽':'#675f91','武':'#b65d4e','普通':'#64768b'}
const tint=t=>color[t]||'#536481'
const tag=t=>`<span class="tag" style="--tone:${tint(t)}">${esc(t)}</span>`
const cat=s=>({physical:'物理',magical:'魔法',dual:'双攻',status:'状态',defense:'防御'}[s?.category]||'特殊')
const round=v=>Math.round(v*10)/10
const selected=(a,b)=>a===b?'selected':''
const cacheKey='roco_battle_v1'
let state,g,ver,res,edit,choice,activeMove=-1,screen='setup',searchAll=false,undo=[],timer
const team=i=>state.team[i],pet=i=>g.pets.get(team(i).id),name=i=>pet(i)?.fullName||'待选择',info=i=>displayInfo(i)
// Combat has no speed observation. Keep the speed field separate from
// deductions based solely on the fixed three-point build assumption.
function displayInfo(i){
 const x=res.info[i],m=team(i)
 if(i<6||m.pts.includes(5)||m.pts.length===3)return x
 return {...x,pts:[...x.pts.slice(0,5),null],stats:[...x.stats.slice(0,5),m.panel?.[5]??null],
   signs:[...x.signs.slice(0,5),m.nature?x.signs[5]:null]}
}
const actor=()=>state.active[state.side],target=()=>state.active[1-state.side]
const move=()=>team(actor()).moves[activeMove]
const profile=m=>g.describe(g.columns(m))
const art=p=>window.__icons?.[p.fullName]?window.__icons[p.fullName]:names.includes(p.fullName)?'./icons/'+encodeURIComponent(p.fullName)+'.png':'https://rococalc.top'+(p.asset?.localUrl||'/assets/spirits/'+p.id+'.png')
const img=p=>`<span class="portrait" style="--tone:${tint(p.types[0])}"><img src="${esc(art(p))}" alt="" loading="lazy"></span>`
const skillArt=s=>`<span class="skillpic" style="--tone:${tint(s.type)}">${esc(s.type?.[0]||'技')}${s.iconUrl?.startsWith('https://patchwiki.biligame.com/')?`<img src="${esc(window.__skills?.[s.name]||s.iconUrl)}" data-name="${esc(s.name)}" loading="lazy" alt="">`:''}</span>`
document.addEventListener('error',e=>{const el=e.target;if(el.tagName!=='IMG')return
 if(el.src.startsWith('https://rococalc.top/')&&!el.dataset.retry){el.dataset.retry='1';el.src=el.src.replace('https://rococalc.top/','https://raw.githubusercontent.com/Evenstar-tools/roco-calculator/'+ver.revision+'/public/')}
 else if(el.closest('.skillpic')&&!el.dataset.retry){
   el.dataset.retry='1';el.src='https://raw.githubusercontent.com/Omnitrix06/roco-battle-review/bc47bad0d13e8208d8fd522b0fc71f10c56317ba/'+encodeURIComponent('图标库')+'/'+encodeURIComponent('技能')+'/'+encodeURIComponent(el.dataset.name)+'.png'
 }else el.hidden=true},true)
function flash(text){const e=$('#notice');(modal.open?modal:document.body).append(e);e.textContent=text;e.hidden=false;clearTimeout(timer);timer=setTimeout(()=>e.hidden=true,3700)}
function persist(){try{localStorage.setItem(cacheKey,JSON.stringify({state,ver,screen}))}catch{flash('浏览器无法保存进度，请导出对局')}}
function change(fn,rerender=true){
 const old=structuredClone(state)
 try{
   fn()
   if(state.events.length>2000)throw Error('单局最多保存 2000 条，请先导出对局')
   if(screen==='battle')res=g.solve(state)
 }
 catch(e){state=old;throw e}
 undo.push(old);if(undo.length>80)undo.shift()
 persist();if(rerender)render()
}
function show(html,cls=''){
 if(modal.contains($('#notice')))document.body.append($('#notice'));modal.className=cls;modal.innerHTML=html
 if(!modal.open)modal.showModal()
}
function title(name,back='close'){return `<div class="modalhead"><h2>${esc(name)}</h2>${btn(back,icon('close'),'small','aria-label="关闭"')}</div>`}
function ask(heading,text,action){
 show(title(heading)+`<p>${esc(text)}</p><div class="actions">${btn('close','取消')}${btn('yes','确认','primary')}</div>`,'narrow')
 $('[data-act=yes]').onclick=()=>{modal.close();action()}
}
function summary(x){
 const known=x.pts.flatMap((v,k)=>v?[labels[k]]:[])
 return `<div class="nature">${esc(x.nature?.name||'性格 ？')}${x.nature?`<small> ↑${labels[keys.indexOf(x.nature.upStat)]} ↓${labels[keys.indexOf(x.nature.downStat)]}</small>`:''}</div><span class="points">${known.length?known.join(' · ')+(known.length===3?'':' · ？'):'加点 ？'}</span>`
}
function setupSlot(i){
 const p=pet(i),first=state.active.includes(i)
 if(!p)return btn('edit:'+i,icon('plus')+'选择宠物','empty')
 const x=profile(team(i))
 return `<article class="member ${first?'first':''}">${btn('lead:'+i,first?icon('flag')+'首发':String(i%6+1).padStart(2,'0'),'lead','title="设为首发"')}
 ${btn('edit:'+i,icon('edit')+img(p)+`<strong>${esc(p.fullName)}</strong><div class="types">${p.types.map(tag).join('')}<span>HP ${x.stats[0]||'？'}</span></div>${summary(x)}`,'pick')}</article>`
}
const head=(side,tip)=>`<div class="sectionhead"><h2><i></i>${side?'对手阵容':'我方阵容'}</h2><span>${tip}</span></div>`
function setup(){
 root.innerHTML=`<div class="pagehead"><div><h1>配置阵容</h1><p>点头像更换宠物和配装，点卡片左上角指定首发。</p></div>
 <div class="tools">${btn('import',icon('up')+'导入') }${btn('export',icon('down')+'导出') }${btn('saved',icon('save')+'我的阵容')}</div></div>
 ${[0,1].map(s=>`<section class="squad ${s?'away':''}">${head(s,s?'只选宠物即可，技能、性格和加点可留空':'每只选一种性格、三项加点')}
 <div class="grid">${state.team.slice(6*s,6*s+6).map((_,j)=>setupSlot(j+6*s)).join('')}</div></section>`).join('')}
 <div class="startbar"><div>${btn('sample','载入示例','quiet') }${btn('clear','清空重配','quiet') }${state.example?'<span class="example">当前为示例阵容</span>':''}</div><div>
 ${btn('save',icon('save')+'保存我方阵容')}${btn('start',(state.events.length?'继续对战':'开始对战')+icon('arrow'),'primary big')}</div></div>`
}
function openEdit(i,other){
 edit={i,m:structuredClone(team(i)),lead:state.active.includes(i)}
 editor(!edit.m.id||other)
}
function editor(pick=false){
 const {i,m,lead}=edit,p=g.pets.get(m.id)
 if(pick){
   show(title((i<6?'我方':'对手')+' · 选择第 '+(i%6+1)+' 只宠物')+`<label class="search">${icon('search')}<input id="query" placeholder="搜索名称、拼音或首字母" autocomplete="off"></label><div id="results"></div>`)
   findPet();$('#query').focus();return
 }
 const x=profile(m)
 show(title((i<6?'我方':'对手')+' · 宠物配置')+`<div class="selectedPet">${img(p)}<div><h2>${esc(p.fullName)} ${p.types.map(tag).join('')}</h2><p>${esc(p.traitName)}　${esc(p.traitDescription)}</p></div>${btn('pick','更换宠物')}</div>
 <div class="formrow"><label>性格<select id="nature">${i>=6?'<option value="">？　自动推算</option>':''}${natures.map(n=>`<option value="${n.id}" ${selected(n.id,m.nature)}>${n.name}　↑${labels[keys.indexOf(n.upStat)]}　↓${labels[keys.indexOf(n.downStat)]}</option>`).join('')}</select></label>
 <label class="check"><input type="checkbox" id="lead" ${lead?'checked':''}>${screen==='battle'?'当前在场':'设为首发'}</label></div>
 <div class="sectionhead"><b>加点　${m.pts.length} / 3</b><span>${i>=6?'仅勾选确定的项目':'点选三项满个体'}</span>${i>=6?btn('unknown','重置为未知','quiet'):btn('preset','使用推荐','quiet')}</div>
 <div class="stats">${labels.map((l,k)=>btn('pt:'+k,`${l}${x.signs[k]===1?'↑':x.signs[k]===-1?'↓':''}<strong>${x.stats[k]??'？'}</strong>`,m.pts.includes(k)?'picked':'',`aria-pressed="${m.pts.includes(k)}"`)).join('')}</div>
 <div class="sectionhead loadout"><b>携带技能</b><span>点击技能格添加或替换</span></div>
 <div class="loadout-grid">${each4(j=>{
  const s=g.skills.get(m.moves[j])
  return btn('gear:'+j,s?skillArt(s)+esc(s.name):icon('plus')+'添加技能','tile '+(s?'':'blank'))
 })}</div>
 <details ${Object.keys(m.panel||{}).length?'open':''}><summary>手填面板值</summary><p>填写后覆盖对应面板，清空可恢复自动计算。</p><div class="stats">${labels.map((l,j)=>`<label>${l}<input id="stat${j}" type="number" min="1" max="9999" placeholder="自动" value="${m.panel?.[j]??''}"></label>`).join('')}</div></details>
 <div class="actions">${btn('close','取消')}${btn('apply','保存配置','primary')}</div>`)
}
function findPet(){
 const s=$('#query').value.trim().toLowerCase(),i=edit.i,offset=i<6?0:6
 const taken=state.team.slice(offset,offset+6).filter((_,j)=>j!==i%6).map(m=>m.id)
 const a=[...g.pets.values()].filter(p=>[p.fullName,p.pinyin,p.initials,p.dexNo].some(v=>v?.toString().toLowerCase().includes(s)))
 $('#results').innerHTML=`<div class="petlist">${a.map(p=>btn('species:'+p.id,img(p)+esc(p.fullName),'',taken.includes(p.id)?'disabled title="已在阵容"':'')).join('')||'<p>没有找到宠物</p>'}</div>`
}
function apply(){
 const {i,m,lead}=edit
 if(i<6&&(!m.nature||m.pts.length!==3))throw Error('我方宠物需要一种性格和三项加点')
 if(Object.values(m.panel).some(x=>!Number.isInteger(x)||x<1||x>9999))throw Error('手填面板需为 1 至 9999 的整数')
 const changed=team(i).id!==m.id,related=state.events.filter(e=>e.a===i||e.b===i)
 if(changed&&related.length&&!confirm('替换会移除这只宠物关联的 '+related.length+' 条记录，确认更换？'))return
 change(()=>{
   if(changed)state.events=state.events.filter(e=>e.a!==i&&e.b!==i)
   state.team[i]=m;state.example=false
   if(lead)state.active[+(i>=6)]=i
   else if(state.active.includes(i)){
     const first=state.team.findIndex((p,k)=>p.id&&k!==i&&(k<6)===(i<6))
     if(first>=0)state.active[+(i>=6)]=first
   }
   activeMove=-1
 });modal.close()
}

const pct=n=>n>0&&n<.05?'<0.1':String(round(n))
function rangeText(h){
 if(!h)return '？'
 return (h.min===h.max?pct(h.min):'约 '+pct(h.min)+'–'+pct(h.max))+'%'
}
function meter(range){
 const lo=range?.min??0,hi=range?.max??0
 return `<div class="bar" style="--hp:${lo}%;--hi:${hi}%;--fill:${hi<=20?'#f47d67':hi<=50?'#efb34c':'#48d29f'}"><b>${esc(rangeText(range))}</b></div>`
}
function bar(i){
 const max=info(i).stats[0]
 return meter(res.hpRange[i])+`<small>${max?res.current[i]??'？':'？'} / ${max||'？'}</small>`
}
function healthLine(i,draft=null){
 const index=state.events.findLastIndex((e,j)=>!res.ledger[j].skipped&&e.b===i&&(e.hit||e.after!=null||e.setHP!=null))
 const ev=draft||state.events[index]
 const range=draft?res.previewHP(ev):res.hpRange[i]
 const total=ev?.hit*(ev?.count??1),loss=ev?.loss??total
 const delta=ev?.hit&&ev.setHP==null?`${loss===total?'':'伤害 '+total+' · '}${draft?'待扣':'上次'} −${loss}`:draft?'待记录':''
 return `<span>生命</span>${meter(range)}${delta?`<strong>${delta}</strong>`:''}${!draft&&ev?.hit&&ev.after==null&&ev.setHP==null?btn('supply:'+index,'补余血','supply'):''}`
}
const damageText=d=>d.min===d.max?String(d.min):d.min+'–'+d.max
function estimate(i,s){
 if(!['physical','magical'].includes(s.category))return ''
 const b=state.active[i<6?1:0]
 if(res.hp[i]===0||res.hp[b]===0)return ''
 try{
   const d=g.forecast(state.team,res.cols,{a:i,b,skill:s.id,autoFrom:true},res.combatHP(b),res.combatHP(i))
   return d?`<b class="estimate" title="默认条件下的预计单段伤害">${damageText(d)}</b>`:''
 }catch{return ''}
}
function tile(i,j,tiny=false){
 const s=g.skills.get(team(i).moves[j]),active=i===actor()&&activeMove===j
 const action=s?'use':'choose'
 const content=s?skillArt(s)+(tiny?'':`<span>${esc(s.name)}<small>${cat(s)} · ${s.cost??'？'} 能量 ${estimate(i,s)}</small></span>`):icon('plus')+(tiny?'':'添加技能')
 return btn(action+':'+i+':'+j,content,'tile '+(s?'':'blank ')+(active?'picked':''),`title="${s?esc(s.name+' · '+s.description):'添加技能'}"`)
}
const each6=fn=>Array.from({length:6},(_,j)=>fn(j)).join('')
const each4=fn=>Array.from({length:4},(_,j)=>fn(j)).join('')
function bench(i){
 const on=state.active.includes(i),out=res.hp[i]===0
 return `<article class="bench ${on?'on':''} ${out?'out':''}">
 ${btn('switch:'+i,img(pet(i))+`<div class="vitals"><strong>${esc(name(i))}</strong>${out?'<em>倒下</em>':on?'<em>在场</em>':''}${bar(i)}</div>`,'swap','title="点击换上场"')}
 ${i>=6?`${btn('edit:'+i,summary(info(i)),'benchsum')}<div class="tiny">${each4(j=>tile(i,j,true))}</div>`:''}
 </article>`
}
function fighter(i){
 return `<div class="fighter ${i>=6?'away':''} ${i===actor()?'attacking':''} ${res.hp[i]===0?'out':''}">
 <div class="fhead">${img(pet(i))}<div><small>${i<6?'我方':'对手'} · ${i===actor()?'出招':'受击'}</small><h2>${esc(name(i))}</h2></div>
 ${btn('unseen:'+i,'技能未知','small unseen'+(i===actor()&&activeMove<0?' picked':''),'title="将这只宠物设为出招方，稍后可补技能"')}${btn('hp:'+i,'调血','small') }${btn('edit:'+i,icon('tune'),'small','title="修改配置"')}</div>
 <div class="moves">${each4(j=>`<div>${tile(i,j)}${team(i).moves[j]?btn('choose:'+i+':'+j,icon('edit'),'pen','title="更换技能"'):''}</div>`)}</div><div class="healthLine" id="health${i}">${healthLine(i)}</div></div>`
}
function field(id,label,value='',hint='',ext=''){
 return `<label>${label}<input type="number" step="any" inputmode="decimal" id="${id}" placeholder="${hint}" value="${value}" ${ext}></label>`
}
function deductions(i,x){
 const hits=state.events.filter((e,j)=>!res.ledger[j].skipped&&e.hit&&(e.a===i||e.b===i))
 if(!hits.length)return ''
 const sources=new Set()
 state.events.forEach((ev,k)=>{
   const row=res.ledger[k]
   if(ev.b===i&&row.health)sources.add('扣血比例 → 生命')
   if(row.combat&&(ev.b===i||ev.a===i)){
     const kind=g.kind(ev)
     sources.add((kind===1?'物理':'魔法')+'伤害 → '+labels[ev.b===i?kind+2:kind])
   }
 })
 const evidence=[...sources].join('　')
 const namesFor=value=>labels.filter((_,k)=>x.pts[k]===value)
 const yes=namesFor(true),no=namesFor(false),left=namesFor(null)
 const points=[yes.length&&yes.join('、')+'已加点',no.length&&no.join('、')+'未加点',
   left.length&&yes.length<3&&'剩余 '+(3-yes.length)+' 项待定'].filter(Boolean).join('，')
 const n=x.candidates.length
 const choices=x.candidates.map(c=>c.name).join('、')
 const nature=x.nature?'性格已确定为'+x.nature.name:n===natures.length?'性格 ？　暂未排除任何性格':`性格未定（${n} 种可能）　${choices}`
 let hint=''
 if(x.stats[0]==null&&hits.some(e=>e.b===i&&e.after==null)&&res.hp[i]!==0)hint='补录受击后的剩余百分比，可推生命加点。'
 else if(x.stats[1]==null&&x.stats[2]==null)hint='再记一次对手用已知技能打出的伤害，可核对物攻或魔攻。'
 else if(x.stats[3]==null||x.stats[4]==null)hint=x.stats[3]==null?'再用物理技能攻击，可核对物防。':'再用魔法技能攻击，可核对魔防。'
 return `<div class="deductions">${evidence?`<div>${esc(evidence)}　·　伤害无法测速度</div>`:''}<b>${points}</b><div>${esc(nature)}</div>${hint?`<span>${hint}</span>`:''}</div>`
}
function battle(){
 const a=actor(),b=target(),s=g.skills.get(move()),r=state.active[1],x=info(r)
 const involved=ev=>ev.a===r||ev.b===r
 const last=res.warnings.findLast(w=>involved(state.events[w.index]))
 const pending=state.events.findLastIndex((ev,j)=>!res.ledger[j].skipped&&!ev.skill&&ev.hit&&involved(ev))
 const hpChoices=x.stats[0]==null&&res.ledger.some((v,k)=>v.health&&state.events[k].b===r)?[...new Set(x.cols[0].map(v=>v.value))].sort((a,b)=>a-b):[]
 root.innerHTML=`<div class="pagehead"><div><h1>实战推算</h1><p>点头像换宠，技能旁为预计单段伤害。已记录 ${state.events.length} 条。</p></div>
 <div class="tools">${btn('undo',icon('back')+'撤销','',undo.length?'':'disabled') }${btn('history',icon('time')+'记录') }${btn('export',icon('down')+'导出') }${btn('new','下一局')}</div></div>
 <div class="arena"><aside>${head(0,'点击换宠')}<div class="roster">${each6(bench)}</div></aside>
 <div class="live"><div class="duel">${fighter(state.active[0])}${btn('reverse',icon('swap'),'reverse','title="切换出招方" aria-label="切换出招方"')}${fighter(state.active[1])}</div>
 <form id="entry"><div class="formhead"><strong>${esc(name(a))}　${icon('arrow')}　${esc(name(b))}</strong>
 ${s?tag(s.type)+esc(s.name)+' · '+cat(s):`<span>${a<6?'对手技能可留空，点我方技能可推防御':'没看清技能也能填伤害，记录后可补录'}</span>`}
 ${s?.category==='dual'?'<select id="dual"><option value="">请选择伤害类型</option><option value="1">物理</option><option value="2">魔法</option></select>':''}
 <span id="predict"></span></div>
 <div class="inputs">${field('from','受击前血量 %',res.hp[b]==null?'':round(res.hp[b]),rangeText(res.hpRange[b])) }${field('hit','单段伤害','','输入数字','min="1" step="1"') }${field('after','剩余血量 %','','如 83.9','min="0" max="100"')}
 <button class="primary" type="submit">${icon('check')}记录并推算</button></div>
 <details><summary>强化、减伤与多段伤害</summary>
 <div class="stats">${field('attack','攻击层数',0)}${field('defense','防御层数',0)}${field('reduction','伤害倍率',1)}${field('count','相同段数',1)}${field('loss','实际扣血','','自动') }${field('power','等效威力','','自动') }${field('err','容差 ± %','','自动')}</div>
 <div class="checks"><label><input id="burst" type="checkbox">爆发</label><label><input id="onlyHP" type="checkbox">只推生命</label><label><input id="skipHP" type="checkbox">跳过生命</label></div>
 <p>等效威力需包含属性和技能倍率。各段伤害不同、护盾或回复影响读数时，请单独记录并跳过受影响的推算。</p></details></form>
 <div class="result away"><div class="sectionhead"><h2><i></i>${esc(name(r))} · 推算</h2><div>${summary(x)}</div>${btn('edit:'+r,'校正配置','quiet')}</div>
 <div class="stats">${labels.map((l,k)=>`<div class="${x.pts[k]?'yes':''}">${l}${x.signs[k]===1?'↑':x.signs[k]===-1?'↓':''}<b>${x.stats[k]??'？'}</b><small>${x.pts[k]==null?'加点 ？':x.pts[k]?'已加点':'未加点'}</small></div>`).join('')}</div>
 ${deductions(r,x)}
 ${hpChoices.length?`<p class="detail">生命上限候选　${hpChoices.join(' / ')}</p>`:''}
 ${pending>=0?btn('attach:'+pending,`第 ${pending+1} 条 · ${esc(name(state.events[pending].a))} 技能未知　查看匹配并补录 ›`,'pending'):''}
 ${last?btn('history',esc('第 '+(last.index+1)+' 条 · '+last.text),'warning'):''}</div>
 </div></div>
 <section class="away opp">${head(1,'点头像换宠，点性格和加点可校正')}<div class="grid">${each6(j=>bench(j+6))}</div></section>`
 predict()
}
function capture(){
 const a=actor(),b=target(),ev={a,b,autoFrom:false,moves:team(a).moves.slice(),other:team(b).moves.slice(),attackerHP:res.hp[a]??100}
 if(move())ev.skill=move()
 for(const k of ['hit','from','after','attack','defense','power','count','loss','reduction','err','dual']){
   const input=$('#'+k)
   if(input&&input.value!=='')ev[k]=Number(input.value)
 }
 for(const k of ['onlyHP','skipHP','burst'])if($('#'+k).checked)ev[k]=true
 if(!$('#from').dataset.manual||ev.from==null){
   ev.autoFrom=true
   ev.from=res.hpRange[b]?.max??100
 }
 return ev
}
function predict(){
 const p=$('#predict')
 if(!p)return
 const ev=capture(),line=$('#health'+ev.b)
 p.textContent=''
 line.innerHTML=healthLine(ev.b)
 $('#entry button.primary').innerHTML=icon('check')+(ev.hit?'扣血并推算':ev.after!=null?'更新血量':'记录并推算')
 if(!ev.skill&&ev.hit==null&&ev.after==null)return
 if(res.hp[ev.a]===0||res.hp[ev.b]===0||ev.from===0){p.textContent='请先换宠或调血';return}
 try{
   g.validate(ev)
   if(ev.hit||ev.after!=null)line.innerHTML=healthLine(ev.b,ev)
   if(ev.skill){
     const d=g.forecast(state.team,res.cols,ev,res.combatHP(ev.b,ev.autoFrom?null:ev.from),res.combatHP(ev.a))
     p.textContent=d?'预计单段 '+damageText(d):g.skills.get(ev.skill)?.category==='dual'?(ev.dual?'类型与面板不符':'请选伤害类型'):'仅记录'
   }else if(ev.hit)p.textContent=ev.after!=null?'按实测血量记录':'可选填剩余血量'
 }catch(e){p.textContent='请检查输入'}
}
function submit(){
 const ev=capture()
 if(res.hp[ev.a]===0||res.hp[ev.b]===0||ev.from===0)throw Error('有宠物已倒下，请先换宠或调整血量')
 g.validate(ev)
 change(()=>state.events.push(ev))
 const ok=res.ledger.at(-1),w=res.warnings.find(w=>w.index===state.events.length-1)
 const status=ev.hit||ev.after!=null?name(ev.b)+' 剩余 '+rangeText(res.hpRange[ev.b]):'已记录技能'
 const msg=w?.text||(ok.combat?'已核对攻防':!ev.skill&&ev.hit?'可补录技能推算攻防':ok.health?'已核对生命':'')
 flash(status+(msg?' · '+msg:''))
}
function choose(i,j,draft=false,record=null){
 choice={i,j,draft,record};searchAll=false
 const ev=state.events[record]
 const matches=ev?g.suggestions(state.team,res.cols,ev,res.ledger[record]):[]
 const hint=ev?`<div class="possible"><b>单段伤害 ${ev.hit} · ${matches.length?'可能的技能':'未找到可直接匹配的技能'}</b>
 <p>按当时的伤害和当前面板核对可学的物理、魔法技能。特殊效果可能影响结果，确认后再选。</p>
 ${matches.map(m=>btn('skill:'+m.skill,esc(g.skills.get(m.skill).name)+' · '+labels[m.stat]+' '+m.values.join('/'),'small')).join('')}</div>`:''
 const p=draft?g.pets.get(edit.m.id):pet(i)
 show(title(p.fullName+(ev?' · 补录第 '+(record+1)+' 条':' · 技能 '+(j+1)),draft?'backGear':'close')+hint+`<label class="search">${icon('search')}<input id="skillQuery" autocomplete="off" placeholder="搜索技能名或拼音"></label>
 <div class="sectionhead">${btn('all','可学技能','quiet')}<span>${ev?'补录后重算原记录，不重复扣血':draft?'保存配置后生效':'选择后加入技能栏并准备出招'}</span>${ev?'':btn('forget','清空此格','quiet')}</div><div id="results"></div>`)
 findSkill();$('#skillQuery').focus()
}
function findSkill(){
 const {i,j}=choice,m=choice.draft?edit.m:team(i),q=$('#skillQuery').value.trim().toLowerCase()
 const allowed=new Set(g.learn.get(m.id))
 const a=[...g.skills.values()].filter(s=>(searchAll||allowed.has(s.id))&&(s.searchText||s.name).toLowerCase().includes(q))
 $('[data-act=all]').innerHTML=(searchAll?'全部技能':'可学技能')+' '+icon('swap')
 $('#results').innerHTML=`<div class="skilllist">${a.map(s=>btn('skill:'+s.id,skillArt(s)+`<div><b>${esc(s.name)}</b> ${tag(s.type)} ${cat(s)} · 威力 ${s.basePower??'—'} · ${s.cost??'？'} 能量<p>${esc(s.description)}</p></div>`,choice.record==null&&m.moves[j]===s.id?'picked':'',choice.record==null&&m.moves.some((v,k)=>v===s.id&&k!==j)?'disabled':'')).join('')||'<p>未找到，点「可学技能」切换到全部技能。</p>'}</div>`
}
function addKnownMove(moves,id){
 if(moves.includes(id))return
 const empty=moves.indexOf(null)
 if(empty>=0)moves[empty]=id
 else if(moves.length<4)moves.push(id)
}
function chooseDual(skill){
 choice.dualSkill=skill
 show(title(g.skills.get(skill).name+' · 伤害类型')+
   '<p>按当时实际使用的攻击属性选择。不确定时可只记血量，稍后在记录中修改。</p>'+
   `<div class="actions">${btn('dualType:0','暂不确定')}${btn('dualType:1','物理')}${btn('dualType:2','魔法')}</div>`,'narrow')
}
function history(){
 show(title('对战记录')+`<p>可给未知出招补录技能。补录或删除后会按时间顺序重新推算。</p><div id="results">${state.events.map((ev,j)=>{
   const {a,b,skill,hit,after,setHP}=ev,w=res.warnings.filter(x=>x.index===j)
   return `<div class="line"><div><b>${j+1}　${setHP!=null?esc(name(b))+' 调血 '+setHP+'%':esc(name(a))+' → '+esc(name(b))}</b>
   ${setHP!=null?'':`<p>${esc(g.skills.get(skill)?.name||(hit?'技能未知':'仅血量'))}${ev.dual===1?'（物理）':ev.dual===2?'（魔法）':''}　${hit?hit+' × '+(ev.count||1):'—'}　${esc(rangeText(res.ledger[j].before))} → ${esc(rangeText(res.ledger[j].after))}</p>`}
   ${w.map(x=>`<p class="warning">${esc(x.text)}</p>`).join('')}</div>${!res.ledger[j].skipped&&hit&&(!skill||g.skills.get(skill)?.category==='dual')?btn('attach:'+j,skill?'改类型':'补录技能','small'):''}${hit&&!res.ledger[j].skipped?btn('supply:'+j,after==null?'补余血':'改余血','small'):''}${btn('remove:'+j,'删除','small')}</div>`
 }).reverse().join('')||'<p>暂无记录</p>'}</div>`)
}

let status='未核验',latest=''
function render(){
 $('#steps').innerHTML=btn('setup','<b>1</b> 配置阵容',screen==='setup'?'here':'')+'<i></i>'+btn('start','<b>2</b> 实战推算',screen==='battle'?'here':'')
 if(screen==='battle')battle();else setup()
}
function ready(s){
 if(!s.team.every((m,i)=>g.pets.has(m.id)&&(i>=6||m.nature&&m.pts.length===3)))throw Error('请先配齐双方宠物及我方性格和加点')
}
function readSave(data){
 const s=data?.state,fail=()=>{throw Error('文件格式或版本不兼容，请重新选择')}
 if(!s||![0,1].includes(s.side)||!Array.isArray(s.active)||s.active.length!==2||s.active.some((i,j)=>!Number.isInteger(i)||i<6*j||i>=6*j+6))fail()
 const moves=a=>Array.isArray(a)&&a.length<=4&&a.every(v=>v===null||g.skills.has(v))
 if(!Array.isArray(s.team)||s.team.length!==12||!Array.isArray(s.events)||s.events.length>2000)fail()
 for(const m of s.team){
   if(!moves(m.moves)||!Array.isArray(m.pts)||typeof m.id!=='string'||typeof m.nature!=='string'||!m.panel||Array.isArray(m.panel)||typeof m.panel!=='object')fail()
   if(Object.entries(m.panel).some(([k,v])=>!/^[0-5]$/.test(k)||!Number.isInteger(v)||v<1||v>9999))fail()
   if(m.id)g.columns(m)
   else if(m.pts.length||m.nature||m.moves.length)fail()
 }
 for(const e of s.events){
   if(!Number.isInteger(e.b)||e.b<0||e.b>=12)fail()
   if(e.setHP!=null){
     if(!Number.isFinite(e.setHP)||e.setHP<0||e.setHP>100||Object.keys(e).some(k=>k!=='b'&&k!=='setHP'))fail()
     continue
   }
   if(['autoFrom','unknownFrom','skipHP','onlyHP','burst'].some(k=>k in e&&typeof e[k]!=='boolean'))fail()
   if(!moves(e.moves)||!moves(e.other)||!Number.isFinite(e.attackerHP))fail()
   g.validate(e)
 }
 const mode=data.screen==='battle'?'battle':'setup'
 if(s.events.length||mode==='battle'){ready(s);g.solve(s)}
 return {state:s,screen:mode}
}
function loadSave(d){
 const save=readSave(d)
 if(d.ver?.revision!==ver.revision||d.ver?.data!==ver.data){
   if(!confirm('存档与当前计算器版本不同，是否使用当前规则重新计算？'))return false
 }
 state=save.state;screen=save.screen;undo=[];activeMove=-1
 if(screen==='battle')res=g.solve(state)
 return true
}
const savedKey=cacheKey+'_lineup'
function download(){
 const url=URL.createObjectURL(new Blob([JSON.stringify({state,ver,screen},null,2)],{type:'application/json'}))
 const a=document.createElement('a');a.href=url;a.download='洛克对局-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function reset(s){
 screen='setup';state=s;undo=[];activeMove=-1;persist();render()
}
function begin(){
 if(screen==='battle')return
 ready(state);res=g.solve(state);screen='battle';activeMove=-1;undo=[];persist();render()
}
function select(i,j){
 if(res.hp[i]===0)throw Error('宠物已倒下，请先调整血量')
 const inputs=i===actor()?[...document.querySelectorAll('#entry input')]:[]
 const open=$('#entry details').open
 state.side=+(i>=6);state.active[state.side]=i
 activeMove=j;persist();render()
 for(const old of inputs){
   const input=$('#'+old.id)
   input.value=old.value;input.checked=old.checked
   if(old.dataset.manual)input.dataset.manual='1'
 }
 if(inputs.length){$('#entry details').open=open;predict()}
 $('#hit').focus({preventScroll:true})
}
function dispatch(act,v,t){
 const i=Number(v),j=Number(t)
 switch(act){
 case 'close':modal.close();break
 case 'setup':screen='setup';activeMove=-1;persist();render();break
 case 'start':begin();break
 case 'edit':openEdit(i);break
 case 'lead':change(()=>state.active[+(i>=6)]=i);break
 case 'pick':editor(true);break
 case 'species':
   if(edit.m.id!==v)edit.m=g.member(v,edit.i<6)
   if(edit.i>=6&&screen==='setup'&&!team(edit.i).id)apply()
   else editor()
   break
 case 'pt':{
   const p=edit.m.pts,index=p.indexOf(i)
   if(index>=0)p.splice(index,1)
   else if(p.length<3)p.push(i)
   else throw Error('请先取消一项加点')
   editor();break
 }
 case 'preset':edit.m=g.member(edit.m.id,true);editor();break
 case 'unknown':edit.m={...g.member(edit.m.id),moves:edit.m.moves};editor();break
 case 'apply':apply();break
 case 'import':$('#upload').click();break
 case 'export':download();break
 case 'save':
   if(!state.team.slice(0,6).every(m=>m.id&&m.nature&&m.pts.length===3))throw Error('请先配齐我方阵容')
   localStorage.setItem(savedKey,JSON.stringify({team:state.team.slice(0,6),lead:state.active[0]}));flash('已保存我方六只宠物及配装');break
 case 'saved':{
   const data=JSON.parse(localStorage.getItem(savedKey)||'null')
   if(!data)throw Error('暂无已保存的我方阵容')
   const s={...state,side:0,example:false,active:[data.lead,state.active[1]],events:[],team:[...data.team,...state.team.slice(6)]}
   readSave({state:s});ask('载入我的阵容','将替换我方六只宠物、清除本局记录并保留对方阵容。',()=>reset(s));break
 }
 case 'clear':ask('清空重配','将清空双方阵容与记录。另存的我方阵容会保留。',()=>reset({...g.sample(),team:Array.from({length:12},()=>g.member())}));break
 case 'sample':ask('载入示例','将替换当前阵容和对战记录。',()=>reset({...g.sample(),example:true}));break
 case 'new':ask('开始下一局','保留我方配置，清空对方阵容和对战记录。',()=>reset({...g.sample(),active:[state.active[0],6],team:state.team.slice(0,6).concat(Array.from({length:6},()=>g.member()))}));break
 case 'reverse':state.side=1-state.side;activeMove=-1;persist();render();break
 case 'switch':
   if(res.hp[i]===0){dispatch('hp',v);break}
   if(!state.active.includes(i))change(()=>{if((actor()<6)===(i<6))activeMove=-1;state.active[+(i>=6)]=i})
   else openEdit(i)
   break
 case 'unseen':select(i,-1);break
 case 'use':select(i,j);break
 case 'gear':choose(edit.i,i,true);break
 case 'backGear':editor();break
 case 'choose':choose(i,j);break
 case 'all':searchAll=!searchAll;findSkill();break
 case 'dualType':case 'skill':case 'forget':{
   const {i,j,record}=choice
   if(record!=null){
     if(act==='skill'&&g.skills.get(v)?.category==='dual'){chooseDual(v);break}
     const dual=act==='dualType'?Number(v):0
     if(act==='dualType')v=choice.dualSkill
     change(()=>{
       const ev=state.events[record]
       if(dual)ev.dual=dual
       else delete ev.dual
       ev.skill=v
       // Older saves marked every unidentified hit with an HP reading as HP-only.
       if(!('autoFrom' in ev))delete ev.onlyHP
       addKnownMove(ev.moves,v)
       addKnownMove(team(i).moves,v)
     })
     if(choice.fromHistory)history()
     else modal.close()
     break
   }
   if(choice.draft){
     while(edit.m.moves.length<=j)edit.m.moves.push(null)
     edit.m.moves[j]=act==='forget'?null:v
     editor();break
   }
   if(res.hp[i]===0)throw Error('宠物已倒下')
   change(()=>{const m=team(i);while(m.moves.length<=j)m.moves.push(null);m.moves[j]=act==='forget'?null:v},false)
   modal.close();select(i,act==='forget'?-1:j);break
 }
 case 'hp':{
   show(title(name(i)+' · 校正血量')+field('correct','当前血量 %',res.hp[i]==null?'':round(res.hp[i]))+`<div class="actions">${btn('hpSave:'+i,'确认','primary')}</div>`,'narrow');break
 }
 case 'hpSave':{
   if(!$('#correct').value)throw Error('请填写血量')
   change(()=>state.events.push({b:i,setHP:Number($('#correct').value)}));modal.close();break
 }
 case 'supply':{
   const ev=state.events[i]
   const oldDefault=!('autoFrom' in ev)&&ev.err===.5&&ev.after==null
   show(title(name(ev.b)+' · 第 '+(i+1)+' 条余血')+`<p>本次伤害 ${ev.hit} × ${ev.count||1}。确认后重算原记录，不会再次扣血。</p>`+
     `<div class="formrow">${field('reading','受击后余血 %',ev.after??'','如 83.9')}${field('readingErr','容差 ± %',oldDefault?'':ev.err??'','自动')}</div>
     <p>容差留空时按读数精度自动调整。只看到整数百分比时请填整数。</p>
     <div class="actions">${btn('saveReading:'+i,'确认','primary')}</div>`,'narrow')
   $('#reading').focus()
   break
 }
 case 'saveReading':{
   if(!$('#reading').value)throw Error('请填写剩余血量')
   change(()=>{
     const ev=state.events[i]
     ev.after=Number($('#reading').value)
     if($('#readingErr').value==='')delete ev.err
     else ev.err=Number($('#readingErr').value)
   })
   modal.close()
   flash(res.warnings.find(w=>w.index===i)?.text||'余血已补录，推算已更新')
   break
 }
 case 'attach':{
   const fromHistory=modal.open
   const ev=state.events[i]
   if(g.skills.get(ev.skill)?.category==='dual'){
     choice={i:ev.a,record:i}
     chooseDual(ev.skill)
   }else choose(ev.a,0,false,i)
   choice.fromHistory=fromHistory
   break
 }
 case 'history':history();break
 case 'remove':change(()=>state.events.splice(i,1));history();break
 case 'undo':if(undo.length){state=undo.pop();res=g.solve(state);activeMove=-1;persist();render()}break
 case 'verify':checkVersion();break
 case 'version':
 show(title('国服计算规则')+`<p>当前使用 Evenstar ${esc(ver.tag)} · ${esc(ver.patch)}。</p>
 <p>版本由维护者手动更新。本页只在你点击下方按钮时核对上游发布标签，图鉴补丁需另行核对。</p>
 <div class="sectionhead loadout">${btn('verify','手动核对版本')}<span id="versionStatus">${esc(latest?'上游 '+latest+' · '+status:status)}</span></div>
 <p><a href="https://github.com/Evenstar-tools/roco-calculator/tree/${ver.revision}" target="_blank" rel="noopener">查看计算源码 ↗</a>　<a href="https://github.com/Evenstar-tools/roco-calculator/releases/latest" target="_blank" rel="noopener">上游发布 ↗</a></p>`,'narrow');break
 case 'help':
 show(title('使用说明')+`<h3>开局</h3><p>示例可直接试算。点卡片更换宠物、选择性格、三项加点和携带技能。对方只确定部分信息时可单独勾选。手填面板值具有最高优先级。</p>
 <h3>对战</h3><p>点头像换宠，点我方技能看预计伤害。对方四个技能都能留空。输入实战单段伤害，按回车或点「扣血并推算」。知道剩余百分比时可一并填写。生命上限未知时显示剩余范围，连击会累计扣血。点「调血」可直接订正。</p>
 <h3>没看清出招</h3><p>点出招方的「技能未知」，填伤害就能扣血。点「记录」里的「补录技能」查看可能匹配的招式，确认后按原记录核对攻防。候选不会自动填入。</p>
 <h3>如何看结果</h3><p>按 60 级、三项满个体、不加双防的性格推算。只在候选一致时显示结果。物理核对物攻和物防，魔法核对魔攻和魔防。生命依赖扣血与百分比变化，击倒时不推生命。伤害不能测出速度。对手的速度加点只显示手动配置，性格候选也不代表已加点。从满血连续扣血时，整数读数默认容差 0.5 个百分点，小数读数为 0.1。手动调血后会考虑前后读数的舍入误差。若宠物已倒下，请先调血或换宠，后续冲突的记录会暂时跳过。</p>
 <p>默认采用计算器初始场景。场地、强化、入场次数、护盾、临时效果等不会自动跟踪。条件不明时可填写含全部倍率的等效威力，或只推生命。相同单段连击请填段数。无法确认的数值显示问号。</p>
 <p>记录仅存于当前浏览器。导出可备份整局。图标来自 BWIKI 与 Evenstar，计算模块使用 MIT 许可。</p>`);break
 }
}
function attempt(fn){try{fn()}catch(e){flash(e.message)}}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]')
 if(el&&g)attempt(()=>dispatch(...el.dataset.act.split(':')))
})
document.addEventListener('submit',e=>{e.preventDefault();attempt(submit)})
document.addEventListener('input',e=>attempt(()=>{
 const el=e.target
 if(el.id==='query')findPet()
 if(el.id==='skillQuery')findSkill()
 if(el.id==='lead')edit.lead=el.checked
 if(el.id==='nature'){edit.m.nature=el.value;editor()}
 if(/^stat[0-5]$/.test(el.id)){
   const k=Number(el.id.slice(-1))
   if(el.value==='')delete edit.m.panel[k];else edit.m.panel[k]=Number(el.value)
   $('#modal .stats button:nth-child('+(k+1)+') strong').textContent=profile(edit.m).stats[k]??'？'
 }
 if(el.id==='from')el.dataset.manual='1'
 if(el.closest('#entry'))predict()
}))
$('#upload').onchange=async e=>{
 const f=e.target.files[0];e.target.value=''
 if(!f)return
 try{
   if(f.size>3e6)throw Error('文件过大')
   const data=JSON.parse(await f.text())
   if(loadSave(data)){persist();render();flash('对局已载入')}
 }catch(err){flash(err.message)}
}
async function init(){
 const load=async path=>{const r=await fetch(path);if(!r.ok)throw Error('图鉴未能加载');return r.json()}
 const [db,meta]=await Promise.all([window.__db||load('./lib/runtime.json'),window.__ver||load('./lib/version.json')])
 ver=meta;g=createEngine(db);state={...g.sample(),example:true}
 try{const data=JSON.parse(localStorage.getItem(cacheKey)||'null');if(data)loadSave(data)}catch{flash('旧对局无法读取，已显示示例')}
 render()
 $('#ver').textContent=ver.season+' · '+ver.tag+' · 版本信息'
}
async function checkVersion(){
 const badge=$('#ver')
 const result=$('#versionStatus')
 result.textContent='核对中'
 latest=''
 badge.textContent=ver.season+' · '+ver.tag+' · 核对中'
 try{
   const r=await fetch('https://api.github.com/repos/Evenstar-tools/roco-calculator/releases/latest',{signal:AbortSignal.timeout(6000),cache:'no-store'})
   if(!r.ok)throw Error()
   latest=(await r.json()).tag_name
   status=latest===ver.tag?'版本一致':'有新版本'
 }catch{status='未核验'}
 result.textContent=latest?'上游 '+latest+' · '+status:'无法核验，请稍后再试'
 badge.className=latest===ver.tag?'current':'stale'
 badge.textContent=ver.season+' · '+ver.tag+' · '+status
}
init().catch(e=>{root.textContent='载入失败，请打开 docs/index.html 或通过本地服务器访问。'+e.message})
