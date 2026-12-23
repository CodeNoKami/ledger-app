import { Lock } from "lucide-react";
import CustomSelect from "../CustomSelect";
import { ENTRY_EDIT_LOCK_DURATIONS } from "../../utils/entryEditLock";

const OPTIONS = ENTRY_EDIT_LOCK_DURATIONS.map((value) => ({
	value,
	label:
		value === "never"
			? "Never"
			: `${value.slice(0, -1)} days${value === "10d" ? " (default)" : ""}`,
}));

export default function EntryEditLockSection({
	duration,
	onChangeDuration,
}) {
	return (
		<>
			<div className="ios-section-label">Entry Editing</div>
			<div className="ios-group">
				<div className="ios-group-row ios-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							gap: "0.65rem",
							width: "100%",
						}}
					>
						<span
							className="ios-icon"
							style={{ backgroundColor: "var(--ios-orange)" }}
						>
							<Lock size={16} />
						</span>
						<div>
							<div
								className="ios-setting-title"
								data-setting-title="Entry Edit Lock"
							>
								Entry Edit Lock
							</div>
							<div className="ios-setting-desc">
								Prevent editing 2D and 3D entries for a period after creation
							</div>
						</div>
					</div>
					<div style={{ width: "100%", marginTop: "0.6rem" }}>
						<CustomSelect
							id="entryEditLockDuration"
							ariaLabel="Entry edit-lock duration"
							value={duration}
							options={OPTIONS}
							onChange={onChangeDuration}
						/>
					</div>
				</div>
			</div>
		</>
	);
}
