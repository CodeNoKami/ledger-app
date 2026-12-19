import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

export const DRIVE_APPDATA_SCOPE =
  "https://www.googleapis.com/auth/drive.appdata";

const TOKEN_STORAGE_KEY = "ledger_google_drive_token_v1";
const REFRESH_SKEW_MS = 60_000;

let memoryToken = null;

function readLocalFallback() {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalFallback(record) {
  try {
    if (!record) {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(record));
    }
  } catch {
    // ignore storage errors
  }
}

async function loadStoredToken() {
  if (memoryToken?.accessToken) return memoryToken;

  try {
    const { value } = await Preferences.get({ key: TOKEN_STORAGE_KEY });
    if (value) {
      const parsed = JSON.parse(value);
      memoryToken = parsed;
      return parsed;
    }
  } catch {
    // fallback to localStorage
  }

  const fallback = readLocalFallback();
  memoryToken = fallback;
  return fallback;
}

async function saveStoredToken(record) {
  memoryToken = record || null;
  const serialized = record ? JSON.stringify(record) : "";

  try {
    if (record) {
      await Preferences.set({ key: TOKEN_STORAGE_KEY, value: serialized });
    } else {
      await Preferences.remove({ key: TOKEN_STORAGE_KEY });
    }
  } catch {
    // fallback to localStorage
  }

  writeLocalFallback(record);
}

function isTokenValid(record) {
  if (!record?.accessToken) return false;
  if (!record.expiresAt) return true;
  return Date.now() + REFRESH_SKEW_MS < Number(record.expiresAt);
}

async function loadGoogleSignInPlugin() {
  try {
    const mod = await import("@capawesome/capacitor-google-sign-in");
    return mod.GoogleSignIn || mod.default || null;
  } catch {
    return null;
  }
}

function extractTokenRecord(authResult) {
  const auth = authResult?.authentication || authResult || {};
  const accessToken =
    auth.accessToken || auth.access_token || authResult?.accessToken || "";
  if (!accessToken) return null;

  const expiresInSec = Number(auth.expiresIn ?? auth.expires_in ?? 3500);
  const expiresAt = auth.expiresAt
    ? Number(auth.expiresAt)
    : Date.now() + Math.max(60, expiresInSec) * 1000;

  return {
    accessToken: String(accessToken).trim(),
    expiresAt,
    email: authResult?.email || authResult?.user?.email || null,
    updatedAt: new Date().toISOString(),
  };
}

export async function initializeGoogleDriveAuth(clientId) {
  if (!Capacitor.isNativePlatform()) return false;
  const GoogleSignIn = await loadGoogleSignInPlugin();
  if (!GoogleSignIn?.initialize) return false;

  await GoogleSignIn.initialize({
    clientId: clientId || import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID,
    scopes: [DRIVE_APPDATA_SCOPE],
  });
  return true;
}

export async function signInGoogleDrive({ interactive = true, clientId } = {}) {
  if (!Capacitor.isNativePlatform()) {
    throw new Error(
      "Manual or OAuth token provider is required outside Android native builds",
    );
  }

  const GoogleSignIn = await loadGoogleSignInPlugin();
  if (!GoogleSignIn) {
    throw new Error(
      "Install @capawesome/capacitor-google-sign-in and run npm run build-android",
    );
  }

  await initializeGoogleDriveAuth(clientId);

  let result = null;
  if (!interactive && typeof GoogleSignIn.refresh === "function") {
    try {
      result = await GoogleSignIn.refresh();
    } catch {
      result = null;
    }
  }

  if (!result && interactive) {
    result = await GoogleSignIn.signIn();
  }

  const record = extractTokenRecord(result);
  if (!record) {
    throw new Error(
      "Google Sign-In did not return a drive.appdata accessToken",
    );
  }

  await saveStoredToken(record);
  return record;
}

export async function getDriveAccessToken({
  interactive = true,
  forceRefresh = false,
  clientId,
} = {}) {
  const cached = await loadStoredToken();
  if (!forceRefresh && isTokenValid(cached)) {
    return cached.accessToken;
  }

  const record = await signInGoogleDrive({ interactive, clientId });
  return record.accessToken;
}

export async function clearDriveAccessToken() {
  await saveStoredToken(null);
  if (Capacitor.isNativePlatform()) {
    const GoogleSignIn = await loadGoogleSignInPlugin();
    if (GoogleSignIn?.signOut) {
      try {
        await GoogleSignIn.signOut();
      } catch {
        // ignore sign-out errors
      }
    }
  }
}
