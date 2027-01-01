// TaskOps — Node.js 22+. Ne jamais inscrire de secret dans ce fichier.
import {createServer} from 'node:http'
import {createHmac,timingSafeEqual} from 'node:crypto'
import {pathToFileURL} from 'node:url'

const route = '/github-webhook/'
const branch = 'refs/heads/feature/jenkins'
const limit = 2 * 1024 * 1024

export function relay(secret, forward = fetch) {
  if (!/^[0-9a-f]{64}$/.test(secret ?? '')) throw Error('TASKOPS_HOOK_SECRET absent ou invalide')
  const seen = new Map()
  return createServer({requestTimeout:15000,headersTimeout:10000},async (req,res)=>{
    function reply(code,message){
      console.log(new Date().toISOString(),code,message)
      res.writeHead(code,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'})
      res.end(message)
    }
    if(req.url!==route) return reply(404,'Route inconnue')
    if(req.method!=='POST') return reply(405,'POST requis')
    const h=req.headers
    const sig=h['x-hub-signature-256'] || ''
    if(!/^sha256=[a-f0-9]{64}$/.test(sig)) return reply(401,'Signature absente ou invalide')
    if(h['content-type']?.split(';')[0].trim()!=='application/json') return reply(415,'JSON requis')
    const parts=[]
    let size=0
    try {
      for await(const chunk of req){
        size+=chunk.length
        if(size>limit){reply(413,'Corps trop grand');req.resume();return}
        parts.push(chunk)
      }
    }catch{return reply(400,'Lecture impossible')}
    const body=Buffer.concat(parts)
    const mac=createHmac('sha256',secret).update(body).digest()
    if(!timingSafeEqual(mac,Buffer.from(sig.slice(7),'hex'))) return reply(401,'Signature invalide')
    let data
    try{data=JSON.parse(body.toString('utf8'))}catch{return reply(400,'JSON invalide')}
    if(data?.repository?.full_name!=='MouadBjl/TaskOps') return reply(403,'Autre dépôt')
    const event=h['x-github-event']
    if(event==='ping') return reply(200,'Ping GitHub signé reçu par le relais')
    if(event!=='push'||data.ref!==branch||data.deleted) return reply(202,'Événement ignoré')
    const id=h['x-github-delivery']||''
    if(!/^[a-f0-9-]{36}$/i.test(id)) return reply(400,'Identifiant de livraison invalide')
    // Cache borné, en mémoire seulement. Retenter les échecs reste possible.
    for(const [key,expiry] of seen) if(expiry<Date.now()) seen.delete(key)
    if(seen.has(sig)) return reply(202,'Doublon ignoré')
    if(seen.size>=1000) return reply(503,'Cache plein')
    seen.set(sig,Date.now()+3600000)
    try{
      const upstream=await forward('http://127.0.0.1:8080'+route,{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(7500),
        headers:{'Content-Type':'application/json','X-GitHub-Event':'push',
          'X-GitHub-Delivery':id,'X-Hub-Signature-256':sig},
        body
      })
      await upstream.body?.cancel()
      if(upstream.ok) return reply(200,'Push transmis à Jenkins, HTTP '+upstream.status)
      seen.delete(sig)
      return reply(502,'Jenkins a répondu HTTP '+upstream.status)
    }catch{
      seen.delete(sig)
      return reply(502,'Jenkins inaccessible, redirection ou délai dépassé')
    }
  })
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  relay(process.env.TASKOPS_HOOK_SECRET).listen(8787,'127.0.0.1',()=>{
    console.log('Relais TaskOps actif sur http://127.0.0.1:8787'+route)
  })
}
