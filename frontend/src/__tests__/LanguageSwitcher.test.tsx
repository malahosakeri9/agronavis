import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppProviders } from '@/components/providers/AppProviders';
import { Navbar } from '@/components/layout/Navbar';

describe('LanguageSwitcher (EN / HI / BN)', () => {
  it('switches UI text across English, Hindi, and Bengali', () => {
    render(
      <AppProviders>
        <Navbar />
      </AppProviders>
    );

    const select = screen.getByLabelText('Language switcher') as HTMLSelectElement;
    expect(select.value).toBe('en');
    expect(screen.getAllByText('CropScan').length).toBeGreaterThan(0);

    fireEvent.change(select, { target: { value: 'hi' } });
    expect(select.value).toBe('hi');
    expect(screen.getAllByText('फसल स्कैन').length).toBeGreaterThan(0);

    fireEvent.change(select, { target: { value: 'bn' } });
    expect(select.value).toBe('bn');
    expect(screen.getAllByText('ফসল স্ক্যান').length).toBeGreaterThan(0);
  });
});
