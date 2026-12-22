import { useState } from 'react';
import { LIMITS, TOPICS } from '@pubsub/shared';
import type { AuthResponse, Topic } from '@pubsub/shared';
import { loginUser, registerUser } from '../lib/authClient';
import { CHANNEL_META } from '../lib/uiHelpers';

interface Props {
  onAuthenticated: (auth: AuthResponse) => void;
}

type Mode = 'login' | 'register';

export function AuthPanel({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedTopics, setSelectedTopics] = useState<Topic[]>(['news', 'tech']);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleTopic = (topic: Topic) => {
    setSelectedTopics((prev) => (prev.includes(topic) ? prev.filter((t) => t !== topic) : [...prev, topic]));
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = username.trim();
    if (trimmed.length < 1 || trimmed.length > LIMITS.usernameMax) {
      setError(`Username must be 1–${LIMITS.usernameMax} characters`);
      return;
    }
    if (password.length < LIMITS.passwordMin) {
      setError(`Password must be at least ${LIMITS.passwordMin} characters`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const auth =
        mode === 'register'
          ? await registerUser({ username: trimmed, password, topics: selectedTopics })
          : await loginUser({ username: trimmed, password });
      onAuthenticated(auth);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="panel auth-panel">
      <div className="auth-hero">
        <div className="auth-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.4M19.1 4.9c3.9 3.9 3.9 10.3 0 14.2M16.2 7.8c2.3 2.3 2.3 6.1 0 8.4" strokeLinecap="round" />
            <circle cx="12" cy="12" r="2" fill="currentColor" />
          </svg>
        </div>
        <div>
          <h2>{mode === 'login' ? 'Welcome back' : 'Join Pub-Sub Channels'}</h2>
          <p className="muted">
            {mode === 'login'
              ? 'Sign in to restore your joined channels and live post stream.'
              : 'Pick your handle and follow channels for real-time updates.'}
          </p>
        </div>
      </div>

      <div className="segmented" role="tablist" aria-label="Authentication mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={mode === 'login' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => switchMode('login')}
        >
          Log in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={mode === 'register' ? 'seg-btn active' : 'seg-btn'}
          onClick={() => switchMode('register')}
        >
          Create account
        </button>
      </div>

      <form onSubmit={(e) => void submit(e)} noValidate className="stack-form">
        <label className="field">
          <span className="field-head">
            <span>Username</span>
            <span className="counter">
              {username.trim().length}/{LIMITS.usernameMax}
            </span>
          </span>
          <div className="input-prefix-wrap">
            <span className="input-prefix">@</span>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="melih"
              autoComplete="username"
              maxLength={LIMITS.usernameMax}
            />
          </div>
        </label>

        <label className="field">
          <span className="field-head">
            <span>Password</span>
            <span className="counter">min {LIMITS.passwordMin} chars</span>
          </span>
          <div className="input-action-wrap">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            />
            <button
              type="button"
              className="btn-ghost-inline"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>

        {mode === 'register' && (
          <fieldset className="channel-picker">
            <legend>Channels to join ({selectedTopics.length} selected)</legend>
            <div className="topics">
              {TOPICS.map((topic) => {
                const checked = selectedTopics.includes(topic);
                return (
                  <label
                    key={topic}
                    className={`channel-chip topic-${topic}${checked ? ' selected' : ''}`}
                    title={CHANNEL_META[topic].tagline}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTopic(topic)}
                    />
                    <span className="chip-hash">#</span>
                    <span>{topic}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}

        <button type="submit" className="btn-primary btn-full" disabled={submitting}>
          {submitting ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account & enter'}
        </button>
      </form>

      {error && (
        <p className="banner banner-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
