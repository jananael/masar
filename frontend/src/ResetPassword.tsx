import { useMutation } from "@tanstack/react-query";
import { useState } from "react";

import { api, ApiError } from "./api";
import { PasswordField } from "./PasswordField";
import type { User } from "./types";

interface Props {
  token: string;
  onDone: (user: User) => void;
  onAskAgain: () => void;
}

export function ResetPassword({ token, onDone, onAskAgain }: Props) {
  const [password, setPassword] = useState("");
  const save = useMutation({
    mutationFn: () => api.resetPassword(token, password),
    onSuccess: onDone,
  });
  const fields = save.error instanceof ApiError ? save.error.fields : {};

  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <h2>Choose a new password</h2>
      {save.error && (
        <p className="error-box" role="alert">
          {save.error.message}
        </p>
      )}
      <PasswordField
        label="New password"
        isNew
        value={password}
        onChange={setPassword}
        error={fields.password}
      />
      <button className="button primary" disabled={save.isPending}>
        Save and log in
      </button>
      <p className="muted">
        This logs you out on your other devices.{" "}
        <button type="button" className="link" onClick={onAskAgain}>
          Send a new link
        </button>
      </p>
    </form>
  );
}
