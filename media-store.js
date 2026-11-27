// Local wallpaper files can exceed the localStorage quota.
const PriborMedia = (() => {
  let connection;
  function open() {
    if (!connection) {
      connection = new Promise((resolve,reject) => {
        const request = indexedDB.open("pribor-media",1);
        request.onupgradeneeded = () => request.result.createObjectStore("backgrounds");
        request.onsuccess = () => {
          request.result.onversionchange = () => { request.result.close(); connection = null; };
          resolve(request.result);
        };
        request.onerror = () => { connection = null; reject(request.error); };
      });
    }
    return connection;
  }
  async function access(kind,file) {
    const db = await open();
    return new Promise((resolve,reject) => {
      const transaction = db.transaction("backgrounds",file ? "readwrite" : "readonly");
      const store = transaction.objectStore("backgrounds");
      const request = file ? store.put(file,kind) : store.get(kind);
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }
  return {read:kind => access(kind), put:access};
})();
