import { DEFAULT_SETTINGS } from "@/data/settings";
import { STORAGE_KEYS, storageService } from "@/services/storageService";
import type { AppSettings } from "@/types";

export const settingsService = {
  get(): AppSettings {
    return storageService.get<AppSettings>(
      STORAGE_KEYS.SETTINGS,
      () => DEFAULT_SETTINGS
    );
  },

  save(nextSettings: AppSettings): AppSettings {
    storageService.set(STORAGE_KEYS.SETTINGS, nextSettings);
    return nextSettings;
  },

  reset(): AppSettings {
    storageService.set(STORAGE_KEYS.SETTINGS, DEFAULT_SETTINGS);
    return DEFAULT_SETTINGS;
  },
};

