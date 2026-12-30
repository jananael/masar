import { useMutation } from "@tanstack/react-query";

import { api, ApiError } from "./api";
import { Field } from "./Field";

interface Props {
  email: string;
  onEmail: (email: string) => void;
  onBack: () => void;
}

export function ForgotPassword({ email, onEmail, onBack }: Props) {
  const send = useMutation({ mutationFn: () => api.forgotPassword(email) });
  const fields = send.error instanceof ApiError ? send.error.fields : {};
  const back = (
    <p>
      <button type="button" className="link" onClick={onBack}>
        Back to log in
      </button>
    </p>
  );

  if (send.isSuccess) {
    return (
      <div className="auth-form">
        <h2>Check your email</h2>
        {/* The same words whether or not the account exists, so this reveals nothing. */}
        <p role="status">
          If <strong>{email}</strong> has an account, a link to choose a new password is on its way.
          It works for 30 minutes.
        </p>
        <p className="muted">Nothing after a few minutes? Look in your spam folder.</p>
        {back}
      </div>
    );
  }
  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        send.mutate();
      }}
    >
      <h2>Reset your password</h2>
      <p className="muted">Enter your account's email, and we will send you a link.</p>
      {send.error && (
        <p className="error-box" role="alert">
          {send.error.message}
        </p>
      )}
      <Field label="Email" error={fields.email}>
        <input
          type="email"
          autoComplete="email"
          autoFocus
          required
          value={email}
          onChange={(e) => onEmail(e.target.value)}
        />
      </Field>
      <button className="button primary" disabled={send.isPending}>
        {send.isPending ? "Sending..." : "Send link"}
      </button>
      {back}
    </form>
  );
}
