// Browser storage can throw while its property is being accessed (for example in
// restricted documents, privacy modes, or embedded webviews). Keep storage optional
// so a storage restriction never crashes the React application.
function createSafeStorage(storageName) {
  return {
    getItem(key) {
      try {
        if (typeof window === "undefined") return null;
        return window[storageName]?.getItem(String(key)) ?? null;
      } catch {
        return null;
      }
    },
    setItem(key, value) {
      try {
        if (typeof window === "undefined") return false;
        window[storageName]?.setItem(String(key), String(value));
        return true;
      } catch {
        return false;
      }
    },
    removeItem(key) {
      try {
        if (typeof window === "undefined") return false;
        window[storageName]?.removeItem(String(key));
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      try {
        if (typeof window === "undefined") return false;
        window[storageName]?.clear();
        return true;
      } catch {
        return false;
      }
    },
    key(index) {
      try {
        if (typeof window === "undefined") return null;
        return window[storageName]?.key(index) ?? null;
      } catch {
        return null;
      }
    },
    get length() {
      try {
        if (typeof window === "undefined") return 0;
        return window[storageName]?.length ?? 0;
      } catch {
        return 0;
      }
    },
  };
}

export const safeLocalStorage = createSafeStorage("localStorage");
export const safeSessionStorage = createSafeStorage("sessionStorage");
