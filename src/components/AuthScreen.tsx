import { type FormEvent, useMemo, useState } from "react";
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from "lucide-react";
import { BrandMark } from "./BrandMark";
import { SoundWave } from "./SoundWave";
import {
  isStrongEnoughPassword,
  isValidUsername,
  normalizeUsername,
  usernameToInternalEmail,
} from "../lib/auth-identity";
import { supabase } from "../lib/supabase";

type AuthMode = "login" | "register";

export function AuthScreen() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validUsername = isValidUsername(username);
  const validPassword = isStrongEnoughPassword(password);
  const canSubmit = useMemo(() => {
    if (!validUsername || !validPassword || loading) return false;
    if (mode === "register") return displayName.trim().length >= 1 && password === confirmPassword;
    return true;
  }, [confirmPassword, displayName, loading, mode, password, validPassword, validUsername]);

  const changeMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setShowPassword(false);
    setError(null);
    setPassword("");
    setConfirmPassword("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || !canSubmit) return;
    const normalizedUsername = normalizeUsername(username);
    const internalEmail = usernameToInternalEmail(normalizedUsername);
    setLoading(true);
    setError(null);

    if (mode === "login") {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: internalEmail,
        password,
      });
      setLoading(false);
      if (authError) {
        setError(authError.status === 429 ? "Troppi tentativi. Attendi qualche minuto e riprova."
          : authError.status === 400 ? "Nome utente o password non corretti."
          : "Accesso non riuscito. Controlla la connessione e riprova.");
      }
      return;
    }

    const { data, error: authError } = await supabase.auth.signUp({
      email: internalEmail,
      password,
      options: {
        data: {
          username: normalizedUsername,
          display_name: displayName.trim(),
        },
      },
    });
    setLoading(false);
    if (authError) {
      const reason = authError.message.toLowerCase();
      setError(reason.includes("already") || reason.includes("registered")
        ? "Questo username è già occupato."
        : reason.includes("password")
          ? "Scegli una password più sicura e riprova."
          : "Registrazione non riuscita. Riprova tra poco.");
    } else if (!data.session) {
      setError("Accesso in attesa di conferma. Contatta chi gestisce Hush per attivare il tuo account.");
    }
  };

  return (
    <main className="auth-screen">
      <SoundWave />
      <section className="auth-story" aria-label="Hush">
        <div className="auth-brand"><span><BrandMark size={34} /></span><strong>HUSH</strong></div>
        <div className="auth-thesis">
          <h1>Tra amici,<br /><em>in privato.</em></h1>
          <p>Chat cifrate end-to-end, chiamate e spazi condivisi con chi scegli tu.</p>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-mode" role="group" aria-label="Tipo di accesso">
            <button disabled={loading} aria-pressed={mode === "login"} onClick={() => mode !== "login" && changeMode("login")}>Accedi</button>
            <button disabled={loading} aria-pressed={mode === "register"} onClick={() => mode !== "register" && changeMode("register")}>Crea account</button>
          </div>
          <form onSubmit={submit}>
            <h2>{mode === "login" ? "Bentornato" : "Crea il tuo account"}</h2>
            <p>{mode === "login" ? "Accedi a Hush per ritrovare le tue chat." : "Basta un nome utente, senza email o numero di telefono."}</p>

            {mode === "register" ? (
              <>
                <label htmlFor="auth-display-name">Nome visualizzato</label>
                <div className="auth-input"><UserRound size={17} /><input id="auth-display-name" autoComplete="name" maxLength={64} required value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Nickname" /></div>
              </>
            ) : null}

            <label htmlFor="auth-username">Nome utente</label>
            <div className="auth-input"><UserRound size={17} /><input id="auth-username" autoComplete="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" required value={username} onChange={(event) => setUsername(event.target.value)} autoCapitalize="none" spellCheck={false} placeholder="Il tuo username" /></div>
            {(mode === "register" || (username && !validUsername)) && <span className={`field-hint ${username && !validUsername ? "hint-error" : ""}`}>Da 3 a 24 caratteri. Usa lettere, numeri o il trattino basso.</span>}

            <label htmlFor="auth-password">Password</label>
            <div className="auth-input"><LockKeyhole size={17} /><input id="auth-password" type={showPassword ? "text" : "password"} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={12} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder={mode === "login" ? "La tua password" : "Almeno 12 caratteri"} /><button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Nascondi password" : "Mostra password"}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
            {mode === "register" || (password && !validPassword) ? <span className={`field-hint ${password && !validPassword ? "hint-error" : ""}`}>La password deve avere almeno 12 caratteri.</span> : null}

            {mode === "register" ? (
              <>
                <label htmlFor="auth-confirm-password">Conferma password</label>
                <div className="auth-input"><LockKeyhole size={17} /><input id="auth-confirm-password" type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={12} required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Ripeti la password" /></div>
                {confirmPassword && password !== confirmPassword ? <span className="field-hint hint-error">Le password non coincidono.</span> : null}
              </>
            ) : null}

            {error ? <div className="auth-error" role="alert">{error}</div> : null}
            <button className="auth-submit" disabled={!canSubmit}>{loading ? "Attendi…" : mode === "login" ? "Accedi" : "Crea account"}<ArrowRight size={17} /></button>
          </form>
        </div>
      </section>
    </main>
  );
}
