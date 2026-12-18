// The same values as the desktop app. See appearance_plan in filetwin-plans.

export interface Palette {
  /** Text in Android's status bar. */
  statusBar: 'dark-content' | 'light-content';
  page: string;
  card: string;
  text: string;
  muted: string;
  accent: string;
  /** Text on the accent colour, such as on a button. */
  onAccent: string;
  track: string;
  accentPage: string;
  warning: string;
  warningPage: string;
  success: string;
  successPage: string;
  error: string;
}

export const palettes: Record<'light' | 'dark', Palette> = {
  light: {
    statusBar: 'dark-content',
    page: '#F4F6F8',
    card: '#FFFFFF',
    text: '#16202A',
    muted: '#5B6875',
    accent: '#0B63CE',
    onAccent: '#FFFFFF',
    track: '#DDE5EE',
    accentPage: '#E6F0FC',
    warning: '#8A4B00',
    warningPage: '#FFF4E0',
    success: '#14532D',
    successPage: '#E3F5E8',
    error: '#B3261E',
  },
  dark: {
    statusBar: 'light-content',
    page: '#0F1419',
    card: '#1A2129',
    text: '#E6EBF0',
    muted: '#9AA7B4',
    accent: '#5AA2F0',
    onAccent: '#0F1419',
    track: '#2C3742',
    accentPage: '#1B2E45',
    warning: '#F5B85C',
    warningPage: '#3A2A12',
    success: '#7FD49B',
    successPage: '#15301F',
    error: '#FF8A80',
  },
};
