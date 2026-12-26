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
import { useI18n } from "../../i18n";

export default function CompoundScheduleSection({
	startWeekMarker,
	onChangeStartWeekMarker,
	onToast,
}) {
	const { t } = useI18n();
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
					? t("calendar.startWeekSaved", {
							date: formatSlashDate(saved),
						})
					: t("calendar.startWeekCleared"),
			);
		} catch {
			await haptic("error");
			onToast?.(t("calendar.invalidDate"));
		}
	};

	const handleClearMarker = async () => {
		if (!markerDate) return;
		clearStartWeekMarker();
		setMarkerDate("");
		setPrevPropMarker("");
		onChangeStartWeekMarker?.("");
		await haptic("light");
		onToast?.(t("calendar.startWeekReset"));
	};

	return (
		<>
			<div className="ios-section-label">{t("calendar.section")}</div>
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
									{t("calendar.startWeek")}
								</div>
								<div className="ios-setting-desc">
									{markerDate
										? t("calendar.startWeekSet", {
												date: formatSlashDate(markerDate),
											})
										: t("calendar.startWeekDefault")}
								</div>
							</div>
						</div>

						{markerDate && (
							<button
								type="button"
								className="ios-pill-btn"
								onClick={handleClearMarker}
								aria-label={t("calendar.clearStartWeek")}
							>
								<RotateCcw size={13} />
								<span>{t("calendar.clear")}</span>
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
							ariaLabel={t("calendar.startWeekDate")}
							value={markerDate}
							placeholder={t("calendar.pickStartWeek")}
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
