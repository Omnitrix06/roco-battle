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
 function constrain(c){
   let change=true
   while(change){
     change=false
     for(const [test,need] of [[v=>v.pt,3],[v=>v.sign===1,1],[v=>v.sign===-1,1]]){
       if(c.some(a=>!a.length))return null
       const low=c.filter(a=>a.every(test)).length,high=c.filter(a=>a.some(test)).length
       if(low>need||high<need)return null
       if(low===need||high===need)c.forEach((a,j)=>{
         if(a.every(test)||!a.some(test))return
         c[j]=a.filter(v=>test(v)===(high===need));change=true
       })
     }
   }
   return c
 }
 function describe(c){
   const stats=c.map(a=>only(a.map(v=>v.value))),pts=c.map(a=>only(a.map(v=>v.pt)))
   const signs=c.map(a=>only(a.map(v=>v.sign)))
   const nature=only(natures.filter(n=>keys.every((k,i)=>c[i].some(x=>x.sign===Math.sign((n.multipliers[k]||1)-1)))))
   return {stats,pts,signs,nature,cols:c}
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
   const k=kind(ev),j=k+2
   if(!k)return null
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
     for(const dv of unique(cols[b][j].map(v=>v.value))){
       let d
       if(power!=null){
         d=E.calculateDamage({attackerStat:E.abilityAdjustedStat(av,attack),defenderDefense:E.defenseStatForDamage(dv,defense),
           displayedPower:power,damageReductionMultiplier:reduction,level:60}).total
       }else{
         const battle=E.calculateMatchup(db,{mode:'four',sides:{
           attacker:makeSide(source,{...x,[keys[k]]:av},pair),defender:makeSide(target,{...y,[keys[j]]:dv},other)},
           directions:{forward:direction,reverse:{context:{currentHpPercent:attackerHP}}}})
         const r=battle.forward.results[selectedSkillIndex]
         if(r?.status!=='exact'||!r.hitDamages?.length||!r.hitDamages.every(v=>v===r.hitDamages[0]))return null
         d=r.hitDamages[0]
       }
       if(!Number.isFinite(d)||d<=0)return null
       hits.push({av,dv,d})
     }
   }
   const values=unique(hits.map(h=>h.d))
   return {k,j,hits,min:Math.min(...values),max:Math.max(...values)}
 }
 function validate(ev){
   const {a,b,hit,from,after,skill,loss,power,reduction,attack,defense,count=1}=ev
   check([a,b].every(i=>Number.isInteger(i)&&i>=0&&i<12)&&(a<6)!==(b<6),'请先选择双方在场宠物')
   if(skill)check(skills.has(skill),'当前版本没有这项技能')
   if(hit!=null)check(Number.isInteger(hit)&&valid(hit,1,100000),'请输入正整数伤害')
   check(Number.isInteger(count)&&valid(count,1,50),'段数应为 1 到 50')
   if(loss!=null)check(hit&&Number.isInteger(loss)&&valid(loss,0,hit*count),'实际扣血不得超过总伤害')
   check(valid(from,0,100)&&(after==null||valid(after,0,100)),'生命百分比范围为 0 到 100')
   check([attack??0,defense??0].every(x=>Number.isInteger(x)&&valid(x,-99,99)),'强化层数应为 −99 到 99 的整数')
   check(valid(reduction??1,0.0001,100)&&valid(power??1,.001,100000),'倍率和等效威力必须大于零')
   check(valid(ev.err??.5,0,100),'读数误差应为 0 到 100')
   check(skill||after!=null,'请先选技能，或填写受击后血量')
 }
 function solve(state){
   const cols=state.team.map(m=>columns(m))
   const warnings=[],hp=Array(12).fill(100),ledger=[]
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
       hp[ev.b]=ev.setHP;ledger.push({});return
     }
     validate(ev)
     const {a,b,hit,from,after,skill,loss=hit*(ev.count||1)}=ev
     const row={};ledger.push(row)
     if(after!=null)hp[b]=after
     else if(hit&&cols[b]){
       const max=only(cols[b][0].map(x=>x.value))
       hp[b]=max&&!ev.unknownFrom?Math.max(0,from-100*loss/max):null
     }
     if(!hit)return
     if(after>0&&from>after&&loss>0&&!ev.skipHP){
       const delta=from-after,err=ev.err??.5
       row.health=narrow(b,0,x=>loss<x.value && Math.abs(100*loss/x.value-delta)<=err+1e-8)
       if(!row.health)warn(i,'百分比和扣血不符，未采用生命推算')
     }
     if(!skill||ev.onlyHP)return
     const result=damage(state.team,cols,ev)
     if(!result){warn(i,'无法确认此技能的单段伤害，只记录技能与血量');return}
     const {hits,k,j}=result,fit=hits.filter(h=>h.d===hit)
     const saveA=cols[a],saveB=cols[b]
     row.combat=fit.length>0&&narrow(a,k,x=>fit.some(h=>h.av===x.value))&&narrow(b,j,x=>fit.some(h=>h.dv===x.value))
     if(!row.combat){
       cols[a]=saveA;cols[b]=saveB
       warn(i,'伤害与面板不符，未用于攻防推算。请检查强化、减伤或威力')
     }
   })
   return {info:cols.map(describe),hp,warnings,ledger,cols}
 }
 return {pets,skills,learn,member,sample,columns,describe,damage,solve,kind,validate,
   effectiveness:(id,t)=>E.getTypeMultiplier(skills.get(id).type,pets.get(t).types,db.typeChart)}
}
