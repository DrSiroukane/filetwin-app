export interface Licence {
  name: string;
  version: string;
  licence: string;
  text: string | null;
}
export const root: string;
export const APPS: Record<'desktop' | 'mobile', { folder: string; output: string }>;
export function imported(app: 'desktop' | 'mobile'): Set<string>;
export function collect(app: 'desktop' | 'mobile'): Licence[];
export function packageFolder(name: string, from: string): string | null;
export function readManifest(directory: string): { name: string; version: string };
