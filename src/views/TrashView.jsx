import { useEffect, useMemo, useRef, useState } from "react";
import {
	delete3dEntryById,
	deleteCustomerById,
	deleteEntryById,
	deleteSettlementById,
	get3dEntries,
	getCustomers,
	getEntries,
	getSettlements,
	upsert3dEntry,
	upsertCustomer,
	upsertEntry,
	upsertSettlement,
} from "../db/ledgerDb";
import Modal from "../components/Modal";
import HardConfirmModal from "../components/settings/HardConfirmModal";
import LgSegmentedSlider from "../components/LgSegmentedSlider";
import { useI18n } from "../i18n";
import {
	calcEntryResult,
	formatNumber,
	formatSlashDate,
} from "../utils/ledgerCalc";
import { calculate3dEntry } from "../utils/ledger3dCalc";

export const RETENTION_DAYS = 30;
const RETENTION_MS = RETENTION_DAYS * 24 * 60 * 60 * 1000;
const FILTERS = ["all", "customers", "2d", "3d", "payments"];

function retentionInfo(deletedAt) {
	const deletedMs = Date.parse(deletedAt || "");
	const remainingMs = deletedMs + RETENTION_MS - Date.now();
	const restorable = Number.isFinite(deletedMs) && remainingMs > 0;
	return {
		restorable,
		remainingDays: restorable
			? Math.ceil(remainingMs / (24 * 60 * 60 * 1000))
			: 0,
	};
}

function getRecordKey(record) {
	return `${record.type}:${record.item.id}`;
}

function formatDetailDate(value) {
	if (!value) return "";
	const date = new Date(value);
	return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
}

function getRestorePreview(record, t) {
	const { item } = record;
	const details = [
		{
			label: t("trash.restoreType"),
			value: t(`trash.filter.${record.filter}`),
		},
		{
			label: t("trash.restoreName"),
			value: item.name || item.customerName || record.title,
		},
	];

	if (record.type === "customer") {
		if (item.phoneNo) {
			details.push({ label: t("customer.phoneNo"), value: item.phoneNo });
		}
		if (item.telegram) {
			details.push({ label: t("customer.telegram"), value: item.telegram });
		}
	} else if (record.type === "2d") {
		if (item.originalDate) {
			details.push({
				label: t("trash.restoreDate"),
				value: formatSlashDate(item.originalDate),
			});
		}
		details.push({
			label: t("ledger.net"),
			value: formatNumber(calcEntryResult(item)),
		});
	} else if (record.type === "3d") {
		if (item.originalDate) {
			details.push({
				label: t("trash.restoreDate"),
				value: formatSlashDate(item.originalDate),
			});
		}
		details.push({
			label: t("ledger.net"),
			value: formatNumber(calculate3dEntry(item).result3d),
		});
	} else {
		if (item.customerName || item.customerId) {
			details.push({
				label: t("customer.name"),
				value:
					record.customerName || item.customerName || item.customerId,
			});
		}
		details.push({
			label: t("settlement.amount"),
			value: formatNumber(item.amount),
		});
		details.push({
			label: t("settlement.method"),
			value: t(`settlement.method.${item.method || "cash"}`),
		});
		if (item.settledAt) {
			details.push({
				label: t("trash.restoreDate"),
				value: formatDetailDate(item.settledAt),
			});
		}
		if (item.note) {
			details.push({ label: t("settlement.note"), value: item.note });
		}
	}

	details.push({
		label: t("trash.deletedDate"),
		value: formatDetailDate(item.deletedAt),
	});
	const { restorable, remainingDays } = retentionInfo(item.deletedAt);
	details.push({
		label: t("trash.restoreTimeLeft"),
		value: restorable
			? t("trash.daysRemaining", { count: remainingDays })
			: t("trash.expired"),
	});

	return details.map(({ label, value }) => `${label}: ${value}`).join("\n");
}

async function loadDeletedRecords() {
	const [customers, entries, entries3d, settlements] = await Promise.all([
		getCustomers({ includeDeleted: true }),
		getEntries({ includeDeleted: true }),
		get3dEntries({ includeDeleted: true }),
		getSettlements({ includeDeleted: true }),
	]);
	const customerNameById = new Map(
		customers.map((customer) => [String(customer.id), customer.name]),
	);
	return [
		...customers
			.filter((item) => item.deletedAt)
			.map((item) => ({
				type: "customer",
				filter: "customers",
				title: item.name || "Customer",
				detail: item.phoneNo || item.telegram || "",
				item,
			})),
		...entries
			.filter((item) => item.deletedAt)
			.map((item) => ({
				type: "2d",
				filter: "2d",
				title: item.customerName || "2D entry",
				detail: item.originalDate || "",
				item,
			})),
		...entries3d
			.filter((item) => item.deletedAt)
			.map((item) => ({
				type: "3d",
				filter: "3d",
				title: item.customerName || "3D entry",
				detail: item.originalDate || "",
				item,
			})),
		...settlements
			.filter((item) => item.deletedAt)
			.map((item) => ({
				type: "settlement",
				filter: "payments",
				title: `Payment · ${item.method || "cash"}`,
				detail: `${item.amount.toLocaleString()} · ${item.settledAt || ""}`,
				customerName:
					customerNameById.get(String(item.customerId)) || "",
				item,
			})),
	].sort(
		(a, b) => Date.parse(b.item.deletedAt) - Date.parse(a.item.deletedAt),
	);
}

const RESTORE_OPERATIONS = {
	customer: upsertCustomer,
	"2d": upsertEntry,
	"3d": upsert3dEntry,
	settlement: upsertSettlement,
};

const DELETE_OPERATIONS = {
	customer: deleteCustomerById,
	"2d": deleteEntryById,
	"3d": delete3dEntryById,
	settlement: deleteSettlementById,
};

export default function TrashView({ onDataChanged, onToast, isScrolled }) {
	const { t } = useI18n();
	const [filter, setFilter] = useState("all");
	const [records, setRecords] = useState([]);
	const [error, setError] = useState("");
	const [pendingRestore, setPendingRestore] = useState(null);
	const [pendingDelete, setPendingDelete] = useState(null);
	const [busyId, setBusyId] = useState(null);
	const [bulkBusy, setBulkBusy] = useState(false);
	const [selectedKeys, setSelectedKeys] = useState(() => new Set());
	const selectAllRef = useRef(null);
	const filterOptions = useMemo(
		() =>
			FILTERS.map((value) => ({ value, label: t(`trash.filter.${value}`) })),
		[t],
	);

	const reload = async () => {
		try {
			setError("");
			const loadedRecords = await loadDeletedRecords();
			setRecords(loadedRecords);
			const recordKeys = new Set(loadedRecords.map(getRecordKey));
			setSelectedKeys((previous) =>
				new Set([...previous].filter((key) => recordKeys.has(key))),
			);
		} catch (loadError) {
			console.error("Could not load recently deleted records:", loadError);
			setError(loadError.message || t("trash.loadFailed"));
		}
	};

	useEffect(() => {
		let active = true;
		loadDeletedRecords()
			.then((loadedRecords) => {
				if (active) {
					setRecords(loadedRecords);
					setError("");
				}
			})
			.catch((loadError) => {
				console.error(
					"Could not load recently deleted records:",
					loadError,
				);
				if (active) setError(loadError.message || t("trash.loadFailed"));
			});
		return () => {
			active = false;
		};
	}, [t]);

	const visibleRecords = useMemo(
		() =>
			filter === "all"
				? records
				: records.filter((record) => record.filter === filter),
		[filter, records],
	);
	const selectedRecords = useMemo(
		() => records.filter((record) => selectedKeys.has(getRecordKey(record))),
		[records, selectedKeys],
	);
	const selectedVisibleCount = useMemo(
		() =>
			visibleRecords.filter((record) =>
				selectedKeys.has(getRecordKey(record)),
			).length,
		[selectedKeys, visibleRecords],
	);
	const allVisibleSelected =
		visibleRecords.length > 0 &&
		selectedVisibleCount === visibleRecords.length;
	const someVisibleSelected =
		selectedVisibleCount > 0 && !allVisibleSelected;

	useEffect(() => {
		if (selectAllRef.current) {
			selectAllRef.current.indeterminate = someVisibleSelected;
		}
	}, [someVisibleSelected]);

	const handleFilterChange = (nextFilter) => {
		setFilter(nextFilter);
		setSelectedKeys(new Set());
	};

	const handleSelectAll = (checked) => {
		const visibleKeys = visibleRecords.map(getRecordKey);
		setSelectedKeys((previous) => {
			const next = new Set(previous);
			visibleKeys.forEach((key) => {
				if (checked) next.add(key);
				else next.delete(key);
			});
			return next;
		});
	};

	const handleSelectRecord = (record, checked) => {
		const key = getRecordKey(record);
		setSelectedKeys((previous) => {
			const next = new Set(previous);
			if (checked) next.add(key);
			else next.delete(key);
			return next;
		});
	};

	const requestBulkDelete = (mode) => {
		const targetRecords = mode === "all" ? records : selectedRecords;
		if (!targetRecords.length || bulkBusy) return;
		setPendingDelete({
			kind: "bulk",
			mode,
			records: targetRecords,
		});
	};

	const requestRestore = (record) => {
		const { restorable } = retentionInfo(record.item.deletedAt);
		if (!restorable) {
			onToast?.(t("trash.expired"));
			return;
		}
		setPendingRestore(record);
	};

	const handleRestore = async () => {
		if (!pendingRestore) return;
		const record = pendingRestore;
		const { restorable } = retentionInfo(record.item.deletedAt);
		if (!restorable) {
			onToast?.(t("trash.expired"));
			return;
		}
		const key = getRecordKey(record);
		setBusyId(key);
		try {
			const restore = RESTORE_OPERATIONS[record.type];
			await restore({
				...record.item,
				deletedAt: null,
				updatedAt: new Date().toISOString(),
			});
			setSelectedKeys((previous) => {
				const next = new Set(previous);
				next.delete(key);
				return next;
			});
			onToast?.(t("trash.restored"));
			try {
				await onDataChanged?.();
			} catch (refreshError) {
				console.error(
					"Could not refresh ledger after restoring record:",
					refreshError,
				);
				onToast?.(refreshError.message || t("trash.actionFailed"));
			}
			await reload();
		} catch (restoreError) {
			console.error(
				"Could not restore recently deleted record:",
				restoreError,
			);
			throw restoreError;
		} finally {
			setBusyId(null);
		}
	};

	const handlePermanentDelete = async () => {
		if (!pendingDelete || bulkBusy) return;
		const isBulk = pendingDelete.kind === "bulk";
		const targetRecords = isBulk ? pendingDelete.records : [pendingDelete];
		if (!targetRecords.length) return;
		if (isBulk) setBulkBusy(true);
		else setBusyId(getRecordKey(pendingDelete));
		let deletedCount = 0;
		try {
			for (const record of targetRecords) {
				await DELETE_OPERATIONS[record.type](record.item.id, {
					hard: true,
				});
				deletedCount += 1;
			}
			setPendingDelete(null);
			setSelectedKeys(new Set());
			await onDataChanged?.();
			await reload();
			onToast?.(
				isBulk && deletedCount > 1
					? t("trash.bulkDeleted", { count: deletedCount })
					: t("trash.deleted"),
			);
		} catch (deleteError) {
			console.error("Could not permanently delete record:", deleteError);
			if (deletedCount > 0) {
				setPendingDelete(null);
				setSelectedKeys(new Set());
				try {
					await onDataChanged?.();
				} catch (refreshError) {
					console.error(
						"Could not refresh ledger after partial Trash deletion:",
						refreshError,
					);
				}
				await reload();
			}
			onToast?.(deleteError.message || t("trash.actionFailed"));
			throw deleteError;
		} finally {
			setBusyId(null);
			setBulkBusy(false);
		}
	};

	return (
		<>
			<h1
				className={`lg-large-title lg-navigation-title--large ${
					isScrolled ? "is-scrolled" : ""
				}`}
			>
				{t("trash.title")}
			</h1>
			<p className="lg-calc-sub">
				{t("trash.retentionNotice", { days: RETENTION_DAYS })}
			</p>
			<LgSegmentedSlider
				options={filterOptions}
				value={filter}
				ariaLabel={t("trash.filters")}
				onChange={handleFilterChange}
				style={{ marginBottom: "0.5rem" }}
			/>
			{error ? (
				<p role="alert" className="lg-calc-sub">
					{error}
				</p>
			) : null}
			<div className="lg-group">
				<div className="lg-group-row lg-trash-actions">
					<label className="lg-trash-select-all">
						<input
							ref={selectAllRef}
							className="lg-trash-checkbox"
							type="checkbox"
							checked={allVisibleSelected}
							disabled={visibleRecords.length === 0 || bulkBusy}
							onChange={(event) =>
								handleSelectAll(event.currentTarget.checked)
							}
							aria-label={t("trash.selectAll")}
						/>
						<span>{t("trash.selectAll")}</span>
					</label>
					<div className="lg-trash-bulk-buttons">
						<button
							type="button"
							className="lg-pill-btn lg-pill-btn--danger"
							disabled={selectedRecords.length === 0 || bulkBusy}
							onClick={() => requestBulkDelete("selected")}
						>
							{t("trash.deleteSelected", {
								count: selectedRecords.length,
							})}
						</button>
						<button
							type="button"
							className="lg-pill-btn lg-pill-btn--danger"
							disabled={records.length === 0 || bulkBusy}
							onClick={() => requestBulkDelete("all")}
						>
							{t("trash.deleteAll")}
						</button>
					</div>
				</div>
				{visibleRecords.length === 0 ? (
					<div className="lg-group-row">{t("trash.empty")}</div>
				) : (
					visibleRecords.map((record) => {
						const retention = retentionInfo(record.item.deletedAt);
						const recordKey = getRecordKey(record);
						const busy = busyId === recordKey || bulkBusy;
						return (
							<div
								className="lg-group-row"
								key={recordKey}
							>
								<input
									className="lg-trash-checkbox"
									type="checkbox"
									checked={selectedKeys.has(recordKey)}
									disabled={busy}
									onChange={(event) =>
										handleSelectRecord(
											record,
											event.currentTarget.checked,
										)
									}
									aria-label={t("trash.selectItem", {
										item: record.title,
									})}
								/>
								<div
									style={{
										display: "grid",
										gap: "0.2rem",
										flex: "1 1 12rem",
									}}
								>
									<strong>{record.title}</strong>
									<span className="lg-calc-sub">{record.detail}</span>
									<span
										style={{
											display: "inline-flex",
											alignSelf: "flex-start",
											borderRadius: "10px",
											padding: "0.15rem 0.5rem",
											background: retention.restorable
												? "var(--lg-fill-3)"
												: "var(--lg-red-soft)",
											color: retention.restorable
												? "var(--lg-accent)"
												: "var(--lg-red)",
											fontSize: "0.8rem",
											fontWeight: 600,
										}}
									>
										{retention.restorable
											? t("trash.daysRemaining", {
													count: retention.remainingDays,
											  })
											: t("trash.expired")}
									</span>
								</div>
								<div
									style={{
										display: "flex",
										flexWrap: "wrap",
										gap: "0.45rem",
									}}
								>
									<button
										type="button"
										className="lg-pill-btn lg-pill-btn--tint"
										disabled={!retention.restorable || busy}
										onClick={() => requestRestore(record)}
									>
										{t("trash.restore")}
									</button>
									<button
										type="button"
										className="lg-pill-btn lg-pill-btn--danger"
										disabled={busy}
										onClick={() => setPendingDelete(record)}
									>
										{t("trash.deletePermanently")}
									</button>
								</div>
							</div>
						);
					})
				)}
			</div>
			<HardConfirmModal
				open={Boolean(pendingDelete)}
				modalKey={
					pendingDelete?.kind === "bulk"
						? `bulk-${pendingDelete.mode}-${pendingDelete.records.length}`
						: pendingDelete
						? getRecordKey(pendingDelete)
						: "trash-delete"
				}
				title={
					pendingDelete?.kind === "bulk"
						? t(
								pendingDelete.records.length === 1
									? "trash.bulkConfirmTitleOne"
									: "trash.bulkConfirmTitleMany",
								{ count: pendingDelete.records.length },
							)
						: t("trash.confirmTitle")
				}
				description={
					pendingDelete?.kind === "bulk"
						? t(
								pendingDelete.records.length === 1
									? "trash.bulkConfirmDescriptionOne"
									: "trash.bulkConfirmDescriptionMany",
								{
								count: pendingDelete.records.length,
								},
							)
						: t("trash.confirmDescription", {
								item: pendingDelete?.title || "",
							})
				}
				confirmWord="DELETE"
				confirmLabel={
					pendingDelete?.kind === "bulk"
						? t(
								pendingDelete.mode === "all"
									? "trash.deleteAll"
									: "trash.deleteSelected",
								{ count: pendingDelete.records.length },
							)
						: t("trash.deletePermanently")
				}
				onClose={() => setPendingDelete(null)}
				onConfirm={handlePermanentDelete}
			/>
			<Modal
				modal={
					pendingRestore
						? {
								title: t("trash.restoreConfirmTitle"),
								subtitle: t("trash.restoreConfirmMessage"),
								previewText: getRestorePreview(pendingRestore, t),
								confirmLabel: t("trash.restore"),
								onConfirm: handleRestore,
						  }
						: null
				}
				onClose={() => setPendingRestore(null)}
			/>
		</>
	);
}
