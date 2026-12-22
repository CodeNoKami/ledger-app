import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { GoogleSignIn } from "@capawesome/capacitor-google-sign-in";
import { httpRequest } from "../services/httpClient.js";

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

function removeLocalFallback() {
	try {
		localStorage.removeItem(TOKEN_STORAGE_KEY);
	} catch {
		// Ignore storage errors.
	}
}

async function loadStoredToken() {
	if (memoryToken?.accessToken) return memoryToken;

	let prefsValue;
	try {
		({ value: prefsValue } = await Preferences.get({
			key: TOKEN_STORAGE_KEY,
		}));
	} catch {
		prefsValue = null;
	}

	if (prefsValue) {
		try {
			const parsed = JSON.parse(prefsValue);
			memoryToken = parsed;
			if (Capacitor.isNativePlatform()) removeLocalFallback();
			return parsed;
		} catch {
			// Ignore invalid stored token data.
		}
	}

	if (!Capacitor.isNativePlatform()) {
		const fallback = readLocalFallback();
		memoryToken = fallback;
		return fallback;
	}

	const legacy = readLocalFallback();
	if (legacy?.accessToken) {
		try {
			await Preferences.set({
				key: TOKEN_STORAGE_KEY,
				value: JSON.stringify(legacy),
			});
			removeLocalFallback();
			memoryToken = legacy;
			return legacy;
		} catch {
			return null;
		}
	}

	return null;
}

async function saveStoredToken(record) {
	memoryToken = record || null;

	if (Capacitor.isNativePlatform()) {
		if (record) {
			await Preferences.set({
				key: TOKEN_STORAGE_KEY,
				value: JSON.stringify(record),
			});
		} else {
			await Preferences.remove({ key: TOKEN_STORAGE_KEY });
		}
		removeLocalFallback();
		return;
	}

	const serialized = record ? JSON.stringify(record) : "";
	try {
		if (record) {
			await Preferences.set({ key: TOKEN_STORAGE_KEY, value: serialized });
		} else {
			await Preferences.remove({ key: TOKEN_STORAGE_KEY });
		}
	} catch {
		// Ignore Preferences errors and use the web fallback.
	}

	writeLocalFallback(record);
}

function isTokenValid(record) {
	if (!record?.accessToken) return false;
	if (!record.expiresAt) return true;
	return Date.now() + REFRESH_SKEW_MS < Number(record.expiresAt);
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

	const email =
		authResult?.email || authResult?.user?.email || auth?.email || null;
	const id =
		authResult?.id ||
		authResult?.sub ||
		authResult?.user?.id ||
		authResult?.user?.sub ||
		auth?.id ||
		auth?.sub ||
		null;
	const displayName =
		authResult?.displayName ||
		authResult?.user?.displayName ||
		auth?.displayName ||
		null;
	const imageUrl =
		authResult?.imageUrl ||
		authResult?.user?.imageUrl ||
		auth?.imageUrl ||
		null;

	return {
		accessToken: String(accessToken).trim(),
		expiresAt,
		id,
		email,
		displayName,
		imageUrl,
		updatedAt: new Date().toISOString(),
	};
}

function resolveGoogleClientId(clientId) {
	const resolvedClientId =
		clientId || import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID;
	if (!resolvedClientId) {
		throw new Error(
			"VITE_GOOGLE_DRIVE_CLIENT_ID is not configured. Use the Google Web client ID.",
		);
	}
	return resolvedClientId;
}

function loadGoogleIdentityServices() {
	if (window.google?.accounts?.oauth2) {
		return Promise.resolve();
	}

	return new Promise((resolve, reject) => {
		const existing = document.querySelector(
			"script[data-google-identity-services]",
		);
		if (existing) {
			existing.addEventListener("load", resolve, { once: true });
			existing.addEventListener(
				"error",
				() => reject(new Error("Google Identity Services failed to load")),
				{ once: true },
			);
			return;
		}

		const script = document.createElement("script");
		script.src = "https://accounts.google.com/gsi/client";
		script.async = true;
		script.defer = true;
		script.dataset.googleIdentityServices = "true";
		script.addEventListener("load", resolve, { once: true });
		script.addEventListener(
			"error",
			() => reject(new Error("Google Identity Services failed to load")),
			{ once: true },
		);
		document.head.appendChild(script);
	});
}

async function createProfileRecord(tokenResponse) {
	if (!tokenResponse?.access_token) {
		throw new Error(
			tokenResponse?.error_description ||
				tokenResponse?.error ||
				"Google Sign-In did not return an access token",
		);
	}

	const profileResponse = await httpRequest(
		"https://openidconnect.googleapis.com/v1/userinfo",
		{
			headers: {
				Authorization: `Bearer ${tokenResponse.access_token}`,
			},
		},
	);

	if (!profileResponse.ok) {
		const errorText = await profileResponse.text();
		throw new Error(
			`Google profile request failed (${profileResponse.status}): ${errorText}`,
		);
	}

	const profile = await profileResponse.json();
	const record = extractTokenRecord({
		accessToken: tokenResponse.access_token,
		expiresIn: tokenResponse.expires_in,
		id: profile.sub,
		email: profile.email,
		displayName: profile.name,
		imageUrl: profile.picture,
	});
	if (!record) {
		throw new Error("Google Sign-In did not return a valid access token");
	}
	return record;
}

export async function getStoredGoogleAccount() {
	const record = await loadStoredToken();
	if (!record?.accessToken) return null;

	return {
		id: record.id || null,
		email: record.email || null,
		displayName: record.displayName || null,
		imageUrl: record.imageUrl || null,
		expiresAt: record.expiresAt || null,
		updatedAt: record.updatedAt || null,
		isValid: isTokenValid(record),
	};
}

export async function initializeGoogleDriveAuth(clientId) {
	if (!GoogleSignIn?.initialize) return false;

	const resolvedClientId = resolveGoogleClientId(clientId);

	await GoogleSignIn.initialize({
		clientId: resolvedClientId,
		scopes: [DRIVE_APPDATA_SCOPE],
	});
	return true;
}

export async function signInGoogleDrive({ clientId } = {}) {
	if (Capacitor.getPlatform() === "web") {
		await loadGoogleIdentityServices();
		return new Promise((resolve, reject) => {
			const tokenClient = window.google.accounts.oauth2.initTokenClient({
				client_id: resolveGoogleClientId(clientId),
				scope: "email profile https://www.googleapis.com/auth/drive.appdata",
				error_callback: (error) => {
					reject(
						new Error(
							error?.message ||
								error?.type ||
								"Google Sign-In failed",
						),
					);
				},
				callback: (tokenResponse) => {
					createProfileRecord(tokenResponse)
						.then(async (record) => {
							await saveStoredToken(record);
							resolve(record);
						})
						.catch(reject);
				},
			});
			tokenClient.requestAccessToken({ prompt: "select_account" });
		});
	}

	await initializeGoogleDriveAuth(clientId);

	if (typeof GoogleSignIn.authorize !== "function") {
		throw new Error(
			"Google authorization is unavailable. Rebuild and sync Android.",
		);
	}

	const result = await GoogleSignIn.authorize({
		scopes: [
			"openid",
			"email",
			"profile",
			DRIVE_APPDATA_SCOPE,
		],
	});
	const record = await createProfileRecord({
		access_token: result?.accessToken,
		expires_in: 3500,
	});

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
		if (GoogleSignIn?.signOut) {
			try {
				await GoogleSignIn.signOut();
			} catch {
				// ignore sign-out errors
			}
		}
	}
}

export async function signOutGoogleDrive() {
	return clearDriveAccessToken();
}
