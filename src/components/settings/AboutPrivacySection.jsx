import { useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  CalculatorIcon,
  Smartphone,
  Users,
  Sigma,
  HardDrive,
  History,
  Sparkles,
  ChevronRight,
  RefreshCw,
  Download,
  X,
  SlidersHorizontal,
  CalendarDays,
  ShieldCheck,
  DatabaseBackup,
  RotateCcw,
} from "lucide-react";
import { haptic } from "../../utils/haptics";
import {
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

const WHATS_NEW_RELEASE = {
  date: "December 2026",
  items: [
    {
      icon: SlidersHorizontal,
      color: "var(--ios-blue)",
      title: "Fluid Draggable iOS Controls",
      desc: "Slide across the floating bottom bar, switches, and lock delay slider with smooth spring motion.",
    },
    {
      icon: CalendarDays,
      color: "var(--ios-orange)",
      title: "SET Holiday Calendar & Quick List",
      desc: "Pick holidays directly on the calendar or paste bulk D/M/YYYY dates in seconds.",
    },
    {
      icon: ShieldCheck,
      color: "var(--ios-purple)",
      title: "Biometric App Lock",
      desc: "Protect records with fingerprint/PIN authentication and customizable background delay.",
    },
    {
      icon: DatabaseBackup,
      color: "var(--ios-teal)",
      title: "Full JSON Backup & Restore",
      desc: "Export and restore customers and calculation entries locally anytime.",
    },
  ],
};

export default function AboutPrivacySection({
  customersCount,
  entriesCount,
  onToast,
}) {
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [statusNote, setStatusNote] = useState("");
  const [availableUpdate, setAvailableUpdate] = useState(null);
  const [otaStatus, setOtaStatus] = useState(null);
  const [otaCheckResult, setOtaCheckResult] = useState(null);
  const [checkingOta, setCheckingOta] = useState(false);
  const [otaMessage, setOtaMessage] = useState("");
  const [otaDebug, setOtaDebug] = useState("");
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

  useEffect(() => {
    let cancelled = false;
    getOtaStatus()
      .then((status) => {
        if (!cancelled) setOtaStatus(status);
      })
      .catch((error) => {
        if (!cancelled) {
          setOtaMessage("Could not read the current bundle status.");
          setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const formattedVersion = versionInfo.build
    ? `v${versionInfo.version} (${versionInfo.build})`
    : `v${versionInfo.version}`;

  const handleCheckForUpdates = async () => {
    if (checkingUpdate) return;
    await haptic("selection");

    if (!isGitHubRepoConfigured()) {
      notify("Configure GitHub owner and repo first");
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
        notify("Could not reach GitHub Releases");
        return;
      }

      if (!isReleaseNewer(release, currentVersion, currentBuild)) {
        notify(`Up to date (v${currentVersion})`);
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
      notify("Check failed — offline or network error");
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleOpenWhatsNew = async () => {
    await haptic("light");
    setWhatsNewOpen(true);
  };

  const handleCloseWhatsNew = async () => {
    await haptic("light");
    setWhatsNewOpen(false);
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
          "This fix needs a newer APK. Install the latest app version, then check again.",
        );
      } else if (result.status === "update-queued") {
        setOtaMessage(
          `v${result.latestVersion} is downloaded and will apply when the app restarts or moves to the background.${result.notes ? ` ${result.notes}` : ""}`,
        );
      } else if (result.status === "update-pending") {
        setOtaMessage(
          `v${result.pendingVersion} is queued and will apply when the app restarts or moves to the background.`,
        );
      } else if (result.status === "unsupported") {
        setOtaMessage("Bug-fix updates are available in the Android app.");
      } else {
        setOtaMessage("No bug-fix update is available.");
      }
    } catch (error) {
      setOtaMessage("Could not check for bug-fix updates. Try again when online.");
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

  const handleResetOta = async () => {
    if (
      !window.confirm(
        "Reset to the built-in app bundle? The app will reload.",
      )
    ) {
      return;
    }
    try {
      await resetOtaToBuiltin();
    } catch (error) {
      setOtaMessage("Could not reset the app bundle.");
      setOtaDebug(error instanceof Error ? error.stack || error.message : String(error));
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
    if (!whatsNewOpen && !availableUpdate) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        setWhatsNewOpen(false);
        setAvailableUpdate(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [whatsNewOpen, availableUpdate]);

  const availableSizeLabel = availableUpdate
    ? formatFileSize(availableUpdate.sizeBytes)
    : "";

  return (
    <>
      <div className="ios-section-label">About</div>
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
              Application
            </span>
          </div>
          <span className="ios-calc-sub tabular" style={{ marginTop: 0 }}>
            Ledger HIG (React + Capacitor)
          </span>
        </div>

        <button
          type="button"
          className="ios-group-row ios-group-row--btn"
          onClick={handleOpenWhatsNew}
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
              <Sparkles size={16} />
            </span>
            <span
              className="ios-setting-title"
              data-setting-title="What's New"
            >
              What&apos;s New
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
                <LoadingIndicator label="Checking for updates" />
              ) : (
                <RefreshCw size={16} />
              )}
            </span>
            <div>
              <div
                className="ios-setting-title"
                data-setting-title="Check for Updates"
              >
                {checkingUpdate ? "Checking..." : "Check for Updates"}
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
              <Download size={16} />
            </span>
            <div>
              <div className="ios-setting-title">Current Web Bundle</div>
              <div className="ios-setting-desc tabular">
                {otaStatus?.supported === false
                  ? "Android app only"
                  : otaStatus?.currentVersion
                    ? `v${otaStatus.currentVersion} · ${otaStatus.isOtaActive ? "OTA active" : "Built-in"}${otaStatus.pendingVersion ? ` · v${otaStatus.pendingVersion} queued` : ""}`
                    : "Loading bundle version..."}
              </div>
              {otaStatus?.lastOtaCheckAt && (
                <div className="ios-setting-desc tabular">
                  Last checked {new Date(otaStatus.lastOtaCheckAt).toLocaleString()}
                </div>
              )}
              {otaCheckResult?.manifestVersion && (
                <div className="ios-setting-desc tabular">
                  Manifest v{otaCheckResult.manifestVersion}
                  {otaCheckResult.status === "update-queued"
                    ? " · queued"
                    : otaCheckResult.status === "update-pending"
                      ? " · already queued"
                      : otaCheckResult.status === "up-to-date"
                        ? " · no newer bundle"
                        : otaCheckResult.status === "requires-apk-update"
                          ? " · requires newer APK"
                          : ""}
                </div>
              )}
            </div>
          </div>
          <div className="ios-setting-desc">
            Manual web-bundle updates do not change local records or Google Drive data.
          </div>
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
                <LoadingIndicator label="Checking for bug-fix updates" />
              ) : (
                <RefreshCw size={16} />
              )}
            </span>
            <div>
              <div className="ios-setting-title">
                {checkingOta ? "Checking..." : "Check for Bug-Fix Update"}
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
            <span className="ios-setting-title">Open APK Releases</span>
            <ChevronRight size={16} className="about-row__chevron" />
          </button>
        )}

        {otaStatus?.supported && otaStatus.isOtaActive && (
          <button
            type="button"
            className="ios-group-row ios-group-row--btn"
            onClick={handleResetOta}
          >
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.65rem",
              }}
            >
              <RotateCcw size={16} />
              <span className="ios-setting-title">Reset to Built-in Bundle</span>
            </span>
            <ChevronRight size={16} className="about-row__chevron" />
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
              Saved Customers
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
              Calculation Entries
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
              Calculation Formula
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

      <div className="ios-section-label">Privacy and Policy</div>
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
              Local Storage Only
            </div>
          </div>
          <div className="ios-setting-desc">
            All customer profiles, calculation entries, and appearance
            preferences are stored locally on your device. No data is uploaded
            to an external server.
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
              Data Control &amp; Edit History
            </div>
          </div>
          <div className="ios-setting-desc">
            Editing a past calculation preserves its original date and records
            an &quot;Edit&quot; badge with an &quot;Edit at&quot; timestamp.
          </div>
        </div>
      </div>

      {whatsNewOpen &&
        createPortal(
          <div
            className="about-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="whats-new-title"
            onClick={handleCloseWhatsNew}
          >
            <div
              className="about-modal-sheet"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="about-modal-grabber" aria-hidden="true" />

              <div className="about-modal-header">
                <div>
                  <h3 id="whats-new-title" className="about-modal-title">
                    What&apos;s New
                  </h3>
                  <p className="about-modal-subtitle tabular">
                    Ledger HIG • {formattedVersion} ({WHATS_NEW_RELEASE.date})
                  </p>
                </div>

                <button
                  type="button"
                  className="about-modal-close"
                  aria-label="Close"
                  onClick={handleCloseWhatsNew}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="about-feature-list">
                {WHATS_NEW_RELEASE.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} className="about-feature-item">
                      <span
                        className="ios-icon about-feature-item__icon"
                        style={{ backgroundColor: item.color }}
                      >
                        <Icon size={16} />
                      </span>
                      <div className="about-feature-item__text">
                        <div className="ios-setting-title">{item.title}</div>
                        <div className="ios-setting-desc">{item.desc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                className="ios-pill-btn ios-pill-btn--tint about-modal-done"
                onClick={handleCloseWhatsNew}
              >
                Done
              </button>
            </div>
          </div>,
          document.body,
        )}

      {availableUpdate &&
        createPortal(
          <div
            className="about-modal-backdrop"
            role="dialog"
            aria-modal="true"
            aria-labelledby="manual-update-title"
          >
            <div
              className="about-modal-sheet"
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
                      Update Available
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
                    Release v{availableUpdate.latestVersion} is ready
                  </div>
                  <p className="about-info-card__desc">
                    Download the new APK to update your app. Local records stay
                    on your device, but exporting a JSON backup first is always
                    recommended.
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

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "0.6rem",
                  marginTop: "1.05rem",
                }}
              >
                <button
                  type="button"
                  className="ios-pill-btn about-modal-done"
                  style={{ marginTop: 0 }}
                  onClick={handleCancelUpdate}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="ios-pill-btn ios-pill-btn--tint about-modal-done"
                  style={{
                    marginTop: 0,
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.35rem",
                  }}
                  onClick={handleConfirmUpdate}
                >
                  <Download size={15} />
                  Update
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
