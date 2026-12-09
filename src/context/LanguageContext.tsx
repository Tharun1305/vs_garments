import React, { createContext, useCallback, useEffect, useMemo, useState } from "react";
import { en, type TranslationDict } from "@/locales/en";
import { ta } from "@/locales/ta";
import { STORAGE_KEYS } from "@/services/storageService";
import type { Language } from "@/types";
import { lookupFrontendStaticDictionary } from "@/utils/staticTranslationDict";
import {
  getLocalizedAddress,
  getLocalizedDeviceName,
  getLocalizedName,
} from "@/utils/tamilNames";

type DictShape = {
  [K in keyof TranslationDict]: TranslationDict[K];
};

export type CallableTranslator = DictShape &
  ((key: string, vars?: Record<string, string | number>) => string);

const SHORTHAND_PATHS: Record<string, string> = {
  dashboard: "nav.overview",
  overview: "nav.overview",
  employees: "nav.employees",
  attendance: "nav.attendance",
  biometric: "nav.biometric",
  payroll: "nav.payroll",
  leave: "nav.leave",
  reports: "nav.reports",
  settings: "nav.settings",
  aiSettings: "nav.aiSettings",
};

function resolveByPath(dict: DictShape, path: string): string | null {
  const mapped = SHORTHAND_PATHS[path] || path;
  const parts = mapped.split(".");
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return null;
    }
  }
  return typeof current === "string" ? current : null;
}

export interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: CallableTranslator;
  translateDept: (dept: string) => string;
  translateDesignation: (designation: string) => string;
  translateWeekday: (day: string) => string;
  translateName: (name: string, customTa?: string) => string;
  translateAddress: (address: string) => string;
  translateDeviceName: (deviceName: string) => string;
  formatText: (
    template: string,
    vars: Record<string, string | number>
  ) => string;
}

export const LanguageContext = createContext<LanguageContextValue | undefined>(
  undefined
);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
      return saved === "ta" ? "ta" : "en";
    } catch {
      return "en";
    }
  });

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_KEYS.LANGUAGE, lang);
      document.documentElement.lang = lang === "ta" ? "ta" : "en";
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === "ta" ? "ta" : "en";
  }, [language]);

  const toggleLanguage = useCallback(() => {
    setLanguage(language === "en" ? "ta" : "en");
  }, [language, setLanguage]);

  const formatText = useCallback(
    (template: string, vars: Record<string, string | number>) => {
      return Object.entries(vars).reduce(
        (acc, [key, val]) => acc.replaceAll(`{${key}}`, String(val)),
        template
      );
    },
    []
  );

  const t = useMemo<CallableTranslator>(() => {
    const dict = (language === "ta" ? (ta as unknown as DictShape) : en) as DictShape;
    const fn = (key: string, vars?: Record<string, string | number>) => {
      const found =
        resolveByPath(dict, key) ||
        lookupFrontendStaticDictionary(key, language) ||
        key;
      return vars ? formatText(found, vars) : found;
    };
    return Object.assign(fn, dict) as CallableTranslator;
  }, [language, formatText]);

  const translateDept = useCallback(
    (dept: string) => {
      const map = t.departments as Record<string, string>;
      return map[dept] || dept;
    },
    [t]
  );

  const translateDesignation = useCallback(
    (designation: string) => {
      const map = t.designations as Record<string, string>;
      return map[designation] || designation;
    },
    [t]
  );

  const translateWeekday = useCallback(
    (day: string) => {
      const map = t.weekdays as Record<string, string>;
      return map[day] || day;
    },
    [t]
  );

  const translateName = useCallback(
    (name: string, customTa?: string) =>
      getLocalizedName(name, language, customTa),
    [language]
  );

  const translateAddress = useCallback(
    (address: string) => getLocalizedAddress(address, language),
    [language]
  );

  const translateDeviceName = useCallback(
    (deviceName: string) => getLocalizedDeviceName(deviceName, language),
    [language]
  );

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      t,
      translateDept,
      translateDesignation,
      translateWeekday,
      translateName,
      translateAddress,
      translateDeviceName,
      formatText,
    }),
    [
      language,
      setLanguage,
      toggleLanguage,
      t,
      translateDept,
      translateDesignation,
      translateWeekday,
      translateName,
      translateAddress,
      translateDeviceName,
      formatText,
    ]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
};
