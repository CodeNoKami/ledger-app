import { useEffect, useMemo, useState } from "react";
import { BookOpen, ChevronDown, Search } from "lucide-react";
import {
  FALLBACK_VERSION,
  getCurrentAppVersionInfo,
} from "../utils/appUpdate";
import en from "../i18n/en";
import { useI18n } from "../i18n";

const GUIDE_SECTIONS = [
  {
    id: "two-d-entries",
    titleKey: "guide.twoD.title",
    whyKey: "guide.twoD.why",
    stepKeys: ["guide.twoD.step1", "guide.twoD.step2", "guide.twoD.step3"],
    badges: [
      ["guide.badge.area", "guide.value.twoDEntries"],
      ["guide.badge.result", "guide.value.preview"],
    ],
  },
  {
    id: "three-d-calculations",
    titleKey: "guide.threeD.title",
    whyKey: "guide.threeD.why",
    stepKeys: [
      "guide.threeD.step1",
      "guide.threeD.step2",
      "guide.threeD.step3",
    ],
    badges: [
      ["guide.badge.area", "guide.value.lottery3D"],
      ["guide.badge.result", "guide.value.preview"],
    ],
  },
  {
    id: "draft-mode",
    titleKey: "guide.draft.title",
    whyKey: "guide.draft.why",
    stepKeys: ["guide.draft.step1", "guide.draft.step2", "guide.draft.step3"],
    notes: [
      {
        type: "tip",
        textKey: "guide.draft.note",
      },
    ],
    badges: [
      ["guide.badge.status", "guide.value.draft"],
      ["guide.badge.availableFor", "guide.value.twoDThreeD"],
    ],
  },
  {
    id: "customers",
    titleKey: "guide.customers.title",
    whyKey: "guide.customers.why",
    stepKeys: [
      "guide.customers.step1",
      "guide.customers.step2",
      "guide.customers.step3",
    ],
    notes: [
      {
        type: "tip",
        textKey: "guide.customers.note",
      },
    ],
    badges: [
      ["guide.badge.profiles", "guide.value.local"],
      ["guide.badge.usedBy", "guide.value.twoDThreeD"],
    ],
  },
  {
    id: "yearly-summary",
    titleKey: "guide.yearly.title",
    whyKey: "guide.yearly.why",
    stepKeys: [
      "guide.yearly.step1",
      "guide.yearly.step2",
      "guide.yearly.step3",
    ],
    notes: [
      {
        type: "tip",
        textKey: "guide.yearly.note",
      },
    ],
    badges: [
      ["guide.badge.view", "guide.value.yearMonthDay"],
      ["guide.badge.includes", "guide.value.twoDThreeD"],
    ],
  },
  {
    id: "edit-lock",
    titleKey: "guide.editLock.title",
    whyKey: "guide.editLock.why",
    stepKeys: [
      "guide.editLock.step1",
      "guide.editLock.step2",
      "guide.editLock.step3",
    ],
    notes: [
      {
        type: "warning",
        textKey: "guide.editLock.note",
      },
    ],
    badges: [
      ["guide.badge.appliesTo", "guide.value.twoDThreeD"],
      ["guide.badge.duration", "guide.value.configurable"],
    ],
  },
  {
    id: "appearance",
    titleKey: "guide.appearance.title",
    whyKey: "guide.appearance.why",
    stepKeys: [
      "guide.appearance.step1",
      "guide.appearance.step2",
      "guide.appearance.step3",
    ],
    notes: [
      {
        type: "tip",
        textKey: "guide.appearance.note",
      },
    ],
    badges: [
      ["guide.badge.theme", "guide.value.lightDark"],
      ["guide.badge.personalize", "guide.value.accentFont"],
    ],
  },
  {
    id: "backup-restore",
    titleKey: "guide.backup.title",
    whyKey: "guide.backup.why",
    stepKeys: ["guide.backup.step1", "guide.backup.step2", "guide.backup.step3"],
    notes: [
      {
        type: "warning",
        textKey: "guide.backup.note",
      },
    ],
    badges: [
      ["guide.badge.format", "guide.value.json"],
      ["guide.badge.actions", "guide.value.exportImport"],
    ],
  },
  {
    id: "thermal-printing",
    titleKey: "guide.printer.title",
    whyKey: "guide.printer.why",
    stepKeys: ["guide.printer.step1", "guide.printer.step2", "guide.printer.step3"],
    notes: [
      {
        type: "tip",
        textKey: "guide.printer.note",
      },
    ],
    badges: [
      ["guide.badge.paper", "guide.value.paperWidths"],
      ["guide.badge.connections", "guide.value.connections"],
    ],
  },
  {
    id: "updates",
    titleKey: "guide.updates.title",
    whyKey: "guide.updates.why",
    stepKeys: ["guide.updates.step1", "guide.updates.step2", "guide.updates.step3"],
    notes: [
      {
        type: "warning",
        textKey: "guide.updates.note",
      },
    ],
    badges: [
      ["guide.badge.apk", "guide.value.nativeUpdate"],
      ["guide.badge.ota", "guide.value.webBundle"],
    ],
  },
  {
    id: "diagnostics",
    titleKey: "guide.diagnostics.title",
    whyKey: "guide.diagnostics.why",
    stepKeys: [
      "guide.diagnostics.step1",
      "guide.diagnostics.step2",
      "guide.diagnostics.step3",
    ],
    badges: [
      ["guide.badge.details", "guide.value.developerMode"],
      ["guide.badge.history", "guide.value.reviewClear"],
    ],
  },
];

function localizeGuideSections(t) {
  return GUIDE_SECTIONS.map((section) => ({
    ...section,
    title: t(section.titleKey),
    why: t(section.whyKey),
    steps: section.stepKeys.map((key) => t(key)),
    notes: section.notes?.map((note) => ({
      ...note,
      label: t(note.type === "tip" ? "guide.tip" : "guide.warning"),
      text: t(note.textKey),
    })),
    badges: section.badges.map(([labelKey, valueKey]) => [
      t(labelKey),
      t(valueKey),
    ]),
    searchTerms: [
      section.titleKey,
      section.whyKey,
      ...section.stepKeys,
      ...(section.notes || []).map((note) => note.textKey),
      ...(section.badges || []).flat(),
    ].flatMap((key) => [t(key), en[key]]),
  }));
}

function getMatchingGuideSections(searchQuery, sections) {
  const query = searchQuery.trim().toLocaleLowerCase();
  if (!query) return sections;

  return sections.filter((section) =>
    [
      section.title,
      section.why,
      ...section.steps,
      ...(section.notes || []).map((note) => note.text),
      ...(section.badges || []).flat(),
      ...section.searchTerms,
    ]
      .join(" ")
      .toLocaleLowerCase()
      .includes(query),
  );
}

export default function UserGuideView() {
  const { t } = useI18n();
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

  const guideSections = useMemo(() => localizeGuideSections(t), [t]);
  const filteredSections = useMemo(
    () => getMatchingGuideSections(searchQuery, guideSections),
    [searchQuery, guideSections],
  );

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
    const firstMatch = getMatchingGuideSections(query, guideSections)[0];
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
        <h1 className="user-guide__title">{t("guide.title")}</h1>
        <p className="user-guide__intro">
          {t("guide.intro")}
        </p>
      </header>

      <div className="user-guide__toolbar">
        <label className="user-guide__search">
          <Search size={17} aria-hidden="true" />
          <span className="user-guide__visually-hidden">
            {t("guide.search")}
          </span>
          <input
            type="search"
            value={searchQuery}
            onChange={handleSearchChange}
            placeholder={t("guide.search")}
          />
        </label>
        <button
          className="user-guide__toggle-all"
          type="button"
          onClick={toggleAllSections}
          disabled={filteredSections.length === 0}
        >
          {allExpanded ? t("guide.collapseAll") : t("guide.expandAll")}
        </button>
      </div>

      <nav
        className="user-guide__contents"
        aria-label={t("guide.contents")}
      >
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
          ? t(
              filteredSections.length === 1
                ? "guide.result.one"
                : "guide.result.many",
              { count: filteredSections.length },
            )
          : t("guide.noResults")}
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
                      <span className="user-guide__label">
                        {t("guide.why")}
                      </span>
                      <p>{section.why}</p>
                    </div>
                    <div className="user-guide__steps">
                      <span className="user-guide__label">
                        {t("guide.steps")}
                      </span>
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
                        <strong>{note.label}</strong>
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
