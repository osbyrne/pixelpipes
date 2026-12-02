export const IMAGE_DB_NAME = "pixelpipes-media";
const IMAGE_DB_VERSION = 1;
const IMAGE_STORE_NAME = "images";

export type StoredImageRecord = {
  id: string;
  filename: string;
  type: string;
  data: ArrayBuffer;
  order: number;
  savedAt: number;
};

export type ImageStore = {
  saveImageData: (record: Omit<StoredImageRecord, "savedAt">) => Promise<void>;
  saveImage: (record: {
    id: string;
    filename: string;
    blob: Blob;
    order: number;
  }) => Promise<void>;
  loadImages: () => Promise<StoredImageRecord[]>;
  deleteImage: (id: string) => Promise<void>;
  clearImages: () => Promise<void>;
  close: () => void;
};

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    tx.onerror = () =>
      reject(tx.error ?? new Error("IndexedDB transaction failed"));
  });
}

function isValidRecord(value: unknown): value is StoredImageRecord {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<StoredImageRecord>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.filename === "string" &&
    typeof candidate.type === "string" &&
    candidate.data instanceof ArrayBuffer &&
    typeof candidate.order === "number" &&
    typeof candidate.savedAt === "number"
  );
}

export function createImageStore(
  options: {
    dbName?: string;
    indexedDB?: IDBFactory | null;
  } = {},
): ImageStore {
  const dbName = options.dbName ?? IMAGE_DB_NAME;
  const factory =
    options.indexedDB !== undefined
      ? options.indexedDB
      : typeof indexedDB !== "undefined"
        ? indexedDB
        : null;

  let dbPromise: Promise<IDBDatabase | null> | null = null;

  const openDb = (): Promise<IDBDatabase | null> => {
    if (!factory) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise<IDBDatabase | null>((resolve, reject) => {
      try {
        const request = factory.open(dbName, IMAGE_DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(IMAGE_STORE_NAME)) {
            db.createObjectStore(IMAGE_STORE_NAME, { keyPath: "id" });
          }
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            dbPromise = null;
          };
          resolve(db);
        };
        request.onerror = () => {
          dbPromise = null;
          reject(request.error ?? new Error("Could not open image storage"));
        };
        request.onblocked = () => {
          dbPromise = null;
          reject(new Error("Image storage is blocked"));
        };
      } catch (error) {
        dbPromise = null;
        reject(error);
      }
    });
    return dbPromise;
  };

  const saveImageData = async (
    record: Omit<StoredImageRecord, "savedAt">,
  ): Promise<void> => {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(IMAGE_STORE_NAME, "readwrite");
    const store = tx.objectStore(IMAGE_STORE_NAME);
    store.put({
      ...record,
      savedAt: Date.now(),
    } satisfies StoredImageRecord);
    await transactionDone(tx);
  };

  const saveImage = async (record: {
    id: string;
    filename: string;
    blob: Blob;
    order: number;
  }): Promise<void> => {
    // Convert Blob to ArrayBuffer before opening the IDB transaction so raw bytes
    // are copied durably and the transaction never auto-commits mid-await.
    const data = await record.blob.arrayBuffer();
    await saveImageData({
      id: record.id,
      filename: record.filename,
      type: record.blob.type || "image/png",
      data,
      order: record.order,
    });
  };

  const loadImages = async (): Promise<StoredImageRecord[]> => {
    const db = await openDb();
    if (!db) return [];
    const tx = db.transaction(IMAGE_STORE_NAME, "readonly");
    const store = tx.objectStore(IMAGE_STORE_NAME);
    const all = await requestToPromise<unknown[]>(store.getAll());
    await transactionDone(tx);
    return all
      .filter(isValidRecord)
      .sort((a, b) => a.order - b.order || a.savedAt - b.savedAt);
  };

  const deleteImage = async (id: string): Promise<void> => {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(IMAGE_STORE_NAME, "readwrite");
    tx.objectStore(IMAGE_STORE_NAME).delete(id);
    await transactionDone(tx);
  };

  const clearImages = async (): Promise<void> => {
    const db = await openDb();
    if (!db) return;
    const tx = db.transaction(IMAGE_STORE_NAME, "readwrite");
    tx.objectStore(IMAGE_STORE_NAME).clear();
    await transactionDone(tx);
  };

  const close = () => {
    const pending = dbPromise;
    dbPromise = null;
    if (pending) {
      void pending.then((db) => db?.close()).catch(() => {});
    }
  };

  return {
    saveImageData,
    saveImage,
    loadImages,
    deleteImage,
    clearImages,
    close,
  };
}
