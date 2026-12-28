'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { tripsAPI, itineraryAPI, tasksAPI } from '@/lib/api';
import { useTripStore } from '@/stores/tripStore';
import type { Trip, ItineraryDay, Task, TaskCategory } from '@/types';

const CATEGORIES: TaskCategory[] = ['general', 'food', 'landmark', 'culture', 'transport', 'accommodation', 'budget'];

export default function ItineraryPage() {
  const params = useParams();
  const tripId = params.tripId as string;
  const { activeDayIndex, setActiveDayIndex } = useTripStore();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [days, setDays] = useState<ItineraryDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Add-activity form
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('');
  const [newCategory, setNewCategory] = useState<TaskCategory>('general');

  const load = useCallback(async () => {
    try {
      const tripResponse = await tripsAPI.get(tripId);
      const daysResponse = await itineraryAPI.getDays(tripId);
      setTrip(tripResponse.data);
      setDays(daysResponse.data);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Failed to load itinerary');
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep a valid day selected when the list changes
  useEffect(() => {
    if (days.length === 0 && activeDayIndex !== 0) setActiveDayIndex(0);
    else if (days.length > 0 && activeDayIndex >= days.length) setActiveDayIndex(days.length - 1);
  }, [days, activeDayIndex, setActiveDayIndex]);

  const currentDay = days[activeDayIndex];

  const toggleTask = async (task: Task) => {
    const next = !task.isCompleted;
    // Optimistic update
    setDays((prev) =>
      prev.map((d) =>
        d.id !== task.dayId
          ? d
          : { ...d, tasks: d.tasks.map((t) => (t.id === task.id ? { ...t, isCompleted: next } : t)) }
      )
    );
    try {
      await tasksAPI.update(task.id, {
        isCompleted: next,
        completedAt: next ? new Date().toISOString() : null,
      } as Partial<Task>);
    } catch {
      // revert on failure
      setDays((prev) =>
        prev.map((d) =>
          d.id !== task.dayId
            ? d
            : { ...d, tasks: d.tasks.map((t) => (t.id === task.id ? { ...t, isCompleted: !next } : t)) }
        )
      );
    }
  };

  const deleteTask = async (task: Task) => {
    setDays((prev) =>
      prev.map((d) => (d.id !== task.dayId ? d : { ...d, tasks: d.tasks.filter((t) => t.id !== task.id) }))
    );
    try {
      await tasksAPI.delete(task.id);
    } catch {
      load();
    }
  };

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentDay || !newTitle.trim()) return;
    setBusy(true);
    try {
      const res = await tasksAPI.create({
        dayId: currentDay.id,
        title: newTitle.trim(),
        category: newCategory,
        startTime: newTime || undefined,
      });
      setDays((prev) =>
        prev.map((d) => (d.id === currentDay.id ? { ...d, tasks: [...d.tasks, res.data] } : d))
      );
      setNewTitle('');
      setNewTime('');
      setNewCategory('general');
      setShowAdd(false);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Could not add the activity');
    } finally {
      setBusy(false);
    }
  };

  const addDay = async () => {
    setBusy(true);
    try {
      await itineraryAPI.addDay(tripId);
      await load();
      setActiveDayIndex(days.length);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Could not add a day');
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async () => {
    if (!window.confirm('Regenerate the itinerary? Your current activities for this trip will be replaced.')) return;
    setBusy(true);
    try {
      await itineraryAPI.generateItinerary(tripId);
      await load();
      setActiveDayIndex(0);
    } catch (err: any) {
      setError(err.response?.data?.message || err.message || 'Could not generate the itinerary');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="p-6 text-center">Loading itinerary...</div>;
  }

  if (error && !trip) {
    return (
      <div className="p-6 text-center space-y-4">
        <p className="text-red-600">{error || 'Trip not found'}</p>
        <Link href="/trips" className="text-blue-600 hover:underline">← Back to trips</Link>
      </div>
    );
  }

  if (!trip) {
    return <div className="p-6 text-center text-red-600">Trip not found</div>;
  }

  const totalTasks = days.reduce((sum, d) => sum + d.tasks.length, 0);
  const doneTasks = days.reduce((sum, d) => sum + d.tasks.filter((t) => t.isCompleted).length, 0);

  return (
    <div className="p-6 space-y-6">
      {/* Trip Header */}
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="flex justify-between items-start flex-wrap gap-4">
          <div>
            <Link href={`/trips/${trip.id}`} className="text-sm text-blue-600 hover:underline">
              ← Trip details
            </Link>
            <h1 className="text-3xl font-bold text-gray-900 mt-2">{trip.destination}</h1>
            <p className="text-gray-600 mt-2">
              {new Date(trip.startDate).toLocaleDateString()} - {new Date(trip.endDate).toLocaleDateString()}
            </p>
            <div className="mt-4 flex gap-4 items-center flex-wrap">
              <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">
                {trip.durationDays} days
              </span>
              {trip.tripType && (
                <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-sm font-medium capitalize">
                  {trip.tripType}
                </span>
              )}
              <span className="text-sm text-gray-600">
                ✅ {doneTasks} of {totalTasks} activities done
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              href={`/budget/${trip.id}`}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50"
            >
              💰 Budget
            </Link>
            <button
              onClick={regenerate}
              disabled={busy}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              Regenerate
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg">{error}</div>
      )}

      {/* Day Tabs */}
      {days.length > 0 ? (
        <div>
          <div className="bg-white rounded-lg shadow overflow-hidden">
            <div className="flex overflow-x-auto border-b border-gray-200">
              {days.map((day, index) => {
                const dayDate = new Date(`${day.date}T00:00:00`);
                const dayName = dayDate.toLocaleDateString('en-US', { weekday: 'short' });

                return (
                  <button
                    key={day.id}
                    onClick={() => setActiveDayIndex(index)}
                    className={`px-6 py-4 font-medium whitespace-nowrap transition-colors ${
                      activeDayIndex === index
                        ? 'border-b-2 border-blue-600 text-blue-600'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    <div className="text-sm">{dayName}</div>
                    <div className="text-lg font-bold">Day {index + 1}</div>
                  </button>
                );
              })}
            </div>

            {/* Day Details */}
            {currentDay && (
              <div className="p-6">
                <h2 className="text-xl font-bold text-gray-900 mb-1">
                  {new Date(`${currentDay.date}T00:00:00`).toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
                </h2>
                {currentDay.title && (
                  <p className="text-sm text-gray-600 mb-4">{currentDay.title}</p>
                )}

                {currentDay.tasks && currentDay.tasks.length > 0 ? (
                  <div className="space-y-4">
                    {currentDay.tasks.map((task) => (
                      <div
                        key={task.id}
                        className={`border rounded-lg p-4 transition-shadow ${
                          task.isCompleted
                            ? 'border-green-200 bg-green-50'
                            : 'border-gray-200 hover:shadow-md'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              aria-label={`Mark ${task.title} as done`}
                              checked={task.isCompleted || false}
                              onChange={() => toggleTask(task)}
                              className="w-5 h-5 mt-1 text-blue-600 rounded cursor-pointer"
                            />
                            <div>
                              <h3 className={`font-bold text-gray-900 ${task.isCompleted ? 'line-through text-gray-500' : ''}`}>
                                {task.title}
                              </h3>
                              {(task.startTime || task.endTime) && (
                                <p className="text-sm text-gray-600 mt-1">
                                  ⏰ {task.startTime}
                                  {task.endTime ? ` – ${task.endTime}` : ''}
                                </p>
                              )}
                              {task.description && (
                                <p className="text-sm text-gray-700 mt-2">{task.description}</p>
                              )}
                              <div className="mt-2 flex gap-2 flex-wrap items-center">
                                {task.category && (
                                  <span className="inline-block px-2 py-1 text-xs font-medium bg-gray-100 text-gray-700 rounded capitalize">
                                    {task.category}
                                  </span>
                                )}
                                {task.estimatedCost ? (
                                  <span className="text-xs text-gray-600">
                                    est. {task.currency || trip.budgetCurrency} {task.estimatedCost}
                                  </span>
                                ) : null}
                                {task.isCustom && (
                                  <span className="text-xs text-blue-600">added by you</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => deleteTask(task)}
                            aria-label={`Delete ${task.title}`}
                            className="text-gray-400 hover:text-red-600 text-sm"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-gray-600">No activities planned for this day</p>
                )}

                {/* Add activity */}
                <div className="mt-6">
                  {showAdd ? (
                    <form onSubmit={addTask} className="border border-gray-200 rounded-lg p-4 space-y-3 bg-gray-50">
                      <input
                        type="text"
                        value={newTitle}
                        onChange={(e) => setNewTitle(e.target.value)}
                        placeholder="Activity title (e.g. Sushi dinner at Tsukiji)"
                        required
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                      />
                      <div className="flex gap-3 flex-wrap">
                        <input
                          type="time"
                          value={newTime}
                          onChange={(e) => setNewTime(e.target.value)}
                          className="px-3 py-2 border border-gray-300 rounded-lg"
                        />
                        <select
                          value={newCategory}
                          onChange={(e) => setNewCategory(e.target.value as TaskCategory)}
                          className="px-3 py-2 border border-gray-300 rounded-lg bg-white capitalize"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>{c}</option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          disabled={busy || !newTitle.trim()}
                          className="ml-auto bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
                        >
                          Add activity
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowAdd(false)}
                          className="px-4 py-2 border border-gray-300 rounded-lg"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      onClick={() => setShowAdd(true)}
                      className="w-full py-2 border border-dashed border-gray-300 rounded-lg text-blue-600 font-medium hover:bg-gray-50"
                    >
                      + Add activity
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Add Day Button */}
          <div className="text-center mt-4">
            <button
              onClick={addDay}
              disabled={busy}
              className="px-6 py-2 border border-gray-300 rounded-lg font-medium hover:bg-gray-50 disabled:opacity-50"
            >
              + Add Day
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-white p-8 rounded-lg shadow text-center space-y-4">
          <p className="text-gray-600">This trip has no itinerary yet.</p>
          <button
            onClick={regenerate}
            disabled={busy}
            className="bg-blue-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? 'Generating...' : 'Generate itinerary'}
          </button>
        </div>
      )}
    </div>
  );
}
