const mockDoc = {
  setFillColor: jest.fn(),
  setDrawColor: jest.fn(),
  setLineWidth: jest.fn(),
  setFont: jest.fn(),
  setFontSize: jest.fn(),
  setTextColor: jest.fn(),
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
});
