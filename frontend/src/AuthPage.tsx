import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { api, ApiError } from "./api";
import { Field } from "./Field";
import { ForgotPassword } from "./ForgotPassword";
import { Logo } from "./Logo";
import { PasswordField } from "./PasswordField";
import { ResetPassword } from "./ResetPassword";
import { BoardPicture, Features } from "./Showcase";
import type { User } from "./types";

export type AuthMode = "login" | "register" | "forgot";

interface Props {
  mode: AuthMode;
  /** From a password reset link. While it is set, the page asks for a new password. */
  resetToken: string | null;
  onModeChange: (mode: AuthMode) => void;
  onLoggedIn: (user: User) => void;
}

export function AuthPage({ mode, resetToken, onModeChange, onLoggedIn }: Props) {
  const [email, setEmail] = useState("");
  const heroRef = useRef<HTMLDivElement>(null);

  return (
    <main className="landing">
      <div className="hero" ref={heroRef}>
        <Logo />
        <div className="hero-text">
          <h1>Know where every application stands.</h1>
          <p>
            Find internships and jobs, keep each one with its deadline and notes, and follow it from
            saved to offer.
          </p>
        </div>
        {resetToken !== null ? (
          <ResetPassword
            token={resetToken}
            onDone={onLoggedIn}
            onAskAgain={() => onModeChange("forgot")}
          />
        ) : mode === "forgot" ? (
          <ForgotPassword email={email} onEmail={setEmail} onBack={() => onModeChange("login")} />
        ) : (
          <AccountForm
            key={mode}
            registering={mode === "register"}
            email={email}
            onEmail={setEmail}
            onModeChange={onModeChange}
            onLoggedIn={onLoggedIn}
          />
        )}
      </div>

      <BoardPicture />
      <Features />

      <div className="closing">
        <p>Start with the next role you find.</p>
        <button
          className="button primary"
          onClick={() => {
            onModeChange("register");
            // Wait for the form to change. Focusing also scrolls back up to it.
            setTimeout(() => heroRef.current?.querySelector("input")?.focus());
          }}
        >
          Create an account
        </button>
      </div>
    </main>
  );
}

interface AccountFormProps {
  registering: boolean;
  email: string;
  onEmail: (email: string) => void;
  onModeChange: (mode: AuthMode) => void;
  onLoggedIn: (user: User) => void;
}

function AccountForm({ registering, email, onEmail, onModeChange, onLoggedIn }: AccountFormProps) {
  const [password, setPassword] = useState("");
  const submit = useMutation({
    mutationFn: () => (registering ? api.register(email, password) : api.login(email, password)),
    onSuccess: onLoggedIn,
  });
  const fields = submit.error instanceof ApiError ? submit.error.fields : {};

  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit.mutate();
      }}
    >
      <h2>{registering ? "Create your account" : "Log in"}</h2>
      {submit.error && (
        <p className="error-box" role="alert">
          {submit.error.message}
        </p>
      )}
      <Field label="Email" error={fields.email}>
        <input
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => onEmail(e.target.value)}
        />
      </Field>
      <PasswordField
        label="Password"
        isNew={registering}
        value={password}
        onChange={setPassword}
        error={fields.password}
      />
      <button className="button primary" disabled={submit.isPending}>
        {registering ? "Create account" : "Log in"}
      </button>
      {!registering && (
        <p>
          <button type="button" className="link" onClick={() => onModeChange("forgot")}>
            Forgot your password?
          </button>
        </p>
      )}
      <p className="muted">
        {registering ? "Already have an account?" : "New here?"}{" "}
        <button
          type="button"
          className="link"
          onClick={() => onModeChange(registering ? "login" : "register")}
        >
          {registering ? "Log in" : "Create an account"}
        </button>
      </p>
    </form>
  );
}
