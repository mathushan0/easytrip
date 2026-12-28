'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { tripsAPI, budgetAPI } from '@/lib/api';
import type { Trip, Expense, ExpenseCategory } from '@/types';

const CATEGORIES: { key: ExpenseCategory; label: string; icon: string }[] = [
  { key: 'food', label: 'Food', icon: '🍜' },
  { key: 'transport', label: 'Transport', icon: '🚇' },
  { key: 'accommodation', label: 'Accommodation', icon: '🏨' },
  { key: 'activities', label: 'Activities', icon: '🎟️' },
  { key: 'shopping', label: 'Shopping', icon: '🛍️' },
  { key: 'other', label: 'Other', icon: '📦' },
];

export default function BudgetPage() {
  const params = useParams();
  const tripId = params.tripId as string;

  const [trip, setTrip] = useState<Trip | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('food');
  const [description, setDescription] = useState('');

  const load = useCallback(async () => {
    try {
      const [tripRes, expRes] = await Promise.all([
        tripsAPI.get(tripId),
        budgetAPI.listExpenses(tripId),
      ]);
      setTrip(tripRes.data);
      setExpenses(expRes.data);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Could not load the budget');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    load();
  }, [load]);

  const addExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = parseFloat(amount);
    if (!value || value <= 0) return;
    setBusy(true);
    try {
      const res = await budgetAPI.addExpense({
        tripId,
        amount: value,
        category,
        description: description.trim() || undefined,
      });
      setExpenses((prev) => [res.data, ...prev]);
      setAmount('');
      setDescription('');
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Could not add the expense');
    } finally {
      setBusy(false);
    }
  };

  const removeExpense = async (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    try {
      await budgetAPI.deleteExpense(id);
    } catch {
      load();
    }
  };

  if (loading) return <div className="p-6 text-center">Loading budget...</div>;
  if (!trip) {
    return (
      <div className="p-6 text-center space-y-4">
        <p className="text-red-600">{error || 'Trip not found'}</p>
        <Link href="/trips" className="text-blue-600 hover:underline">← Back to trips</Link>
      </div>
    );
  }

  const total = expenses.reduce((sum, e) => sum + e.amount, 0);
  const budget = trip.budgetAmount ?? 0;
  const remaining = budget - total;
  const pct = budget > 0 ? Math.min(100, Math.round((total / budget) * 100)) : 0;
  const byCategory = CATEGORIES.map((c) => ({
    ...c,
    total: expenses.filter((e) => e.category === c.key).reduce((s, e) => s + e.amount, 0),
  }));

  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <Link href={`/itinerary/${trip.id}`} className="text-sm text-blue-600 hover:underline">
        ← Back to itinerary
      </Link>

      <div>
        <h1 className="text-3xl font-bold text-gray-900">Budget — {trip.destination}</h1>
        <p className="text-gray-600 mt-1">Track what you have spent against your trip budget</p>
      </div>

      {error && (
        <div className="p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg">{error}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-lg shadow">
          <p className="text-sm text-gray-600">Budget</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">
            {budget > 0 ? `${trip.budgetCurrency} ${budget.toLocaleString()}` : 'Not set'}
          </p>
        </div>
        <div className="bg-white p-5 rounded-lg shadow">
          <p className="text-sm text-gray-600">Spent</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">
            {trip.budgetCurrency} {total.toLocaleString()}
          </p>
        </div>
        <div className="bg-white p-5 rounded-lg shadow">
          <p className="text-sm text-gray-600">Remaining</p>
          <p className={`text-2xl font-bold mt-1 ${remaining < 0 ? 'text-red-600' : 'text-green-600'}`}>
            {trip.budgetCurrency} {remaining.toLocaleString()}
          </p>
        </div>
      </div>

      {budget > 0 && (
        <div className="bg-white p-5 rounded-lg shadow">
          <div className="flex justify-between text-sm text-gray-600 mb-2">
            <span>{pct}% of budget used</span>
            {remaining < 0 && <span className="text-red-600 font-medium">Over budget</span>}
          </div>
          <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${pct >= 100 ? 'bg-red-500' : pct >= 75 ? 'bg-yellow-500' : 'bg-blue-600'}`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}

      <div className="bg-white p-6 rounded-lg shadow grid grid-cols-2 md:grid-cols-3 gap-4">
        {byCategory.map((c) => (
          <div key={c.key} className="border border-gray-100 rounded-lg p-3">
            <p className="text-sm text-gray-600">{c.icon} {c.label}</p>
            <p className="font-bold text-gray-900">{trip.budgetCurrency} {c.total.toLocaleString()}</p>
          </div>
        ))}
      </div>

      {/* Add expense */}
      <form onSubmit={addExpense} className="bg-white p-6 rounded-lg shadow space-y-4">
        <h2 className="text-xl font-bold text-gray-900">Add an expense</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-1">Amount ({trip.budgetCurrency})</label>
            <input
              id="amount"
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              placeholder="25"
            />
          </div>
          <div>
            <label htmlFor="category" className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">Description</label>
            <input
              id="description"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg"
              placeholder="Ramen lunch"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={busy || !amount}
          className="bg-blue-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {busy ? 'Adding...' : 'Add expense'}
        </button>
      </form>

      {/* Expense list */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h2 className="text-xl font-bold text-gray-900 mb-4">Expenses</h2>
        {expenses.length === 0 ? (
          <p className="text-gray-600">No expenses logged yet.</p>
        ) : (
          <ul className="divide-y divide-gray-100">
            {expenses.map((e) => {
              const cat = CATEGORIES.find((c) => c.key === e.category);
              return (
                <li key={e.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-medium text-gray-900">
                      {cat?.icon} {e.description || cat?.label}
                    </p>
                    <p className="text-xs text-gray-500">
                      {new Date(e.loggedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-semibold">{e.currency} {e.amount.toLocaleString()}</span>
                    <button
                      onClick={() => removeExpense(e.id)}
                      aria-label="Delete expense"
                      className="text-gray-400 hover:text-red-600"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
