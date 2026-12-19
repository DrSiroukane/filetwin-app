// Uses the built app as a person would. Only the system's file dialogs are replaced.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { ResultReader } from '@filetwin/core';
import { _electron, type ElectronApplication, expect, type Page, test } from '@playwright/test';
import { phoneFile, reportBytes, temporaryFolder } from './helpers';
import { jpeg, tiff } from './media';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, '');
const disk = temporaryFolder();
const data = temporaryFolder();
const screenshots = process.env.SCREENSHOTS;
let app: ElectronApplication;
let page: Page;

async function launch() {
  // The tests read English, whatever Windows' language. DARK=1 runs them in dark mode, and
  // LANGUAGE=fr or ar in another language, to look at the screenshots.
  if (!existsSync(data.path('profile/settings.json'))) {
    const appearance = process.env.DARK ? 'dark' : 'auto';
    const language = process.env.LANGUAGE ?? 'en';
    data.write('profile/settings.json', JSON.stringify({ appearance, language }));
  }
  app = await _electron.launch({
    args: [root, `--user-data-dir=${data.path('profile')}`],
    // Playwright would otherwise make every page light. The app's own choice must show.
    colorScheme: null,
  });
  page = await app.firstWindow();
  page.on('pageerror', (error) => {
    throw error;
  });
}
const picture = async (name: string) => {
  if (screenshots) await page.screenshot({ path: `${screenshots}/${name}.png` });
};
/** Makes the next file dialog return this path. */
const choose = (path: string) =>
  app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
    dialog.showMessageBox = async () => ({ response: 0, checkboxChecked: false });
  }, path);

const FILES = 100_000;

test.beforeAll(async () => {
  disk.write('Photos/Holiday/beach copy.jpg', 'beach');
  disk.write('Photos/Holiday/beach second copy.jpg', 'beach');
  for (let i = 0; i < 40; i++) disk.write(`Photos/IMG_${i}.jpg`, `photo ${i}`);
  // A smaller copy of a phone photo, as a messaging app would make it.
  disk.write(
    'Photos/Shared/IMG-20260502-WA0007.jpg',
    jpeg(tiff('2026:05:02 10:11:12', '345'), 1600, 1200),
  );
  const original = jpeg(tiff('2026:05:02 10:11:12', '345'), 4000, 3000).toString('latin1');
  data.write(
    'phone.filetwin.gz',
    reportBytes([
      phoneFile('DCIM/Camera/beach.jpg', 'beach', { capturedAt: '2026-05-01T09:00:00' }),
      ...Array.from({ length: FILES }, (_, i) =>
        phoneFile(`DCIM/Camera/IMG_${String(i).padStart(4, '0')}.jpg`, `photo ${i}`),
      ),
      phoneFile('DCIM/Camera/hidden.jpg', 'x', { hash: undefined, unread: 'original-unavailable' }),
      phoneFile('DCIM/Camera/20260502_101112.jpg', original, {
        capturedAt: '2026-05-02T10:11:12.345',
        width: 4000,
        height: 3000,
      }),
    ]),
  );
  data.write('broken.filetwin.gz', reportBytes([phoneFile('a', 'a')]).subarray(0, 60));
  await launch();
});

test.afterAll(async () => {
  await app.close();
  disk.clean();
  data.clean();
});

test('the page is isolated from the computer', async () => {
  expect(
    await page.evaluate(() => [
      typeof process,
      typeof require,
      Object.keys(window.filetwin).length,
    ]),
  ).toEqual(['undefined', 'undefined', 29]);
  // BR-PRIV-01
  const answer = await page.evaluate(() =>
    fetch('https://example.com').then(
      () => 'connected',
      () => 'blocked',
    ),
  );
  expect(answer).toBe('blocked');
  const refused = await page.evaluate(() =>
    window.filetwin.getRows({ group: 'x' } as never).then(
      () => 'accepted',
      () => 'refused',
    ),
  );
  expect(refused).toBe('refused');
});

test('explains a damaged report', async () => {
  await picture('1-empty');
  await choose(data.path('broken.filetwin.gz'));
  await page.getByRole('button', { name: 'Open report' }).click();
  await expect(page.getByRole('alert')).toContainText('damaged');
});

test('opens a report, adds a folder and compares', async () => {
  await choose(data.path('phone.filetwin.gz'));
  await page.getByRole('button', { name: 'Open report' }).click();
  await expect(page.getByText('Test phone')).toBeVisible();
  await expect(page.getByRole('alert')).toBeHidden();

  await choose(disk.path('Photos'));
  await page.getByRole('button', { name: 'Add folder or drive' }).click();
  await expect(page.getByText(disk.path('Photos'))).toBeVisible();

  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  // Comparing 100,000 phone files with a folder takes several seconds.
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('41', {
    timeout: 60_000,
  });
  await expect(page.getByRole('tab', { name: 'Not found' })).toContainText('99,960');
  await expect(page.getByRole('tab', { name: 'Not checked' })).toContainText('1');
  await picture('2-not-found');
});

test('shows every copy of a file', async () => {
  await page.getByRole('tab', { name: 'Identical' }).click();
  await expect(page.getByRole('button', { name: /beach\.jpg.*and 1 more/ })).toBeVisible();
  await page.getByRole('button', { name: /beach\.jpg/ }).click();
  const details = page.getByRole('region', { name: 'File details' });
  await expect(details.getByText('beach second copy.jpg')).toBeVisible();

  await app.evaluate(({ shell }) => {
    shell.showItemInFolder = (path) => {
      (globalThis as { shown?: string }).shown = path;
    };
  });
  await details.getByRole('button', { name: 'Show in Explorer' }).first().click();
  await expect
    .poll(() => app.evaluate(() => (globalThis as { shown?: string }).shown))
    .toBe(disk.path('Photos\\Holiday\\beach copy.jpg'));
  await picture('3-details');
});

test('a menu on each row, and the keyboard moves through the list', async () => {
  await page.getByRole('tab', { name: 'Identical' }).click();
  const row = page.getByRole('button', { name: /beach\.jpg/ });
  await row.click({ button: 'right' });
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveText([
    'Show details',
    'Show the copy in Explorer',
    'Copy path',
  ]);
  await picture('9-menu');
  await menu.getByRole('menuitem', { name: 'Copy path' }).click();
  await expect(page.getByRole('status')).toHaveText(/Path copied/);
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe('DCIM/Camera/beach.jpg');

  // The menu key, as Windows users expect, and back to the row with Escape.
  await row.focus();
  await page.keyboard.press('Shift+F10');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('menuitem').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(row).toBeFocused();

  await row.click();
  const details = page.getByRole('region', { name: 'File details' });
  const name = details.getByRole('heading', { level: 3 });
  await expect(name).toHaveText('beach.jpg');
  await expect(details.getByText('Identical', { exact: true })).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(name).toHaveText('IMG_0000.jpg');
  await page.keyboard.press('ArrowUp');
  await expect(name).toHaveText('beach.jpg');

  // The details can be made wider, and keep their width.
  const divider = page.getByRole('separator', { name: 'Width of the details' });
  await divider.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await expect(divider).toHaveAttribute('aria-valuenow', '392');

  await page.keyboard.press('Escape');
  await expect(details).toBeHidden();
  await page.keyboard.press('Control+f');
  await expect(page.getByRole('searchbox')).toBeFocused();
});

test('explains what could not be checked', async () => {
  await page.getByRole('tab', { name: 'Not checked' }).click();
  await expect(page.getByText(/Allow photo locations and scan again/)).toBeVisible();
});

test('BR-MATCH-08: shows a probable version side by side, and remembers the answer', async () => {
  await page.getByRole('tab', { name: 'Probably the same' }).click();
  await expect(page.getByRole('tab', { name: 'Probably the same' })).toContainText('1');
  await page.getByRole('button', { name: /20260502_101112\.jpg/ }).click();
  const details = page.getByRole('region', { name: 'File details' });
  await expect(details.getByText('Same capture time, Same proportions')).toBeVisible();
  await expect(
    details.getByRole('row', { name: /Size in pixels.*4000 × 3000.*1600 × 1200/ }),
  ).toBeVisible();
  await expect(details.getByText(/not identical copies/)).toBeVisible();
  await picture('5-probable');

  await details.getByRole('button', { name: 'Same', exact: true }).click();
  await expect(details.getByText('You said it is the same photo or video.')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('41');
  await details.getByRole('button', { name: 'Undo' }).click();
  await details.getByRole('button', { name: 'Not the same' }).click();
  await expect(page.getByRole('tab', { name: 'Not found' })).toContainText('99,961');
});

test('scrolls through thousands of files and searches them', async () => {
  await page.getByRole('tab', { name: 'Not found' }).click();
  await expect(page.getByRole('button', { name: /IMG_0040/ })).toBeVisible();
  await page.locator('.list').evaluate((list) => {
    list.scrollTop = list.scrollHeight;
  });
  await expect(page.getByRole('button', { name: /IMG_99999/ })).toBeVisible();
  expect(await page.locator('.list li').count()).toBeLessThan(60);

  await page.getByRole('searchbox').fill('img_9999.');
  await expect(page.locator('.list li')).toHaveCount(1);
  await page.getByRole('searchbox').fill('nothing like this');
  await expect(page.getByText('No file matches your search.')).toBeVisible();
  await page.getByRole('searchbox').fill('');
});

test('BR-UI-08: shows the results by folder, and works with the keyboard', async () => {
  await page.getByRole('tab', { name: 'Not found' }).click();
  await page.getByRole('button', { name: 'Folders', exact: true }).click();
  const tree = page.getByRole('tree');
  const dcim = tree.getByRole('treeitem', { name: /^.?DCIM/ });
  // The earlier answer "Not the same" added one file to "Not found".
  await expect(dcim).toContainText('99,961');
  await dcim.focus();
  await page.keyboard.press('ArrowRight');
  await expect(dcim).toHaveAttribute('aria-expanded', 'true');
  // Its folders load as it opens.
  const camera = tree.getByRole('treeitem', { name: /Camera/ });
  await expect(camera).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await expect(camera).toBeFocused();
  await page.keyboard.press('ArrowRight');
  // A folder shows 500 of its own files, and says how to find the others.
  await expect(page.getByText(/Showing 500 of [\d,]+ files in this folder/)).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'File details' })).toBeVisible();
  await picture('12-folders');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await expect(page.getByRole('tree')).toBeHidden();
});

test('BR-UI-09: says how much of the phone is on this computer, counting identical copies only', async () => {
  const summary = page.getByRole('region', { name: /of the phone's files are on this computer/ });
  // 41 identical of 100,003: less than one in a thousand.
  await expect(summary).toContainText("< 0.1% of the phone's files are on this computer");
  await expect(summary).toContainText('41 of 100,003 files');
  await expect(summary).toContainText('Only identical copies count.');
});

test('a table of details, sorted by its column headings, and filters', async () => {
  await page.getByRole('tab', { name: 'Identical' }).click();
  await page.getByRole('button', { name: 'Details', exact: true }).click();
  const table = page.getByRole('table');
  const size = table.getByRole('columnheader', { name: /^Size/ });
  await size.getByRole('button').click();
  await expect(size).toHaveAttribute('aria-sort', 'descending');
  await expect(table.getByRole('row').nth(1)).toContainText(/IMG_00[1-3]\d\.jpg/);
  await size.getByRole('button').click();
  await expect(size).toHaveAttribute('aria-sort', 'ascending');
  // The smallest identical file is the photo with two copies.
  await expect(table.getByRole('row').nth(1)).toContainText('beach.jpg');
  await table.getByRole('columnheader', { name: /^Name/ }).getByRole('button').click();
  await expect(table.getByRole('row').nth(1)).toContainText('beach.jpg');
  await expect(table.getByRole('row').nth(2)).toContainText('IMG_0000.jpg');
  await expect(table.getByRole('columnheader', { name: 'Copy' })).toBeVisible();
  await picture('13-details');

  await page.getByLabel('Kind').selectOption('Videos');
  await expect(page.getByText('0 files, 0 B')).toBeVisible();
  await page.getByLabel('Kind').selectOption('All kinds');
  await page.getByLabel('Year').selectOption('2026');
  await expect(page.getByText(/^41 files, /)).toBeVisible();
  await page.getByLabel('Year').selectOption('All years');
  await page.getByRole('button', { name: 'List', exact: true }).click();
  await page.getByLabel('Sort by').selectOption('Folder');
});

test('saves the results', async () => {
  const path = data.path('results.csv');
  await choose(path);
  await page.getByRole('button', { name: 'Save as table' }).click();
  await expect(page.getByRole('status')).toContainText(path);
  expect(readFileSync(path, 'utf8').split('\r\n')).toHaveLength(FILES + 5);
  await app.evaluate(({ shell }) => {
    shell.showItemInFolder = (shown) => {
      (globalThis as { shown?: string }).shown = shown;
    };
  });
  await page.getByRole('status').getByRole('button', { name: 'Show in folder' }).click();
  await expect.poll(() => app.evaluate(() => (globalThis as { shown?: string }).shown)).toBe(path);
});

test('saves the results for the phone', async () => {
  const path = data.path('results.filetwin.gz');
  await choose(path);
  await page.getByRole('button', { name: 'Save for phone' }).click();
  await expect(page.getByRole('status')).toContainText('open it in FileTwin there');
  let records = 0;
  const reader = new ResultReader(() => records++);
  reader.push(gunzipSync(readFileSync(path)).toString('utf8'));
  expect(reader.finish().phone.deviceName).toBe('Test phone');
  expect(records).toBe(FILES + 3);
});

test('BR-SAFE-02: never says that a file is safe to delete', async () => {
  expect(await page.locator('body').innerText()).not.toMatch(/safe to|can (now )?(be )?delete/i);
});

test('is usable in a small window', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(860, 560));
  await page.getByRole('tab', { name: 'Identical' }).click();
  await expect(page.getByRole('button', { name: /beach\.jpg/ })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  await picture('4-small');
});

test('remembers everything after a restart', async () => {
  await app.close();
  await launch();
  await expect(page.getByText('Test phone')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('41');
  await page.getByRole('tab', { name: 'Identical' }).click();
  await page.getByRole('button', { name: /beach\.jpg/ }).click();
  await expect(page.getByRole('separator', { name: 'Width of the details' })).toHaveAttribute(
    'aria-valuenow',
    '392',
  );
});

test('compares two folders in both directions, with the chosen kinds', async () => {
  disk.write('Side A/Taxes 2026.pdf', 'taxes');
  disk.write('Side A/only here.jpg', 'lonely');
  disk.write('Side A/holiday.jpg', jpeg(tiff('2026:07:01 18:00:00', '120'), 4000, 3000));
  disk.write('Side B/Taxes.bak', 'taxes');
  disk.write('Side B/song.mp3', 'la la');
  disk.write('Side B/IMG-WA0009.jpg', jpeg(tiff('2026:07:01 18:00:00', '120'), 1600, 1200));

  await page.getByRole('button', { name: 'Two folders' }).click();
  await expect(page.getByText('Start by choosing a folder or drive for side A.')).toBeVisible();
  for (const [side, folder] of [
    ['1. Side A', 'Side A'],
    ['2. Side B', 'Side B'],
  ] as const) {
    await choose(disk.path(folder));
    await page
      .getByRole('region', { name: side })
      .getByRole('button', { name: 'Add folder or drive' })
      .click();
    await expect(page.getByText(disk.path(folder), { exact: true })).toBeVisible();
  }
  await expect(page.getByRole('checkbox', { name: 'Images' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'Documents' }).click();
  await expect(page.getByRole('checkbox', { name: 'Documents' })).toBeChecked();

  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(page.getByRole('tab', { name: /Files from side A/ })).toBeVisible();
  // A's files: the document has a copy with another extension, the photo a smaller version.
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('1');
  await expect(page.getByRole('tab', { name: 'Probably the same' })).toContainText('1');
  await expect(page.getByRole('tab', { name: 'Not found' })).toContainText('1');
  // Paths carry marks that keep them left to right (BR-UI-06).
  await expect(page.getByText(/^Searched: /)).toContainText(disk.path('Side B'));
  await expect(page.getByRole('button', { name: 'Save for phone' })).toBeHidden();
  // Each file is shown from its side's folder, and long paths don't widen the side panel.
  await expect(page.getByRole('button', { name: /^Side A\\only here\.jpg/ })).toBeVisible();
  expect(
    await page.locator('.setup').evaluate((setup) => setup.scrollWidth - setup.clientWidth),
  ).toBe(0);
  await picture('6-two-folders');

  await page.getByRole('tab', { name: 'Probably the same' }).click();
  await page.getByRole('button', { name: /holiday\.jpg/ }).click();
  const details = page.getByRole('region', { name: 'File details' });
  await expect(details.getByRole('columnheader', { name: 'Side B' })).toBeVisible();
  await app.evaluate(({ shell }) => {
    shell.showItemInFolder = (path) => {
      (globalThis as { shown?: string }).shown = path;
    };
  });
  await details.getByRole('button', { name: 'Show this file in Explorer' }).click();
  await expect
    .poll(() => app.evaluate(() => (globalThis as { shown?: string }).shown))
    .toBe(disk.path('Side A\\holiday.jpg'));
  await details.getByRole('button', { name: 'Not the same' }).click();
  await expect(page.getByRole('tab', { name: 'Not found' })).toContainText('2');

  // B's files: only the photo is a checked kind.
  await page.getByRole('tab', { name: /Files from side B/ }).click();
  await expect(page.getByRole('tab', { name: 'Probably the same' })).toContainText('1');
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('0');

  const path = data.path('two folders.csv');
  await choose(path);
  await page.getByRole('button', { name: 'Save as table' }).click();
  await expect(page.getByRole('status')).toContainText(path);
  // trim() also removes the mark that tells Excel the text is UTF-8.
  const lines = readFileSync(path, 'utf8').trim().split('\r\n');
  expect(lines.map((line) => line.split(',')[0])).toEqual(['Side', 'A', 'A', 'A', 'B']);
  expect(await page.locator('body').innerText()).not.toMatch(/safe to|can (now )?(be )?delete/i);
});

test('BR-SCAN-03: shows two folders as pictures from Windows, by month', async () => {
  await page.getByRole('tab', { name: /Files from side A/ }).click();
  await expect(page.getByRole('region', { name: /of side A's files are in side B/ })).toBeVisible();
  await page.getByRole('tab', { name: 'Not found' }).click();
  await page.getByRole('button', { name: 'Grid', exact: true }).click();
  const grid = page.locator('.grid-view');
  await expect(grid.getByRole('button', { name: /only here\.jpg/ })).toBeVisible();
  // Windows makes a picture of the file, or the square shows its kind.
  await expect(grid.locator('.cell .picture').first().locator('img, .glyph')).toBeVisible();
  await page.getByLabel('Sort by').selectOption('Date');
  await expect(grid.getByRole('heading', { level: 3 })).toHaveText([/^\w+ \d{4}$/]);
  await grid.getByRole('button', { name: /only here\.jpg/ }).click();
  await expect(page.getByRole('region', { name: 'File details' })).toBeVisible();
  await picture('14-grid');
  await page.keyboard.press('Escape');
  await page.getByLabel('Sort by').selectOption('Folder');
  await page.getByRole('button', { name: 'List', exact: true }).click();
});

test('BR-SAFE-04 to BR-SAFE-06: sends chosen identical files to the Recycle Bin after Windows asks', async () => {
  await page.getByRole('tab', { name: /Files from side A/ }).click();
  await page.getByRole('tab', { name: 'Identical' }).click();
  await page.getByRole('checkbox', { name: /Taxes 2026\.pdf/ }).check();
  await expect(page.getByText(/^1 selected, 5 B$/)).toBeVisible();
  // Other groups can't be chosen.
  await page.getByRole('tab', { name: 'Not found' }).click();
  await expect(page.getByRole('tabpanel').getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Identical' }).click();
  await page.getByRole('checkbox', { name: /Taxes 2026\.pdf/ }).check();
  await picture('15-chosen');

  // Cancelling in Windows' question changes nothing.
  type Asked = { asked?: { message: string; detail: string }; trashed?: string[] };
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async (...args: unknown[]) => {
      (globalThis as Asked).asked = args.at(-1) as Asked['asked'];
      return { response: 1, checkboxChecked: false };
    }) as typeof dialog.showMessageBox;
  });
  await page.getByRole('button', { name: 'Move to Recycle Bin' }).click();
  await expect
    .poll(() => app.evaluate(() => (globalThis as Asked).asked?.message))
    .toBe('Move 1 file (5 B) to the Recycle Bin?');
  const detail = await app.evaluate(() => (globalThis as Asked).asked?.detail ?? '');
  expect(detail).toMatch(/an identical copy of each is still in /);
  expect(existsSync(disk.path('Side A/Taxes 2026.pdf'))).toBe(true);

  // Confirmed. The test deletes instead, to leave the real Recycle Bin alone.
  await app.evaluate(({ dialog, shell }) => {
    dialog.showMessageBox = (async () => ({
      response: 0,
      checkboxChecked: false,
    })) as typeof dialog.showMessageBox;
    shell.trashItem = async (path) => {
      const node = process as unknown as {
        getBuiltinModule(name: 'node:fs'): typeof import('node:fs');
      };
      node.getBuiltinModule('node:fs').rmSync(path);
      (globalThis as Asked).trashed = [...((globalThis as Asked).trashed ?? []), path];
    };
  });
  await page.getByRole('button', { name: 'Move to Recycle Bin' }).click();
  await expect(page.getByRole('status')).toContainText('1 file moved to the Recycle Bin.');
  expect(await app.evaluate(() => (globalThis as Asked).trashed)).toEqual([
    disk.path('Side A\\Taxes 2026.pdf'),
  ]);
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('0');
  await picture('16-recycle-bin');
});

test('remembers both modes after a restart', async () => {
  await app.close();
  await launch();
  await expect(page.getByRole('button', { name: 'Two folders' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('checkbox', { name: 'Documents' })).toBeChecked();
  await expect(page.getByRole('tab', { name: 'Not found' })).toContainText('2');

  await page.getByRole('button', { name: 'Phone and computer' }).click();
  await expect(page.getByText('Test phone')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Identical' })).toContainText('41', {
    timeout: 60_000,
  });
});

test('BR-SAFE-02: says plainly when every file has a copy, without suggesting to delete', async () => {
  disk.write('Side C/taxes copy.pdf', 'taxes');
  await page.getByRole('button', { name: 'Two folders' }).click();
  // Its label keeps the path left to right with invisible marks (BR-UI-06).
  const escaped = disk.path('Side A').replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  await page.getByRole('button', { name: new RegExp(`^Remove \\W?${escaped}\\W?$`) }).click();
  await choose(disk.path('Side C'));
  await page
    .getByRole('region', { name: '1. Side A' })
    .getByRole('button', { name: 'Add folder or drive' })
    .click();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  await expect(
    page.getByText('Every checked file from side A has an identical copy on side B.'),
  ).toBeVisible();
  expect(await page.locator('body').innerText()).not.toMatch(/safe to|can (now )?(be )?delete/i);
});

test('Settings: saved data asks before clearing, and shows licences and details', async () => {
  await page.getByRole('button', { name: 'Settings' }).click();
  const saved = page.getByRole('region', { name: 'Saved data' });
  await expect(saved).toContainText('Files known');
  const read = async () =>
    Number((await saved.innerText()).match(/of which ([\d,]+) read/)?.[1]?.replace(/,/g, ''));
  expect(await read()).toBeGreaterThan(0);

  // BR-UI-03: cancelling changes nothing.
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = async () => ({ response: 1, checkboxChecked: false });
  });
  await saved.getByRole('button', { name: 'Forget read files' }).click();
  await page.waitForTimeout(300);
  expect(await read()).toBeGreaterThan(0);

  await choose(data.path('unused'));
  await saved.getByRole('button', { name: 'Forget read files' }).click();
  await expect(page.getByRole('status')).toHaveText(/FileTwin forgot the files it read/);
  await expect.poll(read).toBe(0);
  await picture('8-settings');

  const licences = page.getByRole('region', { name: 'Licences' });
  await licences.getByText(/^react \d/).click();
  await expect(licences.locator('details[open] pre')).toContainText('Meta Platforms');

  await page.getByRole('button', { name: 'Copy technical details' }).click();
  await expect(page.getByRole('status')).toHaveText(/Technical details copied/);
  const copied = await app.evaluate(({ clipboard }) => clipboard.readText());
  expect(copied).toMatch(/^FileTwin \d+\.\d+\.\d+/);
  // BR-PRIV-05
  expect(copied).not.toContain(disk.root.slice(3));
  expect(copied).not.toContain('Side');

  await page.getByRole('button', { name: '← Back' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeHidden();
});

test('BR-UI-05, BR-UI-06: Arabic reads right to left, and paths left to right', async () => {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page
    .getByRole('group', { name: 'Language' })
    .getByRole('button', { name: 'العربية' })
    .click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { name: 'الإعدادات' })).toBeVisible();
  // The side panel moved to the right.
  const width = await page.evaluate(() => window.innerWidth);
  const panel = await page.locator('.setup').boundingBox();
  expect(panel?.x).toBeGreaterThan(width / 2);
  // A folder's path still reads left to right.
  const path = page.locator('.setup bdi[dir="ltr"]').first();
  expect(await path.evaluate((element) => getComputedStyle(element).direction)).toBe('ltr');
  expect(await path.innerText()).toMatch(/^[A-Z]:\\/);

  await page.getByRole('button', { name: /رجوع/ }).click();
  // The test before cleared the results.
  await page.getByRole('button', { name: 'قارن', exact: true }).click();
  await expect(page.getByRole('tab', { name: /مطابق/ })).toBeVisible();
  await picture('10-arabic');
  // The table is mirrored: names on the right, then folders to their left.
  await page.getByRole('tab', { name: /مطابق/ }).click();
  await page.getByRole('button', { name: 'تفاصيل', exact: true }).click();
  const name = await page.getByRole('columnheader', { name: /الاسم/ }).boundingBox();
  const folder = await page.getByRole('columnheader', { name: /المجلد/ }).boundingBox();
  expect(name?.x).toBeGreaterThan(folder?.x ?? Number.POSITIVE_INFINITY);
  await picture('15-arabic-details');
  await page.getByRole('button', { name: 'قائمة', exact: true }).click();
  // BR-SAFE-02 in Arabic.
  expect(await page.locator('body').innerText()).not.toMatch(/آمن للحذف|يمكن حذف|يمكنك حذف/);

  await page.getByRole('button', { name: 'الإعدادات' }).click();
  await page
    .getByRole('group', { name: 'اللغة' })
    .getByRole('button', { name: 'Français' })
    .click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { name: 'Paramètres' })).toBeVisible();
  await page.getByRole('button', { name: /Retour/ }).click();
  await expect(page.getByRole('tab', { name: /Identique/ })).toBeVisible();
  // French is longer: nothing may overflow.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
  expect(
    await page.locator('.setup').evaluate((setup) => setup.scrollWidth - setup.clientWidth),
  ).toBe(0);
  await picture('11-french');
  // BR-SAFE-02 in French.
  expect(await page.locator('body').innerText()).not.toMatch(
    /supprimer sans risque|peu(t|vent) être supprimé|vous pouvez (les )?supprimer/i,
  );

  await page.getByRole('button', { name: 'Paramètres' }).click();
  await page
    .getByRole('group', { name: 'Langue' })
    .getByRole('button', { name: 'English' })
    .click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.getByRole('button', { name: /Back/ }).click();
});

test('BR-UI-01: follows Windows, or the mode the user chooses, after a restart too', async () => {
  const dark = () => page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const background = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const windows = () => app.evaluate(({ nativeTheme }) => nativeTheme.shouldUseDarkColors);
  const choice = (name: string) =>
    page.getByRole('group', { name: 'Appearance' }).getByRole('button', { name });

  await page.getByRole('button', { name: 'Settings' }).click();
  await choice('Dark').click();
  await expect.poll(dark).toBe(true);
  expect(await background()).toBe('rgb(15, 20, 25)');
  await picture('7-dark');

  await app.close();
  await launch();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(choice('Dark')).toHaveAttribute('aria-pressed', 'true');
  expect(await dark()).toBe(true);
  expect(
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]?.getBackgroundColor(),
    ),
  ).toBe('#0F1419');

  await choice('Light').click();
  await expect.poll(dark).toBe(false);
  expect(await background()).toBe('rgb(244, 246, 248)');

  await choice('Auto').click();
  await expect(choice('Auto')).toHaveAttribute('aria-pressed', 'true');
  expect(await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('system');
  await expect.poll(dark).toBe(await windows());
});
