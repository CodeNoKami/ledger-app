import {
	ChevronLeft,
	Users,
	Layers,
	Settings,
} from "lucide-react";

export default function Topbar({ path, titleText, isScrolled, onNavigate }) {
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
				className={`ios-pill-btn ios-pill-btn--tint ${
					isHome ? "ios-pill-btn--static" : ""
				}`}
				onClick={
					isHome
						? undefined
						: () =>
								onNavigate(
									path.startsWith("/settings/")
										? "/settings"
										: "/",
								)
				}
			>
				{!isHome && <ChevronLeft size={16} strokeWidth={2.2} />}
				<span>{isHome ? "Ledger" : "Back"}</span>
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
