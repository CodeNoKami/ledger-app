import { useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { formatTelegramHandle } from "../../utils/ledgerCalc";

export default function CustomerFormSection({
	editingCust,
	onSetEditingId,
	onSaveCustomer,
	onToast,
}) {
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
			onToast?.("Name is required");
			return;
		}

		if (!hasUsername && !trimmedPhone) {
			onToast?.("If no @username, Phone No is required");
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
				{editingCust ? "Edit Customer" : "Add Customer"}
			</div>
			<div className="ios-group">
				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custName">
						Name
					</label>
					<input
						type="text"
						id="custName"
						className="ios-inline-input"
						placeholder="Name"
						value={name}
						onChange={(e) => setName(e.target.value)}
					/>
				</div>

				<div className="ios-field-row">
					<label className="ios-field-label" htmlFor="custGameX">
						2D gameX (အဆ)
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
						2D Commission %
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
						3D Commission %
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
						3D DirectX (ဒဲ့)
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
						3D RoundX (တွဒ်)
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
						Telegram
						<span className="ios-field-hint">
							Required if @username exists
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
							Phone No
							<span className="ios-field-hint">
								Required when no @username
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
					<span>{editingCust ? "Save Changes" : "Add Customer"}</span>
				</button>
				{editingCust && (
					<button
						type="button"
						className="ios-pill-btn"
						style={{ minHeight: "2.75rem", padding: "0 1rem" }}
						onClick={() => onSetEditingId?.(null)}
					>
						Cancel
					</button>
				)}
			</div>
		</form>
	);
}
