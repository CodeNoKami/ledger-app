import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { CalendarRange } from "lucide-react";
import { haptic } from "../utils/haptics";
import Daily from "../components/Daily";
import Compound from "../components/Compound";
import Ledger3D from "../components/Ledger3D";
import { Icon2D } from "../components/icon/Icon2D";
import { Icon3D } from "../components/icon/Icon3D";
import { useI18n } from "../i18n";

function lerp(start, end, factor) {
  return start + (end - start) * factor;
}

const TAB_ITEMS = [
  { key: "daily", labelKey: "nav.tab.daily", Icon: Icon2D },
  { key: "compound", labelKey: "nav.tab.compound", Icon: CalendarRange },
  { key: "3d", labelKey: "nav.tab.lottery3d", Icon: Icon3D },
];

function isValidTab(key) {
  return TAB_ITEMS.some((t) => t.key === key);
}

function isTextEntryTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === "TEXTAREA") return true;
  if (target.tagName !== "INPUT") return false;
  return ![
    "button",
    "checkbox",
    "color",
    "file",
    "hidden",
    "image",
    "radio",
    "reset",
    "submit",
  ].includes(target.type);
}

export default function HomeView({
  customers = [],
  entries = [],
  entries3d = [],
  settlements = [],
  onRecordPayment,
  onDeletePayment,
  thermalPrinterEnabled = false,
  drafts2d = [],
  drafts3d = [],
  entryEditLockDuration,
  defaultTab = "daily",
  onTabChange,
  selectedDate,
  showAllDates,
  isScrolled,
  onDateChange,
  onTodayClick,
  onToggleAllDates,
  onCopySuccess,
  onEditEntry,
  onDeleteEntry,
  onCreateClick,
  onEdit3dEntry,
  onDelete3dEntry,
  onCreate3dClick,
  onOpen2dDraft,
  onOpen3dDraft,
  onDeleteDraft,
  onClearDrafts,
}) {
  const { t } = useI18n();
  const initialTab = isValidTab(defaultTab) ? defaultTab : "daily";

  const [activeTab, setActiveTab] = useState(initialTab);
  const [isDragging, setIsDragging] = useState(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [previewTab, setPreviewTab] = useState(initialTab);
  const [prevDefaultTab, setPrevDefaultTab] = useState(defaultTab);

  if (defaultTab !== prevDefaultTab) {
    setPrevDefaultTab(defaultTab);
    if (isValidTab(defaultTab)) {
      setActiveTab(defaultTab);
      setPreviewTab(defaultTab);
    }
  }

  useEffect(() => {
    const getViewportHeight = () =>
      window.visualViewport?.height ?? window.innerHeight;
    let baselineHeight = getViewportHeight();
    let hasFocusedTextEntry = isTextEntryTarget(document.activeElement);
    let keyboardOpen = false;
    let focusoutTimer;

    const syncKeyboardState = () => {
      const height = getViewportHeight();

      if (!hasFocusedTextEntry) {
        baselineHeight = height;
        keyboardOpen = false;
        setIsKeyboardOpen(false);
        return;
      }

      const shrinkThreshold = Math.max(120, baselineHeight * 0.15);
      const nextKeyboardOpen = baselineHeight - height >= shrinkThreshold;
      if (nextKeyboardOpen !== keyboardOpen) {
        keyboardOpen = nextKeyboardOpen;
        setIsKeyboardOpen(nextKeyboardOpen);
      }
      if (!nextKeyboardOpen && height > baselineHeight - 80) {
        baselineHeight = height;
      }
    };

    const handleFocusIn = (event) => {
      if (!isTextEntryTarget(event.target)) return;
      hasFocusedTextEntry = true;
      if (!keyboardOpen) baselineHeight = getViewportHeight();
      syncKeyboardState();
    };

    const handleFocusOut = () => {
      window.clearTimeout(focusoutTimer);
      focusoutTimer = window.setTimeout(() => {
        hasFocusedTextEntry = isTextEntryTarget(document.activeElement);
        syncKeyboardState();
      }, 0);
    };

    const visualViewport = window.visualViewport;
    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("focusout", handleFocusOut);
    window.addEventListener("resize", syncKeyboardState);
    visualViewport?.addEventListener("resize", syncKeyboardState);
    syncKeyboardState();

    return () => {
      window.clearTimeout(focusoutTimer);
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("focusout", handleFocusOut);
      window.removeEventListener("resize", syncKeyboardState);
      visualViewport?.removeEventListener("resize", syncKeyboardState);
    };
  }, []);

  const pillRef = useRef(null);
  const thumbRef = useRef(null);
  const itemRefs = useRef([]);

  const dragRef = useRef({
    isPointerDown: false,
    isDragging: false,
    startX: 0,
    thumbStartLeft: 0,
    targetLeft: 0,
    targetWidth: 0,
    renderedLeft: 0,
    renderedWidth: 0,
    rafId: null,
    suppressNextClick: false,
    latestPreviewTab: initialTab,
  });

  const getBoundsForIndex = useCallback((idx) => {
    const el = itemRefs.current[idx];
    if (!el) return null;
    return {
      left: el.offsetLeft,
      width: el.offsetWidth,
    };
  }, []);

  const applyThumbStyles = useCallback(
    (left, width, scale = 1, animate = true) => {
      const thumb = thumbRef.current;
      if (!thumb) return;

      if (!animate) {
        thumb.style.transition = "none";
      }

      thumb.style.width = `${width}px`;
      thumb.style.transform = `translate3d(${left}px, 0, 0) scale(${scale})`;
      thumb.style.opacity = width > 0 ? "1" : "0";

      if (!animate) {
        thumb.getBoundingClientRect();
        thumb.style.transition = "";
      }
    },
    [],
  );

  const syncThumbToTab = useCallback(
    (targetTab, animate = true) => {
      if (dragRef.current.isDragging) return;
      const activeIdx = Math.max(
        0,
        TAB_ITEMS.findIndex((item) => item.key === targetTab),
      );
      const bounds = getBoundsForIndex(activeIdx);
      if (!bounds) return;

      const d = dragRef.current;
      d.targetLeft = bounds.left;
      d.targetWidth = bounds.width;
      d.renderedLeft = bounds.left;
      d.renderedWidth = bounds.width;
      d.latestPreviewTab = targetTab;

      applyThumbStyles(bounds.left, bounds.width, 1, animate);
    },
    [applyThumbStyles, getBoundsForIndex],
  );

  useLayoutEffect(() => {
    syncThumbToTab(activeTab, true);
  }, [activeTab, syncThumbToTab]);

  useEffect(() => {
    const pill = pillRef.current;
    if (!pill) return;

    const ro = new ResizeObserver(() => {
      if (!dragRef.current.isDragging) {
        syncThumbToTab(activeTab, false);
      }
    });
    ro.observe(pill);

    return () => ro.disconnect();
  }, [activeTab, syncThumbToTab]);

  const findClosestIndexByX = useCallback((centerX) => {
    let bestIdx = 0;
    let minDist = Infinity;

    TAB_ITEMS.forEach((item, idx) => {
      const el = itemRefs.current[idx];
      if (!el) return;
      const center = el.offsetLeft + el.offsetWidth / 2;
      const dist = Math.abs(centerX - center);
      if (dist < minDist) {
        minDist = dist;
        bestIdx = idx;
      }
    });

    return bestIdx;
  }, []);

  const stopDragLoop = useCallback(() => {
    if (dragRef.current.rafId) {
      cancelAnimationFrame(dragRef.current.rafId);
      dragRef.current.rafId = null;
    }
  }, []);

  const startDragLoop = useCallback(() => {
    stopDragLoop();

    const tick = () => {
      const d = dragRef.current;
      if (!d.isDragging) {
        d.rafId = null;
        return;
      }

      d.renderedWidth = lerp(d.renderedWidth, d.targetWidth, 0.24);
      d.renderedLeft = lerp(d.renderedLeft, d.targetLeft, 0.45);

      if (Math.abs(d.targetWidth - d.renderedWidth) < 0.2) {
        d.renderedWidth = d.targetWidth;
      }
      if (Math.abs(d.targetLeft - d.renderedLeft) < 0.2) {
        d.renderedLeft = d.targetLeft;
      }

      applyThumbStyles(d.renderedLeft, d.renderedWidth, 1.03, false);
      d.rafId = requestAnimationFrame(tick);
    };

    dragRef.current.rafId = requestAnimationFrame(tick);
  }, [applyThumbStyles, stopDragLoop]);

  useEffect(() => {
    const handlePointerMove = (e) => {
      const d = dragRef.current;
      if (!d.isPointerDown) return;

      const deltaX = e.clientX - d.startX;
      if (!d.isDragging && Math.abs(deltaX) > 6) {
        d.isDragging = true;
        setIsDragging(true);
        startDragLoop();
      }

      if (!d.isDragging) return;

      const approxCenter = d.thumbStartLeft + deltaX + d.renderedWidth / 2;
      const closestIdx = findClosestIndexByX(approxCenter);
      const closestItem = TAB_ITEMS[closestIdx];
      const targetBounds = getBoundsForIndex(closestIdx);
      const firstBounds = getBoundsForIndex(0);
      const lastBounds = getBoundsForIndex(TAB_ITEMS.length - 1);

      if (!closestItem || !targetBounds || !firstBounds || !lastBounds) return;

      const minLeft = firstBounds.left;
      const maxLeft = lastBounds.left + lastBounds.width - targetBounds.width;

      d.targetWidth = targetBounds.width;
      d.targetLeft = Math.max(
        minLeft,
        Math.min(d.thumbStartLeft + deltaX, maxLeft),
      );

      if (d.latestPreviewTab !== closestItem.key) {
        d.latestPreviewTab = closestItem.key;
        setPreviewTab(closestItem.key);
        haptic("light");
      }
    };

    const handlePointerUp = async () => {
      const d = dragRef.current;
      if (!d.isPointerDown) return;
      d.isPointerDown = false;

      if (!d.isDragging) return;
      d.isDragging = false;
      setIsDragging(false);
      stopDragLoop();
      d.suppressNextClick = true;

      const thumbCenter = d.targetLeft + d.targetWidth / 2;
      const snappedIdx = findClosestIndexByX(thumbCenter);
      const snappedItem = TAB_ITEMS[snappedIdx] || TAB_ITEMS[0];
      const snappedBounds = getBoundsForIndex(snappedIdx);

      if (snappedBounds) {
        d.renderedLeft = snappedBounds.left;
        d.renderedWidth = snappedBounds.width;
        d.targetLeft = snappedBounds.left;
        d.targetWidth = snappedBounds.width;
        applyThumbStyles(snappedBounds.left, snappedBounds.width, 1, true);
      }

      setPreviewTab(snappedItem.key);

      if (snappedItem.key !== activeTab) {
        await haptic("light");
        setActiveTab(snappedItem.key);
        onTabChange?.(snappedItem.key);
      }

      setTimeout(() => {
        dragRef.current.suppressNextClick = false;
      }, 0);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);

    return () => {
      stopDragLoop();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [
    activeTab,
    applyThumbStyles,
    findClosestIndexByX,
    getBoundsForIndex,
    onTabChange,
    startDragLoop,
    stopDragLoop,
  ]);

  const handlePointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") {
      return;
    }
    const activeIdx = Math.max(
      0,
      TAB_ITEMS.findIndex((item) => item.key === activeTab),
    );
    const bounds = getBoundsForIndex(activeIdx);
    if (!bounds) return;

    const d = dragRef.current;
    d.isPointerDown = true;
    d.isDragging = false;
    d.startX = e.clientX;
    d.thumbStartLeft = bounds.left;
    d.targetLeft = bounds.left;
    d.targetWidth = bounds.width;
    d.renderedLeft = bounds.left;
    d.renderedWidth = bounds.width;
    d.latestPreviewTab = activeTab;
    setPreviewTab(activeTab);
  };

  const handleTabChange = async (e, tab) => {
    if (dragRef.current.suppressNextClick) {
      e.preventDefault();
      e.stopPropagation();
      dragRef.current.suppressNextClick = false;
      return;
    }
    setPreviewTab(tab);
    if (tab === activeTab) return;
    await haptic("light");
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  const highlightedTab = isDragging ? previewTab : activeTab;

  return (
    <div className="home-wrapper">
      {activeTab === "daily" ? (
        <Daily
          entries={entries}
          settlements={settlements}
          onRecordPayment={onRecordPayment}
          onDeletePayment={onDeletePayment}
          entries3d={entries3d}
          drafts={drafts2d}
          entryEditLockDuration={entryEditLockDuration}
          thermalPrinterEnabled={thermalPrinterEnabled}
          selectedDate={selectedDate}
          showAllDates={showAllDates}
          onDateChange={onDateChange}
          onTodayClick={onTodayClick}
          onToggleAllDates={onToggleAllDates}
          onCopySuccess={onCopySuccess}
          onEditEntry={onEditEntry}
          onDeleteEntry={onDeleteEntry}
          onCreateClick={onCreateClick}
          onOpenDraft={onOpen2dDraft}
          onDeleteDraft={onDeleteDraft}
          onClearDrafts={onClearDrafts}
          isScrolled={isScrolled}
          isKeyboardOpen={isKeyboardOpen}
        />
      ) : activeTab === "compound" ? (
        <Compound
          customers={customers}
          entries={entries}
          entries3d={entries3d}
          settlements={settlements}
          onRecordPayment={onRecordPayment}
          onDeletePayment={onDeletePayment}
          entryEditLockDuration={entryEditLockDuration}
          thermalPrinterEnabled={thermalPrinterEnabled}
          onCopySuccess={onCopySuccess}
          onEditEntry={onEditEntry}
          onDeleteEntry={onDeleteEntry}
          isScrolled={isScrolled}
        />
      ) : (
        <Ledger3D
          entries={entries}
          entries3d={entries3d}
          settlements={settlements}
          onRecordPayment={onRecordPayment}
          onDeletePayment={onDeletePayment}
          drafts={drafts3d}
          entryEditLockDuration={entryEditLockDuration}
          thermalPrinterEnabled={thermalPrinterEnabled}
          selectedDate={selectedDate}
          showAllDates={showAllDates}
          onDateChange={onDateChange}
          onTodayClick={onTodayClick}
          onToggleAllDates={onToggleAllDates}
          onCopySuccess={onCopySuccess}
          onEdit3d={onEdit3dEntry}
          onDelete3d={onDelete3dEntry}
          onCreate3d={onCreate3dClick}
          onOpenDraft={onOpen3dDraft}
          onDeleteDraft={onDeleteDraft}
          onClearDrafts={onClearDrafts}
          isScrolled={isScrolled}
          isKeyboardOpen={isKeyboardOpen}
        />
      )}

      <nav
        className={`floating-bottom-bar floating-bottom-bar--with-yearly ${
          isKeyboardOpen ? "is-keyboard-open" : ""
        }`}
        aria-label={t("nav.tab.accessibility")}
        aria-hidden={isKeyboardOpen}
      >
        <div
          ref={pillRef}
          className={`floating-bottom-bar__pill lg-glass-material lg-segmented-control ${
            isDragging ? "is-dragging" : ""
          }`}
          onPointerDown={handlePointerDown}
        >
          <span
            ref={thumbRef}
            aria-hidden="true"
            className="floating-bottom-bar__thumb"
          />

          {TAB_ITEMS.map(({ key, labelKey, Icon }, idx) => {
            const isActive = key === highlightedTab;
            return (
              <button
                key={key}
                ref={(node) => {
                  itemRefs.current[idx] = node;
                }}
                type="button"
                aria-pressed={activeTab === key}
                className={`floating-bottom-bar__item ${
                  isActive ? "is-active" : ""
                }`}
                onClick={(e) => handleTabChange(e, key)}
              >
                <span className="floating-bottom-bar__icon">
                  <Icon size={20} />
                </span>
                <span className="floating-bottom-bar__label">
                  {t(labelKey)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
