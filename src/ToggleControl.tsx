import type { MouseEventHandler } from "react";

/** A row of buttons where exactly one is chosen. */
export function ToggleControl<Id extends string>({
  className,
  legend,
  label,
  options,
  selected,
  onSelect,
  onMouseDown,
}: {
  className: string;
  /** Names the group for screen readers. */
  legend: string;
  /** Shown beside the buttons. */
  label?: string;
  options: { id: Id; label: string; ariaLabel?: string }[];
  selected: Id;
  onSelect: (id: Id) => void;
  onMouseDown?: MouseEventHandler<HTMLButtonElement>;
}) {
  return (
    <fieldset className={`toggle-control ${className}`}>
      <legend className="sr-only">{legend}</legend>
      {label ? <span className="toggle-label" aria-hidden="true">{label}</span> : null}
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-label={option.ariaLabel}
          aria-pressed={selected === option.id}
          onMouseDown={onMouseDown}
          onClick={() => onSelect(option.id)}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}
