import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
  Mail,
  Sprout,
  SunMedium,
  Tractor,
  Wheat,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({
    email: '',
    password: '',
  });

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setError('');
    setSubmitting(true);

    try {
      await login(form);

      navigate(
        location.state?.from?.pathname || '/dashboard',
        { replace: true }
      );
    } catch (requestError) {
      setError(
        requestError.response?.data?.error ||
          'We could not sign you in. Please check your details and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  return (
    <main className="auth-page-pro auth-login-page">

      {/* =====================================================
          LEFT AGRICULTURE EXPERIENCE PANEL
         ===================================================== */}

      <section className="auth-hero-panel">

        <div className="auth-hero-overlay" />

        <div className="auth-hero-content">

          {/* Brand */}
          <Link to="/login" className="auth-brand">
            <span className="auth-brand-icon">
              <Leaf size={23} strokeWidth={2.4} fill="currentColor" />
            </span>

            <span>
              <strong>Agri Mitra</strong>
              <small>Smart farming companion</small>
            </span>
          </Link>

          {/* Main message */}
          <div className="auth-hero-main">

            <div className="auth-hero-badge">
              <span className="auth-live-dot" />
              YOUR FARM, IN FOCUS
            </div>

            <h1>
              Make every
              <span> season count.</span>
            </h1>

            <p>
              Bring your farm, crops, weather, soil, market prices,
              expenses and decisions together in one intelligent workspace.
            </p>

            <div className="auth-feature-list">

              <div className="auth-feature">
                <span className="auth-feature-icon">
                  <Sprout size={17} />
                </span>
                <div>
                  <strong>Smarter crop decisions</strong>
                  <span>Recommendations based on your farm data.</span>
                </div>
              </div>

              <div className="auth-feature">
                <span className="auth-feature-icon">
                  <SunMedium size={17} />
                </span>
                <div>
                  <strong>Weather & field awareness</strong>
                  <span>Stay informed about conditions around your farm.</span>
                </div>
              </div>

              <div className="auth-feature">
                <span className="auth-feature-icon">
                  <Wheat size={17} />
                </span>
                <div>
                  <strong>From sowing to selling</strong>
                  <span>Track the complete journey of your crop.</span>
                </div>
              </div>

            </div>
          </div>

          {/* Decorative agriculture cards */}
          <div className="auth-floating-card auth-floating-card-one">
            <div className="auth-floating-icon">
              <Tractor size={18} />
            </div>

            <div>
              <small>FARM STATUS</small>
              <strong>Ready for the season</strong>
            </div>

            <CheckCircle2 size={18} />
          </div>

          <div className="auth-floating-card auth-floating-card-two">
            <span className="auth-mini-icon">
              <Leaf size={15} fill="currentColor" />
            </span>
            <span>Grow smarter</span>
          </div>

          <div className="auth-hero-footer">
            <span>Built for farmers</span>
            <span className="auth-footer-dot">•</span>
            <span>Designed for real farm decisions</span>
          </div>

        </div>
      </section>

      {/* =====================================================
          RIGHT LOGIN PANEL
         ===================================================== */}

      <section className="auth-login-panel">

        <div className="auth-login-container">

          {/* Mobile brand */}
          <Link to="/login" className="auth-mobile-brand">
            <span className="auth-brand-icon">
              <Leaf size={21} fill="currentColor" />
            </span>

            <span>
              <strong>Agri Mitra</strong>
              <small>Smart farming companion</small>
            </span>
          </Link>

          {/* Header */}
          <div className="auth-login-header">

            <span className="auth-section-label">
              WELCOME BACK
            </span>

            <h2>
              Good to see
              <span> you.</span>
            </h2>

            <p>
              Sign in to return to your farm workspace
              and keep your season moving forward.
            </p>

          </div>

          {/* Login form */}
          <form
            className="auth-login-form"
            onSubmit={handleSubmit}
            noValidate
          >

            {/* Email */}
            <div className="auth-field">

              <label htmlFor="login-email">
                Email address
              </label>

              <div
                className={`auth-input ${
                  form.email ? 'has-value' : ''
                }`}
              >
                <span className="auth-input-icon">
                  <Mail size={18} />
                </span>

                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="you@example.com"
                  required
                />
              </div>

            </div>

            {/* Password */}
            <div className="auth-field">

              <div className="auth-label-row">
                <label htmlFor="login-password">
                  Password
                </label>

                <button
                  type="button"
                  className="auth-forgot"
                  onClick={() => {
                    setError(
                      'Please contact the administrator to reset your password.'
                    );
                  }}
                >
                  Forgot password?
                </button>
              </div>

              <div
                className={`auth-input ${
                  form.password ? 'has-value' : ''
                }`}
              >
                <span className="auth-input-icon">
                  <LockKeyhole size={18} />
                </span>

                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Enter your password"
                  required
                />

                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  aria-label={
                    showPassword
                      ? 'Hide password'
                      : 'Show password'
                  }
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>

            </div>

            {/* Error */}
            {error && (
              <div className="auth-error" role="alert">
                <span className="auth-error-mark">!</span>

                <div>
                  <strong>Sign in unsuccessful</strong>
                  <p>{error}</p>
                </div>
              </div>
            )}

            {/* Submit */}
            <button
              className="auth-login-button"
              type="submit"
              disabled={submitting}
            >

              <span>
                {submitting ? 'Signing you in...' : 'Sign in'}
              </span>

              <span className="auth-button-arrow">
                <ArrowRight size={18} />
              </span>

            </button>

          </form>

          {/* Trust message */}
          <div className="auth-trust">

            <div className="auth-trust-item">
              <CheckCircle2 size={15} />
              <span>Private farm workspace</span>
            </div>

            <div className="auth-trust-item">
              <CheckCircle2 size={15} />
              <span>Your data stays connected to your account</span>
            </div>

          </div>

          {/* Register */}
          <div className="auth-register-box">

            <div>
              <span>New to Agri Mitra?</span>
              <strong> Start your farm workspace.</strong>
            </div>

            <Link to="/register">
              Create account
              <ArrowRight size={16} />
            </Link>

          </div>

          <p className="auth-copyright">
            © {new Date().getFullYear()} Agri Mitra
            <span>•</span>
            Smart tools for better decisions in the field.
          </p>

        </div>

      </section>

    </main>
  );
}