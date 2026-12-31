import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ChatMarkdownRenderer } from '../ChatMarkdownRenderer';

describe('ChatMarkdownRenderer', () => {
  it('finishes rendering lines that start with # but are not headings', () => {
    render(<ChatMarkdownRenderer content={'#1 Java là nền tảng\n#hashtag\n### Tiêu đề thật'} />);

    expect(screen.getByText('#1 Java là nền tảng #hashtag')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Tiêu đề thật' })).toBeInTheDocument();
  });

  it('keeps ordered list numbering when the list resumes after a code block', () => {
    const { container } = render(
      <ChatMarkdownRenderer content={'1. Một\n\n```\ncode\n```\n\n2. Hai'} />,
    );

    const lists = container.querySelectorAll('ol');
    expect(lists).toHaveLength(2);
    expect(lists[1].getAttribute('start')).toBe('2');
  });

  it('renders markup from the model as plain text, never as HTML', () => {
    const { container } = render(
      <ChatMarkdownRenderer content={'<img src=x onerror=alert(1)> [a](javascript:alert(1))'} />,
    );

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
  });
});
