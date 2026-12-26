import { memo } from "react";
import { useI18n } from "../../i18n";

const STICKY_NAME_TD_STYLE = {
	position: "sticky",
	left: 0,
	zIndex: 2,
	backgroundColor: "var(--ios-grouped-card, var(--ios-card, #1c1c1e))",
	boxShadow: "8px 0 10px -10px var(--sticky-table-shadow)",
};

function formatRate(val, suffix) {
	if (val === undefined || val === null || val === "") return "-";
	return `${val}${suffix}`;
}

function CustomerRow({ customer, onEdit, onDelete }) {
	const { t } = useI18n();
	if (!customer) return null;

	const gameXText = formatRate(customer.gameX, "x");
	const commText = formatRate(customer.commission, "%");
	const comm3dText = formatRate(customer.commission3d, "%");
	const gameX3dText = formatRate(customer.gameX3d, "x");
	const roundX3dText = formatRate(customer.roundX3d, "x");
	const telegramText = customer.telegram?.trim() || "";
	const phoneText = customer.phoneNo?.trim() || "";

	return (
		<tr className="ios-customer-tr">
			<td
				className="ios-customer-td ios-customer-td--name"
				style={STICKY_NAME_TD_STYLE}
			>
				{customer.name || "-"}
			</td>
			<td className="ios-customer-td is-num tabular">{gameXText}</td>
			<td className="ios-customer-td is-num tabular">{commText}</td>
			<td className="ios-customer-td is-num tabular">{comm3dText}</td>
			<td className="ios-customer-td is-num tabular">{gameX3dText}</td>
			<td className="ios-customer-td is-num tabular">{roundX3dText}</td>
			<td className="ios-customer-td">{telegramText}</td>
			<td className="ios-customer-td tabular">{phoneText}</td>
			<td className="ios-customer-td is-actions">
				<div className="ios-customer-actions">
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--tint"
						onClick={() => onEdit?.(customer.id)}
					>
						{t("card.edit")}
					</button>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--danger"
						onClick={() => onDelete?.(customer.id)}
					>
						{t("card.delete")}
					</button>
				</div>
			</td>
		</tr>
	);
}

export default memo(CustomerRow);
