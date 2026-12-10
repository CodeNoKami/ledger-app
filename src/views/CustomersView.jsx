import { useState } from "react";
import { v4 as uuidv4 } from "uuid";
import { formatTelegramHandle } from "../utils/ledgerCalc";

function CustomerFormSection({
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
			telegram: hasUsername ? formattedHandle : "",
			phoneNo: hasUsername ? "" : trimmedPhone,
		};

		onSaveCustomer(payload, Boolean(editingCust));
		if (!editingCust) {
			setName("");
			setGameX("");
			setCommission("");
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
						gameX (အဆ)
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
						Commission %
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
						onClick={() => onSetEditingId(null)}
					>
						Cancel
					</button>
				)}
			</div>
		</form>
	);
}

export default function CustomersView({
	customers,
	editingCustomerId,
	onSetEditingId,
	onSaveCustomer,
	onDeleteCustomer,
	onToast,
}) {
	const editingCust = editingCustomerId
		? customers.find((c) => c.id === editingCustomerId) || null
		: null;

	return (
		<>
			<h1 className="ios-large-title">Customers</h1>

			<CustomerFormSection
				key={editingCust ? editingCust.id : "new-customer"}
				editingCust={editingCust}
				onSetEditingId={onSetEditingId}
				onSaveCustomer={onSaveCustomer}
				onToast={onToast}
			/>

			<div className="ios-section-label">Customer List</div>
			<div className="ios-group">
				{customers.length === 0 ? (
					<div className="ios-group-row">
						<span className="ios-calc-sub" style={{ marginTop: 0 }}>
							No customers yet.
						</span>
					</div>
				) : (
					customers.map((c) => (
						<div className="ios-customer-row" key={c.id}>
							<div>
								<div className="ios-customer-title">{c.name}</div>
								<div className="ios-customer-meta tabular">
									{c.telegram || c.phoneNo || "No contact"} · gameX{" "}
									{c.gameX}x · Comm {c.commission}%
								</div>
							</div>
							<div style={{ display: "flex", gap: "0.25rem" }}>
								<button
									type="button"
									className="ios-pill-btn ios-pill-btn--tint"
									onClick={() => onSetEditingId(c.id)}
								>
									Edit
								</button>
								<button
									type="button"
									className="ios-pill-btn ios-pill-btn--tint ios-pill-btn--danger"
									onClick={() => onDeleteCustomer(c.id)}
								>
									Delete
								</button>
							</div>
						</div>
					))
				)}
			</div>
		</>
	);
}
