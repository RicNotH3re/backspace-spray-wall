import { Doodle, DOODLES } from './ui.tsx';

export function DoodlePicker({ value, onChange }: { value: string; onChange(id: string): void }) {
  return (
    <fieldset className="doodles">
      <legend>Your doodle</legend>
      {DOODLES.map((id) => (
        <label key={id}>
          <input type="radio" name="doodle" checked={value === id} onChange={() => onChange(id)} aria-label={id} />
          <Doodle id={id} />
        </label>
      ))}
    </fieldset>
  );
}
