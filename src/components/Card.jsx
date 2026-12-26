import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  MoreVertical,
  Pencil,
  Printer,
  Share2,
  Trash2,
  Lock,
} from "lucide-react";
import {
  calcEntryResult,
  formatNumber,
  formatSlashDate,
  formatEditedStamp,
  buildEntryCopyText,
  copyPlainText,
} from "../utils/ledgerCalc";
import { shareLedgerText } from "../utils/shareLedger";
import { haptic } from "../utils/haptics";
import { printThermalReceipt } from "../utils/thermalReceipt";
import {
  getEntryEditLockStatus,
} from "../utils/entryEditLock";
import { useOverlayStack } from "../utils/overlayStack";
import { useI18n } from "../i18n";

const COPY_FEEDBACK_MS = 1500;

function Card({
  entry,
  onCopySuccess,
  onEdit,
  onDelete,
  editLockDuration,
  thermalPrinterEnabled = false,
  showActions = true,
  isMenuOpen,
  onToggleMenu,
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const [internalMenuOpen, setInternalMenuOpen] = useState(false);
  const [lockClock, setLockClock] = useState(Date.now);
  const copyTimerRef = useRef(null);
  const menuRef = useRef(null);

  const isControlled = typeof isMenuOpen === "boolean";
  const menuOpen = isControlled ? isMenuOpen : internalMenuOpen;

  const setMenuOpen = useCallback(
    (next) => {
      const resolved = typeof next === "function" ? next(menuOpen) : next;
      if (isControlled) {
        onToggleMenu?.(entry?.id, resolved);
      } else {
        setInternalMenuOpen(resolved);
      }
    },
    [entry?.id, isControlled, menuOpen, onToggleMenu],
  );
  useOverlayStack(menuOpen, () => setMenuOpen(false));

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const editLockStatus = getEntryEditLockStatus(
    entry,
    editLockDuration,
    lockClock,
  );

  useEffect(() => {
    if (editLockStatus.locked || editLockStatus.remainingMs <= 0) {
      return undefined;
    }
    const timer = setTimeout(
      () => setLockClock(Date.now()),
      Math.min(editLockStatus.remainingMs + 1, 2147483647),
    );
    return () => clearTimeout(timer);
  }, [editLockStatus.locked, editLockStatus.remainingMs]);

  useEffect(() => {
    if (!menuOpen) return;

    const closeMenu = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    const handleScroll = () => setMenuOpen(false);

    document.addEventListener("pointerdown", closeMenu, true);
    document.addEventListener("touchstart", closeMenu, {
      capture: true,
      passive: true,
    });
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("scroll", handleScroll, {
      passive: true,
      capture: true,
    });

    return () => {
      document.removeEventListener("pointerdown", closeMenu, true);
      document.removeEventListener("touchstart", closeMenu, true);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [menuOpen, setMenuOpen]);

  if (!entry) return null;

  const result = calcEntryResult(entry);
  const isPos = result > 0;
  const isNeg = result < 0;

  const rawHandle = entry.telegram || entry.customerHandle || "";
  const handleText = rawHandle
    ? rawHandle.startsWith("@")
      ? rawHandle
      : `@${rawHandle}`
    : "";
  const phoneText = entry.phoneNo || entry.customerPhone || "";
  const dateText = formatSlashDate(entry.originalDate);
  const primaryContact = handleText || phoneText || "";
  const secondaryMeta = [handleText ? phoneText : "", dateText]
    .filter(Boolean)
    .join(" · ");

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

  const handleCopy = async () => {
    setMenuOpen(false);
    const text = buildEntryCopyText(entry);
    try {
      await copyPlainText(text);
      await haptic("light");
      triggerCopyAnimation();
      onCopySuccess?.(t("card.copied2d"));
    } catch {
      onCopySuccess?.(t("card.copyFailed"));
    }
  };

  const handleShare = async () => {
    setMenuOpen(false);
    const text = buildEntryCopyText(entry);
    try {
      const res = await shareLedgerText({
        title: `${entry.customerName || "Entry"}${
          dateText ? ` (${dateText})` : ""
        }`,
        text,
      });
      if (res.method === "clipboard") {
        await haptic("light");
        triggerCopyAnimation();
        onCopySuccess?.(t("card.copied2d"));
      } else if (res.shared) {
        onCopySuccess?.(t("card.shared2d"));
      }
    } catch (error) {
      if (error?.name !== "AbortError") {
        onCopySuccess?.(t("card.shareFailed"));
      }
    }
  };

  const handlePrintReceipt = async () => {
    if (!thermalPrinterEnabled) return;
    setMenuOpen(false);
    try {
      await printThermalReceipt({
        title: "LEDGER 2D RECEIPT",
        customer: entry.customerName || t("form.customer"),
        date: dateText,
        rows: [
          ["Morning Sale", formatNumber(entry.morning)],
          ["Evening Sale", formatNumber(entry.evening)],
          ["Morning Win", formatNumber(entry.morningWin)],
          ["Evening Win", formatNumber(entry.eveningWin)],
          ["Game X", `${entry.gameX}x`],
          ["Commission", `${entry.commission}%`],
          ["Advance", formatNumber(entry.advance)],
        ],
        totalLabel: "Net Total",
        totalValue: `${result > 0 ? "+" : ""}${formatNumber(result)}`,
      });
    } catch (error) {
      console.error("Could not open 2D thermal receipt:", error);
      onCopySuccess?.(error?.message || "Could not open receipt for printing");
    }
  };

  const handleEditClick = () => {
    setMenuOpen(false);
    if (editLockStatus.locked) return;
    onEdit?.(entry.id);
  };

  const handleDeleteClick = () => {
    setMenuOpen(false);
    onDelete?.(entry);
  };

  return (
    <article className="ios-group">
      <div className="ios-calc-head">
        <div>
          <h2 className="ios-calc-name">
            {entry.customerName}{" "}
            {editLockStatus.locked && (
              <Lock
                size={12}
                aria-label={t("card.entryEditLocked")}
                title={t("card.entryEditLocked")}
              />
            )}
          </h2>
          {(primaryContact || secondaryMeta) && (
            <div className="ios-calc-sub tabular">
              {primaryContact ? (
                primaryContact.startsWith("@") ? (
                  <a
                    href={`https://t.me/${primaryContact.slice(1)}`}
                    className="ios-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {primaryContact}
                  </a>
                ) : (
                  <a href={`tel:${primaryContact}`} className="ios-link">
                    {primaryContact}
                  </a>
                )
              ) : null}
              {primaryContact && secondaryMeta ? (
                <span className="ios-calc-meta-separator"> </span>
              ) : null}
              {secondaryMeta ? (
                <span className="ios-calc-meta">{secondaryMeta}</span>
              ) : null}
            </div>
          )}
        </div>

        {showActions && (
          <div className="ios-calc-actions">
            <button
              type="button"
              className={`ios-pill-btn ios-pill-btn--tint ios-copy-btn ${
                copied ? "is-copied" : ""
              }`}
              aria-label={t(copied ? "card.copied2d" : "card.copy2d")}
              onClick={handleCopy}
            >
              <span
                className="ios-copy-icon-wrap"
                key={copied ? "check" : "copy"}
              >
                {copied ? (
                  <Check size={14} strokeWidth={2.5} />
                ) : (
                  <Copy size={14} />
                )}
              </span>
            </button>

            <div className="ios-more-menu-wrap" ref={menuRef}>
              <button
                type="button"
                className="ios-pill-btn"
                aria-label={t("card.moreActions")}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <MoreVertical size={14} />
              </button>

              {menuOpen && (
                <div className="ios-more-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="ios-more-menu__item"
                    onClick={handleShare}
                  >
                    <Share2 size={14} />
                    <span>{t("card.share")}</span>
                  </button>
                  {thermalPrinterEnabled && (
                    <button
                      type="button"
                      role="menuitem"
                      className="ios-more-menu__item"
                      onClick={handlePrintReceipt}
                    >
                      <Printer size={14} />
                      <span>{t("card.printReceipt")}</span>
                    </button>
                  )}
                  {!editLockStatus.locked && (
                    <button
                      type="button"
                      role="menuitem"
                      className="ios-more-menu__item"
                      onClick={handleEditClick}
                    >
                      <Pencil size={14} />
                      <span>{t("card.edit")}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    className="ios-more-menu__item ios-more-menu__item--danger"
                    onClick={handleDeleteClick}
                  >
                    <Trash2 size={14} />
                    <span>{t("card.delete")}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="ios-calc-grid tabular">
        <div className="ios-calc-cell">
          <div className="ios-cell-label">{t("card.morningEvening")}</div>
          <div className="ios-cell-value">
            {formatNumber(entry.morning)} / {formatNumber(entry.evening)}
          </div>
        </div>

        <div className="ios-calc-cell">
          <div className="ios-cell-label">{t("card.morningWinEveningWin")}</div>
          <div className="ios-cell-value">
            {formatNumber(entry.morningWin)} / {formatNumber(entry.eveningWin)}
          </div>
        </div>

        <div className="ios-calc-cell">
          <div className="ios-cell-label">{t("card.gameXCommission")}</div>
          <div className="ios-cell-value">
            {entry.gameX}x / {entry.commission}%
          </div>
        </div>

        <div className="ios-calc-cell">
          <div className="ios-cell-label">{t("card.advance")}</div>
          <div className="ios-cell-value">{formatNumber(entry.advance)}</div>
        </div>
      </div>

      <div className="ios-calc-foot">
        <div>
          <div className="ios-cell-label">{t("card.result")}</div>
          <div
            className={`ios-result-amount tabular ${
              isPos ? "ios-pos" : isNeg ? "ios-neg" : ""
            }`}
          >
            {isPos ? "+" : ""}
            {formatNumber(result)}
          </div>
        </div>

        {entry.edited && (
          <div style={{ textAlign: "right" }}>
            <span className="ios-edit-pill">{t("card.edit")}</span>
            {entry.editedAt && (
              <div className="ios-edit-stamp tabular">
                {formatEditedStamp(entry.editedAt)}
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export default memo(Card);
