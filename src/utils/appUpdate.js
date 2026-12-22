import { Capacitor } from "@capacitor/core";
import { App as CapacitorApp } from "@capacitor/app";
import { httpRequest } from "../services/httpClient.js";

export const GITHUB_OWNER = "CodeNoKami";
export const GITHUB_REPO = "ledger-app";

export const FALLBACK_VERSION =
	typeof globalThis !== "undefined" && globalThis.__APP_VERSION__
		? String(globalThis.__APP_VERSION__)
		: "1.0.0";

export function isGitHubRepoConfigured() {
	return Boolean(
		GITHUB_OWNER &&
			GITHUB_REPO &&
			GITHUB_OWNER !== "YOUR_GITHUB_USERNAME" &&
			GITHUB_REPO !== "YOUR_REPO_NAME",
	);
}

export function normalizeVersion(raw = "") {
	return String(raw).trim().replace(/^v/i, "").split("-")[0];
}

export function compareSemver(a, b) {
	const pa = normalizeVersion(a)
		.split(".")
		.map((n) => parseInt(n, 10) || 0);
	const pb = normalizeVersion(b)
		.split(".")
		.map((n) => parseInt(n, 10) || 0);
	const len = Math.max(pa.length, pb.length, 3);

	for (let i = 0; i < len; i += 1) {
		const diff = (pa[i] || 0) - (pb[i] || 0);
		if (diff !== 0) return diff > 0 ? 1 : -1;
	}
	return 0;
}

export function formatFileSize(bytes) {
	const num = Number(bytes);
	if (!Number.isFinite(num) || num <= 0) return "";
	const mb = num / (1024 * 1024);
	return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(num / 1024)} KB`;
}

export async function getCurrentAppVersionInfo() {
	let version = FALLBACK_VERSION;
	let build = 0;

	if (Capacitor.isNativePlatform()) {
		const info = await CapacitorApp.getInfo();
		if (info?.version) {
			version = String(info.version);
		}
		if (info?.build) {
			build = parseInt(info.build, 10) || 0;
		}
	}

	return { version, build };
}

export async function fetchLatestReleaseMeta() {
	if (!isGitHubRepoConfigured()) return null;

	const cacheBust = `?t=${Date.now()}`;

	// 1. Primary: direct latest.json asset (avoids GitHub REST API rate limits)
	try {
		const manifestRes = await httpRequest(
			`https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest/download/latest.json${cacheBust}`,
			{ cache: "no-store" },
		);
		if (manifestRes.ok) {
			const manifest = await manifestRes.json();
			const version = normalizeVersion(
				manifest?.version || manifest?.tag || "",
			);
			if (version && manifest?.apkUrl) {
				return {
					latestVersion: version,
					versionCode: Number(manifest?.versionCode) || 0,
					downloadUrl: String(manifest.apkUrl),
					sha256: manifest?.sha256 ? String(manifest.sha256) : "",
					sizeBytes: Number(manifest?.sizeBytes) || 0,
					notes: manifest?.notes ? String(manifest.notes) : "",
				};
			}
		}
	} catch {
		// Fall through to GitHub REST API
	}

	// 2. Fallback: GitHub REST API (for releases without latest.json)
	const apiRes = await httpRequest(
		`https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
		{
			headers: {
				Accept: "application/vnd.github+json",
			},
		},
	);
	if (!apiRes.ok) return null;

	const data = await apiRes.json();
	const latestVersion = normalizeVersion(data?.tag_name || "");
	if (!latestVersion) return null;

	const apkAsset = Array.isArray(data.assets)
		? data.assets.find((asset) =>
				String(asset?.name || "")
					.toLowerCase()
					.endsWith(".apk"),
		  )
		: null;

	return {
		latestVersion,
		versionCode: 0,
		downloadUrl: apkAsset?.browser_download_url || data.html_url,
		sha256: "",
		sizeBytes: Number(apkAsset?.size) || 0,
		notes: "",
	};
}

export function isReleaseNewer(release, currentVersion, currentBuild = 0) {
	if (!release?.latestVersion) return false;
	const semverDiff = compareSemver(release.latestVersion, currentVersion);
	if (semverDiff > 0) return true;
	if (
		semverDiff === 0 &&
		currentBuild > 0 &&
		Number(release.versionCode) > currentBuild
	) {
		return true;
	}
	return false;
}
