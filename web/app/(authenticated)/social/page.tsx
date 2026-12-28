'use client';

import React, { useEffect, useState } from 'react';
import { useUserStore } from '@/stores/userStore';
import { tripsAPI, authAPI } from '@/lib/api';
import type { Trip } from '@/types';

interface TrendItem {
  destination: string;
  title: string;
  platform: string;
  score: number;
  blurb: string;
}

const PLATFORMS = ['TikTok', 'Reddit', 'YouTube', 'Instagram'];

function buildTrends(trips: Trip[]): TrendItem[] {
  const destinations = Array.from(new Set(trips.map((t) => t.city || t.destination)));
  const pool = destinations.length > 0 ? destinations : ['Lisbon', 'Tokyo', 'Mexico City'];
  const angles = [
    { title: 'Hidden gem cafés', blurb: 'Locals are posting about the small cafés tucked off the main streets.' },
    { title: 'Sunset viewpoint', blurb: 'A short walk from the centre — the evening crowd is worth timing around.' },
    { title: 'Street food crawl', blurb: 'A cluster of stalls near the main market is trending this week.' },
    { title: 'Free walking tour', blurb: 'Tip-based walking tours keep coming up in threads about getting your bearings.' },
  ];
  const items: TrendItem[] = [];
  pool.forEach((destination, i) => {
    angles.forEach((angle, j) => {
      items.push({
        destination,
        title: angle.title,
        platform: PLATFORMS[(i + j) % PLATFORMS.length],
        score: 96 - ((i * 7 + j * 11) % 40),
        blurb: angle.blurb,
      });
    });
  });
  return items.sort((a, b) => b.score - a.score);
}

export default function SocialPage() {
  const { user, updateUser } = useUserStore();
  const [trips, setTrips] = useState<Trip[]>([]);
  const [unlocking, setUnlocking] = useState(false);

  const isVoyagerPlus = user?.tier === 'voyager' || user?.tier === 'nomad_pro';

  useEffect(() => {
    if (!isVoyagerPlus) return;
    tripsAPI.list({ limit: 100 }).then((res) => setTrips(res.data.data)).catch(() => {});
  }, [isVoyagerPlus]);

  const unlock = async () => {
    setUnlocking(true);
    try {
      await authAPI.updateProfile({ tier: 'voyager' });
      updateUser({ tier: 'voyager' });
    } finally {
      setUnlocking(false);
    }
  };

  if (!isVoyagerPlus) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="bg-gradient-to-br from-purple-50 to-blue-50 p-8 rounded-lg border-2 border-purple-200 text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">✨ Premium Feature</h2>
          <p className="text-gray-600 mb-6">
            Social Intelligence is available for Voyager+ members. Unlock community insights, trending destinations, and curated travel tips.
          </p>
          <button
            onClick={unlock}
            disabled={unlocking}
            className="bg-purple-600 text-white px-8 py-3 rounded-lg font-medium hover:bg-purple-700 disabled:opacity-50"
          >
            {unlocking ? 'Unlocking...' : 'Try Voyager features'}
          </button>
          <p className="text-xs text-gray-500 mt-3">
            Local demo: unlocks the Voyager tier in this browser only.
          </p>
        </div>
      </div>
    );
  }

  const trends = buildTrends(trips);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">Social Feed</h1>
        <p className="text-gray-600 mt-1">Trending spots and community insights</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {trends.map((item, i) => (
          <div key={i} className="bg-white p-5 rounded-lg shadow">
            <div className="flex justify-between items-start gap-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-gray-500">{item.destination}</p>
                <h3 className="text-lg font-bold text-gray-900 mt-1">{item.title}</h3>
              </div>
              <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-semibold whitespace-nowrap">
                🔥 {item.score}
              </span>
            </div>
            <p className="text-sm text-gray-700 mt-2">{item.blurb}</p>
            <p className="text-xs text-gray-500 mt-3">via {item.platform}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
