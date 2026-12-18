import { useState } from 'react';
import { SCHEMA_LIMITS } from '../types/anesthesiology';

interface PositionSelectFieldProps {
  value: string;
  onChange: (nextVal: string) => void;
  positions: string[];
  required?: boolean;
  inputClassName?: string;
}

const CUSTOM_SENTINEL = '__custom_position__';

export function PositionSelectField({
  value,
  onChange,
  positions,
  required = true,
  inputClassName = 'w-full min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white',
}: PositionSelectFieldProps) {
  const [forceCustom, setForceCustom] = useState(false);

  const isInList = positions.includes(value);
  const showCustomInput = forceCustom || (value.trim().length > 0 && !isInList);
  const selectValue = showCustomInput ? CUSTOM_SENTINEL : isInList ? value : '';

  return (
    <div className="space-y-2">
      <select
        required={required && !showCustomInput}
        value={selectValue}
        onChange={(e) => {
          const picked = e.target.value;
          if (picked === CUSTOM_SENTINEL) {
            setForceCustom(true);
            if (isInList) onChange('');
          } else {
            setForceCustom(false);
            onChange(picked);
          }
        }}
        className={inputClassName}
      >
        {!isInList && !showCustomInput && (
          <option value="">-- เลือกตำแหน่งงาน --</option>
        )}
        {positions.map((pos) => (
          <option key={pos} value={pos}>
            {pos}
          </option>
        ))}
        <option value={CUSTOM_SENTINEL}>-- ระบุตำแหน่งอื่นๆ ด้วยตนเอง --</option>
      </select>

      {showCustomInput && (
        <input
          type="text"
          required={required}
          maxLength={SCHEMA_LIMITS.POSITION_MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="พิมพ์ชื่อตำแหน่งงาน..."
          className={inputClassName}
        />
      )}
    </div>
  );
}
