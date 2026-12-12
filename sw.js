const scope=self.registration.scope
const prefix='aerofield-offline-'+new URL(scope).pathname+'-'
const build='1797070594619'
const cacheName=prefix+build
const page=new URL('index.html',scope).href
const items=['index.html','manifest.webmanifest','field-180.png','field-192.png','field-512.png']
const urls=items.map(asset=>new URL(asset,scope).href)
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(cacheName)
    await Promise.all(urls.map(async url=>{
      const response=await fetch(url+'?release='+build,{cache:'reload'})
      if(!response.ok)throw Error('Offline asset unavailable')
      if(url===page&&!(await response.clone().text()).includes('content="'+build+'"'))throw Error('Incomplete update')
      await cache.put(url,response)
    }))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const k of await caches.keys())if(k.startsWith(prefix)&&k!==cacheName)await caches.delete(k)
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const request=event.request
  if(request.method!=='GET')return
  const address=new URL(request.url)
  address.search='';address.hash=''
  const key=address.href===scope?page:address.href
  if(!urls.includes(key))return
  event.respondWith(caches.open(cacheName).then(cache=>cache.match(key)).then(saved=>saved||fetch(request)))
})
