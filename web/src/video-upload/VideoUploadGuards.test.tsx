import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VideoUploadGuards } from './VideoUploadGuards';

vi.mock('../auth/AuthProvider', () => ({ useAuth: () => ({ me: null }) }));

describe('VideoUploadGuards', () => {
  it('ничего не рисует', () => {
    const { container } = render(<VideoUploadGuards />);

    expect(container).toBeEmptyDOMElement();
  });
});
