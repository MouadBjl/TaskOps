import assert from 'node:assert/strict'
async function call(path,method='GET',body){
  const r=await fetch('http://127.0.0.1:'+process.env.PORT+'/api/'+path,{
    method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    signal:AbortSignal.timeout(8000)})
  assert.ok(r.ok,'HTTP '+r.status)
  return r.json()
}
assert.equal((await call('health')).version,process.env.VERSION||'local')
const {id}=await call('tasks','POST',{title:'CI'})
const present=async()=> (await call('tasks')).some(t=>t.id===id && t.title==='CI')
assert.ok(await present())
await call('tasks/'+id,'DELETE')
assert.ok(!await present())
console.log('Intégration validée')
