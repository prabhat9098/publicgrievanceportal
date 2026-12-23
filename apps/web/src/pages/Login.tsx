import { useState, useEffect, type FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";

import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FileCheck2,
  Fingerprint,
  LockKeyhole,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from "lucide-react";

import { useAuth } from "../auth";
import { api, post, friendlyError } from "../api";
import { useLanguage, T, trStatic } from "../i18n";
import { toast } from "sonner";

export default function Login() {
  const [evaluationMode,setEvaluationMode] = useState(false);
  useEffect(()=>{api<{evaluationMode:boolean}>("/api/public/config").then(data=>setEvaluationMode(data.evaluationMode)).catch(()=>{});},[]);
  const [method, setMethod] =
    useState<"admin" | "otp">("admin");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devOtp, setDevOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const { refresh } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();

  const { lang, setLang } = useLanguage();

  const [retryAt, setRetryAt] = useState(0);
  const [clock, setClock] = useState(Date.now());

  const seconds = Math.max(
    0,
    Math.ceil((retryAt - clock) / 1000)
  );

  useEffect(() => {
    const timer = setInterval(
      () => setClock(Date.now()),
      1000
    );

    return () => clearInterval(timer);
  }, []);

  function resetOtp() {
    setOtpSent(false);
    setCode("");
    setDevOtp("");
    setRetryAt(0);
  }

  function acceptOtp(response: {
    message?: string;
    devOtp?: string;
    retryAfter?: number;
  }) {
    setOtpSent(true);
    setCode("");

    setDevOtp(
      import.meta.env.DEV
        ? response.devOtp || ""
        : ""
    );

    setClock(Date.now());

    setRetryAt(
      Date.now() +
        (response.retryAfter || 60) * 1000
    );

    toast.success(
      response.message || "Verification code requested."
    );
  }

  async function requestCode() {
    setBusy(true);

    try {
      if (method === "admin") {
        const response = await post<{
          mfaRequired?: boolean;
          message?: string;
          devOtp?: string;
          retryAfter?: number;
        }>("/api/auth/login", {
          email,
          password,
          language: lang,
        });

        if (response.mfaRequired) {
          acceptOtp(response);
        }
      } else {
        acceptOtp(
          await post("/api/auth/otp/request", {
            phone,
            language: lang,
          })
        );
      }
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function login(e: FormEvent) {
    e.preventDefault();

    setBusy(true);

    try {
      if (method === "admin") {
        const response = await post<{
          mfaRequired?: boolean;
          message?: string;
          devOtp?: string;
          retryAfter?: number;
        }>("/api/auth/login", {
          email,
          password,
          language: lang,
          ...(otpSent ? { code } : {}),
        });

        if (response.mfaRequired) {
          acceptOtp(response);
          return;
        }
      } else if (!otpSent) {
        acceptOtp(
          await post("/api/auth/otp/request", {
            phone,
            language: lang,
          })
        );

        return;
      } else {
        await post("/api/auth/otp/verify", {
          phone,
          code,
        });
      }

      await refresh();

      toast.success("Welcome to your workspace");

      navigate(
        (location.state as { from?: string } | null)?.from ||
          "/dashboard",
        { replace: true }
      );
    } catch (e) {
      toast.error(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-showcase">
        <div className="login-brand">
          <span className="brand-mark">
            <span className="brand-mark-inner" />
          </span>

          <span>
            <T>Public Grievance Portal</T>
          </span>
        </div>

        <div className="showcase-content">
          <div className="showcase-tag">
            <Sparkles size={14} />
            <T>The next generation of public service</T>
          </div>

          <h1>
            <T>Good governance.</T>
            <br />

            <em>
              <T>Beautifully</T>
            </em>

            <br />

            <T>organized.</T>
          </h1>

          <p>
            <T>
              Every application, every citizen, every decision — connected in one intelligent workspace.
            </T>
          </p>

          <div className="showcase-visual">
            <div className="visual-orb orb-a" />
            <div className="visual-orb orb-b" />

            <div className="visual-card visual-primary">
              <span className="visual-pictogram">
                <FileCheck2 size={19} />
              </span>

              <div>
                <small>
                  <T>Application management</T>
                </small>

                <strong>
                  <T>Citizen services</T>
                </strong>
              </div>

              <span className="visual-check">
                <CheckCircle2 size={19} />
              </span>
            </div>

            <div className="visual-card visual-secondary">
              <div className="visual-avatar-stack">
                <span>RS</span>
                <span>AM</span>
                <span>NP</span>
              </div>

              <div>
                <strong>
                  <T>One connected team</T>
                </strong>

                <small>
                  <T>Working better together</T>
                </small>
              </div>
            </div>

            <div className="visual-stat">
              <Activity size={17} />

              <span>
                <T>Real-time visibility</T>
              </span>
            </div>

            <div className="visual-grid-lines" />
          </div>
        </div>

        <div className="showcase-footer">
          <span>
            <ShieldCheck size={16} />
            <T>Secure by design</T>
          </span>

          <span>
            <T>Built for the people who serve.</T>
          </span>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-language">
          <span>
            <T>LANGUAGE</T>
          </span>

          <select
            value={lang}
            onChange={(e) =>
              setLang(e.target.value as typeof lang)
            }
            aria-label={trStatic("Language")}
          >
            <option value="en">English</option>
            <option value="hi">हिन्दी</option>
            <option value="mr">मराठी</option>
          </select>
        </div>

        <div className="login-form-wrap">
          <div className="login-mini-mark">
            <Fingerprint size={27} />
          </div>

          <div className="login-title">
            <span>
              <T>WELCOME BACK</T>
            </span>

            <h2>
              <T>Sign in to your workspace</T>
            </h2>

            <p>
              <T>
                Your work, your team, everything in one place.
              </T>
            </p>
          </div>

          <div className="login-switch">
            <button
              className={method === "admin" ? "selected" : ""}
              onClick={() => {
                setMethod("admin");
                resetOtp();
              }}
              disabled={busy}
              type="button"
            >
              <LockKeyhole size={16} />
              <T>Admin login</T>
            </button>

            <button
              className={method === "otp" ? "selected" : ""}
              onClick={() => {
                setMethod("otp");
                resetOtp();
              }}
              disabled={busy}
              type="button"
            >
              <UsersRound size={16} />
              <T>Staff OTP</T>
            </button>
          </div>

          <form
            onSubmit={login}
            className="login-form"
          >
            {method === "admin" ? (
              <>
                <label>
                  <span>
                    <T>Username or email</T>
                  </span>

                  <input
                    type="text"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      resetOtp();
                    }}
                    placeholder={trStatic("Username or email")}
                  />
                </label>

                <label>
                  <span>
                    <T>Password</T>
                  </span>

                  <div className="password-field">
                    <input
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        resetOtp();
                      }}
                      placeholder={trStatic("Enter your password")}
                    />

                    <button
                      type="button"
                      onClick={() =>
                        setShowPassword((v) => !v)
                      }
                      aria-label={trStatic(
                        "Toggle password visibility"
                      )}
                    >
                      {showPassword
                        ? <EyeOff size={18} />
                        : <Eye size={18} />}
                    </button>
                  </div>
                </label>
              </>
            ) : (
              <label>
                <span>
                  <T>Registered mobile number</T>
                </span>

                <div className="phone-field">
                  <span>+91</span>

                  <input
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                    maxLength={10}
                    required
                    value={phone}
                    onChange={(e) => {
                      setPhone(
                        e.target.value.replace(/\D/g, "")
                      );

                      resetOtp();
                    }}
                    placeholder={trStatic(
                      "10-digit mobile number"
                    )}
                  />
                </div>
              </label>
            )}

            {otpSent && (
              <>
                <label>
                  <span>
                    <T>6-digit verification code</T>
                  </span>

                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    value={code}
                    onChange={(e) =>
                      setCode(
                        e.target.value.replace(/\D/g, "")
                      )
                    }
                    placeholder={trStatic(
                      "Enter verification code"
                    )}
                  />
                </label>

                <button
                  className="text-btn"
                  type="button"
                  disabled={busy || seconds > 0}
                  onClick={requestCode}
                >
                  {trStatic("Resend OTP")}
                  {seconds > 0 ? ` (${seconds}s)` : ""}
                </button>
              </>
            )}

            {import.meta.env.DEV && devOtp && (
              <div className="demo-code">
                <T>Development-only OTP: </T>

                <strong>{devOtp}</strong>

                <small>
                  <T>No SMS was sent</T>
                </small>
              </div>
            )}

            {method === "otp" && (
              <p className="staff-help">
                <T>
                  Staff accounts are created by the office administrator. Contact your administrator to activate access.
                </T>
              </p>
            )}

            <button
              disabled={busy}
              type="submit"
              className="btn login-submit"
            >
              {busy
                ? "Please wait..."
                : otpSent
                  ? "Verify & sign in"
                  : method === "admin"
                    ? "Sign in securely"
                    : "Request OTP"}

              <ArrowRight size={19} />
            </button>
          </form>

          {evaluationMode && <p className="staff-help"><T>Shared evaluation account. Fictional data only.</T></p>}
          <div className="login-footnote">
            <ShieldCheck size={17} />

            <span>
              <T>
                Your session is private, and all record changes are tracked.
              </T>
            </span>
          </div>
        </div>

        <div className="login-bottom">
          <T>
            © 2026 Public Grievance Portal. A better way to work.
          </T>
        </div>
      </section>
    </div>
  );
}