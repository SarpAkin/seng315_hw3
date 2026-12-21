import { useState } from 'react';
import { LIMITS, TOPICS } from '@pubsub/shared';
import type { AuthResponse, Topic } from '@pubsub/shared';
import { loginUser, registerUser } from '../lib/authClient';

interface Props {
  onAuthenticated: (auth: AuthResponse) => void;
}

type Mode = 'login' | 'register';

export function AuthPanel({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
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
      setError(`Username must be 1-${LIMITS.usernameMax} characters`);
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
      <div className="auth-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={mode === 'login' ? 'tab active' : 'tab'}
          onClick={() => switchMode('login')}
        >
          Log in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={mode === 'register' ? 'tab active' : 'tab'}
          onClick={() => switchMode('register')}
        >
          Create account
        </button>
      </div>

      <h2>{mode === 'login' ? 'Sign in to your channels' : 'Join Pub-Sub Channels'}</h2>
      <p className="muted">
        {mode === 'login'
          ? 'Sign in to restore your joined channels and live post feed.'
          : 'Create a handle and choose channels to follow right away.'}
      </p>

      <form onSubmit={(e) => void submit(e)} noValidate>
        <label>
          Username <span className="counter">{username.trim().length}/{LIMITS.usernameMax}</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. melih"
            autoComplete="username"
          />
        </label>

        <label>
          Password <span className="counter">min {LIMITS.passwordMin} chars</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          />
        </label>

        {mode === 'register' && (
          <fieldset className="channel-picker">
            <legend>Pick channels to join</legend>
            <div className="topics">
              {TOPICS.map((topic) => (
                <label key={topic} className="channel-chip">
                  <input
                    type="checkbox"
                    checked={selectedTopics.includes(topic)}
                    onChange={() => toggleTopic(topic)}
                  />
                  #{topic}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <button type="submit" disabled={submitting}>
          {submitting ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}
        </button>
      </form>

      {error && <p className="banner banner-error">{error}</p>}
    </section>
  );
}
