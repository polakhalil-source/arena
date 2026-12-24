/** An option that is on or off, with a line that says what it does. */
export const Toggle = ({ checked, onChange, title, desc }) => (
  <label className="flex min-h-11 cursor-pointer items-center gap-4 py-1.5">
    <span className="min-w-0 flex-1">
      <span className="block font-bold">{title}</span>
      <span className="hint block">{desc}</span>
    </span>
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="switch" />
  </label>
);
