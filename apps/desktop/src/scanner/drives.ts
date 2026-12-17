import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { z } from 'zod';

export interface Drive {
  /** The volume's serial number. It stays the same when Windows changes the letter. */
  id: string;
  /** Such as "D:". */
  letter: string;
  label: string;
  fileSystem: string;
}

/** Drives by letter, fixed or removable. */
export type ListDrives = () => Promise<Drive[]>;

const FIXED_OR_REMOVABLE = [2, 3];
const rowSchema = z.object({
  DeviceID: z.string().regex(/^[A-Z]:$/),
  VolumeName: z.string().nullable(),
  VolumeSerialNumber: z.string().nullable(),
  FileSystem: z.string().nullable(),
  DriveType: z.number(),
});

// Node can't list drives, and the device number it reports for a file is often 0.
const QUERY = `[Console]::OutputEncoding = [Text.Encoding]::UTF8
ConvertTo-Json -Compress @(Get-CimInstance Win32_LogicalDisk |
  Select-Object DeviceID, VolumeName, VolumeSerialNumber, FileSystem, DriveType)`;

export const listWindowsDrives: ListDrives = async () => {
  const { stdout } = await promisify(execFile)(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', QUERY],
    { windowsHide: true, timeout: 30_000 },
  );
  return z
    .array(rowSchema)
    .parse(JSON.parse(stdout))
    .filter((row) => FIXED_OR_REMOVABLE.includes(row.DriveType) && row.VolumeSerialNumber)
    .map((row) => ({
      id: row.VolumeSerialNumber as string,
      letter: row.DeviceID,
      label: row.VolumeName || (row.DriveType === 2 ? 'Removable drive' : 'Local disk'),
      fileSystem: row.FileSystem ?? '',
    }));
};
