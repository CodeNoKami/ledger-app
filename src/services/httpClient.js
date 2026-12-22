import { Capacitor, CapacitorHttp } from "@capacitor/core";

function normalizeHeaders(headers) {
	if (!headers) return {};
	if (typeof headers.forEach === "function") {
		const normalized = {};
		headers.forEach((value, name) => {
			normalized[name] = value;
		});
		return normalized;
	}
	return { ...headers };
}

function getHeader(headers, name) {
	const key = Object.keys(headers || {}).find(
		(headerName) => headerName.toLowerCase() === name.toLowerCase(),
	);
	return key ? String(headers[key]) : null;
}

function describeError(error) {
	if (!(error instanceof Error)) return String(error);
	const code = error.code ? ` [${error.code}]` : "";
	const details =
		error.data === undefined ? "" : `; details: ${JSON.stringify(error.data)}`;
	const cause = error.cause ? `; cause: ${describeError(error.cause)}` : "";
	return `${error.name}: ${error.message}${code}${details}${cause}`;
}

function createNativeResponse(response, requestUrl) {
	const data = response.data;
	const text =
		typeof data === "string"
			? data
			: data == null
				? ""
				: JSON.stringify(data);
	const headers = response.headers || {};
	return {
		ok: response.status >= 200 && response.status < 300,
		status: response.status,
		statusText: `HTTP ${response.status}`,
		url: response.url || requestUrl,
		headers: {
			get: (name) => getHeader(headers, name),
		},
		text: async () => text,
		json: async () => (typeof data === "string" ? JSON.parse(data) : data),
	};
}

async function fetchRequest(url, options, method, nativeError) {
	const {
		timeout,
		connectTimeout,
		readTimeout,
		...fetchOptions
	} = options;
	delete fetchOptions.responseType;
	const timeoutMs = timeout || connectTimeout || readTimeout;
	let controller;
	let timeoutId;
	let removeAbortListener;

	if (timeoutMs > 0) {
		controller = new AbortController();
		const externalSignal = fetchOptions.signal;
		if (externalSignal) {
			const abort = () => controller.abort();
			if (externalSignal.aborted) {
				abort();
			} else {
				externalSignal.addEventListener("abort", abort, { once: true });
				removeAbortListener = () =>
					externalSignal.removeEventListener("abort", abort);
			}
		}
		fetchOptions.signal = controller.signal;
		timeoutId = setTimeout(() => controller.abort(), timeoutMs);
	}

	try {
		return await fetch(url, { ...fetchOptions, method });
	} catch (error) {
		const details = nativeError
			? `CapacitorHttp: ${describeError(nativeError)}; fetch fallback: ${describeError(error)}`
			: describeError(error);
		throw new Error(
			`HTTP ${method} request failed for ${url} (HTTP status: unavailable): ${details}`,
			{ cause: error },
		);
	} finally {
		if (timeoutId !== undefined) clearTimeout(timeoutId);
		removeAbortListener?.();
	}
}

export async function httpRequest(url, options = {}) {
	const method = String(options.method || "GET").toUpperCase();
	const nativeRequest =
		method === "GET" ? CapacitorHttp?.get : CapacitorHttp?.request;
	const useCapacitorHttp =
		Capacitor.isNativePlatform() &&
		Capacitor.isPluginAvailable("CapacitorHttp") &&
		typeof nativeRequest === "function";

	if (!useCapacitorHttp) return fetchRequest(url, options, method);

	const nativeOptions = {
		url,
		method,
		headers: normalizeHeaders(options.headers),
		responseType: options.responseType || "text",
	};
	const timeout = options.timeout;
	if (options.connectTimeout !== undefined || timeout !== undefined) {
		nativeOptions.connectTimeout = options.connectTimeout ?? timeout;
	}
	if (options.readTimeout !== undefined || timeout !== undefined) {
		nativeOptions.readTimeout = options.readTimeout ?? timeout;
	}
	if (options.params) nativeOptions.params = options.params;
	if (options.body !== undefined) nativeOptions.data = options.body;

	try {
		const response = await nativeRequest(nativeOptions);
		return createNativeResponse(response, url);
	} catch (error) {
		return fetchRequest(url, options, method, error);
	}
}
