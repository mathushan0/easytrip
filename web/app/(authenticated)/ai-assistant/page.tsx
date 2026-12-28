'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useUserStore } from '@/stores/userStore';
import { tripsAPI, itineraryAPI, budgetAPI, authAPI } from '@/lib/api';
import type { Trip, ItineraryDay, Expense } from '@/types';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

export default function AIAssistantPage() {
  const { user, updateUser } = useUserStore();
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', text: 'Ask me about your trips — today’s plan, your budget, or what to do next.' },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [unlocking, setUnlocking] = useState(false);

  const isProMember = user?.tier === 'nomad_pro';

  const unlock = async () => {
    setUnlocking(true);
    try {
      await authAPI.updateProfile({ tier: 'nomad_pro' });
      updateUser({ tier: 'nomad_pro' });
    } finally {
      setUnlocking(false);
    }
  };

  const ask = async (question: string) => {
    if (!question.trim()) return;
    setMessages((m) => [...m, { role: 'user', text: question.trim() }]);
    setInput('');
    setBusy(true);
    try {
      const tripsRes = await tripsAPI.list({ limit: 10 });
      const trips: Trip[] = tripsRes.data.data;
      let reply: string;

      if (trips.length === 0) {
        reply = 'You have no trips yet. Create one and I can help you plan the days out.';
      } else {
        const q = question.toLowerCase();
        const trip = trips.find((t) => q.includes((t.city || t.destination).toLowerCase())) || trips[0];
        const daysRes = await itineraryAPI.getDays(trip.id);
        const days: ItineraryDay[] = daysRes.data;
        const expRes = await budgetAPI.listExpenses(trip.id);
        const expenses: Expense[] = expRes.data;
        const spent = expenses.reduce((s, e) => s + e.amount, 0);

        if (q.includes('budget') || q.includes('spend') || q.includes('money')) {
          const budget = trip.budgetAmount ?? 0;
          reply = budget > 0
            ? `For ${trip.destination} you have spent ${trip.budgetCurrency} ${spent.toLocaleString()} of ${trip.budgetCurrency} ${budget.toLocaleString()}. ${budget - spent >= 0 ? `${trip.budgetCurrency} ${(budget - spent).toLocaleString()} left.` : `You are ${trip.budgetCurrency} ${(spent - budget).toLocaleString()} over budget.`}`
            : `No budget is set for ${trip.destination}. You have logged ${trip.budgetCurrency} ${spent.toLocaleString()} in expenses.`;
        } else if (q.includes('today') || q.includes('next') || q.includes('plan') || q.includes('do')) {
          const nextTask = days.flatMap((d) => d.tasks).find((t) => !t.isCompleted);
          const dayWithNext = days.find((d) => d.tasks.some((t) => !t.isCompleted));
          reply = nextTask && dayWithNext
            ? `Next up in ${trip.destination}: ${nextTask.title}${nextTask.startTime ? ` at ${nextTask.startTime}` : ''} on ${new Date(`${dayWithNext.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}. You have ${days.flatMap((d) => d.tasks).filter((t) => !t.isCompleted).length} activities left.`
            : `Everything on your ${trip.destination} itinerary is done. 🎉`;
        } else {
          reply = `${trip.destination}: ${trip.durationDays} days, ${new Date(trip.startDate).toLocaleDateString()} – ${new Date(trip.endDate).toLocaleDateString()}. ${days.length} day${days.length === 1 ? '' : 's'} planned, ${days.reduce((s, d) => s + d.tasks.filter((t) => t.isCompleted).length, 0)} of ${days.reduce((s, d) => s + d.tasks.length, 0)} activities done.`;
        }
      }
      setMessages((m) => [...m, { role: 'assistant', text: reply }]);
    } catch (err: any) {
      setMessages((m) => [...m, { role: 'assistant', text: 'Something went wrong while looking at your trips.' }]);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await ask(input);
  };

  const suggestions = useMemo(
    () => ['What should I do next?', 'How is my budget doing?', 'Summarise my trip'],
    []
  );

  if (!isProMember) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div className="bg-gradient-to-br from-blue-50 to-cyan-50 p-8 rounded-lg border-2 border-blue-200 text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">🤖 Pro Feature</h2>
          <p className="text-gray-600 mb-6">
            AI Assistant is available for Nomad Pro members. Unlock personalized travel recommendations, real-time disruption alerts, and smart itinerary optimization.
          </p>
          <button
            onClick={unlock}
            disabled={unlocking}
            className="bg-blue-600 text-white px-8 py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {unlocking ? 'Unlocking...' : 'Try Nomad Pro features'}
          </button>
          <p className="text-xs text-gray-500 mt-3">
            Local demo: unlocks the Nomad Pro tier in this browser only.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold text-gray-900">AI Travel Assistant</h1>
        <p className="text-gray-600 mt-1">Ask about your trips, itinerary and budget</p>
      </div>

      <div className="bg-white rounded-lg shadow p-4 space-y-3 h-96 overflow-y-auto">
        {messages.map((m, i) => (
          <div
            key={i}
            className={`max-w-[80%] px-4 py-2 rounded-lg text-sm ${
              m.role === 'user'
                ? 'bg-blue-600 text-white ml-auto'
                : 'bg-gray-100 text-gray-800'
            }`}
          >
            {m.text}
          </div>
        ))}
        {busy && <p className="text-sm text-gray-500">Thinking...</p>}
      </div>

      <div className="flex gap-2 flex-wrap">
        {suggestions.map((s) => (
          <button
            key={s}
            onClick={() => ask(s)}
            className="px-3 py-1 border border-gray-300 rounded-full text-sm hover:bg-gray-50"
          >
            {s}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask your travel assistant..."
          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="bg-blue-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          Send
        </button>
      </form>

      <p className="text-xs text-gray-500">
        Answers are generated locally from your trips. <Link href="/trips" className="text-blue-600 hover:underline">View trips →</Link>
      </p>
    </div>
  );
}
