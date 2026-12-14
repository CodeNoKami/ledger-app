import { useState } from "react";
import { CalendarDays, CalendarRange } from "lucide-react";
import { haptic } from "../utils/haptics";
import Daily from "../components/Daily";
import Compound from "../components/Compound";

export default function HomeView({
	customers = [],
	entries = [],
	selectedDate,
	showAllDates,
	isScrolled,
	onDateChange,
	onTodayClick,
	onToggleAllDates,
	onCopySuccess,
	onEditEntry,
	onDeleteEntry,
	onCreateClick,
}) {
	// Default tab က "daily" ဖြစ်ပြီး "compound" သို့ ပြောင်းနှိပ်နိုင်ပါတယ်
	const [activeTab, setActiveTab] = useState("daily");

	const handleTabChange = async (tab) => {
		if (tab === activeTab) return;
		await haptic("light");
		setActiveTab(tab);
	};

	return (
		<div className="home-wrapper">
			{activeTab === "daily" ? (
				<Daily
					entries={entries}
					selectedDate={selectedDate}
					showAllDates={showAllDates}
					onDateChange={onDateChange}
					onTodayClick={onTodayClick}
					onToggleAllDates={onToggleAllDates}
					onCopySuccess={onCopySuccess}
					onEditEntry={onEditEntry}
					onDeleteEntry={onDeleteEntry}
					onCreateClick={onCreateClick}
					isScrolled={isScrolled}
				/>
			) : (
				<Compound
					customers={customers}
					entries={entries}
					onCopySuccess={onCopySuccess}
					onEditEntry={onEditEntry}
					onDeleteEntry={onDeleteEntry}
					isScrolled={isScrolled}
				/>
			)}

			<nav className="floating-bottom-bar" aria-label="Settlement Mode">
				<div className="floating-bottom-bar__pill">
					<button
						type="button"
						aria-pressed={activeTab === "daily"}
						className={`floating-bottom-bar__item ${
							activeTab === "daily" ? "is-active" : ""
						}`}
						onClick={() => handleTabChange("daily")}
					>
						<span className="floating-bottom-bar__icon">
							<CalendarDays size={18} />
						</span>
						<span className="floating-bottom-bar__label">Daily</span>
					</button>

					<button
						type="button"
						aria-pressed={activeTab === "compound"}
						className={`floating-bottom-bar__item ${
							activeTab === "compound" ? "is-active" : ""
						}`}
						onClick={() => handleTabChange("compound")}
					>
						<span className="floating-bottom-bar__icon">
							<CalendarRange size={18} />
						</span>
						<span className="floating-bottom-bar__label">Compound</span>
					</button>
				</div>
			</nav>
		</div>
	);
}
