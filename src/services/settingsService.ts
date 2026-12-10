import { DEFAULT_SETTINGS } from "@/data/settings";
import { syncMutation } from "@/services/apiClient";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type { AppSettings } from "@/types";

export const settingsService = {
  get(): AppSettings {
    const raw = storageService.get<AppSettings>(
      STORAGE_KEYS.SETTINGS,
      () => DEFAULT_SETTINGS
    );
    return {
      ...DEFAULT_SETTINGS,
      ...raw,
      company: { ...DEFAULT_SETTINGS.company, ...raw?.company },
      working: { ...DEFAULT_SETTINGS.working, ...raw?.working },
      attendance: { ...DEFAULT_SETTINGS.attendance, ...raw?.attendance },
      salary: {
        ...DEFAULT_SETTINGS.salary,
        ...raw?.salary,
        shiftWageRules: {
          ...DEFAULT_SETTINGS.salary.shiftWageRules,
          ...raw?.salary?.shiftWageRules,
        },
      },
      app: { ...DEFAULT_SETTINGS.app, ...raw?.app },
    };
  },

  save(nextSettings: AppSettings): AppSettings {
    storageService.set(STORAGE_KEYS.SETTINGS, nextSettings);
    syncMutation("/settings", {
      method: "PUT",
      body: JSON.stringify({ settings: nextSettings }),
    });
    return nextSettings;
  },

  reset(): AppSettings {
    storageService.set(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  },
};

