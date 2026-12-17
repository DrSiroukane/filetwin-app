import { readdirSync, readFileSync } from 'node:fs';
import type { ComputerFile, ComputerScan, PhoneScan, ReportProblem } from '../src/index';

const folder = new URL('../fixtures/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8');
const json = <T>(name: string) => JSON.parse(read(name)) as T;

export const hashes =
  json<{ name: string; text: string; times: number; sha256: string }[]>('hashes.json');
export const problems = json<Record<string, ReportProblem>>('reports/expected.json');
export const report = (name: string) => read(`reports/${name}.ndjson`);
export const reportNames = readdirSync(new URL('reports/', folder))
  .filter((name) => name.endsWith('.ndjson'))
  .map((name) => name.replace('.ndjson', ''));
export const comparison = json<{
  phone: PhoneScan;
  computer: ComputerScan & { files: ComputerFile[] };
  expected: { result: string; copies?: string[]; reason?: string }[];
}>('comparison.json');
