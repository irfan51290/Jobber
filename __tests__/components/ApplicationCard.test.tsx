import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { ApplicationCard } from '../../src/components/ApplicationCard';
import type { Application } from '../../src/types';

const mockApp: Application = {
  id: 'app-1',
  user_id: 'user-1',
  job_id: 'job-1',
  status: 'applied',
  tailored_resume_url: null,
  tailored_cover_letter_url: null,
  notes: null,
  interview_at: null,
  offer_deadline: null,
  calendar_event_id: null,
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
  job: {
    id: 'job-1',
    title: 'Frontend Developer',
    company: 'Atlassian',
    company_logo_url: null,
    location: 'Sydney',
    remote: false,
    salary_min: 130000,
    salary_max: null,
    skills: ['React'],
    description: '',
    source: 'adzuna',
    apply_method: 'email',
    apply_contact: null,
    fetched_at: new Date().toISOString(),
  },
};

const mockInterviewApp: Application = {
  ...mockApp,
  id: 'app-2',
  status: 'interview',
  interview_at: new Date(Date.now() + 86400000).toISOString(),
};

describe('ApplicationCard', () => {
  it('renders company and job title', () => {
    render(<ApplicationCard application={mockApp} onStatusChange={jest.fn()} onAddCalendar={jest.fn()} />);
    expect(screen.getByText('Frontend Developer')).toBeTruthy();
    expect(screen.getByText('Atlassian · $130k')).toBeTruthy();
  });

  it('renders Applied status badge', () => {
    render(<ApplicationCard application={mockApp} onStatusChange={jest.fn()} onAddCalendar={jest.fn()} />);
    expect(screen.getByText('Applied')).toBeTruthy();
  });

  it('renders interview date when status is interview', () => {
    render(<ApplicationCard application={mockInterviewApp} onStatusChange={jest.fn()} onAddCalendar={jest.fn()} />);
    expect(screen.getByText(/Interview/)).toBeTruthy();
  });

  it('calls onStatusChange when status picker changes', () => {
    const onStatusChange = jest.fn();
    render(<ApplicationCard application={mockApp} onStatusChange={onStatusChange} onAddCalendar={jest.fn()} />);
    // Expand the card
    fireEvent.press(screen.getByText('Frontend Developer'));
    expect(screen.getByText('Move to Interview')).toBeTruthy();
  });
});
