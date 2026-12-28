// Opt-in public-only offline fallback. Never cache application pages, assets
// loaded by the authenticated application, API responses, files or tokens.
const CACHE='lifeos-public-shell-v1'
const OFFLINE='/offline.html'
const origin=self.location.origin
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const request=new Request(origin+OFFLINE,{credentials:'omit',cache:'reload',redirect:'error'})
  const response=await fetch(request)
  if(!response.ok||response.url!==origin+OFFLINE||!response.headers.get('Content-Type')?.startsWith('text/html')||!(await response.clone().text()).includes('lifeos-public-offline-v1'))throw Error('Public offline document unavailable.')
  const cache=await caches.open(CACHE)
  await cache.put(request,response)
  await self.skipWaiting()
 })())
})
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith('lifeos-public-shell-')&&key!==CACHE)await caches.delete(key)
  await self.clients.claim()
 })())
})
self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url)
 // Do not intercept Supabase, scripts, downloads, API calls, auth callbacks,
 // or URL query values. Same-origin root navigation always tries network.
 if(request.method!=='GET'||request.mode!=='navigate'||url.origin!==origin||url.pathname!=='/'||url.search)return
 event.respondWith((async()=>{
  try{return await fetch(request)}
  catch{
   const cached=await caches.open(CACHE).then(cache=>cache.match(origin+OFFLINE))
   return cached||new Response('LifeOS offline. Reconnect to open your private workspace.',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8','Cache-Control':'no-store'}})
  }
 })())
})
