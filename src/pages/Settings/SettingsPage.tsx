import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  Clock,
  IndianRupee,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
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
  const { language, setLanguage, t, translateDept, translateDesignation, translateWeekday } =
    useLanguage();
  const { theme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [settings, setSettings] = useState<AppSettings>(() =>
    settingsService.get()
  );
  const [newDept, setNewDept] = useState("");
  const [newDesig, setNewDesig] = useState("");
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

  const handleAddDepartment = () => {
    const clean = newDept.trim();
    if (!clean || settings.employee.departments.includes(clean)) return;
    const updated: AppSettings = {
      ...settings,
      employee: {
        ...settings.employee,
        departments: [...settings.employee.departments, clean],
      },
    };
    setNewDept("");
    saveAll(updated);
  };

  const handleRemoveDepartment = (dept: string) => {
    if (settings.employee.departments.length <= 1) return;
    const updated: AppSettings = {
      ...settings,
      employee: {
        ...settings.employee,
        departments: settings.employee.departments.filter((d) => d !== dept),
      },
    };
    saveAll(updated);
  };

  const handleAddDesignation = () => {
    const clean = newDesig.trim();
    if (!clean || settings.employee.designations.includes(clean)) return;
    const updated: AppSettings = {
      ...settings,
      employee: {
        ...settings.employee,
        designations: [...settings.employee.designations, clean],
      },
    };
    setNewDesig("");
    saveAll(updated);
  };

  const handleRemoveDesignation = (desig: string) => {
    if (settings.employee.designations.length <= 1) return;
    const updated: AppSettings = {
      ...settings,
      employee: {
        ...settings.employee,
        designations: settings.employee.designations.filter((d) => d !== desig),
      },
    };
    saveAll(updated);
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
      <PageHeader title={t.settings.title} subtitle={t.settings.subtitle} />

      <Tabs defaultValue="company">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="company">
            <Building2 className="h-4 w-4" />
            {t.settings.tabs.company}
          </TabsTrigger>
          <TabsTrigger value="employee">
            <Users className="h-4 w-4" />
            {t.settings.tabs.employee}
          </TabsTrigger>
          <TabsTrigger value="working">
            <Clock className="h-4 w-4" />
            {t.settings.tabs.working}
          </TabsTrigger>
          <TabsTrigger value="attendance">
            <ShieldCheck className="h-4 w-4" />
            {t.settings.tabs.attendance}
          </TabsTrigger>
          <TabsTrigger value="salary">
            <IndianRupee className="h-4 w-4" />
            {t.settings.tabs.salary}
          </TabsTrigger>
          <TabsTrigger value="application">
            <Settings2 className="h-4 w-4" />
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
                {settings.company.logo && (
                  <img
                    src={settings.company.logo}
                    alt="Company Logo"
                    className="h-16 w-16 rounded-2xl border object-cover"
                  />
                )}
                <div className="space-y-1.5">
                  <Label>{t.settings.company.logo}</Label>
                  <div className="flex flex-wrap gap-2">
                    <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border bg-background px-4 py-2 text-sm font-semibold hover:bg-accent">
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

              <Button onClick={() => saveAll(settings)}>
                <Save className="h-4 w-4" />
                {t.settings.saveSection}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. Employee Settings */}
        <TabsContent value="employee">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t.settings.employee.departmentsTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value)}
                    placeholder={t.settings.employee.addDepartmentPlaceholder}
                  />
                  <Button type="button" onClick={handleAddDepartment}>
                    <Plus className="h-4 w-4" />
                    {t.settings.employee.addDepartment}
                  </Button>
                </div>

                <div className="space-y-2">
                  {settings.employee.departments.map((dept) => (
                    <div
                      key={dept}
                      className="flex items-center justify-between rounded-xl border px-3.5 py-2.5"
                    >
                      <span className="font-medium">{translateDept(dept)}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDepartment(dept)}
                        className="rounded-lg p-1.5 text-destructive hover:bg-destructive/10"
                        aria-label={t.app.delete}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t.settings.employee.designationsTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    value={newDesig}
                    onChange={(e) => setNewDesig(e.target.value)}
                    placeholder={t.settings.employee.addDesignationPlaceholder}
                  />
                  <Button type="button" onClick={handleAddDesignation}>
                    <Plus className="h-4 w-4" />
                    {t.settings.employee.addDesignation}
                  </Button>
                </div>

                <div className="space-y-2">
                  {settings.employee.designations.map((desig) => (
                    <div
                      key={desig}
                      className="flex items-center justify-between rounded-xl border px-3.5 py-2.5"
                    >
                      <span className="font-medium">
                        {translateDesignation(desig)}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDesignation(desig)}
                        className="rounded-lg p-1.5 text-destructive hover:bg-destructive/10"
                        aria-label={t.app.delete}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* 3. Working Settings */}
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
                        className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "bg-background text-foreground hover:bg-accent"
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
                      className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-medium"
                    >
                      <span>{s.name}</span>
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
                    className="max-w-xs"
                  />
                  <Input
                    type="time"
                    value={newShiftStart}
                    onChange={(e) => setNewShiftStart(e.target.value)}
                    className="w-36"
                  />
                  <Input
                    type="time"
                    value={newShiftEnd}
                    onChange={(e) => setNewShiftEnd(e.target.value)}
                    className="w-36"
                  />
                  <Button type="button" variant="outline" onClick={handleAddShift}>
                    <Plus className="h-4 w-4" />
                    {t.settings.working.addShift}
                  </Button>
                </div>
              </div>

              <Button onClick={() => saveAll(settings)}>
                <Save className="h-4 w-4" />
                {t.settings.saveSection}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. Attendance Rules */}
        <TabsContent value="attendance">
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

              <Button onClick={() => saveAll(settings)}>
                <Save className="h-4 w-4" />
                {t.settings.saveSection}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Salary Settings */}
        <TabsContent value="salary">
          <Card>
            <CardHeader>
              <CardTitle>{t.settings.tabs.salary}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.basicSalaryPercent}</Label>
                  <Input
                    type="number"
                    min={10}
                    max={100}
                    value={settings.salary.basicSalaryPercent}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          basicSalaryPercent: Number(e.target.value) || 60,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.overtimeMultiplier}</Label>
                  <Input
                    type="number"
                    step="0.25"
                    min={1}
                    max={3}
                    value={settings.salary.overtimeMultiplier}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          overtimeMultiplier: Number(e.target.value) || 1.5,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.defaultBonus}</Label>
                  <Input
                    type="number"
                    min={0}
                    step={100}
                    value={settings.salary.defaultBonus}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          defaultBonus: Number(e.target.value) || 0,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.pfPercent}</Label>
                  <Input
                    type="number"
                    min={0}
                    max={25}
                    step="0.5"
                    value={settings.salary.pfPercent}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          pfPercent: Number(e.target.value) || 0,
                        },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>{t.settings.salary.esiPercent}</Label>
                  <Input
                    type="number"
                    min={0}
                    max={10}
                    step="0.25"
                    value={settings.salary.esiPercent}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        salary: {
                          ...prev.salary,
                          esiPercent: Number(e.target.value) || 0,
                        },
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
        </TabsContent>

        {/* 6. Application Settings */}
        <TabsContent value="application" className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t.settings.application.languageTitle}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between rounded-xl border p-4">
                  <span className="font-semibold">English / தமிழ்</span>
                  <div className="inline-flex rounded-xl border bg-muted p-1">
                    <button
                      type="button"
                      onClick={() => setLanguage("en")}
                      className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${
                        language === "en"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setLanguage("ta")}
                      className={`rounded-lg px-4 py-1.5 text-sm font-semibold ${
                        language === "ta"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      தமிழ்
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl border p-4">
                  <div>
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

                <Button variant="outline" className="w-full" asChild>
                  <Link to="/ai-settings">
                    <Sparkles className="h-4 w-4 text-primary" />
                    {t.nav.aiSettings}
                  </Link>
                </Button>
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
              <Button
                variant="destructive"
                onClick={() => setResetConfirmOpen(true)}
              >
                <RotateCcw className="h-4 w-4" />
                {t.settings.application.resetDemoData}
              </Button>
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

