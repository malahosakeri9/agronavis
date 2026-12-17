import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppProviders } from '@/components/providers/AppProviders';
import DiseaseWikiPage from '@/app/wiki/page';

describe('DiseaseWikiPage (19 crops & 86 classes)', () => {
  it('shows all 86 classes and filters dynamically by search query', () => {
    render(
      <AppProviders>
        <DiseaseWikiPage />
      </AppProviders>
    );

    expect(screen.getByText(/Showing 86 of 86 classes • 19 Crops/i)).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Search crop, disease, symptom/i);
    fireEvent.change(searchInput, { target: { value: 'Leaf Blast' } });

    expect(screen.getByText(/Rice Leaf Blast/i)).toBeInTheDocument();
    expect(screen.getByText(/Showing 1 of 86 classes/i)).toBeInTheDocument();
  });
});
