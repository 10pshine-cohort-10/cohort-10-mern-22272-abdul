const mockDoc = {
  setFillColor: jest.fn(),
  setDrawColor: jest.fn(),
  setLineWidth: jest.fn(),
  setFont: jest.fn(),
  setFontSize: jest.fn(),
  setTextColor: jest.fn(),
  addFileToVFS: jest.fn(),
  addFont: jest.fn(),
  roundedRect: jest.fn(),
  rect: jest.fn(),
  line: jest.fn(),
  circle: jest.fn(),
  text: jest.fn(),
  addImage: jest.fn(),
  setLineCap: jest.fn(),
  splitTextToSize: jest.fn((text) => [text]),
  getTextWidth: jest.fn((text) => text.length * 1.5),
  addPage: jest.fn(),
  setPage: jest.fn(),
  getNumberOfPages: jest.fn(() => 1),
  save: jest.fn(),
};

jest.mock('jspdf', () => ({
  jsPDF: jest.fn(() => mockDoc),
}));

import { exportNotePdf, exportNotesPdf } from './pdf';

describe('PDF export', () => {
  beforeAll(() => {
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    global.fetch = jest.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new Uint8Array([0, 1, 0, 0]).buffer,
    }));
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockDoc.getNumberOfPages.mockReturnValue(1);
  });

  test('exports a single note with a safe file name and content', async () => {
    await exportNotePdf({
      title: 'My Note',
      content: '<p>Hello <strong>world</strong></p>',
      updatedAt: '2026-12-20T12:00:00Z',
    });

    expect(mockDoc.save).toHaveBeenCalledWith('My_Note.pdf');
    expect(mockDoc.text).toHaveBeenCalledWith('Notes App', expect.any(Number), expect.any(Number));
    expect(
      mockDoc.text.mock.calls.some(([value]) => String(value).includes('Hello'))
    ).toBe(true);
  });

  test('exports all notes into one PDF in a continuous flow', async () => {
    await exportNotesPdf([
      { title: 'First', content: '<h1>Heading</h1><ul><li>Item one</li></ul>' },
      { title: 'Second', content: 'Plain text content' },
    ]);

    expect(mockDoc.save).toHaveBeenCalledWith('notes-export.pdf');
    expect(mockDoc.addPage).not.toHaveBeenCalled();
    expect(mockDoc.text).toHaveBeenCalledWith('First', expect.any(Number), expect.any(Number));
    expect(mockDoc.text).toHaveBeenCalledWith('Second', expect.any(Number), expect.any(Number));
  });

  test('adds pages for long content', async () => {
    const longText = Array.from({ length: 120 }, () => '<p>This is a long note paragraph.</p>').join('');

    await exportNotePdf({ title: 'Long Note', content: longText });

    expect(mockDoc.addPage).toHaveBeenCalled();
    expect(mockDoc.save).toHaveBeenCalledWith('Long_Note.pdf');
  });

  test('handles empty notes list', async () => {
    await exportNotesPdf([]);

    expect(mockDoc.save).toHaveBeenCalledWith('notes-export.pdf');
    expect(
      mockDoc.text.mock.calls.some(([value]) => value === 'No notes available')
    ).toBe(true);
  });

  test('renders nested list items with increasing indentation', async () => {
    await exportNotePdf({
      title: 'Nested',
      content: '<ul><li>Parent<ul><li>Child</li></ul></li></ul>',
    });

    const parentCall = mockDoc.text.mock.calls.find(([value]) => value === 'Parent');
    const childCall = mockDoc.text.mock.calls.find(([value]) => value === 'Child');
    expect(parentCall).toBeDefined();
    expect(childCall).toBeDefined();
    expect(childCall[1]).toBeGreaterThan(parentCall[1]);
  });

  test('restores title styling after a page break inside the title', async () => {
    mockDoc.splitTextToSize.mockReturnValueOnce(
      Array.from({ length: 40 }, () => 'Title line')
    );

    await exportNotePdf({ title: 'Long title', content: '<p>Body</p>' });

    const titleOrder = Math.max(
      ...mockDoc.text.mock.calls.map(([value], index) =>
        value === 'Title line' ? mockDoc.text.mock.invocationCallOrder[index] : 0
      )
    );
    const lastBefore = (mock) => {
      let found;
      mock.mock.calls.forEach((call, index) => {
        if (mock.mock.invocationCallOrder[index] < titleOrder) found = call;
      });
      return found;
    };

    expect(mockDoc.addPage).toHaveBeenCalled();
    expect(lastBefore(mockDoc.setFont)).toEqual(['NotoSansSC', 'bold']);
    expect(lastBefore(mockDoc.setFontSize)).toEqual([20]);
    expect(lastBefore(mockDoc.setTextColor)).toEqual([36, 31, 26]);
  });

  test('embeds Unicode fonts and renders Chinese text with matching variants', async () => {
    await exportNotePdf({
      title: '你好世界',
      content: '<p>中文内容 <strong>粗体</strong> <em>斜体</em></p>',
    });

    expect(mockDoc.addFont).toHaveBeenCalledWith(
      'NotoSansSC-Regular.ttf',
      'NotoSansSC',
      'normal'
    );
    expect(mockDoc.addFont).toHaveBeenCalledWith(
      'NotoSansSC-Bold.ttf',
      'NotoSansSC',
      'bold'
    );
    expect(mockDoc.addFont).toHaveBeenCalledWith(
      'NotoSansSC-Italic.ttf',
      'NotoSansSC',
      'italic'
    );
    expect(mockDoc.addFont).toHaveBeenCalledWith(
      'NotoSansSC-BoldItalic.ttf',
      'NotoSansSC',
      'bolditalic'
    );
    expect(mockDoc.setFont).toHaveBeenCalledWith('NotoSansSC', 'bold');
    expect(mockDoc.setFont).toHaveBeenCalledWith('NotoSansSC', 'italic');
    expect(
      mockDoc.setFont.mock.calls.some(([family]) => family === 'helvetica')
    ).toBe(false);
    expect(
      mockDoc.text.mock.calls.some(([value]) => String(value).includes('中文内容'))
    ).toBe(true);
  });

  test('preserves paragraphs and lists inside blockquotes', async () => {
    await exportNotePdf({
      title: 'Quoted',
      content:
        '<blockquote><p>QuotedParagraph</p><ul><li>QuotedBullet</li></ul><ol><li>QuotedNumber</li></ol></blockquote>',
    });

    expect(
      mockDoc.text.mock.calls.some(([value]) => value === 'QuotedParagraph')
    ).toBe(true);
    expect(
      mockDoc.text.mock.calls.some(([value]) => value === 'QuotedBullet')
    ).toBe(true);
    expect(
      mockDoc.text.mock.calls.some(([value]) => value === 'QuotedNumber')
    ).toBe(true);
  });

  test('keeps adjacent inline quote content in one formatted block', async () => {
    await exportNotePdf({
      title: 'Inline quote',
      content: '<blockquote>Keep <strong>bold</strong> together</blockquote>',
    });

    expect(mockDoc.rect.mock.calls.length).toBe(1);
    expect(mockDoc.setFont).toHaveBeenCalledWith('NotoSansSC', 'bolditalic');
    expect(
      mockDoc.text.mock.calls.some(([value]) => value === 'bold')
    ).toBe(true);
  });
});
