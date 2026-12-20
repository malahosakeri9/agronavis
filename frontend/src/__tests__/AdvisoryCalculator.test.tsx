import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppProviders } from '@/components/providers/AppProviders';
import AdvisoryPage from '@/app/advisory/page';

describe('AdvisoryPage (162 districts, Urea/SSP/MOP & 15-crop yield)', () => {
  it('renders soil baseline, fertilizer kg/bags, yield formula, and disclaimers', () => {
    render(
      <AppProviders>
        <AdvisoryPage />
      </AppProviders>
    );

    expect(screen.getByText(/162 Indian district baselines/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Urea \(46% N\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/SSP \(16% P₂O₅\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/MOP \(60% K₂O\)/i).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Agricultural Decision-Aid Notice/i)).not.toBeInTheDocument();

    const stateSelect = screen.getByLabelText(/Select State/i);
    fireEvent.change(stateSelect, { target: { value: 'Punjab' } });
    const areaInput = screen.getByLabelText(/Field Area/i) as HTMLInputElement;
    fireEvent.change(areaInput, { target: { value: '2' } });
    fireEvent.click(screen.getByLabelText(/Increase field size/i));
    expect(areaInput.value).toBe('2.5');
    fireEvent.click(screen.getByLabelText(/Decrease field size/i));
    expect(areaInput.value).toBe('2');

    expect(screen.getAllByText(/Ludhiana|Amritsar/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/tonnes/i).length).toBeGreaterThan(0);
  });
});
