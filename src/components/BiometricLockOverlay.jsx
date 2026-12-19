import { Fingerprint, Lock } from "lucide-react";

export default function BiometricLockOverlay({
	isLocked,
	unlocking,
	onUnlock,
}) {
	if (!isLocked) return null;

	return (
		<div className="ios-modal-backdrop ios-lock-backdrop is-open">
			<div
				className="ios-modal ios-lock-modal"
			>
				<div className="ios-lock-icon">
					<Lock size={22} />
				</div>
				<h3 className="ios-modal__title">Ledger Locked</h3>
				<p className="ios-modal__sub ios-lock-sub">
					Authenticate with biometrics to continue
				</p>
				<button
					type="button"
					className="ios-chip is-active ios-lock-button"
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
