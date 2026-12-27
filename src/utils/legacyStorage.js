const LEGACY_STORAGE_BRAND = "ios";

export function getLegacyStorageKey(key) {
	return key.replace(
		/_lg_/g,
		`_${LEGACY_STORAGE_BRAND}_`,
	);
}

export function getStorageItemWithLegacyMigration(key) {
	const currentValue = localStorage.getItem(key);
	if (currentValue !== null) return currentValue;

	const legacyKey = getLegacyStorageKey(key);
	if (legacyKey === key) return null;

	const legacyValue = localStorage.getItem(legacyKey);
	if (legacyValue === null) return null;

	try {
		localStorage.setItem(key, legacyValue);
	} catch (error) {
		console.error(`Could not migrate localStorage key ${legacyKey}:`, error);
	}
	return legacyValue;
}

export function removeStorageItemAndLegacy(key) {
	localStorage.removeItem(key);
	const legacyKey = getLegacyStorageKey(key);
	if (legacyKey !== key) localStorage.removeItem(legacyKey);
}
