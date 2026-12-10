import { BookOpen, FileText, FileType2, ImageIcon, Presentation } from 'lucide-react';

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const imageExtensions = new Set(['png', 'jpg', 'jpeg', 'webp']);
const supportedExtensions = new Set([
  'pdf',
  'docx',
  'pptx',
  'md',
  'markdown',
  'txt',
  ...imageExtensions,
]);

export function isSupportedFile(file: File): boolean {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
  return supportedExtensions.has(extension);
}

export function isImageExtension(extension: string): boolean {
  return imageExtensions.has(extension.replace(/^\./, '').toLowerCase());
}

export function isOversizedFile(file: File): boolean {
  return file.size > MAX_UPLOAD_BYTES;
}

export function fileIcon(extension: string) {
  if (isImageExtension(extension)) {
    return ImageIcon;
  }
  if (extension === '.pptx') {
    return Presentation;
  }
  if (extension === '.docx') {
    return FileType2;
  }
  if (extension === '.md' || extension === '.markdown') {
    return BookOpen;
  }
  return FileText;
}
