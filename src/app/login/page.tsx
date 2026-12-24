"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Bird, LockKeyhole } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);
    const form = new FormData(event.currentTarget);
    const result = await signIn("credentials", {
      username: String(form.get("username") ?? "").trim(),
      password: String(form.get("password") ?? ""),
      redirect: false,
    });
    setPending(false);
    if (result?.error) {
      setError(
        "Anmeldung nicht möglich. Bitte Zugangsdaten prüfen oder Admin kontaktieren.",
      );
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="login-brand">
          <span>
            <Bird size={25} />
          </span>
          <div>
            <strong>taubenhaus</strong>
            <small>HOF & PFLEGE</small>
          </div>
        </div>
        <div className="login-kicker">
          <LockKeyhole size={14} />
          MITARBEITERZUGANG
        </div>
        <h1>Anmelden</h1>
        <form onSubmit={submit} className="login-form">
          <label htmlFor="username">Benutzername</label>
          <input
            id="username"
            name="username"
            type="text"
            autoComplete="username"
            required
            maxLength={100}
            placeholder="Name"
          />
          <label htmlFor="password">Passwort</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            minLength={4}
            maxLength={200}
            placeholder="Passwort"
          />
          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="button button-primary"
            disabled={pending}
          >
            {pending ? "Anmeldung läuft …" : "Anmelden"}
          </button>
        </form>
      </section>
    </main>
  );
}
