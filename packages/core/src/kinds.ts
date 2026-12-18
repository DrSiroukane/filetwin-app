/** Kinds of files the user can choose to check. "other" is everything else. */
export const FILE_KINDS = ['images', 'videos', 'audio', 'documents', 'archives', 'other'] as const;
export type FileKind = (typeof FILE_KINDS)[number];

const EXTENSIONS: Record<Exclude<FileKind, 'other'>, string> = {
  images:
    'jpg jpeg jfif png gif bmp tif tiff webp heic heif avif dng cr2 cr3 nef arw orf rw2 raf srw psd svg ico',
  videos: 'mp4 m4v mov avi mkv wmv webm 3gp 3g2 mts m2ts mpg mpeg flv vob',
  audio: 'mp3 m4a aac wav flac ogg opus wma amr aif aiff mid midi',
  documents: 'pdf doc docx xls xlsx ppt pptx odt ods odp rtf txt md csv epub',
  archives: 'zip rar 7z tar gz bz2 xz iso',
};

const BY_EXTENSION = new Map(
  Object.entries(EXTENSIONS).flatMap(([kind, list]) =>
    list.split(' ').map((extension) => [extension, kind as FileKind] as const),
  ),
);

/** The kind of a file, from its extension. A path may use "/" or "\". */
export function kindOf(path: string): FileKind {
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
  const dot = name.lastIndexOf('.');
  // ".profile" is a name without an extension.
  if (dot <= 0) return 'other';
  return BY_EXTENSION.get(name.slice(dot + 1).toLowerCase()) ?? 'other';
}
