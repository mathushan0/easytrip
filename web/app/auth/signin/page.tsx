'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authAPI, setToken, LOCAL_MODE } from '@/lib/api';
import { useUserStore } from '@/stores/userStore';

export default function SignInPage() {
  const router = useRouter();
  const { setUser, setAuthTokens } = useUserStore();
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const finishSignIn = (token: string, user: any) => {
    setToken(token);
    setAuthTokens(token, '');
    setUser(user);
    router.push(user.profileSetupDone ? '/' : '/auth/profile-setup');
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await authAPI.signInWithEmail({ email });
      if (LOCAL_MODE) {
        // Local mode signs in straight away — no OTP server to send a code from.
        const { token, user } = response.data as any;
        finishSignIn(token, user);
        return;
      }
      setStep('otp');
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await authAPI.signInWithEmail({ email, otp });
      const { token, user } = response.data as any;
      finishSignIn(token, user);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('Google sign-in is not available yet — use email below.');
  };

  const handleAppleSignIn = async () => {
    setError('Apple sign-in is not available yet — use email below.');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-blue-600 mb-2">✈️ EasyTrip</h1>
          <p className="text-gray-600">Plan your perfect journey</p>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-100 border border-red-400 text-red-700 rounded">
            {error}
          </div>
        )}

        {step === 'email' ? (
          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="you@example.com"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Signing in...' : LOCAL_MODE ? 'Continue' : 'Send OTP'}
            </button>
            {LOCAL_MODE && (
              <p className="text-xs text-gray-500 text-center">
                Local demo mode: your data is saved in this browser only.
              </p>
            )}
          </form>
        ) : (
          <form onSubmit={handleOtpSubmit} className="space-y-4">
            <div>
              <label htmlFor="otp" className="block text-sm font-medium text-gray-700 mb-1">
                One-Time Password
              </label>
              <input
                id="otp"
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                required
                maxLength={6}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-center text-2xl tracking-widest"
                placeholder="000000"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
            >
              {loading ? 'Verifying...' : 'Verify & Sign In'}
            </button>
            <button
              type="button"
              onClick={() => setStep('email')}
              className="w-full text-gray-600 text-sm hover:text-gray-900"
            >
              Change email
            </button>
          </form>
        )}

        <div className="my-6 border-t border-gray-300"></div>

        <div className="space-y-3">
          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full border border-gray-300 py-2 rounded-lg font-medium hover:bg-gray-50 flex items-center justify-center gap-2"
          >
            🔵 Continue with Google
          </button>
          <button
            onClick={handleAppleSignIn}
            disabled={loading}
            className="w-full border border-gray-300 py-2 rounded-lg font-medium hover:bg-gray-50 flex items-center justify-center gap-2"
          >
            🍎 Continue with Apple
          </button>
        </div>

        <div className="mt-6 text-center text-sm text-gray-600">
          <p>
            New here?{' '}
            <Link href="/auth/signup" className="text-blue-600 hover:underline">
              Create an account
            </Link>
          </p>
          <p className="mt-2">
            By signing in, you agree to our{' '}
            <Link href="/terms" className="text-blue-600 hover:underline">
              Terms
            </Link>
            {' '}and{' '}
            <Link href="/privacy" className="text-blue-600 hover:underline">
              Privacy Policy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
