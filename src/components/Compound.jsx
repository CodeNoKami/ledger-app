import { useEffect, useMemo, useRef, useState } from "react";
import { Calendar, Users, Sigma, Copy, Check, Share2 } from "lucide-react";
import { Share } from "@capacitor/share";
import {
  calculateEntry,
  formatNumber,
  formatSlashDate,
  roundNearest100,
} from "../utils/ledgerCalc";
import {
  getStartWeekMarker,
  getFallbackWeekStartDate,
  resolveDefaultCompoundStartDate,
} from "../utils/startWeekMarker";
import { haptic } from "../utils/haptics";
import { getPageSlice } from "../utils/pagination";
import sortCustomers from "../utils/sortCustomers";
import Card from "./Card";
import CustomDatePicker from "./CustomDatePicker";
import PaginationBar from "./PaginationBar";
import { useI18n } from "../i18n";

const COPY_FEEDBACK_MS = 1500; // Duration for which the "Copied" feedback is shown
const PAGE_SIZE = 10;

function getDefaultWeekRange(markerDate) {
  const now = new Date();
  const end = new Date(now);
  const year = end.getFullYear();
  const month = String(end.getMonth() + 1).padStart(2, "0");
  const day = String(end.getDate()).padStart(2, "0");
  const endIso = `${year}-${month}-${day}`;

  const fallbackStart = getFallbackWeekStartDate(6);
  return {
    startDate: resolveDefaultCompoundStartDate(markerDate, fallbackStart),
    endDate: endIso,
  };
}

// 5/12/2026 to 10/12/2026 format
function formatShortSlashDate(isoDate) {
  if (!isoDate) return "—";
  const parts = String(isoDate).slice(0, 10).split("-");
  if (parts.length !== 3) return formatSlashDate(isoDate);
  const [year, month, day] = parts;
  return `${Number(day)}/${Number(month)}/${year}`;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
}

export default function Compound({
  customers = [],
  entries = [],
  entries3d = [],
  settlements = [],
  entryEditLockDuration,
  thermalPrinterEnabled = false,
  startWeekMarker,
  isScrolled,
  onCopySuccess,
  onEditEntry,
  onDeleteEntry,
  onRecordPayment,
  onDeletePayment,
}) {
  const { t } = useI18n();
  const effectiveMarker =
    startWeekMarker !== undefined ? startWeekMarker : getStartWeekMarker();
  const defaultRange = useMemo(
    () => getDefaultWeekRange(effectiveMarker),
    [effectiveMarker],
  );
  const [startDate, setStartDate] = useState(defaultRange.startDate);
  const [prevDefaultStartDate, setPrevDefaultStartDate] = useState(
    defaultRange.startDate,
  );
  const [endDate, setEndDate] = useState(defaultRange.endDate);

  if (defaultRange.startDate !== prevDefaultStartDate) {
    setPrevDefaultStartDate(defaultRange.startDate);
    setStartDate(defaultRange.startDate);
  }

  const [selectedCustomerId, setSelectedCustomerId] = useState(() =>
    customers[0]?.id ? String(customers[0].id) : "",
  );
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const triggerCopyAnimation = () => {
    setCopied(true);
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopied(false);
      copyTimerRef.current = null;
    }, COPY_FEEDBACK_MS);
  };

  const sortedCustomers = sortCustomers(customers);

  // Customer list ထဲမှာ ID မရှိရင် customerName ကနေ fallback options ထုတ်ပေးမယ်
  const customerOptions = useMemo(() => {
    if (Array.isArray(customers) && customers.length > 0) {
      return sortedCustomers.map((c) => ({
        id: String(c.id),
        name: c.name || t("compound.unnamed"),
      }));
    }

    const seen = new Map();
    (Array.isArray(entries) ? entries : []).forEach((item) => {
      const key = String(item.customerId || item.customerName || "").trim();
      if (key && !seen.has(key)) {
        seen.set(key, {
          id: key,
          name: item.customerName || key,
        });
      }
    });
    return Array.from(seen.values());
  }, [customers, entries, sortedCustomers, t]);

  const effectiveCustomerId = useMemo(() => {
    if (!customerOptions.length) return "";
    const exists = customerOptions.some(
      (c) => String(c.id) === String(selectedCustomerId),
    );
    return exists ? String(selectedCustomerId) : String(customerOptions[0].id);
  }, [customerOptions, selectedCustomerId]);

  const selectedCustomer = useMemo(
    () =>
      customerOptions.find(
        (c) => String(c.id) === String(effectiveCustomerId),
      ) || null,
    [customerOptions, effectiveCustomerId],
  );

  const [currentPage, setCurrentPage] = useState(1);
  const [filterSignature, setFilterSignature] = useState(
    `${effectiveCustomerId}|${startDate || ""}|${endDate || ""}`,
  );

  const nextFilterSignature = `${effectiveCustomerId}|${startDate || ""}|${
    endDate || ""
  }`;
  if (nextFilterSignature !== filterSignature) {
    setFilterSignature(nextFilterSignature);
    setCurrentPage(1);
  }

  const filteredEntries = useMemo(() => {
    if (!effectiveCustomerId) return [];

    const minDate =
      startDate && endDate && startDate > endDate ? endDate : startDate;
    const maxDate =
      startDate && endDate && startDate > endDate ? startDate : endDate;

    return (Array.isArray(entries) ? entries : [])
      .filter((item) => {
        const sameById =
          String(item.customerId || "") === String(effectiveCustomerId);
        const sameByName =
          selectedCustomer &&
          String(item.customerName || "")
            .trim()
            .toLowerCase() ===
            String(selectedCustomer.name || "")
              .trim()
              .toLowerCase();

        if (!sameById && !sameByName) return false;

        const entryDate = String(item.originalDate || "").slice(0, 10);
        if (!entryDate) return false;
        if (minDate && entryDate < minDate) return false;
        if (maxDate && entryDate > maxDate) return false;

        return true;
      })
      .sort(
        (a, b) =>
          (b.originalDate || "").localeCompare(a.originalDate || "") ||
          (b.createdAt || "").localeCompare(a.createdAt || ""),
      );
  }, [entries, effectiveCustomerId, selectedCustomer, startDate, endDate]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / PAGE_SIZE));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedEntries = useMemo(() => {
    const { startIndex, endIndex } = getPageSlice(
      filteredEntries.length,
      safePage,
      PAGE_SIZE,
    );
    return filteredEntries.slice(startIndex, endIndex);
  }, [filteredEntries, safePage]);

  const goToPage = async (nextPage) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    if (clamped === safePage) return;
    setCurrentPage(clamped);
  };

  // Card ပေါ်က တွက်ချက်မှု (Advance ထည့်တွက်သည်)
  const weeklySummary = useMemo(() => {
    const stats = filteredEntries.reduce(
      (acc, item) => {
        acc.count += 1;
        acc.morning += Number(item.morning) || 0;
        acc.evening += Number(item.evening) || 0;
        acc.morningWin += Number(item.morningWin) || 0;
        acc.eveningWin += Number(item.eveningWin) || 0;
        acc.advance += Number(item.advance) || 0;
        const calculated = calculateEntry(item);
        acc.rawNetTotal += calculated.rawResult + (Number(item.advance) || 0);
        acc.afterCommission += roundNearest100(calculated.step2);
        acc.prizePool += calculated.step1;
        return acc;
      },
      {
        count: 0,
        morning: 0,
        evening: 0,
        morningWin: 0,
        eveningWin: 0,
        advance: 0,
        rawNetTotal: 0,
        afterCommission: 0,
        prizePool: 0,
      },
    );

    const { rawNetTotal, ...summary } = stats;
    const netTotal = roundNearest100(rawNetTotal);
    return {
      ...summary,
      netTotal,
      sign: netTotal > 0 ? "+" : netTotal < 0 ? "-" : "",
    };
  }, [filteredEntries]);

  const allCustomersWeeklyNetTotal = useMemo(() => {
    const minDate =
      startDate && endDate && startDate > endDate ? endDate : startDate;
    const maxDate =
      startDate && endDate && startDate > endDate ? startDate : endDate;
    const rawNetTotal = (Array.isArray(entries) ? entries : []).reduce(
      (total, item) => {
        const entryDate = String(item.originalDate || "").slice(0, 10);
        if (!entryDate || (minDate && entryDate < minDate) || (maxDate && entryDate > maxDate)) {
          return total;
        }
        const calculated = calculateEntry(item);
        return total + calculated.rawResult + (Number(item.advance) || 0);
      },
      0,
    );
    return roundNearest100(rawNetTotal);
  }, [entries, startDate, endDate]);

  // Copy / Share အတွက်သာ Advance မပါဘဲ စာသားတည်ဆောက်ခြင်း
  const shareSummaryText = useMemo(() => {
    const rangeText = `${formatShortSlashDate(
      startDate,
    )} to ${formatShortSlashDate(endDate)}`;
    const morningLine = `${Number(weeklySummary.morning) || 0} ( ${
      Number(weeklySummary.morningWin) || 0
    } )`;
    const eveningLine = `${Number(weeklySummary.evening) || 0} ( ${
      Number(weeklySummary.eveningWin) || 0
    } )`;

    const totalVal = Number(weeklySummary.netTotal) || 0;
    const prefix = totalVal < 0 ? "u+" : "u-";
    const absAmount = Math.abs(totalVal);
    const advanceVal = Number(weeklySummary.advance) || 0;

    const advanceLine = advanceVal > 0 ? `Advance ${advanceVal}` : null;

    return [
      rangeText,
      morningLine,
      eveningLine,
      advanceLine,
      `Total ${prefix} ${absAmount}`,
    ]
      .filter(Boolean)
      .join("\n");
  }, [
    startDate,
    endDate,
    weeklySummary.morning,
    weeklySummary.morningWin,
    weeklySummary.evening,
    weeklySummary.eveningWin,
    weeklySummary.netTotal,
    weeklySummary.advance,
  ]);

  const handleCopySummary = async () => {
    try {
      await copyTextToClipboard(shareSummaryText);
      triggerCopyAnimation();
      await haptic("light");
      onCopySuccess?.(t("compound.copiedSummary"));
    } catch (error) {
      console.error("Failed to copy compound summary:", error);
      onCopySuccess?.(t("compound.copyFailed"));
    }
  };

  const handleShareSummary = async () => {
    try {
      await haptic("selection");
      await Share.share({
        title: selectedCustomer
          ? `${selectedCustomer.name} Compound Summary`
          : t("compound.shareTitle"),
        text: shareSummaryText,
        dialogTitle: t("compound.shareSummary"),
      });
    } catch (error) {
      if (
        String(error?.message || "")
          .toLowerCase()
          .includes("cancel")
      ) {
        return;
      }
      try {
        await copyTextToClipboard(shareSummaryText);
        triggerCopyAnimation();
        await haptic("light");
        onCopySuccess?.(t("compound.sharedToClipboard"));
      } catch {
        onCopySuccess?.(t("compound.shareFailed"));
      }
    }
  };

  const weeklyCompoundTotal = selectedCustomer
    ? weeklySummary.netTotal
    : allCustomersWeeklyNetTotal;
  const isPos = weeklyCompoundTotal > 0;
  const isNeg = weeklyCompoundTotal < 0;
  const allCustomersIsPos = allCustomersWeeklyNetTotal > 0;
  const allCustomersIsNeg = allCustomersWeeklyNetTotal < 0;

  return (
    <>
      <h1 className={`lg-large-title lg-navigation-title--large ${isScrolled ? "is-scrolled" : ""}`}>
        {t("nav.tab.compound")}
      </h1>

      {/* Date Range & Customer Filter */}
      <div className="lg-group">
        <div className="lg-group-row" style={{ gap: "0.65rem" }}>
          <div style={{ flex: 1 }}>
            <label
              htmlFor="compoundStartDate"
              className="lg-cell-label"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.3rem",
                marginBottom: "0.3rem",
              }}
            >
              <Calendar size={13} />
              <span>{t("compound.startDate")}</span>
            </label>
            <CustomDatePicker
              id="compoundStartDate"
              ariaLabel={t("compound.startDate")}
              value={startDate}
              entries={entries}
              entries3d={entries3d}
              fullWidth
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>

          <div style={{ flex: 1 }}>
            <label
              htmlFor="compoundEndDate"
              className="lg-cell-label"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.3rem",
                marginBottom: "0.3rem",
              }}
            >
              <Calendar size={13} />
              <span>{t("compound.endDate")}</span>
            </label>
            <CustomDatePicker
              id="compoundEndDate"
              ariaLabel={t("compound.endDate")}
              value={endDate}
              entries={entries}
              entries3d={entries3d}
              fullWidth
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
        </div>

        <div className="lg-group-row lg-group-row--col">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
              gap: "0.5rem",
              marginBottom: "0.45rem",
            }}
          >
            <span
              className="lg-cell-label"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
              }}
            >
              <Users size={13} />
              <span>{t("compound.customerFilter")}</span>
            </span>
            <span className="lg-calc-sub tabular" style={{ marginTop: 0 }}>
              {customerOptions.length}{" "}
              {t(customerOptions.length === 1 ? "compound.customer" : "compound.customers")}
            </span>
          </div>

          {customerOptions.length === 0 ? (
            <div className="lg-calc-sub">{t("compound.noCustomers")}</div>
          ) : (
            <>
              <div
                style={{
                  width: "100%",
                  display: "flex",
                  flexWrap: "nowrap",
                  gap: "0.4rem",
                  marginTop: "0.55rem",
                  overflowX: "auto",
                }}
              >
                {customerOptions.map((c) => {
                  const active = String(c.id) === String(effectiveCustomerId);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`lg-chip ${active ? "is-active" : ""}`}
                      onClick={() => setSelectedCustomerId(String(c.id))}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      <article className="lg-group" aria-label={t("compound.allCustomersWeeklyTotal")}>
        <div className="lg-calc-foot">
          <div>
            <div className="lg-cell-label">
              {t("compound.allCustomersWeeklyTotal")}
            </div>
            <div
              className={`lg-result-amount tabular ${
                allCustomersIsPos ? "lg-pos" : allCustomersIsNeg ? "lg-neg" : ""
              }`}
            >
              {allCustomersIsPos ? "+" : ""}
              {formatNumber(allCustomersWeeklyNetTotal)}
            </div>
          </div>
        </div>
      </article>

      {/* Weekly Summary Box */}
      <article
        className="lg-group"
        style={{ border: "1px solid var(--lg-border)" }}
      >
        <div className="lg-calc-head">
          <div>
            <div
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "0.5rem",
                marginBottom: "0.3rem",
              }}
            >
              <h2
                className="lg-calc-name"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.4rem",
                }}
              >
                <span
                  className="lg-icon"
                  style={{ backgroundColor: "var(--lg-orange)" }}
                >
                  <Sigma size={16} />
                </span>

                <span>
                  {t("compound.weeklySummary")}
                </span>
              </h2>
              <span className="lg-calc-sub tabular" style={{ marginTop: 0 }}>
                {t("compound.summary")}
              </span>
            </div>
            <div className="lg-calc-sub tabular">
              {startDate ? formatSlashDate(startDate) : "—"} –{" "}
              {endDate ? formatSlashDate(endDate) : "—"}
              <span className="lg-calc-meta-separator"> </span>
              {weeklySummary.count}{" "}
              {t(weeklySummary.count === 1 ? "compound.card" : "compound.cards")}
            </div>
          </div>
        </div>

        <div className="lg-calc-grid tabular">
          <div className="lg-calc-cell">
            <div className="lg-cell-label">{t("compound.totalMSellESell")}</div>
            <div className="lg-cell-value">
              {formatNumber(weeklySummary.morning)} /{" "}
              {formatNumber(weeklySummary.evening)}
            </div>
          </div>

          <div className="lg-calc-cell">
            <div className="lg-cell-label">{t("compound.totalMWinEWin")}</div>
            <div className="lg-cell-value">
              {formatNumber(weeklySummary.morningWin)} /{" "}
              {formatNumber(weeklySummary.eveningWin)}
            </div>
          </div>

          <div className="lg-calc-cell">
            <div className="lg-cell-label">{t("compound.totalAdvance")}</div>
            <div className="lg-cell-value">
              {formatNumber(weeklySummary.advance)}
            </div>
          </div>

          <div className="lg-calc-cell">
            <div className="lg-cell-label">{t("compound.netSign")}</div>
            <div className="lg-cell-value">
              {weeklySummary.sign}
              {formatNumber(Math.abs(weeklySummary.netTotal))}
            </div>
          </div>

          <div className="lg-calc-cell">
            <div className="lg-cell-label">{t("compound.afterCommission")}</div>
            <div className="lg-cell-value">
              {formatNumber(weeklySummary.afterCommission)}
            </div>
          </div>

          <div className="lg-calc-cell">
            <div className="lg-cell-label">{t("compound.weeklyWin")}</div>
            <div className="lg-cell-value">
              {formatNumber(weeklySummary.prizePool)}
            </div>
          </div>
        </div>

        <div className="lg-calc-foot">
          <div>
            <div className="lg-cell-label">{t("compound.weeklyTotal")}</div>
            <div
              className={`lg-result-amount tabular ${
                isPos ? "lg-pos" : isNeg ? "lg-neg" : ""
              }`}
            >
              {isPos ? "+" : ""}
              {formatNumber(weeklyCompoundTotal)}
            </div>
          </div>

          <div className="lg-calc-actions">
            <button
              type="button"
              className={`lg-pill-btn lg-pill-btn--tint lg-copy-btn ${
                copied ? "is-copied" : ""
              }`}
              onClick={handleCopySummary}
              aria-label={
                t(copied ? "compound.copiedSummary" : "compound.copySummary")
              }
            >
              <span
                className="lg-copy-icon-wrap"
                key={copied ? "check" : "copy"}
              >
                {copied ? (
                  <Check size={14} strokeWidth={2.5} />
                ) : (
                  <Copy size={14} />
                )}
              </span>
              <span>{t(copied ? "compound.copied" : "compound.copy")}</span>
            </button>
            <button
              type="button"
              className="lg-pill-btn"
              onClick={handleShareSummary}
              aria-label={t("compound.shareSummary")}
            >
              <Share2 size={14} />
              <span>{t("card.share")}</span>
            </button>
          </div>
        </div>
      </article>

      {/* Filtered Customer Cards */}
      {paginatedEntries.length === 0 ? (
        <div className="lg-group">
          <div className="lg-empty">
            {t("compound.noEntries", {
              customer: selectedCustomer ? selectedCustomer.name : t("compound.customer"),
            })}
          </div>
        </div>
      ) : (
        <>
          {paginatedEntries.map((item) => (
            <Card
              key={item.id}
              entry={item}
              settlements={settlements}
              onRecordPayment={onRecordPayment}
              onDeletePayment={onDeletePayment}
              editLockDuration={entryEditLockDuration}
              thermalPrinterEnabled={thermalPrinterEnabled}
              onCopySuccess={onCopySuccess}
              onEdit={onEditEntry}
              onDelete={onDeleteEntry}
            />
          ))}

          <PaginationBar
            ariaLabel={t("pagination.compound")}
            currentPage={safePage}
            totalPages={totalPages}
            totalItems={filteredEntries.length}
            pageSize={PAGE_SIZE}
            onPageChange={goToPage}
          />
        </>
      )}
    </>
  );
}
