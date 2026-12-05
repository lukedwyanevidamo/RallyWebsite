export const SPORTS = ["Badminton", "Basketball", "Volleyball", "Pickleball", "Futsal", "Tennis", "Table Tennis", "Chess"];
export default function SportPicker({ value = [], onChange }) {
  const toggle = (s) => onChange(value.includes(s) ? value.filter((x) => x !== s) : [...value, s]);
  return (
    <div className="flex flex-wrap gap-2">
      {SPORTS.map((s) => {
        const on = value.includes(s);
        return (
          <button
            type="button"
            key={s}
            aria-pressed={on}
            onClick={() => toggle(s)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-bold transition ${
              on ? "bg-[#34D974] text-[#1F2437]" : "bg-[#F0F6FE] text-[#5B6478] hover:bg-[#E3ECF8]"
            }`}
          >
            {on ? "✓ " : ""}
            {s}
          </button>
        );
      })}
    </div>
  );
}