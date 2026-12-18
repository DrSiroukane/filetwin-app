import { describe, expect, it } from 'vitest';
import { FolderTree, folderTotals } from '../src/index';

const file = (path: string, size = 10) => ({ path, size });

describe('BR-UI-08: folder totals', () => {
  const files = [
    file('DCIM/Camera/a.jpg', 100),
    file('DCIM/Camera/b.jpg', 200),
    file('DCIM/Camera/Edits/c.jpg', 50),
    file('Pictures/WhatsApp Images/d.jpg', 5),
    file('top.jpg', 1),
  ];
  const tree = new FolderTree(files, '/');

  it('counts everything below a folder', () => {
    expect(tree.totals('DCIM/Camera')).toEqual({ files: 3, bytes: 350 });
    expect(tree.totals('DCIM/Camera/Edits')).toEqual({ files: 1, bytes: 50 });
  });

  it('adds up to the whole list', () => {
    const { folders, ownFiles } = tree.contents();
    const sum = folders.reduce((total, folder) => total + folder.files, ownFiles);
    expect(sum).toBe(files.length);
    expect(tree.totals()).toEqual({ files: 5, bytes: 356 });
  });

  it('gives a folder its subfolders by name, and its own files', () => {
    expect(tree.contents()).toMatchObject({
      folders: [
        { path: 'DCIM', name: 'DCIM', files: 3, hasFolders: true },
        { path: 'Pictures', name: 'Pictures', files: 1, hasFolders: true },
      ],
      files: [{ path: 'top.jpg' }],
      ownFiles: 1,
    });
    expect(tree.contents('DCIM/Camera', 1)).toMatchObject({
      folders: [{ path: 'DCIM/Camera/Edits', name: 'Edits', files: 1, hasFolders: false }],
      files: [{ path: 'DCIM/Camera/a.jpg' }],
      ownFiles: 2,
    });
  });

  it('works with Windows paths', () => {
    const windows = new FolderTree([file('A\\Photos\\x.jpg'), file('A\\y.jpg')], '\\');
    expect(windows.contents('A').folders.map((folder) => folder.path)).toEqual(['A\\Photos']);
    expect(windows.totals('A')).toEqual({ files: 2, bytes: 20 });
  });

  it('gives one level of folders, largest first, for the phone', () => {
    expect(
      folderTotals(files, '/').map(({ path, files: inside, bytes }) => [
        path,
        inside.length,
        bytes,
      ]),
    ).toEqual([
      ['DCIM/Camera', 2, 300],
      ['DCIM/Camera/Edits', 1, 50],
      ['Pictures/WhatsApp Images', 1, 5],
      ['', 1, 1],
    ]);
  });
});
