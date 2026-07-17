interface Props {
  message: string;
  onClose: () => void;
}

export function Toast({ message, onClose }: Props) {
  return (
    <div className="fixed left-1/2 top-4 z-[60] -translate-x-1/2 animate-pop">
      <div
        className="cursor-pointer rounded-lg border border-rose-400/50 bg-rose-600/90 px-4 py-2 text-sm font-medium text-white shadow-lg"
        onClick={onClose}
      >
        {message}
      </div>
    </div>
  );
}
