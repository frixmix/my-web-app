"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";

type FormMode = "login" | "register";

const PANEL_COPY: Record<FormMode, { title: string; subtitle: string; action: string }> = {
  login: {
    title: "Zaloguj sie",
    subtitle: "Wpisz swoje dane, aby przejsc do panelu.",
    action: "Zaloguj sie",
  },
  register: {
    title: "Stworz konto",
    subtitle: "Uzyskaj dostep do wszystkich funkcji.",
    action: "Zarejestruj sie",
  },
};

export function AuthPanel() {
  const [mode, setMode] = useState<FormMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleModeChange = (nextMode: FormMode) => {
    setMode(nextMode);
    setError(null);
    setMessage(null);
  };

  const resetForm = () => {
    setEmail("");
    setPassword("");
    setName("");
  };

  const handleLogin = async () => {
    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    if (!result) {
      setError("Nieznany blad logowania");
      return;
    }

    if (result.error) {
      setError(result.error);
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  };

  const handleRegister = async () => {
    const response = await fetch("/api/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email, password, name }),
    });

    const data = await response.json();

    if (!response.ok) {
      setError(typeof data.error === "string" ? data.error : "Nie udalo sie utworzyc konta");
      return;
    }

    setMessage("Konto utworzone. Mozesz sie teraz zalogowac.");
    setMode("login");
    resetForm();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setMessage(null);

    try {
      if (mode === "login") {
        await handleLogin();
      } else {
        await handleRegister();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const copy = PANEL_COPY[mode];

  return (
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-neutral-900 p-8 shadow-2xl shadow-black/40">
      <div className="mb-6 flex flex-col gap-1 text-center">
        <h1 className="text-2xl font-semibold text-white">{copy.title}</h1>
        <p className="text-sm text-neutral-400">{copy.subtitle}</p>
      </div>

      <div className="mb-6 flex items-center justify-center gap-3 text-sm">
        <button
          type="button"
          className={`rounded-full px-4 py-1 font-medium transition ${
            mode === "login" ? "bg-white text-neutral-900" : "text-neutral-400 hover:text-white"
          }`}
          onClick={() => handleModeChange("login")}
        >
          Logowanie
        </button>
        <button
          type="button"
          className={`rounded-full px-4 py-1 font-medium transition ${
            mode === "register"
              ? "bg-white text-neutral-900"
              : "text-neutral-400 hover:text-white"
          }`}
          onClick={() => handleModeChange("register")}
        >
          Rejestracja
        </button>
      </div>

      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        {mode === "register" && (
          <label className="flex flex-col gap-2 text-sm text-neutral-400">
            Imie (opcjonalnie)
            <input
              className="rounded-lg border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Twoje imie"
              autoComplete="name"
              disabled={isSubmitting}
            />
          </label>
        )}

        <label className="flex flex-col gap-2 text-sm text-neutral-400">
          Email
          <input
            className="rounded-lg border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            required
            disabled={isSubmitting}
          />
        </label>

        <label className="flex flex-col gap-2 text-sm text-neutral-400">
          Haslo
          <input
            className="rounded-lg border border-white/10 bg-neutral-950 px-4 py-2 text-white outline-none transition focus:border-white/40"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="********"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={8}
            disabled={isSubmitting}
          />
        </label>

        {error && <p className="text-sm text-rose-400">{error}</p>}
        {message && <p className="text-sm text-emerald-400">{message}</p>}

        <button
          type="submit"
          className="mt-2 w-full rounded-lg bg-white py-2 text-center font-semibold text-neutral-900 transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-400/40 disabled:text-neutral-500"
          disabled={isSubmitting}
        >
          {isSubmitting ? "Przetwarzanie..." : copy.action}
        </button>
      </form>
    </div>
  );
}

