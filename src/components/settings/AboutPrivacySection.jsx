import { useEffect, useState, useCallback, useRef } from "react";
import { createPortal } from "react-dom";
import {
  CalculatorIcon,
  Smartphone,
  Users,
  Sigma,
  HardDrive,
  History,
  BookOpen,
  Sparkles,
  ChevronRight,
  ChevronDown,
  RefreshCw,
  Download,
  RotateCcw,
} from "lucide-react";
import { haptic } from "../../utils/haptics";
import { useOverlayStack } from "../../utils/overlayStack";
import {
  applyOtaUpdate,
  checkForOtaUpdate,
  getOtaStatus,
  resetOtaToBuiltin,
} from "../../services/otaUpdate.js";
import { getDeveloperMode } from "../../utils/developerDiagnostics";
import {
  FALLBACK_VERSION,
  fetchLatestReleaseMeta,
  formatFileSize,
  getCurrentAppVersionInfo,
  isGitHubRepoConfigured,
  isReleaseNewer,
} from "../../utils/appUpdate";
import LoadingIndicator from "../LoadingIndicator";
import { useI18n } from "../../i18n";

export default function AboutPrivacySection({
  customersCount,
  entriesCount,
  onToast,
  onOpenUserGuide,
}) {
  const { t } = useI18n();
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [statusNote, setStatusNote] = useState("");
  const [availableUpdate, setAvailableUpdate] = useState(null);
  const [otaStatus, setOtaStatus] = useState(null);
  const [otaCheckResult, setOtaCheckResult] = useState(null);
  const [checkingOta, setCheckingOta] = useState(false);
  const [otaOperation, setOtaOperation] = useState(null);
  const otaOperationLockRef = useRef(false);
  const [otaProgress, setOtaProgress] = useState(null);
  const [bundleExpanded, setBundleExpanded] = useState(false);
  const [otaMessage, setOtaMessage] = useState("");
  const [otaDebug, setOtaDebug] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);
  const [versionInfo, setVersionInfo] = useState({
    version: FALLBACK_VERSION,
    build: "",
  });

  const notify = useCallback(
    (msg) => {
      setStatusNote(msg);
      onToast?.(msg);
    },
    [onToast],
  );

  useEffect(() => {
    let cancelled = false;

    const loadVersion = async () => {
      try {
        const info = await getCurrentAppVersionInfo();
        if (!cancelled && info) {
          setVersionInfo({
            version: info.version || FALLBACK_VERSION,
            build: info.build ? String(info.build) : "",
          });
        }
      } catch (error) {
        console.error("Failed to load app version:", error);
      }
    };

    loadVersion();

    return () => {
      cancelled = true;
    };
  }, []);

  useOverlayStack(confirmReset, () => setConfirmReset(false));

  useEffect(() => {
    let cancelled = false;
    getOtaStatus()
      .then((status) => {
        if (!cancelled) setOtaStatus(status);
      })
      .catch((error) => {
        if (!cancelled) {
          setOtaMessage(t("ota.statusReadFailed"));
          setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [t]);

  const formattedVersion = versionInfo.build
    ? `v${versionInfo.version} (${versionInfo.build})`
    : `v${versionInfo.version}`;

  const handleCheckForUpdates = async () => {
    if (checkingUpdate) return;
    await haptic("selection");

    if (!isGitHubRepoConfigured()) {
      notify(t("ota.githubConfig"));
      return;
    }

    setCheckingUpdate(true);
    setStatusNote("");

    try {
      const { version: currentVersion, build: currentBuild } =
        await getCurrentAppVersionInfo();

      setVersionInfo({
        version: currentVersion,
        build: currentBuild ? String(currentBuild) : versionInfo.build,
      });

      const release = await fetchLatestReleaseMeta();
      if (!release?.latestVersion) {
        notify(t("ota.githubUnavailable"));
        return;
      }

      if (!isReleaseNewer(release, currentVersion, currentBuild)) {
        notify(t("ota.upToDate", { version: currentVersion }));
        return;
      }

      setAvailableUpdate({
        currentVersion,
        latestVersion: release.latestVersion,
        versionCode: release.versionCode,
        downloadUrl: release.downloadUrl,
        sha256: release.sha256,
        sizeBytes: release.sizeBytes,
        notes: release.notes,
      });
    } catch {
      notify(t("ota.checkFailed"));
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleCancelUpdate = async () => {
    await haptic("light");
    setAvailableUpdate(null);
  };

  const handleConfirmUpdate = async () => {
    await haptic("medium");
    if (!availableUpdate?.downloadUrl) return;
    window.open(availableUpdate.downloadUrl, "_blank", "noopener,noreferrer");
    setAvailableUpdate(null);
  };
  useOverlayStack(Boolean(availableUpdate), handleCancelUpdate);

  const handleCheckForOtaUpdate = async () => {
    if (checkingOta) return;
    await haptic("selection");
    setCheckingOta(true);
    setOtaMessage("");
    setOtaDebug("");
    setOtaCheckResult(null);
    try {
      const result = await checkForOtaUpdate();
      setOtaCheckResult(result);
      setOtaDebug(
        result.debug ? JSON.stringify(result.debug, null, 2) : "",
      );
      if (result.status === "requires-apk-update") {
        setOtaMessage(
          t("ota.minNativeRequirement", {
            versionCode:
              result.debug?.manifest?.minNativeVersionCode ?? t("ota.newer"),
          }),
        );
      } else if (result.status === "update-available") {
        setOtaMessage(
          t("ota.updateAvailable", {
            version: result.latestVersion,
            notes: result.notes ? ` ${result.notes}` : "",
          }),
        );
      } else if (result.status === "update-pending") {
        setOtaMessage(
          t("ota.pending", { version: result.pendingVersion }),
        );
      } else if (result.status === "unsupported") {
        setOtaMessage(t("ota.unsupported"));
      } else {
        setOtaMessage(t("ota.noneAvailable"));
      }
    } catch (error) {
      setOtaCheckResult({ status: "check-failed" });
      setOtaMessage(t("ota.checkOtaFailed"));
      setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
    } finally {
      setCheckingOta(false);
      getOtaStatus()
        .then((status) => setOtaStatus(status))
        .catch((error) => {
          setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
        });
    }
  };

  const handleApplyOta = async () => {
    if (otaOperationLockRef.current) return;
    otaOperationLockRef.current = true;
    setOtaOperation("applying");
    setOtaMessage("");
    setOtaDebug("");
    try {
      await haptic("medium");
      const result = await applyOtaUpdate({ onProgress: setOtaProgress });
      setOtaCheckResult(null);
      setOtaMessage(t("ota.applied", { version: result.version }));
    } catch (error) {
      const minimumNativeVersionCode =
        otaCheckResult?.debug?.manifest?.minNativeVersionCode;
      setOtaMessage(
        error?.message?.includes("requires a newer APK") &&
          minimumNativeVersionCode
          ? t("ota.minNativeRequirement", {
              versionCode: minimumNativeVersionCode,
            })
          : error?.message || t("ota.applyFailed"),
      );
      setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
    } finally {
      otaOperationLockRef.current = false;
      setOtaOperation(null);
      setOtaProgress(null);
      getOtaStatus()
        .then((status) => setOtaStatus(status))
        .catch((error) => {
          setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
        });
    }
  };

  const handleConfirmResetOta = async () => {
    if (otaOperationLockRef.current) return;
    otaOperationLockRef.current = true;
    setOtaOperation("resetting");
    setConfirmReset(false);
    setOtaMessage("");
    try {
      await haptic("error");
      await resetOtaToBuiltin();
      setOtaMessage(t("ota.resetBuiltIn"));
    } catch (error) {
      setOtaMessage(error?.message || t("ota.resetFailed"));
      setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
    } finally {
      otaOperationLockRef.current = false;
      setOtaOperation(null);
      getOtaStatus()
        .then((status) => setOtaStatus(status))
        .catch((error) => {
          setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
        });
    }
  };

  const handleOpenApkReleases = () => {
    window.open(
      otaStatus?.apkReleaseUrl ||
        "https://github.com/CodeNoKami/ledger-app/releases",
      "_blank",
      "noopener,noreferrer",
    );
  };

  useEffect(() => {
    if (!availableUpdate) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setAvailableUpdate(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [availableUpdate]);

  const availableSizeLabel = availableUpdate
    ? formatFileSize(availableUpdate.sizeBytes)
    : "";
  const updateAvailable = otaCheckResult?.status === "update-available";
  const lastOtaCheckAt =
    otaStatus?.lastOtaCheckAt || otaCheckResult?.lastOtaCheckAt || "";
  const formattedLastOtaCheck =
    lastOtaCheckAt && Number.isFinite(Date.parse(lastOtaCheckAt))
      ? new Date(lastOtaCheckAt).toLocaleString()
      : t("ota.notChecked");

  return (
    <>
      <div className="ios-section-label">{t("ota.about")}</div>
      <div className="ios-group">
        <div className="ios-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-blue)" }}
            >
              <Smartphone size={16} />
            </span>
            <span
              className="ios-setting-title"
              data-setting-title="Application"
            >
              {t("ota.application")}
            </span>
          </div>
          <span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
            {t("ota.ledgerBuild")}
          </span>
        </div>

        <button
          type="button"
          className="ios-group-row ios-group-row--btn"
          onClick={async () => {
            await haptic("light");
            onOpenUserGuide?.();
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-pink)" }}
            >
              <BookOpen size={16} />
            </span>
            <span
              className="ios-setting-title"
              data-setting-title="User Guide"
            >
              {t("settings.setting.userGuide")}
            </span>
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.35rem",
            }}
          >
            <span className="about-version-badge tabular">
              {formattedVersion}
            </span>
            <ChevronRight size={16} className="about-row__chevron" />
          </div>
        </button>

        <button
          type="button"
          className="ios-group-row ios-group-row--btn"
          onClick={handleCheckForUpdates}
          disabled={checkingUpdate}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              minWidth: 0,
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-indigo)" }}
            >
              {checkingUpdate ? (
                <LoadingIndicator label={t("ota.checkingUpdates")} />
              ) : (
                <RefreshCw size={16} />
              )}
            </span>
            <div>
              <div
                className="ios-setting-title"
                data-setting-title="Check for Updates"
              >
                {checkingUpdate
                  ? t("ota.checking")
                  : t("ota.checkForUpdates")}
              </div>
              {statusNote && (
                <div className="ios-setting-desc tabular">{statusNote}</div>
              )}
            </div>
          </div>

          <ChevronRight size={16} className="about-row__chevron" />
        </button>

        <div className="ios-group-row ios-group-row--col">
          <div
            className="ios-group-row"
            style={{ width: "100%", padding: 0, borderBottom: 0 }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.65rem",
                minWidth: 0,
                flex: 1,
              }}
            >
              <span
                className="ios-icon"
                style={{ backgroundColor: "var(--ios-green)" }}
              >
                <Download size={16} />
              </span>
              <div style={{ minWidth: 0 }}>
                <div
                  className="ios-setting-title"
                  data-setting-title="Current Web Bundle"
                >
                  {t("ota.currentBundle")}
                </div>
                <div className="ios-setting-desc tabular">
                  {otaStatus?.supported === false
                    ? t("ota.androidOnly")
                    : otaStatus?.currentVersion
                      ? `v${otaStatus.currentVersion} · ${t(otaStatus.isOtaActive ? "ota.active" : "ota.builtIn")}${otaStatus.pendingVersion ? ` · v${otaStatus.pendingVersion} ${t("ota.queued")}` : ""}`
                      : t("ota.loadingVersion")}
                </div>
              </div>
            </div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.4rem",
              }}
            >
              {updateAvailable && (
                <button
                  type="button"
                  className="ios-pill-btn ios-pill-btn--tint"
                  style={{
                    minHeight: "2rem",
                    minWidth: "auto",
                    padding: "0 0.7rem",
                    fontSize: "0.78rem",
                  }}
                  onClick={handleApplyOta}
                  disabled={otaOperation !== null}
                >
                  {t("ota.update")}
                </button>
              )}
              <button
                type="button"
                className="ios-pill-btn"
                style={{ minHeight: "2rem", minWidth: "2rem", padding: "0" }}
                aria-label={
                  bundleExpanded
                    ? t("ota.collapseBundle")
                    : t("ota.expandBundle")
                }
                aria-expanded={bundleExpanded}
                onClick={() => setBundleExpanded((expanded) => !expanded)}
              >
                <ChevronDown
                  size={16}
                  style={{
                    transform: bundleExpanded ? "rotate(180deg)" : "none",
                    transition: "transform 180ms ease",
                  }}
                />
              </button>
            </div>
          </div>

          {otaProgress && (
            <div
              className="ios-setting-desc"
              role="status"
              style={{ width: "100%" }}
            >
              {otaProgress.phase === "downloading"
                ? t("ota.downloading", {
                    percent: Math.round(otaProgress.percent),
                  })
                : otaProgress.phase === "checking"
                  ? t("ota.checkingRequirements")
                  : otaProgress.phase === "waiting"
                    ? t("ota.waitingForWrites")
                    : t("ota.applying")}
              {otaProgress.phase === "downloading" && (
                <progress
                  value={otaProgress.percent}
                  max="100"
                  aria-label={t("ota.downloadProgress")}
                  style={{
                    display: "block",
                    width: "100%",
                    marginTop: "0.35rem",
                  }}
                />
              )}
            </div>
          )}

          {bundleExpanded && (
            <div
              style={{ display: "grid", gap: "0.35rem", width: "100%" }}
            >
              <div className="ios-setting-desc tabular">
                {t("ota.lastChecked", { date: formattedLastOtaCheck })}
              </div>
              <div className="ios-setting-desc tabular">
                {t("ota.manifestStatus")}{" "}
                {otaCheckResult?.manifestVersion
                  ? `v${otaCheckResult.manifestVersion} · ${
                      otaCheckResult.status === "update-available"
                        ? t("ota.webUpdateAvailable")
                        : otaCheckResult.status === "update-pending"
                          ? t("ota.alreadyQueued")
                          : otaCheckResult.status === "up-to-date"
                            ? t("ota.upToDateStatus")
                            : otaCheckResult.status === "requires-apk-update"
                              ? t("ota.requiresNewerApk")
                              : otaCheckResult.status
                    }`
                  : otaStatus?.supported === false
                    ? t("ota.androidOnly")
                    : otaCheckResult?.status === "check-failed"
                      ? t("ota.checkFailedStatus")
                    : t("ota.notChecked")}
              </div>
              <div className="ios-setting-desc">
                {t("ota.localDataUnaffected")}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="ios-group-row ios-group-row--btn"
          onClick={handleCheckForOtaUpdate}
          disabled={checkingOta || otaStatus?.supported === false}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
              minWidth: 0,
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-indigo)" }}
            >
              {checkingOta ? (
                <LoadingIndicator label={t("ota.checkingBugFix")} />
              ) : (
                <RefreshCw size={16} />
              )}
            </span>
            <div>
              <div
                className="ios-setting-title"
                data-setting-title="Check for Bug-Fix Update"
              >
                {checkingOta ? t("ota.checking") : t("ota.checkBugFix")}
              </div>
              {otaMessage && (
                <div className="ios-setting-desc">{otaMessage}</div>
              )}
            </div>
          </div>
          <ChevronRight size={16} className="about-row__chevron" />
        </button>

        {otaCheckResult?.status === "requires-apk-update" && (
          <button
            type="button"
            className="ios-group-row ios-group-row--btn"
            onClick={handleOpenApkReleases}
          >
            <span className="ios-setting-title">{t("ota.apkReleases")}</span>
            <ChevronRight size={16} className="about-row__chevron" />
          </button>
        )}

        {otaStatus?.supported && otaStatus.isOtaActive && (
          <button
            type="button"
            className="ios-group-row ios-group-row--btn"
            onClick={() => setConfirmReset(true)}
            disabled={otaOperation !== null}
          >
            <span className="about-row__left">
              <span
                className="ios-icon"
                style={{ backgroundColor: "var(--ios-orange)" }}
              >
                <RotateCcw size={16} />
              </span>
              <span className="ios-setting-title">{t("ota.resetToBuiltIn")}</span>
            </span>
            {otaOperation === "resetting" ? (
              <LoadingIndicator label={t("ota.resetting")} />
            ) : (
              <ChevronRight size={16} className="about-row__chevron" />
            )}
          </button>
        )}

        {getDeveloperMode() && otaDebug && (
          <pre
            className="ios-setting-desc"
            style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
          >
            {otaDebug}
          </pre>
        )}

        <div className="ios-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-purple)" }}
            >
              <Users size={16} />
            </span>
            <span
              className="ios-setting-title"
              data-setting-title="Saved Customers"
            >
              {t("settings.setting.savedCustomers")}
            </span>
          </div>
          <span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
            {customersCount}
          </span>
        </div>

        <div className="ios-group-row">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-teal)" }}
            >
              <CalculatorIcon size={16} />
            </span>
            <span
              className="ios-setting-title"
              data-setting-title="Calculation Entries"
            >
              {t("settings.setting.calculationEntries")}
            </span>
          </div>
          <span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
            {entriesCount}
          </span>
        </div>

        <div className="ios-group-row ios-group-row--col">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-orange)" }}
            >
              <Sigma size={16} />
            </span>
            <div
              className="ios-setting-title"
              data-setting-title="Calculation Formula"
            >
              {t("settings.setting.calculationFormula")}
            </div>
          </div>
          <div className="ios-setting-desc tabular ios-formula-box">
            <strong
              style={{
                color: "var(--ios-accent)",
              }}
            >
              2D
            </strong>{" "}
            Net Result = ((Morning + Evening) - Commission %) - ((Morning Win +
            Evening Win) × gameX) ± Advance
          </div>
          <div className="ios-setting-desc tabular ios-formula-box">
            <strong
              style={{
                color: "var(--ios-accent)",
              }}
            >
              3D
            </strong>{" "}
            Net Result = ((Sale - 3D Commission %) - ((Direct Win × directX3d) +
            (Round Win × roundX3d)))
          </div>
        </div>
      </div>

      <div className="ios-section-label">{t("ota.privacyPolicy")}</div>
      <div className="ios-group">
        <div className="ios-group-row ios-group-row--col">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-blue)" }}
            >
              <HardDrive size={16} />
            </span>
            <div
              className="ios-setting-title"
              data-setting-title="Local Storage Only"
            >
              {t("settings.setting.localStorage")}
            </div>
          </div>
          <div className="ios-setting-desc">
            {t("ota.localStorageOnly")}
          </div>
        </div>

        <div className="ios-group-row ios-group-row--col">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.65rem",
            }}
          >
            <span
              className="ios-icon"
              style={{ backgroundColor: "var(--ios-green)" }}
            >
              <History size={16} />
            </span>
            <div className="ios-setting-title">
              {t("ota.dataControl")}
            </div>
          </div>
          <div className="ios-setting-desc">
            {t("ota.editHistory")}
          </div>
        </div>
      </div>

      {confirmReset &&
        createPortal(
          <div
            className="ios-modal-backdrop is-open"
            onClick={() => {
              if (otaOperation !== null) return;
              haptic("light");
              setConfirmReset(false);
            }}
          >
            <div
              className="ios-modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-bundle-title"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="ios-modal__head">
                <h3 id="reset-bundle-title" className="ios-modal__title">
                  {t("ota.resetQuestion")}
                </h3>
                <p className="ios-modal__sub">
                  {t("ota.resetDescription")}
                </p>
              </div>
              <div className="ios-modal__body">
                <p className="ios-modal__confirm-text">
                  {t("ota.resetWarning")}
                </p>
              </div>
              <div className="ios-modal__foot">
                <button
                  type="button"
                  className="ios-modal__btn"
                  disabled={otaOperation !== null}
                  onClick={() => {
                    haptic("light");
                    setConfirmReset(false);
                  }}
                >
                  {t("ota.cancel")}
                </button>
                <button
                  type="button"
                  className="ios-modal__btn ios-modal__btn--danger"
                  disabled={otaOperation !== null}
                  onClick={handleConfirmResetOta}
                >
                  {otaOperation === "resetting"
                    ? t("ota.resetting")
                    : t("ota.resetBundle")}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {availableUpdate &&
        createPortal(
          <div
            className="about-modal-backdrop ios-glass-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-update-title"
          >
            <div
              className="about-modal-sheet ios-sheet-panel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="about-modal-grabber" aria-hidden="true" />

              <div className="about-modal-header">
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.7rem",
                  }}
                >
                  <span
                    className="ios-icon"
                    style={{ backgroundColor: "var(--ios-blue)" }}
                  >
                    <Sparkles size={16} />
                  </span>
                  <div>
                    <h3 id="manual-update-title" className="about-modal-title">
                      {t("ota.updateAvailableTitle")}
                    </h3>
                    <p className="about-modal-subtitle tabular">
                      v{availableUpdate.currentVersion} → v
                      {availableUpdate.latestVersion}
                      {availableSizeLabel ? ` · ${availableSizeLabel}` : ""}
                    </p>
                  </div>
                </div>
              </div>

              <div className="about-modal-body">
                <div className="about-info-card">
                  <div className="ios-setting-title">
                    {t("ota.releaseReady", {
                      version: availableUpdate.latestVersion,
                    })}
                  </div>
                  <p className="about-info-card__desc">
                    {t("ota.apkInstructions")}
                  </p>
                  {availableUpdate.notes && (
                    <p
                      className="about-info-card__desc"
                      style={{ marginTop: "0.45rem", opacity: 0.85 }}
                    >
                      {availableUpdate.notes}
                    </p>
                  )}
                </div>
              </div>

              <div className="ios-action-row ios-action-row--equal about-modal-actions">
                <button
                  type="button"
                  className="ios-pill-btn about-modal-done"
                  onClick={handleCancelUpdate}
                >
                  {t("ota.cancel")}
                </button>
                <button
                  type="button"
                  className="ios-pill-btn ios-pill-btn--tint about-modal-done"
                  onClick={handleConfirmUpdate}
                >
                  <Download size={15} />
                  {t("ota.manualUpdate")}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
