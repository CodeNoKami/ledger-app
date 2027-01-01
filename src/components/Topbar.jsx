import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
	ArchiveRestore,
	BookOpen,
	CalendarDays,
	ChevronLeft,
	Menu,
	Settings,
	Users,
	X,
} from "lucide-react";
import LedgerLogo from "./icon/LedgerLogo";
import { useI18n } from "../i18n";
import { useOverlayStack } from "../utils/overlayStack";

export default function Topbar({
	path,
	titleText,
	isScrolled,
	onBack,
	onNavigate,
}) {
	const isHome = path === "/";
	const { t } = useI18n();
	const [menuOpen, setMenuOpen] = useState(false);

	useOverlayStack(menuOpen, () => setMenuOpen(false));

	useEffect(() => {
		const closeOnEscape = (event) => {
			if (event.key === "Escape") setMenuOpen(false);
		};
		const closeOnDesktop = () => {
			if (window.innerWidth >= 768) setMenuOpen(false);
		};
		document.addEventListener("keydown", closeOnEscape);
		window.addEventListener("resize", closeOnDesktop);
		return () => {
			document.removeEventListener("keydown", closeOnEscape);
			window.removeEventListener("resize", closeOnDesktop);
		};
	}, []);

	const navigationItems = [
		{ to: "/customers", label: t("nav.customers"), Icon: Users },
		{ to: "/trash", label: t("trash.title"), Icon: ArchiveRestore },
		{ to: "/yearly", label: t("nav.yearlySummary"), Icon: CalendarDays },
		{ to: "/settings", label: t("nav.settings"), Icon: Settings },
		{ to: "/user-guide", label: t("nav.userGuide"), Icon: BookOpen },
	];
	const isActive = (target) =>
		target === "/settings"
			? path.startsWith("/settings")
			: target === "/"
				? path === "/"
				: path === target;
	const navigateTo = (target) => {
		setMenuOpen(false);
		onNavigate?.(target);
	};

	return (
		<>
		<header
			className={`lg-topbar lg-glass-material ${
				isScrolled ? "is-scrolled" : ""
			}`}
			id="topbar"
		>
			{isHome ? (
				<span className="lg-topbar__brand">
					<LedgerLogo size={45} useAccent />
				</span>
			) : (
				<button
					type="button"
					className="lg-pill-btn lg-topbar__back"
					aria-label={t("nav.back")}
					onClick={onBack}
				>
					<ChevronLeft size={16} strokeWidth={2.2} />
				</button>
			)}

			<div className="lg-topbar__title lg-navigation-title--inline">
				{titleText}
			</div>

			<div className="lg-topbar__right">
				<nav className="lg-topbar__desktop-nav" aria-label={t("nav.primary")}>
					{navigationItems
						.filter(
							({ to }) =>
								["/customers", "/trash", "/yearly", "/settings"].includes(to),
						)
						.map(({ to, label, Icon }) => (
						<button
							key={to}
							type="button"
							className={`lg-pill-btn ${isActive(to) ? "is-active" : ""}`}
							aria-label={label}
							aria-current={isActive(to) ? "page" : undefined}
							onClick={() => navigateTo(to)}
						>
							<Icon size={16} />
						</button>
					))}
				</nav>
				<button
					type="button"
					className="lg-pill-btn lg-topbar__menu-toggle"
					aria-label={t(menuOpen ? "nav.closeMenu" : "nav.openMenu")}
					aria-expanded={menuOpen}
					aria-controls="topbar-mobile-menu"
					onClick={() => setMenuOpen((open) => !open)}
				>
					{menuOpen ? <X size={18} /> : <Menu size={18} />}
				</button>
			</div>

		</header>
		{menuOpen && typeof document !== "undefined"
			? createPortal(
					<>
						<div
							className="lg-topbar__mobile-overlay"
							aria-hidden="true"
							onPointerDown={() => setMenuOpen(false)}
						/>
						<nav
							className="lg-topbar__drawer lg-glass-material"
							id="topbar-mobile-menu"
							aria-label={t("nav.primary")}
						>
							{navigationItems.map(({ to, label, Icon }) => (
								<button
									key={to}
									type="button"
									className={`lg-topbar__drawer-item ${isActive(to) ? "is-active" : ""}`}
									aria-current={isActive(to) ? "page" : undefined}
									onClick={() => navigateTo(to)}
								>
									<Icon size={18} aria-hidden="true" />
									<span>{label}</span>
								</button>
							))}
						</nav>
					</>,
					document.body,
				)
			: null}
		</>
	);
}
