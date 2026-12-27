import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Leaf,
  LockKeyhole,
  Mail,
  Phone,
  Sprout,
  Tractor,
  UserRound,
  Wheat,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
  });

  const [error, setError] = useState('');
  const [errorTitle, setErrorTitle] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setError('');
    setErrorTitle('');
    setSubmitting(true);

    try {
      await register(form);

      navigate('/dashboard', {
        replace: true,
      });
    } catch (requestError) {
      const status = requestError.response?.status;
      const responseData = requestError.response?.data || {};
      const backendError = responseData.error;
      const fields = responseData.fields || [];

      /*
       * EMAIL ALREADY EXISTS
       */
      if (
        status === 409 &&
        backendError === 'Email already registered'
      ) {
        setErrorTitle('Account already exists');
        setError(
          'An account with this email address already exists. Please sign in instead.'
        );
        return;
      }

      /*
       * PHONE ALREADY EXISTS
       */
      if (
        status === 409 &&
        (
          backendError === 'Phone already registered' ||
          backendError === 'Phone number already registered'
        )
      ) {
        setErrorTitle('Phone number already registered');
        setError(
          'This phone number is already linked to an account. Please use a different number or sign in.'
        );
        return;
      }

      /*
       * VALIDATION ERRORS
       */
      if (fields.includes('full_name')) {
        setErrorTitle('Name required');
        setError('Please enter your full name.');
        return;
      }

      if (fields.includes('email')) {
        setErrorTitle('Invalid email');
        setError('Please enter a valid email address.');
        return;
      }

      if (fields.includes('password')) {
        setErrorTitle('Password too short');
        setError('Your password must contain at least 8 characters.');
        return;
      }

      /*
       * OTHER BACKEND ERRORS
       */
      if (backendError) {
        setErrorTitle('Unable to create account');
        setError(backendError);
        return;
      }

      /*
       * NETWORK / UNKNOWN ERROR
       */
      if (!requestError.response) {
        setErrorTitle('Connection problem');
        setError(
          'We could not connect to Agri Mitra. Please make sure the server is running and try again.'
        );
        return;
      }

      /*
       * FALLBACK
       */
      setErrorTitle('Account creation unsuccessful');
      setError('We could not create your account. Please try again.');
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

    // Clear previous error when user starts correcting the form.
    if (error) {
      setError('');
      setErrorTitle('');
    }
  }

  return (
    <main className="auth-page-pro auth-register-page">

      {/* =====================================================
          LEFT HERO
      ===================================================== */}

      <section className="auth-hero-panel auth-register-hero">

        <div className="auth-hero-overlay" />

        <div className="auth-hero-content">

          {/* Brand */}
          <Link to="/register" className="auth-brand">
            <span className="auth-brand-icon">
              <Leaf
                size={23}
                strokeWidth={2.4}
                fill="currentColor"
              />
            </span>

            <span>
              <strong>Agri Mitra</strong>
              <small>Smart farming companion</small>
            </span>
          </Link>

          {/* Main content */}
          <div className="auth-hero-main">

            <div className="auth-hero-badge">
              <span className="auth-live-dot" />
              START WITH CLARITY
            </div>

            <h1>
              Grow with
              <span> confidence.</span>
            </h1>

            <p>
              Create your personal farm workspace and bring your
              crop plans, field observations, weather, markets and
              farm finances together.
            </p>

            {/* Benefits */}
            <div className="auth-feature-list">

              <div className="auth-feature">
                <span className="auth-feature-icon">
                  <Sprout size={17} />
                </span>

                <div>
                  <strong>Your farm, your workspace</strong>
                  <span>
                    Keep your farm information organized in one place.
                  </span>
                </div>
              </div>

              <div className="auth-feature">
                <span className="auth-feature-icon">
                  <Wheat size={17} />
                </span>

                <div>
                  <strong>Track every crop season</strong>
                  <span>
                    Follow your crops from recommendation to harvest.
                  </span>
                </div>
              </div>

              <div className="auth-feature">
                <span className="auth-feature-icon">
                  <Tractor size={17} />
                </span>

                <div>
                  <strong>Make informed decisions</strong>
                  <span>
                    Use connected farm data to plan your next step.
                  </span>
                </div>
              </div>

            </div>
          </div>

          {/* Floating card */}
          <div className="auth-floating-card auth-floating-card-one">
            <div className="auth-floating-icon">
              <Sprout size={18} />
            </div>

            <div>
              <small>YOUR FARM JOURNEY</small>
              <strong>Starts here</strong>
            </div>

            <CheckCircle2 size={18} />
          </div>

          <div className="auth-floating-card auth-floating-card-two">
            <span className="auth-mini-icon">
              <Leaf
                size={15}
                fill="currentColor"
              />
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
          RIGHT REGISTER PANEL
      ===================================================== */}

      <section className="auth-login-panel">

        <div className="auth-login-container">

          {/* Mobile brand */}
          <Link
            to="/register"
            className="auth-mobile-brand"
          >
            <span className="auth-brand-icon">
              <Leaf
                size={21}
                fill="currentColor"
              />
            </span>

            <span>
              <strong>Agri Mitra</strong>
              <small>Smart farming companion</small>
            </span>
          </Link>

          {/* Header */}
          <div className="auth-login-header">

            <span className="auth-section-label">
              FARM WORKSPACE
            </span>

            <h2>
              Create your
              <span> account.</span>
            </h2>

            <p>
              Set up your private Agri Mitra workspace and
              start managing your farm in one place.
            </p>

          </div>

          {/* Register form */}
          <form
            className="auth-login-form"
            onSubmit={handleSubmit}
            noValidate
          >

            {/* Full name */}
            <div className="auth-field">
              <label htmlFor="register-name">
                Full name
              </label>

              <div
                className={`auth-input ${
                  form.full_name ? 'has-value' : ''
                }`}
              >
                <span className="auth-input-icon">
                  <UserRound size={18} />
                </span>

                <input
                  id="register-name"
                  name="full_name"
                  type="text"
                  autoComplete="name"
                  value={form.full_name}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  required
                />
              </div>
            </div>

            {/* Email */}
            <div className="auth-field">
              <label htmlFor="register-email">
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
                  id="register-email"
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

            {/* Phone */}
            <div className="auth-field">
              <label htmlFor="register-phone">
                Phone number
                <span className="auth-optional">
                  Optional
                </span>
              </label>

              <div
                className={`auth-input ${
                  form.phone ? 'has-value' : ''
                }`}
              >
                <span className="auth-input-icon">
                  <Phone size={18} />
                </span>

                <input
                  id="register-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="Enter your phone number"
                />
              </div>
            </div>

            {/* Password */}
            <div className="auth-field">
              <label htmlFor="register-password">
                Password
              </label>

              <div
                className={`auth-input ${
                  form.password ? 'has-value' : ''
                }`}
              >
                <span className="auth-input-icon">
                  <LockKeyhole size={18} />
                </span>

                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength="8"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="At least 8 characters"
                  required
                />

                <button
                  type="button"
                  className="auth-password-toggle"
                  onClick={() =>
                    setShowPassword(
                      (previous) => !previous
                    )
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

            {/* Password hint */}
            <div className="register-password-hint">
              <CheckCircle2 size={14} />

              <span>
                Use at least 8 characters for your password.
              </span>
            </div>

            {/* Relevant error */}
            {error && (
              <div
                className="auth-error"
                role="alert"
              >
                <span className="auth-error-mark">
                  !
                </span>

                <div>
                  <strong>
                    {errorTitle || 'Account creation unsuccessful'}
                  </strong>

                  <p>{error}</p>

                  {/* Show sign-in link for existing accounts */}
                  {errorTitle === 'Account already exists' && (
                    <Link
                      to="/login"
                      className="auth-error-link"
                    >
                      Go to Sign In
                      <ArrowRight size={15} />
                    </Link>
                  )}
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
                {submitting
                  ? 'Creating your account...'
                  : 'Create account'}
              </span>

              <span className="auth-button-arrow">
                <ArrowRight size={18} />
              </span>
            </button>

          </form>

          {/* Trust */}
          <div className="auth-trust">

            <div className="auth-trust-item">
              <CheckCircle2 size={15} />
              <span>
                Private farm workspace
              </span>
            </div>

            <div className="auth-trust-item">
              <CheckCircle2 size={15} />
              <span>
                Secure account authentication
              </span>
            </div>

          </div>

          {/* Login box */}
          <div className="auth-register-box">
            <div>
              <span>
                Already have an account?
              </span>

              <strong>
                {' '}Welcome back.
              </strong>
            </div>

            <Link to="/login">
              Sign in
              <ArrowRight size={16} />
            </Link>
          </div>

          {/* Footer */}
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