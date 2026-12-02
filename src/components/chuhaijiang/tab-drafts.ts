let database:Promise<IDBDatabase> | undefined;
async function openStore() {
  if(!database) database=new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open("jingzuo-office-publish",1);
    request.onupgradeneeded=()=>request.result.createObjectStore("drafts");
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  return database;
}
export async function readDrafts<T>(key:string):Promise<T | undefined> {
  const db=await openStore();
  return new Promise((resolve,reject)=>{
    const request=db.transaction("drafts").objectStore("drafts").get(key);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
}
export async function writeDrafts<T>(key:string,value:T | undefined) {
  const db=await openStore();
  await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("drafts","readwrite");
    const store=tx.objectStore("drafts");
    if(value===undefined)store.delete(key);else store.put(value,key);
    tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
  });
}
