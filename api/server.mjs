import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'

export async function database(path, method='GET', body) {
  const auth = Buffer.from('admin:'+process.env.DB_PASSWORD).toString('base64')
  const r = await fetch('http://db:5984/tasks'+path,{
    method, headers:{Authorization:'Basic '+auth,'Content-Type':'application/json'},
    body:JSON.stringify(body), signal:AbortSignal.timeout(4000)
  })
  if (!r.ok && !(method==='PUT' && r.status===412))
    throw new Error('CouchDB '+r.status)
  return r.json()
}

async function readTitle(req) {
  let raw=''
  req.setEncoding('utf8')
  for await (const chunk of req) {
    raw+=chunk
    if(raw.length>2048) return ''
  }
  try {
    const title=JSON.parse(raw)?.title
    return typeof title==='string' ? title.trim() : ''
  } catch { return '' }
}

export function app(db=database) {
  return createServer(async (req,res)=>{
    function send(code,data) {
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'})
      res.end(JSON.stringify(data))
    }
    try {
      if(req.url==='/api/health' && req.method==='GET'){
        await db('')
        return send(200,{status:'ok',version:process.env.VERSION || 'local'})
      }
      if(req.url==='/api/tasks' && req.method==='GET'){
        const {rows}=await db('/_all_docs?include_docs=true')
        return send(200,rows.map(r=>({id:r.id,title:r.doc.title})))
      }
      if(req.url==='/api/tasks' && req.method==='POST'){
        const title=await readTitle(req)
        if(!title || title.length>120) return send(400,{error:'Titre invalide'})
        const {id}=await db('','POST',{title})
        return send(201,{id,title})
      }
      const match=/^\/api\/tasks\/([a-f0-9]{32})$/.exec(req.url)
      if(match && req.method==='DELETE'){
        const path='/'+match[1]
        const doc=await db(path)
        await db(path+'?rev='+encodeURIComponent(doc._rev),'DELETE')
        return send(200,{ok:true})
      }
      send(404,{error:'Route inconnue'})
    } catch(e) {
      send(e.message==='CouchDB 404'?404:503,{error:'Opération impossible'})
    }
  })
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  await database('','PUT')
  app().listen(3000)
}
