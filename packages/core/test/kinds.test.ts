import { describe, expect, it } from 'vitest';
import { kindOf } from '../src/index';

describe('kindOf', () => {
  it.each([
    ['DCIM/IMG_1.jpg', 'images'],
    ['D:\\Photos\\RAW\\DSC01.ARW', 'images'],
    ['IMG_1.HEIC', 'images'],
    ['clip.MOV', 'videos'],
    ['song.flac', 'audio'],
    ['Taxes 2026.pdf', 'documents'],
    ['notes.v2.docx', 'documents'],
    ['backup.7z', 'archives'],
    ['setup.exe', 'other'],
    ['README', 'other'],
    ['.profile', 'other'],
    ['name.', 'other'],
    ['folder.jpg\\file', 'other'],
  ])('%s is %s', (path, kind) => {
    expect(kindOf(path)).toBe(kind);
  });
});
