/** Something with a path and a size, such as a result. */
export interface Sized {
  path: string;
  size: number;
}

export interface FolderTotal {
  /** The whole path, such as "DCIM/Camera". "" is the top. */
  path: string;
  /** The last part, such as "Camera". */
  name: string;
  /** Files inside it, including its subfolders (BR-UI-08). */
  files: number;
  bytes: number;
  hasFolders: boolean;
}

interface Node<T> {
  files: number;
  bytes: number;
  folders: Set<string>;
  own: T[];
}

/**
 * Files grouped by folder, with totals that include everything below. Built once, then read one
 * folder at a time, so that a tree can open folders as the user asks.
 */
export class FolderTree<T extends Sized> {
  private readonly nodes = new Map<string, Node<T>>();

  constructor(
    items: Iterable<T>,
    private readonly separator: '/' | '\\',
  ) {
    for (const item of items) {
      const parts = item.path.split(separator);
      parts.pop();
      let folder = '';
      this.add(folder, item.size);
      for (const part of parts) {
        const child = folder ? `${folder}${separator}${part}` : part;
        this.node(folder).folders.add(child);
        this.add(child, item.size);
        folder = child;
      }
      this.node(folder).own.push(item);
    }
  }

  /** Every file in a folder and below it. */
  totals(folder = ''): { files: number; bytes: number } {
    const node = this.nodes.get(folder);
    return { files: node?.files ?? 0, bytes: node?.bytes ?? 0 };
  }

  /** A folder's subfolders, by name, and its own files, up to `limit`. */
  contents(folder = '', limit = Number.POSITIVE_INFINITY) {
    const node = this.nodes.get(folder);
    const folders: FolderTotal[] = [...(node?.folders ?? [])]
      .map((path) => {
        const child = this.node(path);
        return {
          path,
          name: path.slice(path.lastIndexOf(this.separator) + 1),
          files: child.files,
          bytes: child.bytes,
          hasFolders: child.folders.size > 0,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    const own = node?.own ?? [];
    return { folders, files: own.slice(0, limit), ownFiles: own.length };
  }

  private node(folder: string): Node<T> {
    let node = this.nodes.get(folder);
    if (!node) {
      node = { files: 0, bytes: 0, folders: new Set(), own: [] };
      this.nodes.set(folder, node);
    }
    return node;
  }

  private add(folder: string, size: number) {
    const node = this.node(folder);
    node.files++;
    node.bytes += size;
  }
}

/**
 * One level: files grouped by the folder they are directly in, largest first. For the phone, whose
 * media sits in a few shallow folders.
 */
export function folderTotals<T extends Sized>(items: Iterable<T>, separator: '/' | '\\') {
  const totals = new Map<string, { path: string; files: T[]; bytes: number }>();
  for (const item of items) {
    const path = item.path.slice(0, Math.max(item.path.lastIndexOf(separator), 0));
    const total = totals.get(path) ?? { path, files: [], bytes: 0 };
    total.files.push(item);
    total.bytes += item.size;
    totals.set(path, total);
  }
  return [...totals.values()].sort((a, b) => b.bytes - a.bytes || a.path.localeCompare(b.path));
}
