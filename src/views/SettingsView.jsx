import { useState } from "react";
import AppearanceSection from "../components/settings/AppearanceSection";
import CompoundScheduleSection from "../components/settings/CompoundScheduleSection";
import HolidaySection from "../components/settings/HolidaySection";
import BackupSecuritySection from "../components/settings/BackupSecuritySection";
import AboutPrivacySection from "../components/settings/AboutPrivacySection";
import DangerZoneSection from "../components/settings/DangerZoneSection";
import HardConfirmModal from "../components/settings/HardConfirmModal";
import AppVersionSection from "../components/settings/AppVersionSection";
import Disclaimer from "../components/settings/Disclaimer";
import {
  getDriveAccessToken,
  signInGoogleDrive,
  clearDriveAccessToken,
} from "../utils/googleAuthDrive";

const DANGER_CONFIGS = {
  entries: {
    modalKey: "entries-modal",
    title: "Delete All Calculation Entries?",
    description:
      "This action cannot be undone. All calculation entries will be permanently deleted.",
    toastMessage: "All calculation entries have been deleted.",
    handlerKey: "onDeleteAllCalculations",
  },
  customers: {
    modalKey: "customers-modal",
    title: "Delete All Customer?",
    description:
      "This action cannot be undone. All customer records will be permanently deleted.",
    toastMessage: "All customers have been deleted.",
    handlerKey: "onDeleteAllCustomers",
  },
};

export default function SettingsView({
  theme,
  accent,
  startWeekMarker,
  onChangeStartWeekMarker,
  holidayDates,
  onChangeHolidayDates,
  customersCount,
  entriesCount,
  entries3dCount = 0,
  onToggleTheme,
  onSelectAccent,
  onDeleteAllCalculations,
  onDeleteAllCustomers,
  onRestoreComplete,
  onToast,
  isScrolled,
}) {
  const [dangerModal, setDangerModal] = useState(null); // "entries" | "customers" | null

  const activeDangerConfig = dangerModal ? DANGER_CONFIGS[dangerModal] : null;
  const handlers = {
    onDeleteAllCalculations,
    onDeleteAllCustomers,
  };

  return (
    <>
      <h1 className={`ios-large-title ${isScrolled ? "is-scrolled" : ""}`}>
        Settings
      </h1>
      <AppearanceSection
        theme={theme}
        accent={accent}
        onToggleTheme={onToggleTheme}
        onSelectAccent={onSelectAccent}
        onToast={onToast}
      />
      <CompoundScheduleSection
        startWeekMarker={startWeekMarker}
        onChangeStartWeekMarker={onChangeStartWeekMarker}
        onToast={onToast}
      />
      <HolidaySection
        holidayDates={holidayDates}
        onChangeHolidayDates={onChangeHolidayDates}
        onToast={onToast}
      />
      <BackupSecuritySection
        customersCount={customersCount}
        entriesCount={entriesCount}
        entries3dCount={entries3dCount}
        getDriveAccessToken={getDriveAccessToken}
        signInGoogleDrive={signInGoogleDrive}
        clearDriveAccessToken={clearDriveAccessToken}
        onRestoreComplete={onRestoreComplete}
        onToast={onToast}
      />
      <AboutPrivacySection
        customersCount={customersCount}
        entriesCount={entriesCount}
      />
      <DangerZoneSection onSelectDangerAction={setDangerModal} />

      <AppVersionSection appName="Ledger" />

      <Disclaimer />

      <HardConfirmModal
        open={Boolean(activeDangerConfig)}
        modalKey={activeDangerConfig?.modalKey}
        title={activeDangerConfig?.title}
        description={activeDangerConfig?.description}
        confirmWord="DELETE"
        onClose={() => setDangerModal(null)}
        onConfirm={async () => {
          if (!activeDangerConfig) return;
          await handlers[activeDangerConfig.handlerKey]?.();
          onToast?.(activeDangerConfig.toastMessage);
        }}
      />
    </>
  );
}
