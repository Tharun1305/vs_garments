import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { BrandLogo } from "@/components/common/BrandLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import { BackendAPIError } from "@/services/aiClientService";
import { settingsService } from "@/services/settingsService";
import { cn } from "@/utils/cn";

type LoginErrorState =
  | { kind: "invalid"; messageTa?: string }
  | { kind: "api"; messageEn: string; messageTa?: string }
  | null;

export const AdminLockScreen: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { signIn } = useAuth();

  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorState, setErrorState] = useState<LoginErrorState>(null);

  const settings = settingsService.get();
  const brandName =
    language === "ta" ? settings.company.nameTa : settings.company.name;

  const errorMsg = useMemo(() => {
    if (!errorState) return null;
    if (errorState.kind === "invalid") {
      return language === "ta" && errorState.messageTa
        ? errorState.messageTa
        : t.auth.invalidError;
    }
    return language === "ta" && errorState.messageTa
      ? errorState.messageTa
      : errorState.messageEn || t.auth.invalidError;
  }, [errorState, language, t.auth.invalidError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorState(null);
    setSubmitting(true);
    try {
      await signIn(username, password);
      setPassword("");
      showToast(t.ai.toast.signedIn, "success");
    } catch (err) {
      if (err instanceof BackendAPIError) {
        if (err.status === 401) {
          setErrorState({ kind: "invalid", messageTa: err.errorTa });
        } else {
          setErrorState({
            kind: "api",
            messageEn: err.message,
            messageTa: err.errorTa,
          });
        }
      } else {
        setErrorState({ kind: "invalid" });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col justify-between bg-background p-4 sm:p-6">
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BrandLogo customLogoUrl={settings.company.logo} size="md" />
          <div>
            <p className="text-base sm:text-lg font-bold text-foreground">
              {brandName}
            </p>
            <p className="text-xs font-semibold text-primary">
              {t.auth.badge}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex h-10 items-center rounded-lg border border-border bg-muted p-1"
            role="group"
            aria-label={t.topbar.language}
          >
            <button
              type="button"
              onClick={() => setLanguage("en")}
              className={cn(
                "h-8 rounded-md px-2.5 sm:px-3 text-xs sm:text-sm font-semibold transition-colors",
                language === "en"
                  ? "bg-[#3478F6] text-white"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage("ta")}
              className={cn(
                "h-8 rounded-md px-2.5 sm:px-3 text-xs sm:text-sm font-semibold transition-colors",
                language === "ta"
                  ? "bg-[#3478F6] text-white"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {language === "en" ? "Tamil" : "தமிழ்"}
            </button>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-card text-foreground hover:bg-accent transition-colors"
            aria-label={
              theme === "light" ? t.topbar.darkMode : t.topbar.lightMode
            }
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>

      <main className="mx-auto my-6 w-full max-w-md">
        <Card>
          <CardHeader className="space-y-3 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-muted text-foreground">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <Badge variant="default" className="mb-1">
                {t.app.adminOnlyBadge}
              </Badge>
              <CardTitle className="text-lg sm:text-xl font-semibold">
                {t.auth.title}
              </CardTitle>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {t.auth.subtitle}
              </p>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="lock-username">{t.auth.username}</Label>
                <Input
                  id="lock-username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lock-password">{t.auth.password}</Label>
                <div className="relative">
                  <Input
                    id="lock-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pr-11"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted-foreground hover:text-foreground"
                    aria-label={
                      showPassword ? t.auth.hidePassword : t.auth.showPassword
                    }
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {errorMsg && (
                <div className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={submitting}
              >
                <Lock className="h-5 w-5" />
                {submitting ? t.auth.signingIn : t.auth.signIn}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>

      <footer className="text-center text-xs text-muted-foreground">
        {brandName} • {t.app.adminOnlyBadge}
      </footer>
    </div>
  );
};
