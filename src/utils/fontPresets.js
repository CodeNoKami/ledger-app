export const DEFAULT_FONT_PRESET_KEY = "inter-noto-sans-myanmar";

export const FONT_PRESETS = [
  {
    key: DEFAULT_FONT_PRESET_KEY,
    label: "Inter + Noto Sans Myanmar",
    tag: "Default",
    primaryFont: "Inter",
    myanmarFont: "Noto Sans Myanmar",
    fontFamily: '"Inter", "Noto Sans Myanmar", sans-serif',
  },
  {
    key: "figtree-noto-sans-myanmar",
    label: "Figtree + Noto Sans Myanmar",
    tag: "Cozy / Minimal",
    primaryFont: "Figtree",
    myanmarFont: "Noto Sans Myanmar",
    fontFamily: '"Figtree", "Noto Sans Myanmar", sans-serif',
  },
  {
    key: "plus-jakarta-noto-sans-myanmar",
    label: "Plus Jakarta Sans + Noto Sans Myanmar",
    tag: "Rounded / Modern",
    primaryFont: "Plus Jakarta Sans",
    myanmarFont: "Noto Sans Myanmar",
    fontFamily: '"Plus Jakarta Sans", "Noto Sans Myanmar", sans-serif',
  },
  {
    key: "dm-sans-padauk",
    label: "DM Sans + Padauk",
    tag: "Clean / Soft",
    primaryFont: "DM Sans",
    myanmarFont: "Padauk",
    fontFamily: '"DM Sans", "Padauk", sans-serif',
  },
  {
    key: "roboto-noto-sans-myanmar",
    label: "Roboto + Noto Sans Myanmar",
    tag: "Classic Android",
    primaryFont: "Roboto",
    myanmarFont: "Noto Sans Myanmar",
    fontFamily: '"Roboto", "Noto Sans Myanmar", sans-serif',
  },
  {
    key: "jetbrains-mono-noto-sans-myanmar",
    label: "JetBrains Mono + Noto Sans Myanmar",
    tag: "Ledger / Mono",
    primaryFont: "JetBrains Mono",
    myanmarFont: "Noto Sans Myanmar",
    fontFamily: '"JetBrains Mono", "Noto Sans Myanmar", monospace',
  },
  {
    key: "ibm-plex-mono-noto-serif-myanmar",
    label: "IBM Plex Mono + Noto Serif Myanmar",
    tag: "Report / Editorial",
    primaryFont: "IBM Plex Mono",
    myanmarFont: "Noto Serif Myanmar",
    fontFamily: '"IBM Plex Mono", "Noto Serif Myanmar", monospace',
  },
  {
    key: "nunito",
    label: "Nunito + Noto Sans Myanmar",
    tag: "Current",
    primaryFont: "Nunito",
    myanmarFont: "Noto Sans Myanmar",
    fontFamily: '"Nunito", "Noto Sans Myanmar", sans-serif',
  },
  {
    key: "dm-sans",
    label: "DM Sans + Noto Sans Myanmar",
    tag: "Current",
    primaryFont: "DM Sans",
    myanmarFont: "Noto Sans Myanmar",
    fontFamily: '"DM Sans", "Noto Sans Myanmar", sans-serif',
  },
];

export function getFontPreset(key) {
  return FONT_PRESETS.find((preset) => preset.key === key) || FONT_PRESETS[0];
}
