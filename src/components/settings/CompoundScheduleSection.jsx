import { useState } from "react";
import { CalendarRange, RotateCcw } from "lucide-react";
import { haptic } from "../../utils/haptics";
import {
	getStartWeekMarker,
	saveStartWeekMarker,
	clearStartWeekMarker,
} from "../../utils/startWeekMarker";
import { formatSlashDate } from "../../utils/ledgerCalc";
import CustomDatePicker from "../CustomDatePicker";

export default function CompoundScheduleSection({
	startWeekMarker,
	onChangeStartWeekMarker,
	onToast,
}) {
	const [markerDate, setMarkerDate] = useState(() =>
		startWeekMarker !== undefined
			? startWeekMarker || ""
			: getStartWeekMarker(),
	);
	const [prevPropMarker, setPrevPropMarker] = useState(startWeekMarker);

	if (startWeekMarker !== undefined && startWeekMarker !== prevPropMarker) {
		setPrevPropMarker(startWeekMarker);
		setMarkerDate(startWeekMarker || "");
	}

	const handleDateChange = async (e) => {
		const nextDate = e.target.value;
		try {
			const saved = saveStartWeekMarker(nextDate);
			setMarkerDate(saved);
			setPrevPropMarker(saved);
			onChangeStartWeekMarker?.(saved);
			await haptic("light");
			onToast?.(
				saved
					? `Start Week Marker set to ${formatSlashDate(saved)}`
					: "Start Week Marker cleared",
			);
		} catch {
			await haptic("error");
			onToast?.("Invalid date selected");
		}
	};

	const handleClearMarker = async () => {
		if (!markerDate) return;
		clearStartWeekMarker();
		setMarkerDate("");
		setPrevPropMarker("");
		onChangeStartWeekMarker?.("");
		await haptic("light");
		onToast?.("Start Week Marker reset to default");
	};

	return (
		<>
			<div className="ios-section-label">Compound &amp; Schedule</div>
			<div className="ios-group">
				<div className="ios-group-row ios-group-row--col">
					<div
						style={{
							display: "flex",
							alignItems: "center",
							justifyContent: "space-between",
							gap: "0.65rem",
							width: "100%",
						}}
					>
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: "0.65rem",
								flex: 1,
								minWidth: 0,
							}}
						>
							<span
								className="ios-icon"
								style={{ backgroundColor: "var(--ios-orange)" }}
							>
								<CalendarRange size={16} />
							</span>
							<div>
								<div
									className="ios-setting-title"
									data-setting-title="Start Week Marker"
								>
									Start Week Marker
								</div>
								<div className="ios-setting-desc">
									{markerDate
										? `Default Compound start date: ${formatSlashDate(
												markerDate,
										  )} (still editable in Compound)`
										: "Default Compound start date (optional; still editable in Compound)"}
								</div>
							</div>
						</div>

						{markerDate && (
							<button
								type="button"
								className="ios-pill-btn"
								onClick={handleClearMarker}
								aria-label="Clear Start Week Marker"
							>
								<RotateCcw size={13} />
								<span>Clear</span>
							</button>
						)}
					</div>

					<div
						style={{
							width: "100%",
							marginTop: "0.6rem",
						}}
					>
						<CustomDatePicker
							id="settingsStartWeekMarker"
							ariaLabel="Start Week Marker Date"
							value={markerDate}
							placeholder="Pick start week date"
							showIcon
							fullWidth
							allowClear
							onChange={handleDateChange}
						/>
					</div>
				</div>
			</div>
		</>
	);
}
