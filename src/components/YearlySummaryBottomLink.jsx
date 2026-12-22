import { NavLink } from "react-router-dom";
import { ReceiptText } from "lucide-react";

export default function YearlySummaryBottomLink() {
	return (
		<NavLink
			to="/yearly"
			end
			aria-label="Yearly Summary"
			className={({ isActive }) =>
				`floating-bottom-bar__yearly${isActive ? " is-active" : ""}`
			}
		>
			<ReceiptText size={17} aria-hidden="true" />
			<span className="floating-bottom-bar__yearly-label">Yearly</span>
		</NavLink>
	);
}
