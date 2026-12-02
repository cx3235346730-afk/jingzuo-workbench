import type { StudioReferenceImage } from "@/components/use-studio-launch-draft";

async function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("jingzuo-workbench-script-references", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("references");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("本地素材存储不可用。"));
  });
}

export async function saveWorkbenchScriptReferences(id: string, images: StudioReferenceImage[]) {
  if (!images.length) return;
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("references", "readwrite");
      transaction.objectStore("references").put(images, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export async function readWorkbenchScriptReferences(id: string): Promise<StudioReferenceImage[]> {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("references").objectStore("references").get(id);
      request.onsuccess = () => {
        const images: unknown = request.result;
        resolve(Array.isArray(images) ? images.filter((image): image is StudioReferenceImage => Boolean(image && typeof image === "object" && typeof image.id === "string" && typeof image.dataUrl === "string" && image.dataUrl.startsWith("data:image/"))) : []);
      };
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}
