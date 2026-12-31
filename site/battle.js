import * as E from './lib/evenstar.js'
export const labels=['生命','物攻','魔攻','物防','魔防','速度']
export const keys=['hp','physicalAttack','magicalAttack','physicalDefense','magicalDefense','speed']
export const names=['电球咩咩','绒光优优','飞飞钥','岚鸟','克莱因龙','尖嘴狐仙','水灵','荆棘电环','冰钻布鲁斯','火羽','彩蝶鲨','布灵布灵']
export const natures=E.NATURES.filter(n=>[0,1,2,5].includes(keys.indexOf(n.upStat)))
const unique=a=>[...new Set(a)]
const only=a=>unique(a).length===1?a[0]:null
const check=(test,text)=>{if(!test)throw Error(text)}
const valid=(x,min,max)=>Number.isFinite(x)&&x>=min&&x<=max
export function createEngine(db){
 const pets=new Map(db.spirits.filter(p=>p.raceStats).map(p=>[p.id,p]))
 const skills=new Map(db.skills.map(s=>[s.id,s]))
 const learn=new Map(db.learnsets.map(s=>[s.spiritId,s.skillIds.map(i=>db.skills[i]?.id).filter(Boolean)]))
 function member(id='',known=false){
   const p=db.pvpPresets?.[id]
   const pts=keys.map((k,i)=>p?.displayIvs?.[k]===60?i:-1).filter(k=>k>=0)
   return {id,pts:known?(pts.length===3?pts:[0,2,5]):[],nature:known?(natures.find(n=>n.id===p?.natureId)?.id||'timid'):'',
    moves:known&&p?.skills?p.skills.slice(0,4).map(k=>skills.has(k)?k:null):[],panel:{}}
 }
 function sample(){
   return {side:0,active:[0,6],events:[],team:names.map((n,i)=>member([...pets.values()].find(p=>p.fullName===n)?.id,i<6))}
 }
 function columns(m){
   const p=pets.get(m.id)
   check(p,'请选择宠物')
   check(m.pts.length<=3 && unique(m.pts).length===m.pts.length && m.pts.every(j=>Number.isInteger(j)&&keys[j]),'加点最多选三项')
   const permitted=natures.filter(n=>!m.nature||m.nature===n.id)
   check(permitted.length,'性格不适用')
   const cols=keys.map((kind,j)=>{
     const signs=unique(permitted.map(n=>n.multipliers[kind]||1))
     const points=m.pts.includes(j)?[true]:m.pts.length===3?[false]:[false,true]
     return points.flatMap(pt=>signs.map(mult=>({
       pt, sign:Math.sign(mult-1),
       value:m.panel?.[j]??E.calculatePanelStat({spirit:p,kind,race:p.raceStats[kind],level:60,displayIv:pt?60:0,natureMultiplier:mult})
     })))
   })
   return constrain(cols)
 }
 // Only narrow individual stat scales. No list of complete builds is generated.
 // For each legal nature, count mandatory and optional point slots. Keep
 // only values which can coexist with exactly three points in that nature.
 function compatible(c,n){
   const fit=c.map((col,i)=>col.filter(x=>x.sign===Math.sign((n.multipliers[keys[i]]||1)-1)))
   if(fit.some(col=>!col.length))return null
   const low=fit.filter(col=>col.every(x=>x.pt)).length
   const high=fit.filter(col=>col.some(x=>x.pt)).length
   return low<=3&&high>=3?{fit,low,high}:null
 }
 function constrain(c){
   const supported=c.map(()=>new Set())
   for(const n of natures){
     const choice=compatible(c,n)
     if(!choice)continue
     const {fit,low,high}=choice
     fit.forEach((col,i)=>{
       const flexible=col.some(x=>x.pt)&&col.some(x=>!x.pt)
       for(const x of col){
         if(flexible&&(x.pt?low===3:high===3))continue
         supported[i].add(x)
       }
     })
   }
   return supported.every(a=>a.size)?c.map((col,i)=>col.filter(x=>supported[i].has(x))):null
 }
 function describe(c){
   const stats=c.map(a=>only(a.map(v=>v.value))),pts=c.map(a=>only(a.map(v=>v.pt)))
   const signs=c.map(a=>only(a.map(v=>v.sign)))
   const candidates=natures.filter(n=>compatible(c,n))
   return {stats,pts,signs,nature:only(candidates),candidates,cols:c}
 }
 function panel(c){
   return Object.fromEntries(keys.map((k,j)=>[k,(c[j].find(x=>x.sign===0&&!x.pt)||c[j][0]).value]))
 }
 function makeSide(m,stats,moves){
   return {spiritId:m.id,level:60,panelStats:stats,skills:{four:Array.from({length:4},(_,i)=>moves[i]||null)}}
 }
 function kind(ev){
   const cat=skills.get(ev.skill)?.category
   return cat==='physical'?1:cat==='magical'?2:cat==='dual'?Number(ev.dual)||0:0
 }
 function damage(team,cols,ev){
   const {a,b,skill,attack=0,defense=0,reduction=1,power,from=100,attackerHP=100}=ev
   const k=kind(ev),j=k+2,dual=skills.get(skill)?.category==='dual'
   if(k!==1&&k!==2)return null
   const source=team[a],target=team[b]
   const x=panel(cols[a]),y=panel(cols[b])
   const moves=ev.moves||source.moves,other=ev.other||target.moves
   const selectedSkillIndex=Math.max(0,moves.indexOf(skill))
   const pair=[...moves];pair[selectedSkillIndex]=skill
   const context=ev.burst?{burstTriggered:true}:{}
   const direction={selectedSkillIndex,context:{currentHpPercent:from,...context},overrides:{attackLevelStage:attack,defenseLevelStage:defense}}
   if(reduction!==1)direction.overrides.damageReductionMultiplier=reduction
   const hits=[]
   // Use the actual upstream skill rules on each relevant attack/defence tick.
   for(const av of unique(cols[a][k].map(v=>v.value))){
     if(dual){
       // A dual move uses the higher attack. Test this value against
       // the lowest other attack still compatible with the same build.
       const compatibleStats=constrain(cols[a].map((col,i)=>i===k?col.filter(v=>v.value===av):col))
       if(!compatibleStats)continue
       x[keys[3-k]]=Math.min(...compatibleStats[3-k].map(v=>v.value))
     }
     for(const dv of unique(cols[b][j].map(v=>v.value))){
       let d
       if(power==null||dual){
         const battle=E.calculateMatchup(db,{mode:'four',sides:{
           attacker:makeSide(source,{...x,[keys[k]]:av},pair),defender:makeSide(target,{...y,[keys[j]]:dv},other)},
           directions:{forward:direction,reverse:{context:{currentHpPercent:attackerHP}}}})
         const r=battle.forward.results[selectedSkillIndex]
         if(dual&&r?.formulaSteps?.find(f=>f.source==='panel-stat')?.input!==keys[k])continue
         if(power==null){
           if(r?.status!=='exact'||!r.hitDamages?.length||!r.hitDamages.every(v=>v===r.hitDamages[0]))return null
           d=r.hitDamages[0]
         }
       }
       if(power!=null){
         d=E.calculateDamage({attackerStat:E.abilityAdjustedStat(av,attack),defenderDefense:E.defenseStatForDamage(dv,defense),
           displayedPower:power,damageReductionMultiplier:reduction,level:60}).total
       }
       if(!Number.isFinite(d)||d<=0)return null
       hits.push({av,dv,d})
     }
   }
   if(!hits.length)return null
   const values=unique(hits.map(h=>h.d))
   return {k,j,hits,min:Math.min(...values),max:Math.max(...values)}
 }
 // A range of remaining HP must not silently select one threshold for a conditional skill.
 function forecast(team,cols,ev,defender,attacker){
   const ends=(r,v,unknown)=>r?unique([r.min,r.max]):unknown?[0,100]:[v]
   const results=[]
   for(const from of ends(defender,ev.from,ev.unknownFrom||ev.autoFrom)){
     for(const attackerHP of ends(attacker,ev.attackerHP,'autoFrom' in ev)){
       const d=damage(team,cols,{...ev,from,attackerHP})
       if(!d)return null
       results.push(d)
     }
   }
   const {k,j}=results[0],hits=results.flatMap(d=>d.hits)
   return {k,j,hits,min:Math.min(...results.map(d=>d.min)),max:Math.max(...results.map(d=>d.max)),
     conditional:results.some(r=>r.hits.length!==results[0].hits.length||r.hits.some((h,i)=>h.d!==results[0].hits[i].d))}
 }
 // Suggestions are deliberately separate from solve. A compatible hit is not proof of a move.
 function suggestions(team,cols,ev,row){
   const matches=[]
   if(!ev.hit||ev.power!=null)return matches
   for(const skill of new Set([...(ev.moves||[]),...(learn.get(team[ev.a].id)||[])])){
     if(!['physical','magical'].includes(skills.get(skill)?.category))continue
     let d
     try{d=forecast(team,cols,{...ev,skill},row.defender,row.attacker)}
     catch{continue}
     if(!d||d.conditional)continue
     const fits=d.hits.filter(h=>h.d===ev.hit)
     const away=ev.a>=6
     if(fits.length)matches.push({skill,stat:away?d.k:d.j,values:unique(fits.map(h=>away?h.av:h.dv))})
   }
   return matches
 }
 function validate(ev){
   const {a,b,hit,from,after,skill,loss,power,reduction,attack,defense,count=1}=ev
   check([a,b].every(i=>Number.isInteger(i)&&i>=0&&i<12)&&(a<6)!==(b<6),'请先选择双方在场宠物')
   if(skill)check(skills.has(skill),'当前版本没有这项技能')
   if(ev.dual!=null)check([1,2].includes(ev.dual),'请选择物理或魔法')
   if(ev.attackerHP!=null)check(valid(ev.attackerHP,0,100),'出招方生命百分比范围为 0 到 100')
   if(hit!=null)check(Number.isInteger(hit)&&valid(hit,1,100000),'请输入正整数伤害')
   check(Number.isInteger(count)&&valid(count,1,50),'段数应为 1 到 50')
   if(loss!=null)check(hit&&Number.isInteger(loss)&&valid(loss,0,hit*count),'实际扣血不得超过总伤害')
   check(valid(from,0,100)&&(after==null||valid(after,0,100)),'生命百分比范围为 0 到 100')
   check([attack??0,defense??0].every(x=>Number.isInteger(x)&&valid(x,-99,99)),'强化层数应为 −99 到 99 的整数')
   check(valid(reduction??1,0.0001,100)&&valid(power??1,.001,100000),'倍率和等效威力必须大于零')
   check(valid(ev.err??.5,0,100),'读数误差应为 0 到 100')
   check(skill||hit!=null||after!=null,'请填写伤害或剩余血量，也可以点技能单独记录')
 }
 function solve(state){
   const cols=state.team.map(m=>columns(m))
   const warnings=[],ledger=[]
   // Keep the entered bar for display. For each possible max HP, carry
   // integer HP forward when the reading agrees with the damage history.
   const anchors=cols.map(()=>({pct:100,loss:0}))
   const precision=p=>Number.isInteger(p) ? .5 : .05
   function startHP(ref,max){
     // Even 100% can be a rounded reading after a small hit.
     if(ref.exact?.has(max))return ref.exact.get(max)
     if(ref.pct===100)return max
     if(ref.pct===0)return 0
   }
   function remaining(ref,max){
     const start=startHP(ref,max)
     const deduct=n=>Math.max(0,n-ref.loss)
     if(start!=null)return [deduct(start)]
     // An isolated rounded bar (manual correction, heal, etc.) can cover
     // several integer values. Don't declare a KO until all reach zero.
     const err=precision(ref.pct)
     const lo=Math.max(1,Math.ceil(max*(ref.pct-err)/100-1e-8))
     const hi=Math.min(max,Math.floor(max*(ref.pct+err)/100+1e-8))
     if(lo>hi)return [deduct(Math.max(1,Math.round(max*ref.pct/100)))]
     return [deduct(lo),deduct(hi)]
   }
   function bounds(b,ref=anchors[b],display=true){
     if(!ref)return null
     if(display&&!ref.loss)return {min:ref.pct,max:ref.pct}
     const values=cols[b][0].flatMap(({value:max})=>remaining(ref,max).map(n=>100-100*(max-n)/max))
     return {min:Math.min(...values),max:Math.max(...values)}
   }
   // Damage thresholds use possible integer HP, not the rounded display.
   const combatHP=(b,pct)=>bounds(b,pct==null?anchors[b]:{pct,loss:0},false)
   const warn=(i,s)=>warnings.push({index:i,text:s})
   const narrow=(i,k,f)=>{
     const next=cols[i].slice();next[k]=next[k].filter(f)
     const ok=constrain(next)
     if(ok)cols[i]=next
     return !!ok
   }
   state.events.forEach((ev,i)=>{
     if(ev.setHP!=null){
       check(valid(ev.setHP,0,100)&&cols[ev.b],'生命值无效')
       anchors[ev.b]={pct:ev.setHP,loss:0};ledger.push({});return
     }
     validate(ev)
     const {a,b,hit,from,after,skill,loss=hit*(ev.count||1)}=ev
     const before=bounds(b),attacker=bounds(a)
     if(attacker?.max===0||before?.max===0||(!ev.autoFrom&&!ev.unknownFrom&&from===0)){
       ledger.push({before,after:before,attacker,skipped:true})
       warn(i,'宠物已倒下，已跳过此条。请检查之前的余血或调血记录')
       return
     }
     if(!ev.autoFrom&&(hit||after!=null))anchors[b]=ev.unknownFrom?null:{pct:from,loss:0}
     const ref=anchors[b],row={before:bounds(b),defender:combatHP(b),attacker:'autoFrom' in ev?combatHP(a):null}
     ledger.push(row)
     if(after!=null){
       const exact=new Map()
       if(hit&&after>0&&ref&&!ev.skipHP&&!ref.skip){
         const total=ref.loss+loss
         const matches=({value:max})=>{
           const start=startHP(ref,max)
           if(start!=null){
             const left=start-total
             const err=ev.err??Math.max(.1,precision(after))
             if(left<=0||Math.abs(100*left/max-after)>err+1e-8)return false
             exact.set(max,left)
             return true
           }
           const err=ev.err??(precision(ref.pct)+precision(after))
           return total<max&&Math.abs(100*total/max-(ref.pct-after))<=err+1e-8
         }
         if(total>0&&ref.pct>after){
           row.health=narrow(b,0,matches)
           if(!row.health)warn(i,'百分比和扣血不符，未采用生命推算')
         }else{
           cols[b][0].forEach(matches)
           if(total>0&&!exact.size&&after>ref.pct)warn(i,'余血高于受击前，按实测值记录，未采用生命推算')
         }
       }
       anchors[b]={pct:after,loss:0,exact}
     }else if(hit&&ref){
       ref.loss+=loss
       if(ev.skipHP)ref.skip=true
     }
     row.after=bounds(b)
     if(!hit||!skill||ev.onlyHP)return
     const result=forecast(state.team,cols,ev,row.defender,row.attacker)
     if(result?.conditional){warn(i,'血量范围会影响技能威力，暂不推算攻防');return}
     if(!result){
       warn(i,skills.get(skill)?.category==='dual'?'双攻技能类型未选或与面板不符，未推算攻防':'无法确认此技能的单段伤害，只记录技能与血量')
       return
     }
     const {hits,k,j}=result,fit=hits.filter(h=>h.d===hit)
     const saveA=cols[a],saveB=cols[b]
     row.combat=fit.length>0&&narrow(a,k,x=>fit.some(h=>h.av===x.value))&&narrow(b,j,x=>fit.some(h=>h.dv===x.value))
     if(row.combat)row.after=bounds(b)
     if(!row.combat){
       cols[a]=saveA;cols[b]=saveB
       warn(i,'伤害与面板不符，未用于攻防推算。请检查强化、减伤或威力')
     }
   })
   function previewHP(ev){
     if(ev.after!=null)return {min:ev.after,max:ev.after}
     const ref=ev.autoFrom?anchors[ev.b]:ev.unknownFrom?null:{pct:ev.from,loss:0}
     return ref&&bounds(ev.b,{...ref,loss:ref.loss+(ev.loss??ev.hit*(ev.count??1))})
   }
   const hpRange=cols.map((_,i)=>bounds(i))
   const hp=hpRange.map(v=>v&&v.min===v.max?v.min:null)
   const current=anchors.map((ref,i)=>ref?only(cols[i][0].flatMap(x=>remaining(ref,x.value))):null)
   return {info:cols.map(describe),hp,hpRange,current,combatHP,previewHP,warnings,ledger,cols}
 }
 return {pets,skills,learn,member,sample,columns,describe,damage,forecast,suggestions,solve,kind,validate,
   effectiveness:(id,t)=>E.getTypeMultiplier(skills.get(id).type,pets.get(t).types,db.typeChart)}
}
