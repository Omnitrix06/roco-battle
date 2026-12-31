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
