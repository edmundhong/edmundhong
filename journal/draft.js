// One recoverable local edit, including processed images, keyed by the authorised account.
let connection;
export async function draft(userId, value) {
  connection ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('eh-journal', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('drafts');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const db = await connection;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('drafts', value === undefined ? 'readonly' : 'readwrite');
    const store = tx.objectStore('drafts');
    const request =
      value === undefined
        ? store.get(userId)
        : value === null
          ? store.delete(userId)
          : store.put(value, userId);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
