import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import { useRef, useState } from "react";

import { api, ApiError } from "./api";
import { Field } from "./Field";
import { Logo } from "./Logo";
import { BoardPicture, Features } from "./Showcase";
import type { User } from "./types";

export type AuthMode = "login" | "register";

interface Props {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onLoggedIn: (user: User) => void;
}

export function AuthPage({ mode, onModeChange, onLoggedIn }: Props) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const registering = mode === "register";

  const submit = useMutation({
    mutationFn: () => (registering ? api.register(email, password) : api.login(email, password)),
    onSuccess: onLoggedIn,
  });
  const fields = submit.error instanceof ApiError ? submit.error.fields : {};

  return (
    <main className="landing">
      <div className="hero">
        <Logo />
        <div className="hero-text">
          <h1>Know where every application stands.</h1>
          <p>
            Find internships and jobs, keep each one with its deadline and notes, and follow it from
            saved to offer.
          </p>
        </div>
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
              ref={emailRef}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <div className="password">
            <Field
              label="Password"
              hint={registering ? "At least 8 characters." : undefined}
              error={fields.password}
            >
              <input
                type={showPassword ? "text" : "password"}
                autoComplete={registering ? "new-password" : "current-password"}
                required
                minLength={registering ? 8 : undefined}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <button
              type="button"
              className="icon-button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? <EyeOff /> : <Eye />}
            </button>
          </div>
          <button className="button primary" disabled={submit.isPending}>
            {registering ? "Create account" : "Log in"}
          </button>
          <p className="muted">
            {registering ? "Already have an account?" : "New here?"}{" "}
            <button
              type="button"
              className="link"
              onClick={() => {
                submit.reset();
                onModeChange(registering ? "login" : "register");
              }}
            >
              {registering ? "Log in" : "Create an account"}
            </button>
          </p>
        </form>
      </div>

      <BoardPicture />
      <Features />

      <div className="closing">
        <p>Start with the next role you find.</p>
        <button
          className="button primary"
          onClick={() => {
            submit.reset();
            onModeChange("register");
            // Focusing also scrolls back up to the form.
            emailRef.current?.focus();
          }}
        >
          Create an account
        </button>
      </div>
    </main>
  );
}
