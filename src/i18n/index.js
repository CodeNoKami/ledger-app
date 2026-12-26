import {
	createContext,
	createElement,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";
import { loadPrefs, savePrefs } from "../db/ledgerDb";
import en from "./en";
import mm from "./mm";

const dictionaries = { en, mm };
const I18nContext = createContext(null);

function normalizeLanguage(language) {
	return language === "mm" ? "mm" : "en";
}

function interpolate(template, params) {
	if (!params || typeof params !== "object") return template;

	return template.replace(/\{\{(\w+)\}\}|\{(\w+)\}/g, (match, doubleKey, singleKey) => {
		const value = params[doubleKey || singleKey];
		return value === undefined ? match : String(value);
	});
}

function translate(language, key, params) {
	const normalizedLanguage = normalizeLanguage(language);
	const template =
		dictionaries[normalizedLanguage][key] ?? en[key] ?? key;
	return interpolate(template, params);
}

export function I18nProvider({ children }) {
	const [language, setLanguageState] = useState(() =>
		normalizeLanguage(loadPrefs().language),
	);

	const setLanguage = useCallback(
		(nextLanguage) => {
			const next = normalizeLanguage(nextLanguage);
			if (next === language) return;

			savePrefs({ language: next });
			setLanguageState(next);
		},
		[language],
	);

	const t = useCallback(
		(key, params) => translate(language, key, params),
		[language],
	);
	const value = useMemo(
		() => ({ language, setLanguage, t }),
		[language, setLanguage, t],
	);

	return createElement(I18nContext.Provider, { value }, children);
}

export function useI18n() {
	const context = useContext(I18nContext);
	if (!context) {
		throw new Error("useI18n must be used within an I18nProvider");
	}
	return context;
}
