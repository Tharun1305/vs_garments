import React, { useState } from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Shirt,
  Sun,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAIProvider } from "@/hooks/useAIProvider";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import { BackendAPIError } from "@/services/aiClientService";
import { settingsService } from "@/services/settingsService";
import { cn } from "@/utils/cn";

export const AdminLoginPage: React.FC = () => {
  const { language, setLanguage, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { backendOnline, login, refresh, isLoading } = useAIProvider();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const settings = settingsService.get();
  const brandName =
    language === "ta" ? settings.company.nameTa : settings.company.name;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      setPassword("");
      showToast(t.ai.toast.signedIn, "success");
    } catch (err) {
      if (err instanceof BackendAPIError) {
        if (err.status === 0) {
          setErrorMsg(t.auth.backendOfflineDesc);
        } else {
          setErrorMsg(
            language === "ta" && err.errorTa ? err.errorTa : t.auth.invalidError
          );
        }
      } else {
        setErrorMsg(t.auth.invalidError);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-background p-4 sm:p-6">
      {/* Top Bar: Brand + Language + Theme */}
      <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {settings.company.logo ? (
            <img
              src={settings.company.logo}
              alt={brandName}
              className="h-11 w-11 rounded-xl border object-cover"
            />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Shirt className="h-6 w-6" />
            </div>
          )}
          <div>
            <p className="text-lg font-bold text-foreground">{brandName}</p>
            <p className="text-xs font-semibold text-primary">
              {t.auth.badge}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            className="inline-flex h-11 items-center rounded-xl border bg-muted p-1"
            role="group"
            aria-label={t.topbar.language}
          >
            <button
              type="button"
              onClick={() => setLanguage("en")}
              className={cn(
                "h-9 rounded-lg px-3 text-sm font-semibold transition-all",
                language === "en"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage("ta")}
              className={cn(
                "h-9 rounded-lg px-3 text-sm font-semibold transition-all",
                language === "ta"
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              தமிழ்
            </button>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-11 items-center gap-2 rounded-xl border bg-card px-3 text-sm font-medium text-foreground hover:bg-accent transition-colors"
            aria-label={
              theme === "light" ? t.topbar.darkMode : t.topbar.lightMode
            }
          >
            {theme === "light" ? (
              <Moon className="h-4 w-4 text-indigo-600" />
            ) : (
              <Sun className="h-4 w-4 text-amber-400" />
            )}
          </button>
        </div>
      </header>

      {/* Center Admin Login Card */}
      <main className="mx-auto my-8 w-full max-w-md">
        <Card className="shadow-lg">
          <CardHeader className="space-y-3 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <ShieldCheck className="h-8 w-8" />
            </div>
            <div className="space-y-1">
              <Badge variant="default" className="mb-1">
                {t.app.adminOnlyBadge}
              </Badge>
              <CardTitle className="text-2xl font-bold">
                {t.auth.title}
              </CardTitle>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {t.auth.subtitle}
              </p>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {/* Backend Auth Server Status */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/40 px-3.5 py-2.5 text-xs">
              <Badge variant={backendOnline ? "success" : "destructive"}>
                {backendOnline
                  ? t.ai.backendConnected
                  : t.auth.backendOfflineTitle}
              </Badge>
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={isLoading}
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
                />
                {t.auth.retryCheck}
              </button>
            </div>

            {!backendOnline && (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{t.auth.backendOfflineDesc}</p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-username">{t.auth.username}</Label>
                <Input
                  id="admin-username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-password">{t.auth.password}</Label>
                <div className="relative">
                  <Input
                    id="admin-password"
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
                    aria-label={showPassword ? "Hide password" : "Show password"}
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
                <div className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100">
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
