import React, { useState } from "react";
import {
  Building2,
  Clock,
  Download,
  IndianRupee,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { downloadLocalStorageBackup } from "@/utils/localStorageBackup";
import { BrandLogo } from "@/components/common/BrandLogo";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/hooks/useLanguage";
import { useTheme } from "@/hooks/useTheme";
import { useToast } from "@/hooks/useToast";
import { resetAllDemoData } from "@/services/resetService";
import { settingsService } from "@/services/settingsService";
import type { AppSettings } from "@/types";
import { formatCurrencyINR } from "@/utils/dateFormatter";

const WEEKDAY_LIST = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export const SettingsPage: React.FC = () => {
  const { language, setLanguage, t, translateWeekday } = useLanguage();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [settings, setSettings] = useState<AppSettings>(() =>
    settingsService.get()
  );
  const [newShiftName, setNewShiftName] = useState("");
  const [newShiftStart, setNewShiftStart] = useState("14:00");
  const [newShiftEnd, setNewShiftEnd] = useState("22:00");
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const saveAll = (updated: AppSettings) => {
    settingsService.save(updated);
    setSettings(updated);
    showToast(t.settings.toast.saved, "success");
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSettings((prev) => ({
          ...prev,
          company: { ...prev.company, logo: reader.result as string },
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleWeekday = (day: string) => {
    const exists = settings.working.weeklyHolidays.includes(day);
    const nextHolidays = exists
      ? settings.working.weeklyHolidays.filter((d) => d !== day)
      : [...settings.working.weeklyHolidays, day];
    setSettings((prev) => ({
      ...prev,
      working: { ...prev.working, weeklyHolidays: nextHolidays },
    }));
  };

  const handleAddShift = () => {
    const clean = newShiftName.trim();
    if (!clean) return;
    const updated: AppSettings = {
      ...settings,
      working: {
        ...settings.working,
        shifts: [
          ...settings.working.shifts,
          {
            id: `SHIFT-${Date.now()}`,
            name: `${clean} (${newShiftStart} - ${newShiftEnd})`,
            startTime: newShiftStart,
            endTime: newShiftEnd,
          },
        ],
      },
    };
    setNewShiftName("");
    saveAll(updated);
  };

  const handleResetDemo = () => {
    resetAllDemoData();
    setSettings(settingsService.get());
    setResetConfirmOpen(false);
    showToast(t.settings.toast.resetDone, "success");
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t.settings.title} />

      <Tabs defaultValue="company">
        <TabsList className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto justify-start">
          <TabsTrigger value="company" className="px-2.5 text-xs sm:px-4 sm:text-sm">
            <Building2 className="h-4 w-4 shrink-0" />
            {t.settings.tabs.company}
          </TabsTrigger>
          <TabsTrigger value="working" className="px-2.5 text-xs sm:px-4 sm:text-sm">
            <Clock className="h-4 w-4 shrink-0" />
            {t.settings.tabs.working}
          </TabsTrigger>
          <TabsTrigger value="attendance" className="px-2.5 text-xs sm:px-4 sm:text-sm">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            {t.settings.tabs.attendance}
          </TabsTrigger>
          <TabsTrigger value="application" className="px-2.5 text-xs sm:px-4 sm:text-sm">
            <Settings2 className="h-4 w-4 shrink-0" />
            {t.settings.tabs.application}
          </TabsTrigger>
        </TabsList>

        {/* 1. Company Settings */}
        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle>{t.settings.tabs.company}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex flex-wrap items-center gap-4">
                <BrandLogo customLogoUrl={settings.company.logo} size="lg" />
                <div className="space-y-1.5">
                  <Label>{t.settings.company.logo}</Label>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-3.5 py-1.5 text-sm font-medium hover:bg-accent">
                      <Upload className="h-4 w-4" />
                      {t.settings.company.uploadLogo}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                    {settings.company.logo && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            company: { ...prev.company, logo: "" },
                          }))
                        }
                      >
                        {t.settings.company.removeLogo}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {language === "ta" ? (
                  <div className="space-y-1.5">
                    <Label>{t.settings.company.nameTa}</Label>
                    <Input
                      value={settings.company.nameTa}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          company: { ...prev.company, nameTa: e.target.value },
                        }))
                      }
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label>{t.settings.company.name}</Label>
                    <Input
                      value={settings.company.name}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          company: { ...prev.company, name: e.target.value },
                        }))
                      }
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label>{t.settings.company.phone}</Label>
                  <Input
                    value={settings.company.phone}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        company: { ...prev.company, phone: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label>{t.settings.company.address}</Label>
                  <Textarea
                    rows={2}
                    value={settings.company.address}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        company: { ...prev.company, address: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>

              <Button onClick={() => saveAll(settings)} className="w-full sm:w-auto">
                <Save className="h-4 w-4" />
                {t.settings.saveSection}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Working Settings */}
        <TabsContent value="working">
          <Card>
            <CardHeader>
              <CardTitle>{t.settings.tabs.working}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{t.settings.working.startTime}</Label>
                  <Input
                    type="time"
                    value={settings.working.startTime}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        working: { ...prev.working, startTime: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.working.endTime}</Label>
                  <Input
                    type="time"
                    value={settings.working.endTime}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        working: { ...prev.working, endTime: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.working.workingDaysPerMonth}</Label>
                  <Input
                    type="number"
                    min={20}
                    max={31}
                    value={settings.working.workingDaysPerMonth}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        working: {
                          ...prev.working,
                          workingDaysPerMonth: Number(e.target.value) || 26,
                        },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t.settings.working.weeklyHolidays}</Label>
                <div className="flex flex-wrap gap-2">
                  {WEEKDAY_LIST.map((day) => {
                    const active =
                      settings.working.weeklyHolidays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => handleToggleWeekday(day)}
                        className={`rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                          active
                            ? "border-[#3478F6] bg-[#3478F6] text-white"
                            : "border-border bg-background text-foreground hover:bg-accent"
                        }`}
                      >
                        {translateWeekday(day)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 border-t pt-4">
                <Label>{t.settings.working.shiftsTitle}</Label>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {settings.working.shifts.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3.5 py-2.5 text-sm font-medium"
                    >
                      <span className="min-w-0 break-words">{s.name}</span>
                      {settings.working.shifts.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            saveAll({
                              ...settings,
                              working: {
                                ...settings.working,
                                shifts: settings.working.shifts.filter(
                                  (sh) => sh.id !== s.id
                                ),
                              },
                            })
                          }
                          className="text-destructive hover:opacity-80"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <Input
                    value={newShiftName}
                    onChange={(e) => setNewShiftName(e.target.value)}
                    placeholder={t.settings.working.shiftName}
                    className="w-full sm:max-w-xs"
                  />
                  <Input
                    type="time"
                    value={newShiftStart}
                    onChange={(e) => setNewShiftStart(e.target.value)}
                    className="flex-1 min-w-[120px] sm:w-36 sm:flex-none"
                  />
                  <Input
                    type="time"
                    value={newShiftEnd}
                    onChange={(e) => setNewShiftEnd(e.target.value)}
                    className="flex-1 min-w-[120px] sm:w-36 sm:flex-none"
                  />
                  <Button type="button" variant="outline" onClick={handleAddShift} className="w-full sm:w-auto">
                    <Plus className="h-4 w-4" />
                    {t.settings.working.addShift}
                  </Button>
                </div>
              </div>

              <Button onClick={() => saveAll(settings)} className="w-full sm:w-auto">
                <Save className="h-4 w-4" />
                {t.settings.saveSection}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Attendance & Shift Wage Rules */}
        <TabsContent value="attendance" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <IndianRupee className="h-4 w-4 text-[#3478F6]" />
                <span>{t.settings.salary.shiftRulesTitle}</span>
              </CardTitle>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {t.settings.salary.shiftRulesSubtitle}
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.shift1MaxIn}</Label>
                  <Input
                    type="time"
                    value={settings.salary.shiftWageRules.shift1MaxCheckIn}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          shiftWageRules: {
                            ...prev.salary.shiftWageRules,
                            shift1MaxCheckIn: e.target.value,
                          },
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.shift1MinOut}</Label>
                  <Input
                    type="time"
                    value={settings.salary.shiftWageRules.shift1MinCheckOut}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          shiftWageRules: {
                            ...prev.salary.shiftWageRules,
                            shift1MinCheckOut: e.target.value,
                          },
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.shift1Pay}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={settings.salary.shiftWageRules.shift1Pay}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          shiftWageRules: {
                            ...prev.salary.shiftWageRules,
                            shift1Pay: Math.max(0, Number(e.target.value) || 0),
                          },
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.shift2MaxIn}</Label>
                  <Input
                    type="time"
                    value={settings.salary.shiftWageRules.shift2MaxCheckIn}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          shiftWageRules: {
                            ...prev.salary.shiftWageRules,
                            shift2MaxCheckIn: e.target.value,
                          },
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.shift2MinOut}</Label>
                  <Input
                    type="time"
                    value={settings.salary.shiftWageRules.shift2MinCheckOut}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          shiftWageRules: {
                            ...prev.salary.shiftWageRules,
                            shift2MinCheckOut: e.target.value,
                          },
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.shift2Pay}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={settings.salary.shiftWageRules.shift2Pay}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                          salary: {
                            ...prev.salary,
                            shiftWageRules: {
                              ...prev.salary.shiftWageRules,
                              shift2Pay: Math.max(0, Number(e.target.value) || 0),
                            },
                          },
                      }))
                    }
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 text-sm">
                <span className="text-muted-foreground">
                  {t.settings.salary.bothShiftsNote}
                </span>
                <strong className="text-[#3478F6]">
                  {formatCurrencyINR(
                    settings.salary.shiftWageRules.shift1Pay +
                      settings.salary.shiftWageRules.shift2Pay
                  )}
                </strong>
              </div>

              <Button onClick={() => saveAll(settings)} className="w-full sm:w-auto">
                <Save className="h-4 w-4" />
                {t.settings.saveSection}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t.settings.tabs.attendance}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{t.settings.attendance.graceMinutes}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={settings.attendance.graceMinutes}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        attendance: {
                          ...prev.attendance,
                          graceMinutes: Number(e.target.value) || 0,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.attendance.lateCutoffTime}</Label>
                  <Input
                    type="time"
                    value={settings.attendance.lateCutoffTime}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        attendance: {
                          ...prev.attendance,
                          lateCutoffTime: e.target.value,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.attendance.halfDayHours}</Label>
                  <Input
                    type="number"
                    min={1}
                    max={8}
                    value={settings.attendance.halfDayHours}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        attendance: {
                          ...prev.attendance,
                          halfDayHours: Number(e.target.value) || 4,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.attendance.minOvertimeMinutes}</Label>
                  <Input
                    type="number"
                    min={0}
                    value={settings.attendance.minOvertimeMinutes}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        attendance: {
                          ...prev.attendance,
                          minOvertimeMinutes: Number(e.target.value) || 30,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.attendance.standardDailyHours}</Label>
                  <Input
                    type="number"
                    min={4}
                    max={12}
                    value={settings.attendance.standardDailyHours}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        attendance: {
                          ...prev.attendance,
                          standardDailyHours: Number(e.target.value) || 8,
                        },
                      }))
                    }
                  />
                </div>
              </div>

              <Button onClick={() => saveAll(settings)} className="w-full sm:w-auto">
                <Save className="h-4 w-4" />
                {t.settings.saveSection}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Application Settings */}
        <TabsContent value="application" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t.settings.application.languageTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3.5">
                  <span className="font-medium">{t.topbar.language}</span>
                  <div className="inline-flex rounded-lg border border-border bg-muted p-0.5">
                    <button
                      type="button"
                      onClick={() => setLanguage("en")}
                      className={`rounded-md px-3 py-1 text-xs sm:text-sm font-medium ${
                        language === "en"
                          ? "bg-[#3478F6] text-white"
                          : "text-muted-foreground"
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguage("ta")}
                      className={`rounded-md px-3 py-1 text-xs sm:text-sm font-medium ${
                        language === "ta"
                          ? "bg-[#3478F6] text-white"
                          : "text-muted-foreground"
                      }`}
                    >
                      {language === "en" ? "Tamil" : "தமிழ்"}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3.5">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {t.settings.application.themeTitle}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {theme === "dark"
                        ? t.topbar.darkMode
                        : t.topbar.lightMode}
                    </p>
                  </div>
                  <Switch
                    checked={theme === "dark"}
                    onCheckedChange={(checked) =>
                      setTheme(checked ? "dark" : "light")
                    }
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {t.settings.application.adminProfileTitle}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>{t.settings.application.adminName}</Label>
                    <Input
                      value={settings.app.adminName}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          app: { ...prev.app, adminName: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t.settings.application.adminRole}</Label>
                    <Input
                      value={settings.app.adminRole}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          app: { ...prev.app, adminRole: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t.settings.application.adminEmail}</Label>
                    <Input
                      type="email"
                      value={settings.app.adminEmail}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          app: { ...prev.app, adminEmail: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>{t.settings.application.adminPhone}</Label>
                    <Input
                      value={settings.app.adminPhone}
                      onChange={(e) =>
                        setSettings((prev) => ({
                          ...prev,
                          app: { ...prev.app, adminPhone: e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
                <Button onClick={() => saveAll(settings)}>
                  <Save className="h-4 w-4" />
                  {t.settings.saveSection}
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card className="border-destructive/30">
            <CardHeader>
              <CardTitle>{t.settings.application.demoManagementTitle}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-muted-foreground max-w-2xl">
                {t.settings.application.demoManagementDesc}
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    const backup = downloadLocalStorageBackup();
                    showToast(
                      t.settings.toast.backupExported.replace(
                        "{count}",
                        String(backup.meta.totalKeysPresent)
                      ),
                      "success"
                    );
                  }}
                >
                  <Download className="h-4 w-4" />
                  {t.settings.application.exportBackup}
                </Button>
                <Button
                  variant="destructive"
                  className="w-full sm:w-auto"
                  onClick={() => setResetConfirmOpen(true)}
                >
                  <RotateCcw className="h-4 w-4" />
                  {t.settings.application.resetDemoData}
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        title={t.settings.application.resetConfirmTitle}
        description={t.settings.application.resetConfirmDesc}
        confirmLabel={t.app.confirm}
        variant="destructive"
        onConfirm={handleResetDemo}
      />
    </div>
  );
};

