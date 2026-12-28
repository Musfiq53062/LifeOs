// Explicit opt-in only. The service worker caches an independent public offline
// document. It never stores or replays workspace HTML, network responses or API data.
export async function registerPublicShell(){
 if(typeof window==='undefined'||!window.isSecureContext||!('serviceWorker' in navigator))throw Error('Offline public overview needs a secure browser with service worker support.')
 const registration=await navigator.serviceWorker.register('/service-worker.js',{scope:'/'})
 if(!registration.active){
  const worker=registration.installing||registration.waiting
  if(!worker)throw Error('Offline overview worker was not available. Retry while online.')
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>finish(Error('Offline installation did not finish. Retry while online.')),12000)
   const finish=error=>{clearTimeout(timer);worker.removeEventListener('statechange',check);error?reject(error):resolve()}
   const check=()=>{if(worker.state==='activated')finish();else if(worker.state==='redundant')finish(Error('Offline installation could not finish. Retry while online.'))}
   worker.addEventListener('statechange',check)
   check()
  })
 }
 if(!await caches.match(location.origin+'/offline.html'))throw Error('Public offline document was not cached. Retry while online.')
 return registration
}
export async function removePublicShell(){
 if(typeof navigator==='undefined'||!('serviceWorker' in navigator))return false
 const registrations=await navigator.serviceWorker.getRegistrations()
 for(const registration of registrations){
  if(registration.active?.scriptURL===location.origin+'/service-worker.js'||registration.waiting?.scriptURL===location.origin+'/service-worker.js'||registration.installing?.scriptURL===location.origin+'/service-worker.js')await registration.unregister()
 }
 if(typeof caches!=='undefined')for(const name of await caches.keys())if(name.startsWith('lifeos-public-shell-'))await caches.delete(name)
 return true
}
