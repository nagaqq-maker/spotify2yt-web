export function getLS(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setLS(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

export function delLS(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}
