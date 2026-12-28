type Props = {
  label: string;
  items: string[];
  value: number;
  onChange: (next: number) => void;
};
export function SectionSwitch({ label, items, value, onChange }: Props) {
  return (
    <div role="group" aria-label={label} className="section-switch">
      {items.map((item, index) => (
        <button
          key={item}
          type="button"
          aria-pressed={value === index}
          onClick={() => onChange(index)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
