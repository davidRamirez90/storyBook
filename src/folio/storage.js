// A collection is stored once. Editions and undo records reference photo ids.
let database;
function openLibrary() {
  if (!database)
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('folio-books', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore('collections');
        db.createObjectStore('books', { keyPath: 'id' }).createIndex('collection', 'collection');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  return database;
}

async function transaction(mode, work) {
  const db = await openLibrary();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['books', 'collections'], mode);
    const request = work(tx.objectStore('books'), tx.objectStore('collections'));
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(tx.error);
  });
}

export const library = {
  list: () => transaction('readonly', (books) => books.getAll()),
  async load(id) {
    const photos = await transaction('readonly', (_, collections) => collections.get(id));
    return photos?.map((p) => ({ ...p, base64NoPrefix: p.dataUrl.split(',')[1] }));
  },
  save: (book, photos) =>
    transaction('readwrite', (books, collections) => {
      // The data URL already contains the JPEG. Rebuild the API copy on load.
      if (photos)
        collections.put(
          photos.map(({ base64NoPrefix, ...image }) => image),
          book.collection,
        );
      books.put(book);
    }),
  remove: (book) =>
    transaction('readwrite', (books, collections) => {
      books.delete(book.id);
      const count = books.index('collection').count(book.collection);
      count.onsuccess = () => {
        if (!count.result) collections.delete(book.collection);
      };
    }),
};
