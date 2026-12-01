import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import App from '../App';

vi.mock('../services/api', () => ({
  default: {
    get: vi.fn((url) => {
      if (url.includes('/admin/public-stats')) {
        return Promise.resolve({
          data: {
            verifiedBloodBanks: 2,
            verifiedHospitals: 1,
            registeredDonors: 5,
            completedRequests: 3,
            activeRequests: 1
          }
        });
      }
      if (url.includes('/blood-banks')) {
        return Promise.resolve({ data: { bloodBanks: [] } });
      }
      if (url.includes('/donors')) {
        return Promise.resolve({ data: { donors: [] } });
      }
      if (url.includes('/notifications')) {
        return Promise.resolve({ data: { notifications: [], unreadCount: 0 } });
      }
      return Promise.resolve({ data: {} });
    }),
    post: vi.fn(),
    put: vi.fn(),
    interceptors: {
      request: { use: vi.fn() },
      response: { use: vi.fn() }
    }
  }
}));

describe('BloodConnect Frontend App', () => {
  beforeEach(() => {
    localStorage.clear();
    window.history.pushState({}, '', '/');
  });

  it('renders Landing Page with required hero headline, CTAs, and Telugu language toggle', async () => {
    render(<App />);
    expect(await screen.findByText(/Every Second Matters\. Every Drop Saves Lives\./i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Request Blood/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Become a Donor/i })).toBeInTheDocument();
    expect(screen.getByText(/Sample Illustrative Testimonials/i)).toBeInTheDocument();

    const langToggle = screen.getByRole('button', { name: /Toggle language/i });
    fireEvent.click(langToggle);
    expect(screen.getByText(/ప్రతి సెకను విలువైనది/)).toBeInTheDocument();

    // Switch back to English for subsequent tests
    fireEvent.click(langToggle);
  });

  it('shows donor profile fields and inline Email/Mobile OTP controls on Register page', async () => {
    window.history.pushState({}, '', '/register');
    render(<App />);
    const roleSelect = await screen.findByLabelText(/Account Role/i);
    fireEvent.change(roleSelect, { target: { value: 'donor' } });
    expect(await screen.findByText(/Voluntary Donor Profile Details/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Blood Group/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Send Email OTP/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Send Mobile OTP/i })).toBeInTheDocument();
    expect(screen.getByText(/Email Status/i)).toBeInTheDocument();
    expect(screen.getByText(/Mobile Status/i)).toBeInTheDocument();
  });

  it('redirects unauthenticated access to protected dashboard to Login page', async () => {
    window.history.pushState({}, '', '/dashboard/admin');
    render(<App />);
    expect(await screen.findByRole('heading', { name: /Sign In/i })).toBeInTheDocument();
  });
});
