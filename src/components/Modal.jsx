export default function Modal({ open, title, children, onClose, width = 'max-w-xl' }) {
  if (!open) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-sm">
      <div className={`panel ${width} max-h-[92vh] w-full overflow-y-auto p-6`}>
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-teal-600">
              Shajara
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-slate-950">{title}</h2>
          </div>
          <button className="icon-button" onClick={onClose} type="button">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
