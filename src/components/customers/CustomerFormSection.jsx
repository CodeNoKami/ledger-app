import { useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { formatTelegramHandle } from "../../utils/ledgerCalc";
import { useI18n } from "../../i18n";

export default function CustomerFormSection({
	editingCust,
	onSetEditingId,
	onSaveCustomer,
	onToast,
}) {
	const { t } = useI18n();
	const [name, setName] = useState(editingCust?.name || "");
	const [gameX, setGameX] = useState(
		editingCust ? String(editingCust.gameX ?? "") : "",
	);
	const [commission, setCommission] = useState(
		editingCust ? String(editingCust.commission ?? "") : "",
	);
	const [commission3d, setCommission3d] = useState(
		editingCust ? String(editingCust.commission3d ?? "") : "",
	);
	const [gameX3d, setGameX3d] = useState(
		editingCust ? String(editingCust.gameX3d ?? "") : "",
	);
	const [roundX3d, setRoundX3d] = useState(
		editingCust ? String(editingCust.roundX3d ?? "") : "",
	);
	const [telegram, setTelegram] = useState(editingCust?.telegram || "");
	const [phoneNo, setPhoneNo] = useState(editingCust?.phoneNo || "");

	const formattedHandle = formatTelegramHandle(telegram).trim();
	const hasUsername = Boolean(formattedHandle && formattedHandle !== "@");

	const handleSubmit = (e) => {
		e.preventDefault();
		const trimmedName = name.trim();
		const trimmedPhone = phoneNo.trim();

		if (!trimmedName) {
			onToast?.(t("customer.nameRequired"));
			return;
		}

		if (!hasUsername && !trimmedPhone) {
			onToast?.(t("customer.phoneOrHandleRequired"));
			return;
		}

		const payload = {
			id: editingCust ? editingCust.id : uuidv4(),
			name: trimmedName,
			gameX: Number(gameX) || 0,
			commission: Number(commission) || 0,
			commission3d: Number(commission3d) || 0,
			gameX3d: Number(gameX3d) || 0,
			roundX3d: Number(roundX3d) || 0,
			telegram: hasUsername ? formattedHandle : "",
			phoneNo: hasUsername ? "" : trimmedPhone,
		};

		onSaveCustomer?.(payload, Boolean(editingCust));
		if (!editingCust) {
			setName("");
			setGameX("");
			setCommission("");
			setCommission3d("");
			setGameX3d("");
			setRoundX3d("");
			setTelegram("");
			setPhoneNo("");
		}
	};

	return (
		<form onSubmit={handleSubmit}>
			<div className="ios-section-label">
				{t(editingCust ? "customer.edit" : "customer.add")}
			</div>
			<div className="ios-group">
				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custName">
						{t("customer.name")}
					</label>
					<input
						type="text"
						id="custName"
						className="ios-inline-input"
						placeholder={t("customer.name")}
						value={name}
						onChange={(e) => setName(e.target.value)}
					/>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custGameX">
						{t("customer.gameX2d")}
					</label>
					<input
						type="number"
						step="any"
						id="custGameX"
						className="ios-inline-input tabular"
						placeholder="80"
						value={gameX}
						onChange={(e) => setGameX(e.target.value)}
					/>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custCommission">
						{t("customer.commission2d")}
					</label>
					<input
						type="number"
						step="any"
						id="custCommission"
						className="ios-inline-input tabular"
						placeholder="10"
						value={commission}
						onChange={(e) => setCommission(e.target.value)}
					/>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custCommission3d">
						{t("customer.commission3d")}
					</label>
					<input
						type="number"
						step="any"
						id="custCommission3d"
						className="ios-inline-input tabular"
						placeholder="24"
						value={commission3d}
						onChange={(e) => setCommission3d(e.target.value)}
					/>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custGameX3d">
						{t("customer.directX3d")}
					</label>
					<input
						type="number"
						step="any"
						id="custGameX3d"
						className="ios-inline-input tabular"
						placeholder="550"
						value={gameX3d}
						onChange={(e) => setGameX3d(e.target.value)}
					/>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custRoundX3d">
						{t("customer.roundX3d")}
					</label>
					<input
						type="number"
						step="any"
						id="custRoundX3d"
						className="ios-inline-input tabular"
						placeholder="10"
						value={roundX3d}
						onChange={(e) => setRoundX3d(e.target.value)}
					/>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custTelegram">
						{t("customer.telegram")}
						<span className="ios-field-hint">
							{t("customer.usernameRequired")}
						</span>
					</label>
					<input
						type="text"
						id="custTelegram"
						className="ios-inline-input"
						placeholder="@username"
						value={telegram}
						onChange={(e) => setTelegram(e.target.value)}
					/>
				</div>

				{!hasUsername && (
					<div className="ios-field-row">
						<label className="ios-field-label" htmlFor="custPhoneNo">
							{t("customer.phoneNo")}
							<span className="ios-field-hint">
								{t("customer.phoneRequired")}
							</span>
						</label>
						<input
							type="tel"
							id="custPhoneNo"
							className="ios-inline-input tabular"
							placeholder="09xxxxxxxxx"
							value={phoneNo}
							onChange={(e) => setPhoneNo(e.target.value)}
						/>
					</div>
				)}
			</div>

			<div style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
				<button type="submit" className="ios-primary-cta">
					<span>
						{t(editingCust ? "customer.saveChanges" : "customer.add")}
					</span>
				</button>
				{editingCust && (
					<button
						type="button"
						className="ios-pill-btn"
						style={{ minHeight: "2.75rem", padding: "0 1rem" }}
						onClick={() => onSetEditingId?.(null)}
					>
						{t("form.cancel")}
					</button>
				)}
			</div>
		</form>
	);
}
