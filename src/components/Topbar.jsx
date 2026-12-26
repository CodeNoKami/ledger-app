import {
	ChevronLeft,
	Users,
	Layers,
	Settings,
} from "lucide-react";
import ledgerLogoSvg from "../assets/svg/icon.svg?raw";

export default function Topbar({
	path,
	titleText,
	isScrolled,
	onBack,
	onNavigate,
}) {
	const isHome = path === "/";

	return (
		<header
			className={`ios-topbar ios-glass-material ${
				isScrolled ? "is-scrolled" : ""
			}`}
			id="topbar"
		>
			<button
				type="button"
				className={`ios-pill-btn ${
					isHome ? "ios-pill-btn--static" : ""
				}`}
				aria-label={isHome ? undefined : "Back"}
				onClick={
					isHome
						? undefined
						: onBack
				}
			>
				{!isHome && <ChevronLeft size={16} strokeWidth={2.2} />}
				{isHome && (
					<span
						className="ios-topbar__brand"
						dangerouslySetInnerHTML={{ __html: ledgerLogoSvg }}
					/>
				)}
			</button>

			<div className="ios-topbar__title ios-navigation-title--inline">
				{titleText}
			</div>

			<div className="ios-topbar__right">
				<button
					type="button"
					className={`ios-pill-btn ${path === "/customers" ? "is-active" : ""}`}
					aria-label="Customers"
					onClick={() =>
						onNavigate(path === "/customers" ? "/" : "/customers")
					}
				>
					{path === "/customers" ? (
						<Layers size={16} />
					) : (
						<Users size={16} />
					)}
				</button>

				<button
					type="button"
					className={`ios-pill-btn ${
						path.startsWith("/settings") ? "is-active" : ""
					}`}
					aria-label="Settings"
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
