const SETTINGS_KEY = 'cybertriage_settings_v1';

const DEFAULT_SETTINGS = {
  aiEnabled: true,
  defaultInvestigator: 'Lead Analyst',
};

export function getSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      aiEnabled: typeof parsed.aiEnabled === 'boolean' ? parsed.aiEnabled : DEFAULT_SETTINGS.aiEnabled,
      defaultInvestigator:
        typeof parsed.defaultInvestigator === 'string' && parsed.defaultInvestigator.trim()
          ? parsed.defaultInvestigator.trim()
          : DEFAULT_SETTINGS.defaultInvestigator,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function updateSettings(partial) {
  const current = getSettings();
  const next = { ...current, ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}
