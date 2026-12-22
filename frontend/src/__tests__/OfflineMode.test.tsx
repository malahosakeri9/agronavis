import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppProviders } from '@/components/providers/AppProviders';
import { Navbar } from '@/components/layout/Navbar';
import { OfflineInstallBanner } from '@/components/layout/OfflineInstallBanner';
import CropScanPage from '@/app/scan/page';
import { offlineStorage } from '@/lib/offlineStorage';

describe('OfflineMode toggle, per-user scan privacy & Sync Now', () => {
  it('toggles into offline mode and shows IndexedDB AI notice', () => {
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

  it('isolates crop scan history strictly per user account', async () => {
    await offlineStorage.setScanHistory([], 'user-a');
    await offlineStorage.setScanHistory([], 'user-b');

    await offlineStorage.addScanToHistory(
      {
        client_scan_id: 'scan-a-1',
        crop_name: 'Tomato',
        disease_name: 'Early Blight',
        class_key: 'Tomato___Early_blight',
        confidence: 0.91,
        low_confidence_warning: false,
        inference_mode: 'offline_onnx',
        created_at: new Date().toISOString(),
        synced: false,
      },
      'user-a'
    );

    const userAScans = await offlineStorage.getScanHistory('user-a');
    const userBScans = await offlineStorage.getScanHistory('user-b');

    expect(userAScans).toHaveLength(1);
    expect(userAScans[0].client_scan_id).toBe('scan-a-1');
    expect(userBScans).toHaveLength(0);
  });

  it('syncs queued offline scans when clicking Sync Now online', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'ok' }),
    });
    const prevFetch = global.fetch;
    global.fetch = fetchMock as unknown as typeof fetch;

    try {
      await offlineStorage.clearPendingScans('guest');
      await offlineStorage.setScanHistory([], 'guest');
      const scanRecord = {
        client_scan_id: 'offline-sync-test-1',
        crop_name: 'Rice (Paddy)',
        disease_name: 'Brown Spot',
        class_key: 'Rice___Brown_spot',
        confidence: 0.87,
        low_confidence_warning: false,
        inference_mode: 'offline_onnx' as const,
        created_at: new Date().toISOString(),
        synced: false,
      };
      await offlineStorage.addScanToHistory(scanRecord, 'guest');
      await offlineStorage.queuePendingScan(scanRecord, 'guest');

      render(
        <AppProviders>
          <OfflineInstallBanner />
        </AppProviders>
      );

      const syncBtn = await screen.findByRole('button', { name: /Sync Now/i });
      fireEvent.click(syncBtn);

      await waitFor(async () => {
        const pending = await offlineStorage.getPendingScans('guest');
        expect(pending).toHaveLength(0);
      });
      const updated = await offlineStorage.getScanHistory('guest');
      expect(updated[0].synced).toBe(true);
    } finally {
      global.fetch = prevFetch;
    }
  });

  it('opens live rear camera modal with facingMode environment instead of file upload picker', async () => {
    const mockStop = jest.fn();
    const mockGetUserMedia = jest.fn().mockResolvedValue({
      getTracks: () => [{ stop: mockStop }],
    });
    const origMediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: mockGetUserMedia,
        enumerateDevices: jest.fn().mockResolvedValue([]),
      },
    });
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: jest.fn().mockResolvedValue(undefined),
    });

    try {
      render(
        <AppProviders>
          <CropScanPage />
        </AppProviders>
      );

      const cameraBtn = screen.getByRole('button', { name: /Use Rear Camera/i });
      fireEvent.click(cameraBtn);

      expect(await screen.findByRole('dialog', { name: /Live Crop Camera/i })).toBeInTheDocument();
      await waitFor(() => {
        expect(mockGetUserMedia).toHaveBeenCalledWith(
          expect.objectContaining({
            video: expect.objectContaining({
              facingMode: { ideal: 'environment' },
            }),
          })
        );
      });
    } finally {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: origMediaDevices,
      });
    }
  });
});
