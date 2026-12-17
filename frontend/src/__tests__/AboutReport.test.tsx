import React from 'react';
import { render, screen } from '@testing-library/react';
import { AppProviders } from '@/components/providers/AppProviders';
import AboutProjectReportPage from '@/app/about/page';

describe('AboutProjectReportPage (BIET / VTU Synopsis Report)', () => {
  it('renders institution, Batch 10 associates, faculty, and academic tables', () => {
    render(
      <AppProviders>
        <AboutProjectReportPage />
      </AppProviders>
    );

    expect(screen.getAllByText(/Visvesvaraya Technological University/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Bapuji Institute of Engineering and Technology/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Mala S Hosakeri/i)).toBeInTheDocument();
    expect(screen.getByText(/4BD24AI076/i)).toBeInTheDocument();
    expect(screen.getByText(/Niharika K Gowdar/i)).toBeInTheDocument();
    expect(screen.getByText(/Patil Sowmya Vishal/i)).toBeInTheDocument();
    expect(screen.getByText(/Riya V Gajinkar/i)).toBeInTheDocument();
    expect(screen.getByText(/Mr\. Naveen G/i)).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Naveen Kumar K R/i)).toBeInTheDocument();
    expect(screen.getByText(/Dr\. Mallikarjuna S B/i)).toBeInTheDocument();
    expect(screen.getByText(/Dr\. H B Aravind/i)).toBeInTheDocument();
    expect(screen.getByText(/Table 2\.1/i)).toBeInTheDocument();
    expect(screen.getByText(/Table 3\.2/i)).toBeInTheDocument();
    expect(screen.getAllByText(/\[21\]/).length).toBeGreaterThan(0);
  });
});
