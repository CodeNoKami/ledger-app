import { useEffect, useState } from "react";
import { ArrowLeft, BookOpen } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  FALLBACK_VERSION,
  getCurrentAppVersionInfo,
} from "../utils/appUpdate";

const GUIDE_SECTIONS = [
  {
    id: "two-d-entries",
    title: "2D Entries & Calculations",
    steps: [
      "Open the 2D Entries tab and tap the add button.",
      "Choose a customer and date, then enter the calculation figures.",
      "Review the result preview and save to add the calculation to the ledger.",
    ],
    bullets: ["Review the preview before saving a calculation."],
  },
  {
    id: "three-d-calculations",
    title: "3D Calculations",
    steps: [
      "Open the Lottery 3D tab and tap the add button.",
      "Select a customer, choose the date, and enter the sale and winning figures.",
      "Review the result preview, then save the calculation.",
    ],
    bullets: ["2D and 3D entries are available in their respective tabs."],
  },
  {
    id: "draft-mode",
    title: "Draft Mode",
    steps: [
      "From a 2D or 3D calculation form, choose Save to Draft to keep unfinished work.",
      "Open the matching Draft tab to review and continue a saved draft.",
      "Save the completed calculation normally to publish it to the ledger.",
    ],
    bullets: [
      "Drafts stay separate from saved entries until you complete and save them.",
      "The form resets after Save to Draft so another calculation can be started.",
    ],
  },
  {
    id: "customers",
    title: "Customers",
    steps: [
      "Open Customers to add a customer profile or find an existing one.",
      "Edit a profile to maintain its name and calculation rates.",
      "Choose the customer when creating a 2D or 3D calculation to use their saved details.",
    ],
    bullets: ["Customer profiles and entries are stored locally on the device."],
  },
  {
    id: "yearly-summary",
    title: "Yearly Summary",
    steps: [
      "Open Yearly Summary from the app navigation.",
      "Choose a year to review totals and activity by month and day.",
      "Expand a month to inspect its daily calculation entries.",
    ],
    bullets: ["The summary includes both 2D and 3D activity."],
  },
  {
    id: "edit-lock",
    title: "Entry Edit Lock",
    steps: [
      "Open Settings > Security & Backup and find Entry Edit Lock.",
      "Choose how long new entries should be protected from edits, or select Never.",
      "After the lock period expires, entries can be edited as usual.",
    ],
    bullets: ["The selected duration applies to both 2D and 3D entries."],
  },
  {
    id: "appearance",
    title: "Appearance & Themes",
    steps: [
      "Open Settings > Appearance & Feedback.",
      "Choose a light or dark theme, accent color, and preferred font.",
      "Toggle Haptic Feedback to enable or disable touch feedback.",
    ],
    bullets: ["Your appearance choices are applied across the app."],
  },
  {
    id: "backup-restore",
    title: "Backup & Restore",
    steps: [
      "Open Settings > Security & Backup and choose Export JSON Backup to save a copy.",
      "Keep the exported file somewhere safe; it can include customers and 2D/3D entries.",
      "Choose Import JSON Backup to select a file, review the import details, and confirm the restore.",
    ],
    bullets: [
      "Export a fresh backup before restoring if you need to preserve your current data.",
    ],
  },
  {
    id: "updates",
    title: "Updates & Version Requirements",
    steps: [
      "Open Settings > About & Support and choose Check for Updates to check for a newer APK release.",
      "Choose Check for Bug-Fix Update to check for an Android web-bundle update.",
      "If a bundle requires a newer installed APK, install the APK update first, then check for the bundle update again.",
    ],
    bullets: [
      "The installed app version and build are shown at the top of this guide.",
    ],
  },
  {
    id: "diagnostics",
    title: "Diagnostics & Developer Mode",
    steps: [
      "Open Settings > Diagnostics and enable Developer Mode to show detailed error logs when an error occurs.",
      "Open Last Error to review or copy the latest sanitized diagnostic details.",
      "Choose Clear to remove the saved diagnostic history and close the error view.",
    ],
  },
];

export default function UserGuideView() {
  const navigate = useNavigate();
  const [versionInfo, setVersionInfo] = useState({
    version: FALLBACK_VERSION,
    build: "",
  });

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

  const versionLabel = versionInfo.build
    ? `v${versionInfo.version} (${versionInfo.build})`
    : `v${versionInfo.version}`;

  return (
    <article className="user-guide">
      <button
        type="button"
        className="ios-pill-btn user-guide__back"
        onClick={() =>
          navigate("/settings/about?highlight=User%20Guide", {
            replace: true,
          })
        }
      >
        <ArrowLeft size={16} />
        Back to Settings
      </button>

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

      <nav className="user-guide__contents" aria-label="Guide contents">
        {GUIDE_SECTIONS.map((section) => (
          <button
            type="button"
            key={section.id}
            onClick={() =>
              document
                .getElementById(section.id)
                ?.scrollIntoView({ behavior: "smooth", block: "start" })
            }
          >
            {section.title}
          </button>
        ))}
      </nav>

      <div className="user-guide__sections">
        {GUIDE_SECTIONS.map((section) => (
          <section
            className="user-guide__section"
            key={section.id}
            id={section.id}
          >
            <h2>{section.title}</h2>
            <ol>
              {section.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
            {section.bullets && (
              <ul>
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </article>
  );
}
