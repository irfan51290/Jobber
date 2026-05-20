import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { JobCard } from '../../src/components/JobCard';
import type { JobWithScore } from '../../src/types';

const mockJob: JobWithScore = {
  id: 'job-1',
  title: 'Senior Frontend Developer',
  company: 'Canva',
  company_logo_url: null,
  location: 'Sydney',
  remote: false,
  salary_min: 120000,
  salary_max: 150000,
  skills: ['React', 'TypeScript', 'GraphQL'],
  description: 'Build amazing things.',
  source: 'adzuna',
  apply_method: 'url',
  apply_contact: 'https://canva.com/jobs/1',
  fetched_at: new Date().toISOString(),
  score: 92,
  why_blurb: 'Your React + TypeScript skills are a strong match.',
};

describe('JobCard', () => {
  it('renders job title and company', () => {
    render(<JobCard job={mockJob} userSkills={['React', 'TypeScript']} />);
    expect(screen.getByText('Senior Frontend Developer')).toBeTruthy();
    expect(screen.getByText('Canva')).toBeTruthy();
  });

  it('renders match percentage badge', () => {
    render(<JobCard job={mockJob} userSkills={[]} />);
    expect(screen.getByText('92%')).toBeTruthy();
  });

  it('renders why_blurb text', () => {
    render(<JobCard job={mockJob} userSkills={[]} />);
    expect(screen.getByText(/React \+ TypeScript/)).toBeTruthy();
  });

  it('highlights skills that match user skills', () => {
    render(<JobCard job={mockJob} userSkills={['React', 'TypeScript']} />);
    expect(screen.getByText('React')).toBeTruthy();
    expect(screen.getByText('TypeScript')).toBeTruthy();
  });

  it('renders salary range when provided', () => {
    render(<JobCard job={mockJob} userSkills={[]} />);
    expect(screen.getByText(/\$120k/)).toBeTruthy();
  });
});
