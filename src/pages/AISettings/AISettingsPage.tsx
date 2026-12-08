import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cpu,
  Database,
  KeyRound,
  Languages,
  LogOut,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useAIProvider } from "@/hooks/useAIProvider";
import { useLanguage } from "@/hooks/useLanguage";
import { useToast } from "@/hooks/useToast";
import { useTranslation } from "@/hooks/useTranslation";
import {
  BackendAPIError,
  type AIProviderId,
  type AIProviderTestResult,
} from "@/services/aiClientService";
import type { Language } from "@/types";
import { formatDateTimeDDMMYYYY } from "@/utils/dateFormatter";
import type { TranslationContextType } from "@/utils/staticTranslationDict";

type WorkbenchMode = "translate" | "simplify" | "explain" | "detect";

export const AISettingsPage: React.FC = () => {
  const { language, t } = useLanguage();
  const { showToast } = useToast();
  const {
    backendOnline,
    cacheBackend,
    sessionUser,
    providers,
    usage,
    isLoading,
    refresh,
    login,
    logout,
    toggleProvider,
    setModel,
    setPrimaryProvider,
    updatePriority,
    testProvider,
  } = useAIProvider();

  const {
    translateText,
    simplifyText,
    explainMessage,
    detectLanguage,
    isTranslating,
  } = useTranslation();

  // Auth form
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  // Provider testing & ordering
  const [testingId, setTestingId] = useState<AIProviderId | null>(null);
  const [testResults, setTestResults] = useState<
    Partial<Record<AIProviderId, AIProviderTestResult>>
  >({});
  const [priorityDraft, setPriorityDraft] = useState<AIProviderId[]>([
    "openai",
    "gemini",
    "grok",
  ]);
  const [savingPriority, setSavingPriority] = useState(false);

  // Workbench state
  const [mode, setMode] = useState<WorkbenchMode>("translate");
  const [context, setContext] = useState<TranslationContextType>("attendance");
  const [targetLang, setTargetLang] = useState<Language>("ta");
  const [inputText, setInputText] = useState(
    "Your leave request has been approved."
  );
  const [workbenchError, setWorkbenchError] = useState<string | null>(null);
  const [workbenchOutput, setWorkbenchOutput] = useState<{
    mainText: string;
    extraText?: string;
    sourceLabel: string;
    fallbackUsed?: boolean;
    cacheHit?: boolean;
  } | null>(null);

  useEffect(() => {
    if (providers.length === 3) {
      setPriorityDraft(providers.map((p) => p.id));
    }
  }, [providers]);

  const isAdmin = sessionUser?.role === "admin";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoggingIn(true);
    try {
      await login(username.trim(), password);
      setPassword("");
      showToast(t.ai.toast.signedIn, "success");
    } catch {
      showToast(t.ai.toast.loginFailed, "error");
    } finally {
      setLoggingIn(false);
    }
  };

  const handleToggleProvider = async (
    providerId: AIProviderId,
    enabled: boolean
  ) => {
    try {
      await toggleProvider(providerId, enabled);
      showToast(t.ai.toast.providerUpdated, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update provider",
        "error"
      );
    }
  };

  const handleSetPrimary = async (providerId: AIProviderId) => {
    try {
      await setPrimaryProvider(providerId);
      showToast(t.ai.toast.prioritySaved, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to set primary provider",
        "error"
      );
    }
  };

  const handleModelChange = async (providerId: AIProviderId, model: string) => {
    try {
      await setModel(providerId, model);
      showToast(t.ai.toast.providerUpdated, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to update model",
        "error"
      );
    }
  };

  const handleTestConnection = async (providerId: AIProviderId) => {
    setTestingId(providerId);
    try {
      const res = await testProvider(providerId);
      setTestResults((prev) => ({ ...prev, [providerId]: res }));
      if (res.success) {
        showToast(t.ai.toast.testOk, "success");
      } else {
        showToast(res.errorMessage || t.ai.toast.testFailed, "warning");
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t.ai.toast.testFailed,
        "error"
      );
    } finally {
      setTestingId(null);
    }
  };

  const movePriority = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= priorityDraft.length) return;
    const next = [...priorityDraft];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    setPriorityDraft(next);
  };

  const handleSavePriority = async () => {
    setSavingPriority(true);
    try {
      await updatePriority(priorityDraft);
      showToast(t.ai.toast.prioritySaved, "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to save priority",
        "error"
      );
    } finally {
      setSavingPriority(false);
    }
  };

  const handleRunWorkbench = async () => {
    if (!inputText.trim()) return;
    setWorkbenchError(null);
    try {
      if (mode === "translate") {
        const res = await translateText({
          text: inputText,
          targetLang,
          context,
          simpleTamil: true,
        });
        setWorkbenchOutput({
          mainText: res.translatedText,
          sourceLabel: res.model
            ? `${res.providerUsed} (${res.model})`
            : res.providerUsed,
          fallbackUsed: res.fallbackUsed,
          cacheHit: res.cacheHit,
        });
      } else if (mode === "simplify") {
        const res = await simplifyText({
          text: inputText,
          targetLang,
          context,
        });
        setWorkbenchOutput({
          mainText: res.simplifiedText,
          sourceLabel: res.model
            ? `${res.providerUsed} (${res.model})`
            : res.providerUsed,
          fallbackUsed: res.fallbackUsed,
        });
      } else if (mode === "explain") {
        const res = await explainMessage({
          message: inputText,
          targetLang,
          context,
        });
        setWorkbenchOutput({
          mainText: res.explanation,
          extraText: res.actionSummary,
          sourceLabel: res.model
            ? `${res.providerUsed} (${res.model})`
            : res.providerUsed,
          fallbackUsed: res.fallbackUsed,
        });
      } else {
        const res = await detectLanguage(inputText);
        setWorkbenchOutput({
          mainText: `${res.language.toUpperCase()} (${Math.round(res.confidence * 100)}%)`,
          sourceLabel: res.model
            ? `${res.providerUsed} (${res.model})`
            : res.providerUsed,
          fallbackUsed: res.fallbackUsed,
        });
      }
    } catch (err) {
      const msg =
        err instanceof BackendAPIError && language === "ta" && err.errorTa
          ? err.errorTa
          : err instanceof Error
            ? err.message
            : t.ai.errorFriendly;
      setWorkbenchError(msg);
      setWorkbenchOutput(null);
    }
  };

  const getStatusBadgeVariant = (
    status: "connected" | "configured" | "not_configured" | "error"
  ) => {
    switch (status) {
      case "connected":
        return "success" as const;
      case "configured":
        return "info" as const;
      case "error":
        return "destructive" as const;
      default:
        return "warning" as const;
    }
  };

  const providerNameMap: Record<AIProviderId, string> = {
    openai: "OpenAI",
    gemini: "Google Gemini",
    grok: "xAI Grok",
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.ai.title}
        subtitle={t.ai.subtitle}
        actions={
          <Button
            variant="outline"
            size="lg"
            onClick={() => void refresh()}
            disabled={isLoading}
          >
            <RefreshCw
              className={`h-5 w-5 ${isLoading ? "animate-spin" : ""}`}
            />
            {t.app.reset}
          </Button>
        }
      />

      {/* Security & Backend Status Strip */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/80 p-4 text-blue-950 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100">
          <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-blue-600 dark:text-blue-400" />
          <div className="space-y-1 text-sm">
            <p className="font-bold">{t.ai.securityNotice}</p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Badge variant={backendOnline ? "success" : "warning"}>
                {backendOnline ? t.ai.backendConnected : t.ai.backendOffline}
              </Badge>
              {cacheBackend !== "unknown" && (
                <Badge variant="info">
                  <Database className="h-3.5 w-3.5" />
                  {t.ai.cacheBackend}: {cacheBackend}
                </Badge>
              )}
              {usage && (
                <Badge variant="secondary">
                  {t.ai.cacheHitTag}: {usage.cache.totalCacheHits} (
                  {usage.cache.totalEntries})
                </Badge>
              )}
            </div>
          </div>
        </div>

        {/* Auth Session Card */}
        <Card>
          <CardContent className="p-4">
            {sessionUser ? (
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted-foreground">
                    {t.ai.signedInAs}
                  </p>
                  <p className="truncate text-base font-bold">
                    {sessionUser.username}
                  </p>
                  <Badge
                    variant={isAdmin ? "success" : "secondary"}
                    className="mt-1"
                  >
                    {sessionUser.role}
                  </Badge>
                </div>
                <Button variant="outline" size="sm" onClick={logout}>
                  <LogOut className="h-4 w-4" />
                  {t.ai.signOut}
                </Button>
              </div>
            ) : (
              <form onSubmit={handleLogin} className="space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <KeyRound className="h-4 w-4 text-primary" />
                  <span>{t.ai.authTitle}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t.ai.username}
                    required
                  />
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.ai.password}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={loggingIn || !backendOnline}
                >
                  {t.ai.signIn}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Three Provider Cards */}
      {sessionUser && providers.length > 0 && (
        <>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold">{t.ai.providersTitle}</h2>
              {!isAdmin && (
                <p className="text-sm text-amber-600 dark:text-amber-400">
                  {t.ai.adminRequiredNote}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {providers.map((prov) => {
                const testResult = testResults[prov.id];
                const isTesting = testingId === prov.id;

                return (
                  <Card
                    key={prov.id}
                    className={
                      prov.isPrimary
                        ? "border-2 border-primary/50 shadow-md"
                        : ""
                    }
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            <Cpu className="h-6 w-6" />
                          </div>
                          <div>
                            <CardTitle className="flex items-center gap-2">
                              {prov.name}
                              {prov.isPrimary && (
                                <Badge variant="default">
                                  <Star className="h-3 w-3" />
                                  {t.ai.primaryBadge}
                                </Badge>
                              )}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">
                              {t.ai.priorityRank} #{prov.priorityOrder} • Key{" "}
                              {prov.keyHint}
                            </p>
                          </div>
                        </div>

                        <Badge variant={prov.enabled ? "success" : "secondary"}>
                          {prov.enabled ? t.ai.enabled : t.ai.disabled}
                        </Badge>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-4">
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/40 px-3.5 py-2.5">
                        <span className="text-sm text-muted-foreground">
                          Status
                        </span>
                        <Badge
                          variant={getStatusBadgeVariant(prov.connectionStatus)}
                        >
                          {t.ai.status[prov.connectionStatus]}
                        </Badge>
                      </div>

                      <div className="space-y-1.5">
                        <Label>{t.ai.modelLabel}</Label>
                        <Select
                          value={prov.model}
                          disabled={!isAdmin}
                          onChange={(e) =>
                            void handleModelChange(prov.id, e.target.value)
                          }
                        >
                          {prov.availableModels.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div className="rounded-xl border p-3 text-xs space-y-2">
                        <p className="font-bold text-sm text-foreground">
                          {t.ai.usageStats}
                        </p>
                        <div className="grid grid-cols-2 gap-y-1.5">
                          <span className="text-muted-foreground">
                            {t.ai.requestsCount}:{" "}
                            <strong className="text-foreground">
                              {prov.usage.totalRequests}
                            </strong>
                          </span>
                          <span className="text-muted-foreground">
                            {t.ai.successCount}:{" "}
                            <strong className="text-emerald-600 dark:text-emerald-400">
                              {prov.usage.successfulRequests}
                            </strong>
                          </span>
                          <span className="text-muted-foreground">
                            {t.ai.failedCount}:{" "}
                            <strong className="text-red-600 dark:text-red-400">
                              {prov.usage.failedRequests}
                            </strong>
                          </span>
                          <span className="text-muted-foreground">
                            {t.ai.tokensCount}:{" "}
                            <strong className="text-foreground">
                              {prov.usage.totalTokens}
                            </strong>
                          </span>
                        </div>
                        <p className="text-muted-foreground pt-1 border-t">
                          {t.ai.lastSuccess}:{" "}
                          <strong className="text-foreground">
                            {prov.usage.lastSuccessAt
                              ? formatDateTimeDDMMYYYY(prov.usage.lastSuccessAt)
                              : t.ai.neverUsed}
                          </strong>
                        </p>
                      </div>

                      {testResult && (
                        <div
                          className={`rounded-xl border p-3 text-xs ${
                            testResult.success
                              ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100"
                              : "border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100"
                          }`}
                        >
                          {testResult.success ? (
                            <div className="flex items-start gap-2">
                              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                              <div>
                                <p className="font-bold">
                                  {testResult.latencyMs}ms •{" "}
                                  {testResult.sampleOutput}
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start gap-2">
                              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                              <p>{testResult.errorMessage}</p>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          size="sm"
                          variant={prov.enabled ? "outline" : "success"}
                          disabled={!isAdmin}
                          onClick={() =>
                            void handleToggleProvider(prov.id, !prov.enabled)
                          }
                        >
                          {prov.enabled
                            ? t.ai.actions.disable
                            : t.ai.actions.enable}
                        </Button>

                        {!prov.isPrimary && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={!isAdmin}
                            onClick={() => void handleSetPrimary(prov.id)}
                          >
                            <Star className="h-4 w-4" />
                            {t.ai.actions.setPrimary}
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="default"
                          disabled={!isAdmin || isTesting}
                          onClick={() => void handleTestConnection(prov.id)}
                        >
                          <Play className="h-4 w-4" />
                          {isTesting
                            ? t.ai.actions.testing
                            : t.ai.actions.testConnection}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* Fallback Priority Configurator */}
          <Card>
            <CardHeader>
              <CardTitle>{t.ai.fallbackTitle}</CardTitle>
              <p className="text-sm text-muted-foreground">
                {t.ai.fallbackDesc}
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {priorityDraft.map((id, idx) => (
                  <div
                    key={id}
                    className="flex items-center justify-between rounded-xl border bg-muted/30 p-3.5"
                  >
                    <div>
                      <p className="text-xs font-semibold text-primary">
                        #{idx + 1} {idx === 0 ? `(${t.ai.primaryBadge})` : ""}
                      </p>
                      <p className="text-base font-bold">
                        {providerNameMap[id]}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!isAdmin || idx === 0}
                        onClick={() => movePriority(idx, -1)}
                        aria-label={t.ai.moveUp}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={
                          !isAdmin || idx === priorityDraft.length - 1
                        }
                        onClick={() => movePriority(idx, 1)}
                        aria-label={t.ai.moveDown}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {isAdmin && (
                <Button
                  onClick={() => void handleSavePriority()}
                  disabled={savingPriority}
                >
                  {t.ai.savePriority}
                </Button>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Bilingual AI Language Workbench */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            {t.ai.workbenchTitle}
          </CardTitle>
          <p className="text-sm text-muted-foreground">{t.ai.workbenchDesc}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                "translate",
                "simplify",
                "explain",
                "detect",
              ] as WorkbenchMode[]
            ).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`min-h-[40px] rounded-xl border px-4 py-2 text-sm font-semibold transition-colors ${
                  mode === m
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background hover:bg-accent"
                }`}
              >
                {t.ai.modes[m]}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t.ai.contextLabel}</Label>
              <Select
                value={context}
                onChange={(e) =>
                  setContext(e.target.value as TranslationContextType)
                }
              >
                <option value="general">{t.ai.contexts.general}</option>
                <option value="attendance">{t.ai.contexts.attendance}</option>
                <option value="payroll">{t.ai.contexts.payroll}</option>
                <option value="employee_management">
                  {t.ai.contexts.employee_management}
                </option>
                <option value="leave_management">
                  {t.ai.contexts.leave_management}
                </option>
                <option value="reports">{t.ai.contexts.reports}</option>
                <option value="biometric_devices">
                  {t.ai.contexts.biometric_devices}
                </option>
              </Select>
            </div>

            {mode !== "detect" && (
              <div className="space-y-1.5">
                <Label>{t.ai.targetLangLabel}</Label>
                <Select
                  value={targetLang}
                  onChange={(e) => setTargetLang(e.target.value as Language)}
                >
                  <option value="ta">தமிழ் (Simple Tamil)</option>
                  <option value="en">English</option>
                </Select>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Textarea
              rows={3}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={t.ai.inputPlaceholder}
            />
          </div>

          <Button
            size="lg"
            onClick={() => void handleRunWorkbench()}
            disabled={isTranslating || !inputText.trim()}
          >
            <Languages className="h-5 w-5" />
            {isTranslating ? t.ai.running : t.ai.runAction}
          </Button>

          {workbenchError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p className="font-bold">{t.ai.errorFriendly}</p>
                <p className="mt-0.5 opacity-90">{workbenchError}</p>
              </div>
            </div>
          )}

          {workbenchOutput && (
            <div className="rounded-2xl border bg-muted/40 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-primary">
                  {t.ai.resultLabel}
                </span>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="info">
                    {t.ai.sourceLabel}: {workbenchOutput.sourceLabel}
                  </Badge>
                  {workbenchOutput.cacheHit && (
                    <Badge variant="success">{t.ai.cacheHitTag}</Badge>
                  )}
                  {workbenchOutput.fallbackUsed && (
                    <Badge variant="warning">{t.ai.fallbackUsedTag}</Badge>
                  )}
                </div>
              </div>
              <p className="text-lg font-medium text-foreground">
                {workbenchOutput.mainText}
              </p>
              {workbenchOutput.extraText && (
                <p className="border-t pt-2 text-sm text-muted-foreground">
                  <strong>{t.ai.actionSummaryLabel}:</strong>{" "}
                  {workbenchOutput.extraText}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
