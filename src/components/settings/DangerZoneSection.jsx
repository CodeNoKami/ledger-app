import { AlertTriangle, Trash2, Users } from "lucide-react";
import { haptic } from "../../utils/haptics";

export default function DangerZoneSection({ onSelectDangerAction }) {
	return (
		<>
			<div className="ios-section-label">Danger Zone</div>
			<div className="ios-group">
				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<AlertTriangle size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Delete All Calculation Entries"
								style={{ color: "var(--ios-red)" }}
							>
								Delete All Calculation Entries
							</div>
							<div className="ios-setting-desc">
								Delete all entries. Undo is available for 5 seconds.
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--danger"
						onClick={async () => {
							await haptic("warning");
							onSelectDangerAction?.("entries");
						}}
					>
						<Trash2 size={15} />
						<span>Delete All</span>
					</button>
				</div>

				<div className="ios-group-row">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							flex: 1,
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-red)" }}
						>
							<Users size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Delete All Customers"
								style={{ color: "var(--ios-red)" }}
							>
								Delete All Customer
							</div>
							<div className="ios-setting-desc">
								Delete all customers. Undo is available for 5 seconds.
							</div>
						</div>
					</div>
					<button
						type="button"
						className="ios-pill-btn ios-pill-btn--danger"
						onClick={async () => {
							await haptic("warning");
							onSelectDangerAction?.("customers");
						}}
					>
						<Trash2 size={15} />
						<span>Delete All</span>
					</button>
				</div>
			</div>
		</>
	);
}
