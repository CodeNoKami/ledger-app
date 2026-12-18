import React, { memo, useEffect, useRef, useState } from "react";
import { Check, Copy, Pencil, Share2, Trash2 } from "lucide-react";
import {
  calcEntryResult,
  formatNumber,
  formatSlashDate,
  formatEditedStamp,
  buildEntryCopyText,
  copyPlainText,
} from "../utils/ledgerCalc";
import { shareLedgerText } from "../utils/shareLedger";

const COPY_FEEDBACK_MS = 1500; // Duration for which the "Copied" feedback is shown

function Card({ entry, onCopySuccess, onEdit, onDelete, showActions = true }) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
    const text = buildEntryCopyText(entry);
    try {
      await copyPlainText(text);
      triggerCopyAnimation();
      onCopySuccess?.("Copied calculation");
    } catch {
      onCopySuccess?.("Copy failed");
    }
  };

  const handleShare = async () => {
    const text = buildEntryCopyText(entry);
    try {
      const res = await shareLedgerText({
        title: `${entry.customerName || "Entry"}${dateText ? ` (${dateText})` : ""}`,
        text,
      });
      if (res.method === "clipboard") {
        triggerCopyAnimation();
        onCopySuccess?.("Copied calculation");
      } else if (res.shared) {
        onCopySuccess?.("Shared calculation");
      }
    } catch (error) {
      if (error?.name !== "AbortError") {
        onCopySuccess?.("Share failed");
      }
    }
  };

  return (
    <article className="ios-group">
      <div className="ios-calc-head">
        <div>
          <h2 className="ios-calc-name">{entry.customerName}</h2>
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
        </div>

        {showActions && (
          <div className="ios-calc-actions">
            <button
              type="button"
              className={`ios-pill-btn ios-pill-btn--tint ios-copy-btn ${
                copied ? "is-copied" : ""
              }`}
              aria-label={copied ? "Copied calculation" : "Copy calculation"}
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
            <button
              type="button"
              className="ios-pill-btn"
              aria-label="Share calculation"
              onClick={handleShare}
            >
              <Share2 size={14} />
            </button>
            <button
              type="button"
              className="ios-pill-btn"
              aria-label="Edit calculation"
              onClick={() => onEdit?.(entry.id)}
            >
              <Pencil size={14} />
            </button>
            <button
              type="button"
              className="ios-pill-btn ios-pill-btn--danger"
              aria-label="Delete calculation"
              onClick={() => onDelete?.(entry)}
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </div>

      <div className="ios-calc-grid tabular">
        <div className="ios-calc-cell">
          <div className="ios-cell-label">Morning / Evening</div>
          <div className="ios-cell-value">
            {formatNumber(entry.morning)} / {formatNumber(entry.evening)}
          </div>
        </div>

        <div className="ios-calc-cell">
          <div className="ios-cell-label">Morning Win / Evening Win</div>
          <div className="ios-cell-value">
            {formatNumber(entry.morningWin)} / {formatNumber(entry.eveningWin)}
          </div>
        </div>

        <div className="ios-calc-cell">
          <div className="ios-cell-label">gameX / Commission</div>
          <div className="ios-cell-value">
            {entry.gameX}x / {entry.commission}%
          </div>
        </div>

        <div className="ios-calc-cell">
          <div className="ios-cell-label">Advance</div>
          <div className="ios-cell-value">{formatNumber(entry.advance)}</div>
        </div>
      </div>

      <div className="ios-calc-foot">
        <div>
          <div className="ios-cell-label">Result</div>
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
            <span className="ios-edit-pill">Edit</span>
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
