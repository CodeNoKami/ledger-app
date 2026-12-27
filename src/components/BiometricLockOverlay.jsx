import { Fingerprint, Lock } from "lucide-react";

export default function BiometricLockOverlay({
	isLocked,
	unlocking,
	onUnlock,
}) {
	if (!isLocked) return null;

	return (
		<div className="lg-modal-backdrop lg-lock-backdrop is-open">
			<div
				className="lg-modal lg-lock-modal"
			>
				<div className="lg-lock-icon">
					<Lock size={22} />
				</div>
				<h3 className="lg-modal__title">Ledger Locked</h3>
				<p className="lg-modal__sub lg-lock-sub">
					Authenticate with biometrics to continue
				</p>
				<button
					type="button"
					className="lg-chip is-active lg-lock-button"
					disabled={unlocking}
					onClick={onUnlock}
				>
					<Fingerprint size={16} />
					<span>{unlocking ? "Verifying..." : "Unlock Now"}</span>
				</button>
			</div>
		</div>
	);
}
