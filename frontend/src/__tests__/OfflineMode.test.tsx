import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppProviders } from '@/components/providers/AppProviders';
import { Navbar } from '@/components/layout/Navbar';
import { OfflineInstallBanner } from '@/components/layout/OfflineInstallBanner';

describe('OfflineMode toggle & OfflineInstallBanner', () => {
  it('toggles into offline mode and shows IndexedDB ONNX notice', () => {
    render(
      <AppProviders>
        <Navbar />
        <OfflineInstallBanner />
      </AppProviders>
    );

    const toggleBtn = screen.getByTitle(/Switch Online \/ Offline Mode/i);
    fireEvent.click(toggleBtn);

    expect(
      screen.getByText(/Offline Mode — Browser AI & Local Storage Active/i)
    ).toBeInTheDocument();
  });
});
