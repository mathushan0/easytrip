'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { tripsAPI, itineraryAPI } from '@/lib/api';
import type { Trip, ItineraryDay, TripStatus } from '@/types';

export default function TripDetailPage() {
  const params = useParams();
  const router = useRouter();
  const tripId = params.tripId as string;

  const [trip, setTrip] = useState<Trip | null>(null);
  const [days, setDays] = useState<ItineraryDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [tripRes, daysRes] = await Promise.all([
        tripsAPI.get(tripId),
        itineraryAPI.getDays(tripId),
      ]);
      setTrip(tripRes.data);
      setDays(daysRes.data);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Trip not found');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (status: TripStatus) => {
    if (!trip) return;
    setBusy(true);
    try {
      const res = await tripsAPI.update(trip.id, { status } as Partial<Trip>);
      setTrip(res.data);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Could not update the trip');
    } finally {
      setBusy(false);
    }
  };

  const deleteTrip = async () => {
    if (!trip) return;
    if (!window.confirm(`Delete "${trip.destination}" and its itinerary? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await tripsAPI.delete(trip.id);
      router.push('/trips');
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Could not delete the trip');
      setBusy(false);
    }
  };

  if (loading) return <div className="p-6 text-center">Loading trip...</div>;

  if (!trip) {
    return (
      <div className="p-6 text-center space-y-4">
        <p className="text-red-600">{error || 'Trip not found'}</p>
        <Link href="/trips" className="text-blue-600 hover:underline">← Back to trips</Link>
      </div>
    );
  }

  const totalTasks = days.reduce((sum, d) => sum + d.tasks.length, 0);
  const doneTasks = days.reduce((sum, d) => sum + d.tasks.filter((t) => t.isCompleted).length, 0);

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <Link href="/trips" className="text-sm text-blue-600 hover:underline">← All trips</Link>

      {error && (
        <div className="p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg">{error}</div>
      )}

      <div className="bg-white p-6 rounded-lg shadow">
        <div className="flex justify-between items-start flex-wrap gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">{trip.destination}</h1>
            <p className="text-gray-600 mt-2">
              {new Date(trip.startDate).toLocaleDateString()} - {new Date(trip.endDate).toLocaleDateString()}
            </p>
            <div className="mt-4 flex gap-3 flex-wrap">
              <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                {trip.durationDays} days
              </span>
              {trip.tripType && (
                <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm font-medium capitalize">
                  {trip.tripType}
                </span>
              )}
              {trip.travelPreferences?.pace && (
                <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm font-medium capitalize">
                  {trip.travelPreferences.pace} pace
                </span>
              )}
              <span className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${
                trip.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
              }`}>
                {trip.status}
              </span>
            </div>
          </div>
          <Link
            href={`/itinerary/${trip.id}`}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 font-medium"
          >
            Open itinerary →
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-lg shadow">
          <p className="text-sm text-gray-600">Budget</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {trip.budgetAmount ? `${trip.budgetCurrency} ${trip.budgetAmount.toLocaleString()}` : 'Not set'}
          </p>
          <Link href={`/budget/${trip.id}`} className="text-sm text-blue-600 hover:underline mt-2 inline-block">
            Track spending →
          </Link>
        </div>
        <div className="bg-white p-5 rounded-lg shadow">
          <p className="text-sm text-gray-600">Itinerary</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{days.length} days</p>
          <p className="text-sm text-gray-600 mt-1">{doneTasks} / {totalTasks} activities done</p>
        </div>
        <div className="bg-white p-5 rounded-lg shadow">
          <p className="text-sm text-gray-600">Interests</p>
          <p className="text-sm text-gray-800 mt-2">
            {trip.travelPreferences?.interests?.length
              ? trip.travelPreferences.interests.join(', ')
              : 'None selected'}
          </p>
          {trip.travelPreferences?.dietary?.length ? (
            <p className="text-xs text-gray-600 mt-1">
              Dietary: {trip.travelPreferences.dietary.join(', ')}
            </p>
          ) : null}
        </div>
      </div>

      <div className="bg-white p-6 rounded-lg shadow space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Trip actions</h2>
        <div className="flex gap-3 flex-wrap">
          {trip.status !== 'active' && (
            <button
              onClick={() => setStatus('active')}
              disabled={busy}
              className="px-4 py-2 bg-green-600 text-white rounded-lg font-medium hover:bg-green-700 disabled:opacity-50"
            >
              Mark as active
            </button>
          )}
          {trip.status !== 'archived' && (
            <button
              onClick={() => setStatus('archived')}
              disabled={busy}
              className="px-4 py-2 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              Archive trip
            </button>
          )}
          <button
            onClick={deleteTrip}
            disabled={busy}
            className="px-4 py-2 bg-red-600 text-white rounded-lg font-medium hover:bg-red-700 disabled:opacity-50 ml-auto"
          >
            Delete trip
          </button>
        </div>
      </div>
    </div>
  );
}
