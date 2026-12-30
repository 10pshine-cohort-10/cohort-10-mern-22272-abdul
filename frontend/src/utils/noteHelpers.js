import DOMPurify from 'dompurify';

export const htmlPattern = /^<(p|h[1-6]|ul|ol|blockquote)\b[^>]*>[\s\S]*$/i;

export const sortOptions = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 30;

export const colorLabelOptions = [
  { value: 'none', label: 'No color', swatch: 'bg-line' },
  { value: 'rose', label: 'Rose', swatch: 'bg-rose-400' },
  { value: 'amber', label: 'Amber', swatch: 'bg-amber-400' },
  { value: 'emerald', label: 'Emerald', swatch: 'bg-emerald-400' },
  { value: 'sky', label: 'Sky', swatch: 'bg-sky-400' },
  { value: 'violet', label: 'Violet', swatch: 'bg-violet-400' },
];

export const editorModules = {
  toolbar: [
    [{ header: [1, 2, 3, false] }],
    ['bold', 'italic', 'underline'],
    ['link'],
    [{ list: 'ordered' }, { list: 'bullet' }],
    ['clean'],
  ],
};

export const getColorOption = (value) =>
  colorLabelOptions.find((option) => option.value === value) || colorLabelOptions[0];

export const mergeTags = (existing, rawValue) => {
  const next = [...existing];
  let error = '';
  rawValue
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .forEach((part) => {
      if (error) return;
      if (next.some((tag) => tag.toLowerCase() === part.toLowerCase())) return;
      if (part.length > MAX_TAG_LENGTH) {
        error = `Tags must be ${MAX_TAG_LENGTH} characters or fewer`;
        return;
      }
      if (next.length >= MAX_TAGS) {
        error = `A note can have at most ${MAX_TAGS} tags`;
        return;
      }
      next.push(part);
    });
  return { tags: next, error };
};

export const isNoteContentEmpty = (value) => {
  if (typeof value !== 'string' || !value.trim()) return true;
  if (!htmlPattern.test(value)) return false;

  let stripped = '';
  let inTag = false;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (ch === '<') inTag = true;
    else if (ch === '>') inTag = false;
    else if (!inTag) stripped += ch;
  }

  const normalized = stripped
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#160;/gi, ' ')
    .replace(/&#xa0;/gi, ' ')
    .replace(/&#32;/gi, ' ')
    .replace(/&#x20;/gi, ' ');

  return normalized.trim().length === 0;
};

export const formatNoteContent = (content) => {
  if (!content) return 'No content';
  if (htmlPattern.test(content)) {
    return DOMPurify.sanitize(content).replace(/&nbsp;|&#160;|\u00a0/gi, ' ');
  }
  const escaped = content
    .replace(/\u00a0/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return escaped.replace(/\n/g, '<br />');
};

export const formatTimestamp = (dateValue) => {
  if (!dateValue) return '';
  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return '';
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${datePart} · ${timePart}`;
};

export const escapeHtml = (value) => {
  if (typeof value !== 'string') return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
};

export const getPlainText = (html) => {
  if (typeof html !== 'string') return '';
  if (!htmlPattern.test(html)) return html;
  const withSpaces = html
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|blockquote)>/gi, ' ');
  let text = '';
  let inTag = false;
  for (let i = 0; i < withSpaces.length; i += 1) {
    const ch = withSpaces[i];
    if (ch === '<') inTag = true;
    else if (ch === '>') inTag = false;
    else if (!inTag) text += ch;
  }
  const decoder = document.createElement('textarea');
  decoder.innerHTML = text;
  return decoder.value.replace(/\u00a0/g, ' ');
};

export const readStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null');
  } catch {
    return null;
  }
};

export const isSameSession = (session) => {
  const storedUser = readStoredUser();
  return (
    localStorage.getItem('token') === session.token &&
    (storedUser?.id || null) === session.userId
  );
};

export const ensureSession = (session) => {
  if (isSameSession(session)) return true;
  window.location.reload();
  return false;
};

export const readDraft = (key) => {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    const savedColor = colorLabelOptions.some((option) => option.value === saved?.colorLabel)
      ? saved.colorLabel
      : 'none';
    return {
      title: saved?.title || '',
      content: saved?.content || '',
      tags: Array.isArray(saved?.tags)
        ? saved.tags.filter((tag) => typeof tag === 'string' && tag.trim()).slice(0, MAX_TAGS)
        : [],
      colorLabel: savedColor,
    };
  } catch {
    return { title: '', content: '', tags: [], colorLabel: 'none' };
  }
};
