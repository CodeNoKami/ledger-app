import { Lock } from "lucide-react";
import CustomSelect from "../CustomSelect";
import { ENTRY_EDIT_LOCK_DURATIONS } from "../../utils/entryEditLock";
import { useI18n } from "../../i18n";

export default function EntryEditLockSection({
	duration,
	onChangeDuration,
}) {
	const { t } = useI18n();
	const options = ENTRY_EDIT_LOCK_DURATIONS.map((value) => ({
		value,
		label:
			value === "never"
				? t("security.never")
				: `${t("security.days", { count: value.slice(0, -1) })}${
						value === "10d" ? ` ${t("security.default")}` : ""
				  }`,
	}));
	return (
		<>
			<div className="ios-section-label">{t("security.entryEditSection")}</div>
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
								{t("security.entryEditLock")}
							</div>
							<div className="ios-setting-desc">
								{t("security.entryEditDescription")}
							</div>
						</div>
					</div>
					<div style={{ width: "100%", marginTop: "0.6rem" }}>
						<CustomSelect
							id="entryEditLockDuration"
							ariaLabel={t("security.entryEditLock")}
							value={duration}
							options={options}
							onChange={onChangeDuration}
						/>
					</div>
				</div>
			</div>
		</>
	);
}
