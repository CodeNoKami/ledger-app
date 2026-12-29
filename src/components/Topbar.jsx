import { ChevronLeft, Users, Layers, Settings } from "lucide-react";
import LedgerLogo from "./icon/LedgerLogo";
import { useI18n } from "../i18n";

export default function Topbar({
  path,
  titleText,
  isScrolled,
  onBack,
  onNavigate,
}) {
  const isHome = path === "/";
  const { t } = useI18n();

  return (
    <header
      className={`lg-topbar lg-glass-material ${
        isScrolled ? "is-scrolled" : ""
      }`}
      id="topbar"
    >
      {isHome && (
        <span className="lg-topbar__brand">
          <LedgerLogo size={45} useAccent />
        </span>
      )}
      {!isHome && (
        <button
          type="button"
          className={`lg-pill-btn ${isHome ? "lg-pill-btn--static" : ""}`}
          aria-label={isHome ? undefined : t("nav.back")}
          onClick={isHome ? undefined : onBack}
        >
          <ChevronLeft size={16} strokeWidth={2.2} />
        </button>
      )}

      <div className="lg-topbar__title lg-navigation-title--inline">
        {titleText}
      </div>

      <div className="lg-topbar__right">
        <button
          type="button"
          className={`lg-pill-btn ${path === "/customers" ? "is-active" : ""}`}
          aria-label={t("nav.customers")}
          onClick={() => onNavigate(path === "/customers" ? "/" : "/customers")}
        >
          {path === "/customers" ? <Layers size={16} /> : <Users size={16} />}
        </button>

        <button
          type="button"
          className={`lg-pill-btn ${
            path.startsWith("/settings") ? "is-active" : ""
          }`}
          aria-label={t("nav.settings")}
          onClick={() =>
            onNavigate(
              path === "/settings"
                ? "/"
                : path.startsWith("/settings/")
                  ? "/settings"
                  : "/settings",
            )
          }
        >
          <Settings size={16} />
        </button>
      </div>
    </header>
  );
}
