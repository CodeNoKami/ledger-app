import { Fingerprint, Lock } from "lucide-react";

export default function BiometricLockOverlay({
	isLocked,
	unlocking,
	onUnlock,
}) {
	if (!isLocked) return null;

	return (
		<div className="ios-modal-backdrop is-open" style={{ zIndex: 9999 }}>
			<div
				className="ios-modal"
				style={{ textAlign: "center", padding: "1.5rem" }}
			>
				<div
					style={{
						width: 48,
						height: 48,
						borderRadius: "999px",
						margin: "0 auto 0.75rem",
						display: "grid",
						placeItems: "center",
						background: "var(--ios-accent-soft)",
						color: "var(--ios-accent)",
					}}
				>
					<Lock size={22} />
				</div>
				<h3 className="ios-modal__title">Ledger Locked</h3>
				<p className="ios-modal__sub" style={{ marginTop: "0.35rem" }}>
					Authenticate with biometrics to continue
				</p>
				<button
					type="button"
					className="ios-chip is-active"
					style={{ marginTop: "1rem", justifyContent: "center" }}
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
