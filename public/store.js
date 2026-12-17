const database = new Promise((resolve,reject)=>{
  const request=indexedDB.open('lifeos',1)
  request.onupgradeneeded=()=>request.result.createObjectStore('items',{keyPath:'id'})
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error)
})

async function run(mode,operation){
  const db=await database
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('items',mode)
    const req=operation(tx.objectStore('items'))
    tx.oncomplete=()=>resolve(req.result)
    tx.onabort=()=>reject(tx.error || new Error('Storage unavailable'))
  })
}

export const list=()=>run('readonly',store=>store.getAll())
export const put=row=>run('readwrite',store=>store.put(row))
export const drop=id=>run('readwrite',store=>store.delete(id))
