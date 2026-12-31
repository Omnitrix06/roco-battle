import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {createEngine,natures,keys} from '../site/battle.js'
const raw=fs.readFileSync('site/lib/runtime.json')
const db=JSON.parse(raw),ver=JSON.parse(fs.readFileSync('site/lib/version.json'))
const g=createEngine(db),s=g.sample(),base=g.solve(s)
const bubble={a:6,b:0,skill:db.skills.find(x=>x.name==='气泡').id,from:100}
const thunder={a:0,b:6,skill:db.skills.find(x=>x.name==='落雷').id,from:100}
const physical={...thunder,skill:db.skills.find(x=>x.name==='闪击折返').id}
const solve=(...events)=>g.solve({...s,events})
const damage=e=>g.damage(s.team,base.cols,e)
test('国服数据与规则配套，示例和技能有效',()=>{
 assert.equal(createHash('sha256').update(raw).digest('hex'),ver.data)
 assert.equal(ver.season,db.meta.seasonId)
 assert.equal(ver.patch,db.meta.balancePatch.id)
 assert.equal(s.team.length,12)
 assert.ok(s.team.every(m=>g.pets.has(m.id)))
 assert.ok(g.learn.get(s.team[6].id).includes(bubble.skill))
 assert.ok(natures.every(n=>![keys[3],keys[4]].includes(n.upStat)))
 assert.deepEqual(base.info[6].stats,Array(6).fill(null))
 assert.deepEqual(base.info[6].pts,Array(6).fill(null))
 assert.equal(base.info[6].nature,null)
})
test('我方换加点、性格与面板会更新生命及预测',()=>{
 const t=structuredClone(s)
 const before=base.info[0].stats[0]
 t.team[0].pts=[1,2,4]
 assert.ok(g.solve(t).info[0].stats[0]<before)
 t.team[0].nature=natures.find(n=>n.upStat==='hp').id
 assert.ok(g.solve(t).info[0].stats[0]>g.describe(g.columns({...t.team[0],nature:'timid'})).stats[0])
 t.team[6].panel[4]=160
 const d=g.damage(t.team,g.solve(t).cols,thunder)
 assert.equal(d.min,d.max)
 assert.equal(g.solve(t).info[6].pts[4],null)
})
test('物理只核对物防，魔法只核对魔防，强化和减伤生效',()=>{
 for(const [e,i] of [[physical,3],[thunder,4]]){
   const d=damage(e)
   assert.equal(d.j,i)
   assert.ok(d.max>d.min)
   const r=solve({...e,hit:d.max})
   assert.equal(r.ledger[0].combat,true)
   assert.ok(r.info[6].stats[i])
   assert.equal(r.info[6].stats[7-i],null)
   assert.ok(damage({...e,reduction:.5}).max<d.max)
   assert.ok(damage({...e,attack:1}).max>d.max)
   assert.ok(damage({...e,defense:1}).max<d.max)
 }
})
test('积累双向伤害，证据唯一才给性格',()=>{
 const attack=damage(bubble)
 const a={...bubble,hit:attack.max}
 const b={...physical,hit:damage(physical).max}
 assert.equal(solve(a).info[6].nature,null)
 const r=solve(a,b)
 assert.equal(r.info[6].nature.upStat,'magicalAttack')
 assert.equal(r.info[6].nature.downStat,'physicalDefense')
 assert.equal(r.info[6].pts[2],true)
 assert.equal(r.info[6].pts[3],false)
 assert.equal(r.info[6].pts[0],null)
})
test('多段伤害、跳过推算、仅记技能、击倒与调血',()=>{
 const max=base.info[6].cols[0].find(x=>!x.sign&&x.pt).value
 const e={...thunder,onlyHP:true,hit:30,count:3,after:100-9000/max,err:.01}
 assert.equal(solve(e).info[6].stats[0],max)
 assert.equal(solve({...e,skipHP:true}).info[6].stats[0],null)
 assert.equal(solve({...e,after:0}).info[6].stats[0],null)
 assert.equal(solve({...e,after:0}).hp[6],0)
 assert.equal(solve(bubble,{b:6,setHP:53}).hp[6],53)
 assert.throws(()=>solve({...e,after:102}))
 assert.throws(()=>solve({...e,count:0}))
})
test('矛盾读数不覆盖已确认的攻防',()=>{
 const d=damage(bubble)
 const e={...bubble,hit:d.max},r=solve(e,{...e,hit:d.min})
 assert.equal(r.warnings.length,1)
 assert.deepEqual(r.info[6].stats,solve(e).info[6].stats)
})
test('S6 初版两次示例录入',{skip:ver.data!=='707350e8149ba27b49dab0014f3fcd6dca049e4dc0754a60f9ca2d49f24bdf9a'||ver.tag!=='v2.3.25'},()=>{
 const r=solve({...bubble,hit:159,after:55.1},{...thunder,hit:70,after:83.9,err:.1})
 assert.deepEqual(r.warnings,[])
 assert.deepEqual(r.info[6].stats,[434,null,233,null,205,null])
 assert.equal(r.info[6].nature,null)
})

test('技能未知时可以只记伤害，匹配技能不会篡改原记录',()=>{
 const e={a:6,b:0,from:100,hit:159,moves:[],autoFrom:true}
 const r=solve(e)
 assert.equal(Math.round(r.hp[0]*10),551)
 assert.equal(r.info[6].stats[2],null)
 const matches=g.suggestions(s.team,r.cols,e,r.ledger[0])
 assert.ok(matches.some(m=>m.skill===bubble.skill&&m.stat===2&&m.values.includes(233)))
 assert.equal(e.skill,undefined)
 const replay=solve({...e,skill:bubble.skill})
 assert.equal(replay.info[6].stats[2],233)
 assert.equal(replay.hp[0],r.hp[0])
 assert.throws(()=>solve({...e,hit:undefined}))
})
test('对手四格全空，落雷按实际伤害累计掉血，补录百分比可确认生命',()=>{
 assert.equal(s.team[6].moves.length,0)
 const e={...thunder,autoFrom:true,hit:70}
 const once=solve(e),twice=solve(e,e)
 assert.equal(once.info[6].stats[4],205)
 assert.equal(once.info[6].stats[0],null)
 assert.deepEqual(once.hpRange[6],{min:100-7000/355,max:100-7000/501})
 assert.deepEqual(once.previewHP(e),twice.hpRange[6])
 assert.equal(twice.hp[6],null)
 assert.equal(twice.hpRange[6].max,100-14000/501)
 const r=solve(e,{...e,after:67.7})
 assert.equal(r.hp[6],67.7)
 assert.equal(r.info[6].stats[0],434)
 assert.equal(r.info[6].pts[0],true)
 assert.equal(solve({...e,after:83.9,err:.5}).info[6].stats[0],null)
 assert.equal(solve({...e,after:83.9,skill:undefined}).info[6].stats[0],434)
 assert.equal(solve({...e,after:84}).info[6].stats[0],null)
})
test('未知上限不会提前判倒下，调血、实际扣血、异常伤害和重新指定起点',()=>{
 const e={a:0,b:6,autoFrom:true,from:100,hit:400}
 assert.equal(solve(e).hpRange[6].min,0)
 assert.equal(solve(e).hp[6],null)
 assert.equal(solve(e,e).hp[6],0)
 assert.equal(solve({...e,after:0}).info[6].stats[0],null)
 // A 65% reading can mean 229 HP at max 355 or 328 HP at max 501.
 const range=solve(e,{b:6,setHP:65},{...e,loss:30}).hpRange[6]
 assert.ok(Math.abs(range.min-19900/355)<1e-8)
 assert.ok(Math.abs(range.max-29800/501)<1e-8)
 assert.equal(solve(e,{...e,autoFrom:false,from:80,loss:0}).hp[6],80)
 const r=solve({...e,skill:thunder.skill,hit:222})
 assert.equal(r.warnings.length,1)
 assert.ok(r.hpRange[6].max<60)
 assert.equal(r.info[6].stats[4],null)
})

test('只用扣血和百分比只确认生命，不会推算出速度、其他加点或性格',()=>{
 const raw={a:0,b:6,from:100,hit:70,after:83.9}
 for(const e of [raw,{...raw,skill:thunder.skill,onlyHP:true}]){
   const x=solve(e).info[6]
   assert.deepEqual(x.stats,[434,null,null,null,null,null])
   assert.deepEqual(x.pts,[true,null,null,null,null,null])
   assert.equal(x.nature,null)
   assert.equal(x.signs[5],null)
   assert.ok(x.candidates.length>1)
 }
 const x=solve({...thunder,hit:70,after:83.9}).info[6]
 assert.equal(x.stats[5],null)
 assert.equal(x.pts[5],null)
 assert.equal(x.nature,null)
})

test('从满血累计整数扣血，舍入的余血不会让 0 血宠物存活或提前倒下',()=>{
 const hit={a:6,b:0,autoFrom:true,from:100,hit:159}
 const tiny=solve({...hit,hit:1,after:100})
 assert.equal(tiny.current[0],353)
 assert.ok(tiny.combatHP(0).max<100)
 assert.deepEqual(tiny.previewHP({...hit,hit:353}),{min:0,max:0})
 for(const after of [55,55.1]){
   const first={...hit,after},last={...hit,hit:195}
   const r=solve(first)
   assert.equal(r.current[0],195)
   assert.equal(r.hp[0],after)
   assert.deepEqual(r.previewHP(last),{min:0,max:0})
   assert.equal(solve(first,last).hp[0],0)
   assert.equal(solve(first,{...last,hit:194}).current[0],1)
 }
 const e={a:0,b:6,autoFrom:true,from:100,hit:70}
 const pair=solve({...e,after:84},{...e,after:67.7})
 assert.deepEqual(pair.warnings,[])
 assert.equal(pair.info[6].stats[0],434)
 assert.equal(pair.current[6],294)
 // A manual bar without a preceding damage history can span multiple HP ticks.
 const uncertain=solve({b:0,setHP:55},{...hit,hit:194})
 assert.equal(uncertain.hpRange[0].min,0)
 assert.equal(uncertain.hp[0],null)
 assert.equal(uncertain.current[0],null)
 assert.equal(solve({b:0,setHP:55},{...hit,hit:196}).hp[0],0)
})
test('修改早期记录后跳过倒下宠物的受击和出招，校正后可以继续',()=>{
 const first={a:6,b:0,autoFrom:true,from:100,hit:159,after:0}
 const attack={...thunder,autoFrom:true,hit:70,after:83.9}
 const second={...first,after:10}
 const r=solve(first,attack,second)
 assert.deepEqual(r.warnings.map(w=>w.index),[1,2])
 assert.equal(r.ledger[1].skipped,true)
 assert.equal(r.ledger[2].skipped,true)
 assert.equal(r.hp[0],0)
 assert.equal(r.hp[6],100)
 assert.deepEqual(r.info[6].stats,base.info[6].stats)
 for(const fixed of [solve(first,{b:0,setHP:50},attack),solve({...first,after:55.1},attack)]){
   assert.equal(fixed.hp[6],83.9)
   assert.equal(fixed.info[6].stats[4],205)
   assert.deepEqual(fixed.warnings,[])
 }
})
test('双攻技能按计算器实际选用的攻击面板核对，错误类型不锁定加点',()=>{
 const wish={...bubble,skill:db.skills.find(x=>x.name==='愿力冲击').id,dual:2}
 const wrong={...wish,dual:1}
 assert.equal(damage(wrong),null)
 assert.equal(damage({...wrong,power:80}),null)
 const r=solve({...wrong,hit:87})
 assert.match(r.warnings[0].text,/双攻/)
 assert.deepEqual(r.info[6].stats,base.info[6].stats)
 assert.ok(r.hp[0]<100)
 assert.ok(damage(wish).hits.some(h=>h.av===200&&h.dv===165&&h.d===87))
 assert.equal(solve({...wish,hit:87}).info[6].stats[2],200)
 const t=structuredClone(s)
 t.team[6].panel={1:250,2:200}
 const cols=g.solve(t).cols
 assert.equal(g.damage(t.team,cols,wish),null)
 assert.ok(g.damage(t.team,cols,wrong).hits.every(h=>h.dv===160&&h.av===250))
})
test('血量不明时，依赖出招方或受击方血量的技能不假设满血',()=>{
 const get=n=>db.skills.find(x=>x.name===n).id
 const full={min:100,max:100}
 const self={...bubble,autoFrom:true,skill:get('垂死反击')}
 const target={...bubble,autoFrom:true,skill:get('燃尽')}
 assert.equal(g.forecast(s.team,base.cols,self,full,null).conditional,true)
 assert.equal(g.forecast(s.team,base.cols,target,null,full).conditional,true)
 assert.equal(g.forecast(s.team,base.cols,self,null,full).conditional,false)
 assert.equal(g.forecast(s.team,base.cols,target,full,null).conditional,false)
})
