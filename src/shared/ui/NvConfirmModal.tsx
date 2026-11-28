import { useEffect, type ReactNode } from "react";
import s from "./nvConfirmModal.module.css";

interface Props {
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmDisabled?: boolean;
}

export function NvConfirmModal({ title, children, confirmLabel = "확인", cancelLabel = "취소", onConfirm, onCancel, confirmDisabled }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div className={s.bg} onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }} role="dialog" aria-modal="true" aria-labelledby="nv-modal-title">
      <div className={s.modal}>
        <h2 id="nv-modal-title" className={s.title}>{title}</h2>
        {children && <div className={s.body}>{children}</div>}
        <div className={s.actions}>
          <button type="button" className={s.cancel} onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={s.confirm} onClick={onConfirm} disabled={confirmDisabled}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
