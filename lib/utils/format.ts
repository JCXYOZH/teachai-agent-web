export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return '—';
  }
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const digits = value >= 10 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unitIndex]}`;
}

export function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatFileKind(extension: string): string {
  return extension.replace(/^\./, '').toUpperCase() || 'FILE';
}

export function assetStatusLabel(
  status: 'ready' | 'empty' | 'failed',
  extension = '',
): string {
  const isImage = ['.png', '.jpg', '.jpeg', '.webp'].includes(
    extension.toLowerCase(),
  );
  if (status === 'ready') {
    return isImage ? 'OCR 完成' : '已解析';
  }
  if (status === 'empty') {
    return isImage ? '未识别到文字' : '无文本';
  }
  return isImage ? 'OCR 失败' : '解析失败';
}
