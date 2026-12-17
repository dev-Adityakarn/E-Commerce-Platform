"use client";

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm delete",
  busy = false,
  danger = true,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  busy?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;

  return (
    <div
      className="admin-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="admin-modal" style={{ maxWidth: 440 }}>
        <div className="admin-modal-head">
          <h3 id="confirm-dialog-title" style={{ margin: 0, fontSize: 16 }}>
            {title}
          </h3>
        </div>
        <div className="admin-modal-body">
          <p style={{ margin: 0, fontSize: 14, color: "#3d3a35", lineHeight: 1.5 }}>
            {message}
          </p>
        </div>
        <div className="admin-modal-foot">
          <button
            type="button"
            className="admin-btn"
            onClick={onCancel}
            disabled={busy}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`admin-btn ${danger ? "admin-btn-danger" : "admin-btn-primary"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
