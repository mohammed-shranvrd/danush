import { useEffect, useRef, type ReactNode } from 'react';
import { X, BookOpen, ArrowUp, ArrowDown, Pencil, Trash2, Plus } from 'lucide-react';
export function Logo() {
  return (
    <span className="brand">
      <span className="brand-mark">
        <BookOpen size={23} />
      </span>
      <span>
        دانوش<small>دانستن، به زبان خودت</small>
      </span>
    </span>
  );
}
export function Empty({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <BookOpen size={32} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}
export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
      aria-label={title}
    >
      <div className="modal-head">
        <h2>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label="بستن">
          <X size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button className="primary" onClick={onClick}>
      <Plus size={18} />
      {children}
    </button>
  );
}
export function RowActions({
  onEdit,
  onDelete,
  onMove,
  first,
  last,
  disabled,
}: {
  onEdit: () => void;
  onDelete: () => void;
  onMove: (direction: -1 | 1) => void;
  first: boolean;
  last: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="row-actions">
      <button
        disabled={disabled || first}
        className="icon-button"
        aria-label="انتقال به بالا"
        onClick={() => onMove(-1)}
      >
        <ArrowUp size={16} />
      </button>
      <button
        disabled={disabled || last}
        className="icon-button"
        aria-label="انتقال به پایین"
        onClick={() => onMove(1)}
      >
        <ArrowDown size={16} />
      </button>
      <button disabled={disabled} className="icon-button" aria-label="ویرایش" onClick={onEdit}>
        <Pencil size={16} />
      </button>
      <button
        disabled={disabled}
        className="icon-button danger-text"
        aria-label="حذف"
        onClick={onDelete}
      >
        <Trash2 size={16} />
      </button>
    </div>
  );
}
