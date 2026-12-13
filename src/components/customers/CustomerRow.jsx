import { memo } from "react";

function CustomerRow({ customer, onEdit, onDelete }) {
	if (!customer) return null;

	const gameXText =
		customer.gameX !== undefined &&
		customer.gameX !== null &&
		customer.gameX !== ""
			? `${customer.gameX}x`
			: "-";
	const commText =
		customer.commission !== undefined &&
		customer.commission !== null &&
		customer.commission !== ""
			? `${customer.commission}%`
			: "-";
	const telegramText = customer.telegram?.trim() || "";
	const phoneText = customer.phoneNo?.trim() || "";

	return (
		<tr className="ios-customer-tr">
			<td className="ios-customer-td ios-customer-td--name">
				{customer.name || "-"}
			</td>
			<td className="ios-customer-td is-num tabular">{gameXText}</td>
			<td className="ios-customer-td is-num tabular">{commText}</td>
			<td className="ios-customer-td">{telegramText}</td>
			<td className="ios-customer-td tabular">{phoneText}</td>
			<td className="ios-customer-td is-actions">
				<div className="ios-customer-actions">
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--tint"
						onClick={() => onEdit?.(customer.id)}
					>
						Edit
					</button>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--danger"
						onClick={() => onDelete?.(customer.id)}
					>
						Delete
					</button>
				</div>
			</td>
		</tr>
	);
}

export default memo(CustomerRow);
