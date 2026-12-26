import { useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronDown, Search } from "lucide-react";
import {
  FALLBACK_VERSION,
  getCurrentAppVersionInfo,
} from "../utils/appUpdate";

const GUIDE_SECTIONS = [
  {
    id: "two-d-entries",
    title: "2D Entries & Calculations",
    why: "Keep daily 2D sales and winning figures together with their calculated result.",
    steps: [
      "Open the 2D Entries tab and tap the add button.",
      "Choose a customer and date, then enter the calculation figures.",
      "Review the result preview and save to add the calculation to the ledger.",
    ],
    badges: [
      ["Area", "2D Entries"],
      ["Result", "Preview before save"],
    ],
  },
  {
    id: "three-d-calculations",
    title: "3D Calculations",
    why: "Record 3D sales and winning figures in their own calculation flow.",
    steps: [
      "Open the Lottery 3D tab and tap the add button.",
      "Select a customer, choose the date, and enter the sale and winning figures.",
      "Review the result preview, then save the calculation.",
    ],
    badges: [
      ["Area", "Lottery 3D"],
      ["Result", "Preview before save"],
    ],
  },
  {
    id: "draft-mode",
    title: "Draft Mode",
    why: "Save unfinished calculations separately so they are not mistaken for completed ledger entries.",
    steps: [
      "From a 2D or 3D calculation form, choose Save to Draft to keep unfinished work.",
      "Open the matching Draft tab to review and continue a saved draft.",
      "Save the completed calculation normally to publish it to the ledger.",
    ],
    notes: [
      {
        type: "tip",
        text: "Drafts stay separate from saved entries until you complete and save them. The form resets after Save to Draft.",
      },
    ],
    badges: [
      ["Status", "Draft"],
      ["Available for", "2D + 3D"],
    ],
  },
  {
    id: "customers",
    title: "Customers",
    why: "Reuse customer details and saved calculation rates instead of re-entering them for each entry.",
    steps: [
      "Open Customers to add a customer profile or find an existing one.",
      "Edit a profile to maintain its name and calculation rates.",
      "Choose the customer when creating a 2D or 3D calculation to use their saved details.",
    ],
    notes: [
      {
        type: "tip",
        text: "Customer profiles and entries are stored locally on the device.",
      },
    ],
    badges: [
      ["Profiles", "Local to this device"],
      ["Used by", "2D + 3D"],
    ],
  },
  {
    id: "yearly-summary",
    title: "Yearly Summary",
    why: "Review a year of activity at a glance, then drill into monthly and daily calculations.",
    steps: [
      "Open Yearly Summary from the app navigation.",
      "Choose a year to review totals and activity by month and day.",
      "Expand a month to inspect its daily calculation entries.",
    ],
    notes: [
      {
        type: "tip",
        text: "The summary includes both 2D and 3D activity.",
      },
    ],
    badges: [
      ["View", "Year → month → day"],
      ["Includes", "2D + 3D"],
    ],
  },
  {
    id: "edit-lock",
    title: "Entry Edit Lock",
    why: "Add a pause before saved entries can be changed, helping protect recently recorded figures.",
    steps: [
      "Open Settings > Security & Backup and find Entry Edit Lock.",
      "Choose how long new entries should be protected from edits, or select Never.",
      "After the lock period expires, entries can be edited as usual.",
    ],
    notes: [
      {
        type: "warning",
        text: "The selected duration applies to both 2D and 3D entries. Choose Never to disable the lock.",
      },
    ],
    badges: [
      ["Applies to", "2D + 3D"],
      ["Duration", "Configurable"],
    ],
  },
  {
    id: "appearance",
    title: "Appearance & Themes",
    why: "Tune the app’s appearance and touch feedback to your preference.",
    steps: [
      "Open Settings > Appearance & Feedback.",
      "Choose a light or dark theme, accent color, and preferred font.",
      "Toggle Haptic Feedback to enable or disable touch feedback.",
    ],
    notes: [
      {
        type: "tip",
        text: "Your appearance choices are applied across the app.",
      },
    ],
    badges: [
      ["Theme", "Light / Dark"],
      ["Personalize", "Accent + font"],
    ],
  },
  {
    id: "backup-restore",
    title: "Backup & Restore",
    why: "Export a portable copy of ledger data and restore it when needed.",
    steps: [
      "Open Settings > Security & Backup and choose Export JSON Backup to save a copy.",
      "Keep the exported file somewhere safe; it can include customers and 2D/3D entries.",
      "Choose Import JSON Backup to select a file, review the import details, and confirm the restore.",
    ],
    notes: [
      {
        type: "warning",
        text: "A restore can change the data on this device. Export a fresh backup first if you need to preserve your current data, and review the import details before confirming.",
      },
    ],
    badges: [
      ["Format", "JSON"],
      ["Actions", "Export / import"],
    ],
  },
  {
    id: "thermal-printing",
    title: "Thermal & LAN Printing (58mm/80mm)",
    why: "Configure a thermal receipt printer and test the connection before printing ledger receipts.",
    steps: [
      "Open Settings > Printer and enable thermal receipt printing.",
      "Choose Bluetooth, USB OTG, or LAN as the printer connection, then select or connect your printer.",
      "Choose 58mm or 80mm paper width and send a test receipt to check the setup.",
    ],
    notes: [
      {
        type: "tip",
        text: "For LAN printing, enter the printer address and port before connecting. Use the printer’s supported network settings.",
      },
    ],
    badges: [
      ["Paper", "58mm / 80mm"],
      ["Connections", "Bluetooth · USB · LAN"],
    ],
  },
  {
    id: "updates",
    title: "Updates & Version Requirements",
    why: "Keep the app current while matching web-bundle updates to the installed Android native app.",
    steps: [
      "Open Settings > About & Support and choose Check for Updates to check for a newer APK release.",
      "Choose Check for Bug-Fix Update to check for an Android web-bundle update, then tap Update if a web-only hotfix is available.",
      "If a fix requires native changes, install the newer APK first, then check for the bundle update again.",
    ],
    notes: [
      {
        type: "warning",
        text: "An OTA web-bundle update cannot add or change native code. Its minNativeVersionCode must be met by the installed APK; install the required APK before applying that OTA.",
      },
    ],
    badges: [
      ["APK", "Native app update"],
      ["OTA", "Web bundle only"],
    ],
  },
  {
    id: "diagnostics",
    title: "Diagnostics & Developer Mode",
    why: "Use diagnostic details to help understand errors while keeping the saved history under your control.",
    steps: [
      "Open Settings > Diagnostics and enable Developer Mode to show detailed error logs when an error occurs.",
      "Open Last Error to review or copy the latest sanitized diagnostic details.",
      "Choose Clear to remove the saved diagnostic history and close the error view.",
    ],
    badges: [
      ["Details", "Developer Mode"],
      ["History", "Review / clear"],
    ],
  },
];

function getMatchingGuideSections(searchQuery) {
  const query = searchQuery.trim().toLocaleLowerCase();
  if (!query) return GUIDE_SECTIONS;

  return GUIDE_SECTIONS.filter((section) =>
    [
      section.title,
      section.why,
      ...section.steps,
      ...(section.notes || []).map((note) => note.text),
      ...(section.badges || []).flat(),
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query),
  );
}

export default function UserGuideView() {
  const [versionInfo, setVersionInfo] = useState({
    version: FALLBACK_VERSION,
    build: "",
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [openSectionIds, setOpenSectionIds] = useState(
    () => new Set([GUIDE_SECTIONS[0].id]),
  );
  const [activeSectionId, setActiveSectionId] = useState(
    GUIDE_SECTIONS[0].id,
  );

  useEffect(() => {
    let cancelled = false;
    getCurrentAppVersionInfo()
      .then((info) => {
        if (!cancelled && info) {
          setVersionInfo({
            version: info.version || FALLBACK_VERSION,
            build: info.build ? String(info.build) : "",
          });
        }
      })
      .catch((error) => {
        console.error("Failed to load app version:", error);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredSections = useMemo(() => {
    return getMatchingGuideSections(searchQuery);
  }, [searchQuery]);

  const versionLabel = versionInfo.build
    ? `v${versionInfo.version} (${versionInfo.build})`
    : `v${versionInfo.version}`;
  const allExpanded =
    filteredSections.length > 0 &&
    filteredSections.every((section) => openSectionIds.has(section.id));

  function toggleSection(sectionId) {
    const next = new Set(openSectionIds);
    if (next.has(sectionId)) {
      next.delete(sectionId);
      setActiveSectionId((activeId) => {
        if (activeId !== sectionId) return activeId;
        return (
          [...filteredSections]
            .reverse()
            .find((section) => next.has(section.id))?.id ?? null
        );
      });
    } else {
      next.add(sectionId);
      setActiveSectionId(sectionId);
    }
    setOpenSectionIds(next);
  }

  function handleSearchChange(event) {
    const query = event.target.value;
    const firstMatch = getMatchingGuideSections(query)[0];
    setSearchQuery(query);
    setOpenSectionIds(new Set(firstMatch ? [firstMatch.id] : []));
    setActiveSectionId(firstMatch?.id ?? null);
  }

  function activateSection(sectionId) {
    setOpenSectionIds((current) => new Set(current).add(sectionId));
    setActiveSectionId(sectionId);
    document
      .getElementById(sectionId)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function toggleAllSections() {
    if (allExpanded) {
      setOpenSectionIds(new Set());
      setActiveSectionId(null);
      return;
    }
    setOpenSectionIds(new Set(filteredSections.map((section) => section.id)));
    setActiveSectionId(filteredSections[0]?.id ?? null);
  }

  return (
    <article className="user-guide">
      <header className="user-guide__header">
        <div className="user-guide__eyebrow">
          <BookOpen size={16} />
          <span>Ledger HIG · {versionLabel}</span>
        </div>
        <h1 className="user-guide__title">User Guide</h1>
        <p className="user-guide__intro">
          A quick reference for creating and managing calculations, protecting
          your data, and customizing Ledger.
        </p>
      </header>

      <div className="user-guide__toolbar">
        <label className="user-guide__search">
          <Search size={17} aria-hidden="true" />
          <span className="user-guide__visually-hidden">Search guide topics</span>
          <input
            type="search"
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder="Search guide topics"
          />
        </label>
        <button
          className="user-guide__toggle-all"
          type="button"
          onClick={toggleAllSections}
          disabled={filteredSections.length === 0}
        >
          {allExpanded ? "Collapse all" : "Expand all"}
        </button>
      </div>

      <nav className="user-guide__contents" aria-label="Guide contents">
        {filteredSections.map((section) => (
          <button
            className={
              activeSectionId === section.id ? "is-active" : undefined
            }
            type="button"
            key={section.id}
            aria-current={activeSectionId === section.id ? "true" : undefined}
            onClick={() => activateSection(section.id)}
          >
            {section.title}
          </button>
        ))}
      </nav>
      <p className="user-guide__result-count" aria-live="polite">
        {filteredSections.length
          ? `${filteredSections.length} ${
              filteredSections.length === 1 ? "topic" : "topics"
            }`
          : "No topics match your search."}
      </p>

      <div className="user-guide__sections">
        {filteredSections.map((section) => {
          const isOpen = openSectionIds.has(section.id);
          const panelId = `${section.id}-panel`;
          return (
            <section
              className={`user-guide__section${isOpen ? " is-open" : ""}`}
              key={section.id}
              id={section.id}
            >
              <h2 className="user-guide__heading">
                <button
                  className="user-guide__trigger"
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleSection(section.id)}
                >
                  <span>{section.title}</span>
                  <ChevronDown
                    className="user-guide__chevron"
                    size={19}
                    aria-hidden="true"
                  />
                </button>
              </h2>
              <div
                className="user-guide__panel"
                id={panelId}
                aria-hidden={!isOpen}
                inert={!isOpen}
              >
                <div className="user-guide__panel-inner">
                  <div className="user-guide__body">
                    <div className="user-guide__why">
                      <span className="user-guide__label">Why it matters</span>
                      <p>{section.why}</p>
                    </div>
                    <div className="user-guide__steps">
                      <span className="user-guide__label">Steps</span>
                      <ol>
                        {section.steps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                    {section.notes?.map((note) => (
                      <aside
                        className={`user-guide__note user-guide__note--${note.type}`}
                        key={note.text}
                      >
                        <strong>{note.type === "tip" ? "Tip" : "Warning"}</strong>
                        <p>{note.text}</p>
                      </aside>
                    ))}
                    <dl className="user-guide__badges">
                      {section.badges.map(([label, value]) => (
                        <div className="user-guide__badge" key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </article>
  );
}
