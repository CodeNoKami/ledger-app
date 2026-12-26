import { NavLink } from "react-router-dom";
import { ReceiptText } from "lucide-react";
import { useI18n } from "../i18n";

export default function YearlySummaryBottomLink() {
	const { t } = useI18n();
	return (
		<NavLink
			to="/yearly"
			end
			aria-label={t("nav.yearlySummary")}
			className={({ isActive }) =>
				`floating-bottom-bar__yearly${isActive ? " is-active" : ""}`
			}
		>
			<ReceiptText size={17} aria-hidden="true" />
			<span className="floating-bottom-bar__yearly-label">
				{t("nav.yearly")}
			</span>
		</NavLink>
	);
}
