import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";

import { Field } from "./Field";

interface Props {
  label: string;
  /** Choosing a password, rather than typing the current one. */
  isNew: boolean;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}

export function PasswordField({ label, isNew, value, onChange, error }: Props) {
  const [show, setShow] = useState(false);
  return (
    <div className="password">
      <Field label={label} hint={isNew ? "At least 8 characters." : undefined} error={error}>
        <input
          type={show ? "text" : "password"}
          autoComplete={isNew ? "new-password" : "current-password"}
          required
          minLength={isNew ? 8 : undefined}
          maxLength={128}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </Field>
      <button
        type="button"
        className="icon-button"
        aria-label={show ? "Hide password" : "Show password"}
        onClick={() => setShow(!show)}
      >
        {show ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}
