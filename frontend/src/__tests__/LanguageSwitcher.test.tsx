import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppProviders } from '@/components/providers/AppProviders';
import { Navbar } from '@/components/layout/Navbar';
import DashboardPage from '@/app/page';

const LANGUAGE_CASES = [
  { code: 'en', scanLabel: 'CropScan', brandLabel: 'AgroNavis' },
  { code: 'hi', scanLabel: 'फसल स्कैन', brandLabel: 'एग्रोनाविस' },
  { code: 'bn', scanLabel: 'ফসল স্ক্যান', brandLabel: 'এগ্রোনাভিস' },
  { code: 'kn', scanLabel: 'ಬೆಳೆ ಸ್ಕ್ಯಾನ್', brandLabel: 'ಆಗ್ರೋನಾವಿಸ್' },
  { code: 'te', scanLabel: 'పంట స్కాన్', brandLabel: 'ఆగ్రోనావిస్' },
  { code: 'ta', scanLabel: 'பயிர் ஸ்கேன்', brandLabel: 'அக்ரோநாவிஸ்' },
  { code: 'ml', scanLabel: 'വിള സ്കാൻ', brandLabel: 'അഗ്രോനാവിസ്' },
];

describe('LanguageSwitcher (7 Indian languages) & Dashboard cleanup', () => {
  it('switches UI text cleanly across EN, HI, BN, KN, TE, TA, and ML', () => {
    render(
      <AppProviders>
        <Navbar />
      </AppProviders>
    );

    const select = screen.getByLabelText('Language switcher') as HTMLSelectElement;
    expect(select.options).toHaveLength(7);

    for (const item of LANGUAGE_CASES) {
      fireEvent.change(select, { target: { value: item.code } });
      expect(select.value).toBe(item.code);
      expect(screen.getAllByText(item.scanLabel).length).toBeGreaterThan(0);
      expect(screen.getAllByText(item.brandLabel).length).toBeGreaterThan(0);
      expect(document.documentElement.lang).toBe(item.code);
    }

    expect(screen.queryByText(/Disease Wiki/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/SDG/i)).not.toBeInTheDocument();
  });

  it('renders Dashboard without UN SDG blocks and translates dashboard hero text', () => {
    window.localStorage.clear();
    render(
      <AppProviders>
        <Navbar />
        <DashboardPage />
      </AppProviders>
    );

    const select = screen.getByLabelText('Language switcher') as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'en' } });

    expect(screen.queryByText(/UN SDG/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Agricultural Decision-Aid Notice/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Detectable Crop Conditions/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Supported Crop Species/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/District Soil Profiles/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Supported Languages/i)).not.toBeInTheDocument();
    expect(
      screen.getByText('AI-Based Crop Disease Detection and Farm Advisory Platform')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Refresh Weather/i })).toBeInTheDocument();
    const guideBtn = screen.getAllByRole('button', { name: /Listen: How to Use This App/i })[0];
    expect(guideBtn).toBeInTheDocument();
    fireEvent.click(guideBtn);

    fireEvent.change(select, { target: { value: 'kn' } });
    expect(screen.getAllByText('ಬೆಳೆ ಸ್ಕ್ಯಾನ್').length).toBeGreaterThan(0);
    expect(screen.getByText('ಸುಲಭ ಚಿತ್ರ ಮತ್ತು ಧ್ವನಿ ಮಾರ್ಗದರ್ಶಿ')).toBeInTheDocument();
  });
});
