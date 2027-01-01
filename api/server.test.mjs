import test from 'node:test'
import assert from 'node:assert/strict'
import {app} from './server.mjs'
const id='a'.repeat(32)
function check(name,path,status,method='GET',body,db=async()=>({}),expected){
  test(name,async t=>{
    const server=app(db).listen(0,'127.0.0.1')
    t.after(()=>server.close())
    await new Promise(resolve=>server.once('listening',resolve))
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{method,body})
    assert.equal(r.status,status)
    if(expected) assert.deepEqual(await r.json(),expected)
  })
}
check('santé','health',200)
check('panne','health',503,'GET',undefined,async()=>{throw Error()})
check('liste','tasks',200,'GET',undefined,async()=>({rows:[{id,doc:{title:'TP'}}]}),[{id,title:'TP'}])
check('création','tasks',201,'POST','{"title":" TP "}',async(p,m,b)=>{
  assert.equal(m,'POST')
  assert.deepEqual(b,{title:'TP'})
  return {id}
},{id,title:'TP'})
for(const body of ['{','{}','{"title":" "}',JSON.stringify({title:'x'.repeat(121)})])
  check('rejet '+body.length,'tasks',400,'POST',body)
check('suppression','tasks/'+id,200,'DELETE',undefined,async(p,m)=>{
  if(m==='DELETE') assert.equal(p,'/'+id+'?rev=1-a')
  return {_rev:'1-a'}
})
check('identifiant invalide','tasks/x',404,'DELETE')
