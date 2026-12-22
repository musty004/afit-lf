// A random ID kept in this browser. Only a hash of it is stored on the server, for rate limits and flags.
const KEY = 'lfhub-device';
export function deviceId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 32);
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return 'nostorage-' + Math.random().toString(36).slice(2, 14);
  }
}
