import { useEffect, useId, useMemo, useState } from "react";
import { haptic } from "../../utils/haptics";
import { useOverlayStack } from "../../utils/overlayStack";
import { getTodayISO, formatSlashDate } from "../../utils/ledgerCalc";
import { filterEntriesForExport } from "../../utils/backupLedger";
import CustomDatePicker from "../CustomDatePicker";
import IosSegmentedSlider from "../IosSegmentedSlider";
import IosSwitch from "../IosSwitch";
import LoadingIndicator from "../LoadingIndicator";
import { useI18n } from "../../i18n";

const MODE_3D_OPTIONS = [
  { value: "include", label: "2D + 3D" },
  { value: "exclude", label: "No 3D" },
  { value: "only", label: "3D Only" },
];

const EXPORT_RADIO_OPTIONS = [
  {
    value: "customers-only",
    label: "Customers Only",
    desc: "Export customer profiles only (no calculation entries)",
    requiresCustomer: true,
    disallows3dOnly: true,
  },
  {
    value: "today",
    label: "Export Today",
    desc: "Export today's calculation entries",
    requiresCustomer: false,
    disallows3dOnly: false,
  },
  {
    value: "date-range",
    label: "Export in Date Range",
    desc: "Export entries within a selected start and end date",
    requiresCustomer: false,
    disallows3dOnly: false,
  },
  {
    value: "all",
    label: "Export All",
    desc: "Export all calculation entries",
    requiresCustomer: false,
    disallows3dOnly: false,
  },
];

function ExportOptionsModalBody({
  customersCount = 0,
  entries = [],
  entries3d = [],
  submitting = false,
  onClose,
  onDone,
}) {
  const { t } = useI18n();
  const groupName = useId();
  const todayIso = useMemo(() => getTodayISO(), []);

  const [noCustomer, setNoCustomer] = useState(false);
  const [mode3d, setMode3d] = useState("include");
  const [selectedOption, setSelectedOption] = useState("all");
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  useOverlayStack(true, onClose);

  const handleToggleNoCustomer = async (e) => {
    const checked = e.target.checked;
    await haptic("light");
    setNoCustomer(checked);
    if (checked && selectedOption === "customers-only") {
      setSelectedOption("today");
    }
  };

  const handleChangeMode3d = async (nextMode) => {
    if (submitting || nextMode === mode3d) return;
    await haptic("light");
    setMode3d(nextMode);
    if (nextMode === "only" && selectedOption === "customers-only") {
      setSelectedOption("all");
    }
  };

  const handleSelectOption = async (opt) => {
    if (submitting) return;
    if (noCustomer && opt.requiresCustomer) return;
    if (mode3d === "only" && opt.disallows3dOnly) return;
    await haptic("selection");
    setSelectedOption(opt.value);
  };

  const previewCounts = useMemo(() => {
    const safeEntries = Array.isArray(entries) ? entries : [];
    const safeEntries3d = Array.isArray(entries3d) ? entries3d : [];

    const effectiveOption =
      (noCustomer || mode3d === "only") && selectedOption === "customers-only"
        ? "all"
        : selectedOption;

    const hasEntryScope = effectiveOption !== "customers-only";
    const include2d = hasEntryScope && mode3d !== "only";
    const include3d = hasEntryScope && mode3d !== "exclude";

    const matchedEntries = include2d
      ? filterEntriesForExport(safeEntries, {
          exportOption: effectiveOption,
          todayDate: todayIso,
          startDate,
          endDate,
        })
      : [];

    const matched3dEntries = include3d
      ? filterEntriesForExport(safeEntries3d, {
          exportOption: effectiveOption,
          todayDate: todayIso,
          startDate,
          endDate,
        })
      : [];

    return {
      customers: noCustomer ? 0 : Number(customersCount) || 0,
      entries: matchedEntries.length,
      entries3d: matched3dEntries.length,
      include2d,
      include3d,
      effectiveOption,
    };
  }, [
    noCustomer,
    mode3d,
    selectedOption,
    entries,
    entries3d,
    customersCount,
    todayIso,
    startDate,
    endDate,
  ]);

  const handleDone = async () => {
    if (submitting) return;
    await haptic("light");
    onDone?.({
      noCustomer,
      mode3d,
      exportOption: previewCounts.effectiveOption,
      todayDate: todayIso,
      startDate,
      endDate,
    });
  };

  return (
    <div
      className="ios-modal-backdrop is-open"
      onClick={() => {
        if (submitting) return;
        haptic("light");
        onClose?.();
      }}
    >
      <div
        className="ios-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t("security.exportJsonOptions")}
        style={{ maxWidth: "400px" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ios-modal__head">
          <h3 className="ios-modal__title">{t("security.exportJson")}</h3>
          <p className="ios-modal__sub">
            {t("security.exportOptionsDescription")}
          </p>
        </div>

        <div
          className="ios-modal__body"
          style={{ textAlign: "left", paddingTop: "0.75rem" }}
        >
          {/* 1. No Customer On/Off */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.75rem",
              padding: "0.65rem 0.75rem",
              borderRadius: "var(--ios-radius-item)",
              background: "var(--ios-fill-3)",
              border: "1px solid var(--ios-border)",
            }}
          >
            <div>
              <div className="ios-setting-title">{t("security.noCustomer")}</div>
              <div className="ios-setting-desc">
                {noCustomer
                  ? t("security.customerDataExcluded")
                  : t("security.customerDataIncluded")}
              </div>
            </div>

            <IosSwitch
              checked={noCustomer}
              onChange={handleToggleNoCustomer}
              disabled={submitting}
              ariaLabel={t("security.noCustomer")}
            />
          </div>

          {/* 2. 3D Inclusion Mode (2D + 3D / No 3D / 3D Only) */}
          <div
            style={{
              marginTop: "0.65rem",
              padding: "0.65rem 0.75rem",
              borderRadius: "var(--ios-radius-item)",
              background: "var(--ios-fill-3)",
              border: "1px solid var(--ios-border)",
            }}
          >
            <div style={{ marginBottom: "0.45rem" }}>
              <div className="ios-setting-title">{t("security.entries3d")}</div>
              <div className="ios-setting-desc">
                {mode3d === "only"
                  ? t("security.mode3dOnlyDescription")
                  : mode3d === "exclude"
                    ? t("security.modeNo3dDescription")
                    : t("security.mode2d3dDescription")}
              </div>
            </div>

            <IosSegmentedSlider
              ariaLabel={t("security.mode3d")}
              options={MODE_3D_OPTIONS.map((option) => ({
                ...option,
                label: t(`security.mode3d.${option.value}`),
              }))}
              value={mode3d}
              onChange={handleChangeMode3d}
            />
          </div>

          {/* 3. Radio Options (4 Options, 1 Selection) */}
          <div
            role="radiogroup"
            aria-label={t("security.exportOptions")}
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "0.45rem",
              marginTop: "0.75rem",
            }}
          >
            {EXPORT_RADIO_OPTIONS.map((opt) => {
              const isDisabled =
                submitting ||
                (noCustomer && opt.requiresCustomer) ||
                (mode3d === "only" && opt.disallows3dOnly);
              const isChecked = !isDisabled && selectedOption === opt.value;

              return (
                <label
                  key={opt.value}
                  onClick={() => handleSelectOption(opt)}
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "0.6rem",
                    padding: "0.6rem 0.75rem",
                    borderRadius: "var(--ios-radius-item)",
                    background: isChecked
                      ? "var(--ios-fill-2)"
                      : "var(--ios-fill-3)",
                    border: `1px solid ${
                      isChecked ? "var(--ios-accent)" : "var(--ios-border)"
                    }`,
                    opacity: isDisabled ? 0.42 : 1,
                    cursor: isDisabled ? "not-allowed" : "pointer",
                  }}
                >
                  <input
                    type="radio"
                    name={groupName}
                    value={opt.value}
                    checked={isChecked}
                    disabled={isDisabled}
                    onChange={() => {}}
                    style={{
                      border: isChecked
                        ? "1px solid var(--ios-accent)"
                        : "1px solid var(--ios-border)",
                      marginTop: "0.2rem",
                      accentColor: "var(--ios-accent)",
                      cursor: isDisabled ? "not-allowed" : "pointer",
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ios-setting-title">
                      {t(`security.exportScope.${opt.value}`)}
                    </div>
                    <div className="ios-setting-desc">
                      {opt.value === "today"
                        ? t("security.exportTodayDescription", {
                            date: formatSlashDate(todayIso),
                          })
                        : opt.value === "customers-only" &&
                            (noCustomer || mode3d === "only")
                          ? mode3d === "only"
                            ? t("security.unavailable3dOnly")
                            : t("security.disabledNoCustomer")
                          : t(`security.exportScopeDescription.${opt.value}`)}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>

          {/* Date Range Pickers when "date-range" is selected */}
          {selectedOption === "date-range" && (
            <div
              style={{
                display: "flex",
                gap: "0.55rem",
                marginTop: "0.65rem",
                padding: "0.65rem 0.75rem",
                borderRadius: "var(--ios-radius-item)",
                background: "var(--ios-fill-3)",
                border: "1px solid var(--ios-border)",
              }}
            >
              <div style={{ flex: 1 }}>
                <span
                  className="ios-cell-label"
                  style={{
                    display: "block",
                    marginBottom: "0.25rem",
                  }}
                >
                  {t("security.exportStartDate")}
                </span>
                <CustomDatePicker
                  ariaLabel={t("security.exportStartDate")}
                  value={startDate}
                  fullWidth
                  disabled={submitting}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div style={{ flex: 1 }}>
                <span
                  className="ios-cell-label"
                  style={{
                    display: "block",
                    marginBottom: "0.25rem",
                  }}
                >
                  {t("security.exportEndDate")}
                </span>
                <CustomDatePicker
                  ariaLabel={t("security.exportEndDate")}
                  value={endDate}
                  fullWidth
                  disabled={submitting}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* Selection Summary Preview */}
          <div
            className="ios-calc-sub tabular"
            style={{
              marginTop: "0.65rem",
              textAlign: "center",
            }}
          >
            {t("security.willExport")}{" "}
            <strong style={{ color: "var(--ios-accent)" }}>
              {previewCounts.customers}
            </strong>{" "}
            {t(
              previewCounts.customers === 1
                ? "security.customerOne"
                : "security.customerMany",
            )}
            {previewCounts.include2d && (
              <>
                {" · "}
                <strong style={{ color: "var(--ios-accent)" }}>
                  {previewCounts.entries}
                </strong>{" "}
                {t(
                  previewCounts.entries === 1
                    ? "security.entry2dOne"
                    : "security.entry2dMany",
                )}
              </>
            )}
            {previewCounts.include3d && (
              <>
                {" · "}
                <strong style={{ color: "var(--ios-accent)" }}>
                  {previewCounts.entries3d}
                </strong>{" "}
                {t(
                  previewCounts.entries3d === 1
                    ? "security.entry3dOne"
                    : "security.entry3dMany",
                )}
              </>
            )}
          </div>
        </div>

<p
            style={{
              marginTop: "0.75rem",
              fontSize: "0.8rem",
              lineHeight: 1.4,
              opacity: 0.8,
            }}
          >
            {t("security.exportWarning")}
          </p>

          <div className="ios-modal__foot">
            <button
              type="button"
              className="ios-modal__btn"
              style={{ color: "var(--ios-red)" }}
              disabled={submitting}
              onClick={() => {
                haptic("light");
                onClose?.();
              }}
            >
              {t("security.cancel")}
            </button>
          <button
            type="button"
            className="ios-modal__btn ios-modal__btn--primary"
            disabled={submitting}
            onClick={handleDone}
          >
            {submitting ? (
              <>
                <LoadingIndicator label={t("security.exporting")} />
                <span>{t("security.exporting")}</span>
              </>
            ) : (
              t("security.done")
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ExportOptionsModal({ open, modalKey, ...props }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !props.submitting) {
        haptic("light");
        props.onClose?.();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, props]);

  if (!open) return null;
  return <ExportOptionsModalBody key={modalKey} {...props} />;
}
