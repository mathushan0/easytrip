// ─────────────────────────────────────────────────────────────────────────────
// LOCAL DATA LAYER
//
// EasyTrip's API server needs Postgres, Redis and several paid API keys. When
// NEXT_PUBLIC_API_URL is not configured the web app runs against this
// browser-local store instead, so every screen works end-to-end without a
// backend. Data lives in localStorage under one key.
//
// It mirrors the shapes the API client returns ({ data: ... }) so pages do not
// need to know which backend they are talking to.
// ─────────────────────────────────────────────────────────────────────────────

import type {
  CreateTripPayload,
  Expense,
  ExpenseCategory,
  ItineraryDay,
  Task,
  TaskCategory,
  Trip,
  TravelPreferences,
  User,
} from '@/types';

const DB_KEY = 'easytrip:localdb:v1';
const SESSION_KEY = 'easytrip:localuser';

interface LocalDb {
  users: User[];
  trips: Trip[];
  days: ItineraryDay[];
  tasks: Task[];
  expenses: Expense[];
}

const EMPTY_DB: LocalDb = { users: [], trips: [], days: [], tasks: [], expenses: [] };

// ─── Storage helpers ─────────────────────────────────────────────────────────

function hasWindow(): boolean {
  return typeof window !== 'undefined';
}

function readDb(): LocalDb {
  if (!hasWindow()) return { ...EMPTY_DB };
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return { ...EMPTY_DB };
    const parsed = JSON.parse(raw) as Partial<LocalDb>;
    return {
      users: parsed.users ?? [],
      trips: parsed.trips ?? [],
      days: parsed.days ?? [],
      tasks: parsed.tasks ?? [],
      expenses: parsed.expenses ?? [],
    };
  } catch {
    return { ...EMPTY_DB };
  }
}

function writeDb(db: LocalDb): void {
  if (!hasWindow()) return;
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function currentUserId(): string | null {
  if (!hasWindow()) return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as { id: string }).id : null;
  } catch {
    return null;
  }
}

// ─── Auth ────────────────────────────────────────────────────────────────────

export function localSignIn(email: string): { token: string; user: User } {
  const db = readDb();
  const normalised = email.trim().toLowerCase();
  let user = db.users.find((u) => u.email.toLowerCase() === normalised);

  if (!user) {
    const now = nowIso();
    user = {
      id: uid('usr'),
      email: normalised,
      displayName: null,
      avatarUrl: null,
      tier: 'explorer',
      tierSource: null,
      tierExpiresAt: null,
      preferredCurrency: 'USD',
      preferredLanguage: 'en',
      profileSetupDone: false,
      theme: 'bubbly',
      categoryColours: null,
      totalTrips: 0,
      totalDays: 0,
      totalTasksCompleted: 0,
      countriesVisited: [],
      referralCode: null,
      referredBy: null,
      createdAt: now,
      updatedAt: now,
    };
    db.users.push(user);
    writeDb(db);
  }

  if (hasWindow()) localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  return { token: `local.${user.id}`, user };
}

export function localSignOut(): void {
  if (hasWindow()) localStorage.removeItem(SESSION_KEY);
}

export function localGetUser(): User | null {
  const raw = hasWindow() ? localStorage.getItem(SESSION_KEY) : null;
  if (!raw) return null;
  try {
    const stored = JSON.parse(raw) as User;
    const db = readDb();
    return db.users.find((u) => u.id === stored.id) ?? stored;
  } catch {
    return null;
  }
}

export function localUpdateUser(userId: string, patch: Partial<User>): User {
  const db = readDb();
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) throw new Error('User not found');
  const updated = { ...db.users[idx], ...patch, updatedAt: nowIso() };
  db.users[idx] = updated;
  writeDb(db);
  if (hasWindow()) localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  return updated;
}

function syncUserStats(db: LocalDb, userId: string): void {
  const idx = db.users.findIndex((u) => u.id === userId);
  if (idx === -1) return;
  const trips = db.trips.filter((t) => t.userId === userId && t.status !== 'archived');
  const countries = new Set(trips.map((t) => t.countryCode).filter(Boolean));
  db.users[idx] = {
    ...db.users[idx],
    totalTrips: trips.length,
    totalDays: trips.reduce((sum, t) => sum + t.durationDays, 0),
    totalTasksCompleted: db.tasks.filter((t) => t.tripId && t.isCompleted).length,
    countriesVisited: Array.from(countries),
    updatedAt: nowIso(),
  };
  if (hasWindow()) localStorage.setItem(SESSION_KEY, JSON.stringify(db.users[idx]));
}

// ─── Destination parsing ─────────────────────────────────────────────────────

const COUNTRY_CODES: Record<string, string> = {
  japan: 'JP', france: 'FR', italy: 'IT', spain: 'ES', germany: 'DE', portugal: 'PT',
  'united kingdom': 'GB', uk: 'GB', england: 'GB', scotland: 'GB', ireland: 'IE',
  'united states': 'US', usa: 'US', canada: 'CA', mexico: 'MX', brazil: 'BR',
  argentina: 'AR', peru: 'PE', chile: 'CL', colombia: 'CO', australia: 'AU',
  'new zealand': 'NZ', thailand: 'TH', vietnam: 'VN', indonesia: 'ID', malaysia: 'MY',
  singapore: 'SG', china: 'CN', 'south korea': 'KR', korea: 'KR', india: 'IN',
  'sri lanka': 'LK', nepal: 'NP', turkey: 'TR', greece: 'GR', netherlands: 'NL',
  belgium: 'BE', switzerland: 'CH', austria: 'AT', sweden: 'SE', norway: 'NO',
  denmark: 'DK', finland: 'FI', iceland: 'IS', poland: 'PL', czechia: 'CZ',
  'czech republic': 'CZ', hungary: 'HU', croatia: 'HR', morocco: 'MA', egypt: 'EG',
  'south africa': 'ZA', kenya: 'KE', uae: 'AE', 'united arab emirates': 'AE',
  israel: 'IL', jordan: 'JO', qatar: 'QA', philippines: 'PH', taiwan: 'TW',
  cambodia: 'KH', laos: 'LA', myanmar: 'MM', maldives: 'MV', georgia: 'GE',
  russia: 'RU', ukraine: 'UA', romania: 'RO', bulgaria: 'BG', serbia: 'RS',
};

function parseDestination(raw: string): { destination: string; city: string | null; countryCode: string } {
  const destination = raw.trim();
  const parts = destination.split(',').map((p) => p.trim()).filter(Boolean);
  const city = parts.length > 1 ? parts[0] : null;
  const country = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  const code = COUNTRY_CODES[country.toLowerCase()] ?? '';
  return { destination, city, countryCode: code };
}

function daysBetween(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00`);
  const e = new Date(`${end}T00:00:00`);
  const diff = Math.round((e.getTime() - s.getTime()) / 86_400_000);
  return Math.max(1, diff + 1);
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

// ─── Itinerary generator ─────────────────────────────────────────────────────
// A template-based planner: it uses the trip's dates, pace, trip type and
// interests to build a sensible day-by-day plan that the traveller can edit.

interface ActivityTemplate {
  title: (city: string) => string;
  description: (city: string) => string;
  category: TaskCategory;
  time: string;
  duration: number;
  interest?: string;
}

const MORNING_MAIN: ActivityTemplate[] = [
  { title: (c) => `${c} old town walking tour`, description: (c) => `Wander the historic core of ${c} and get your bearings.`, category: 'culture', time: '09:30', duration: 90, interest: 'Culture' },
  { title: (c) => `${c} city highlights walk`, description: (c) => `A self-guided loop past the main squares and landmarks of ${c}.`, category: 'landmark', time: '09:30', duration: 90, interest: 'History' },
  { title: (c) => `${c} green escape`, description: (c) => `A morning walk through ${c}'s best-loved park or garden.`, category: 'landmark', time: '09:30', duration: 75, interest: 'Nature' },
  { title: (c) => `${c} museum morning`, description: (c) => `Visit the standout museum of ${c} while it is quiet.`, category: 'culture', time: '09:30', duration: 105, interest: 'Art' },
  { title: (c) => `${c} waterfront wander`, description: (c) => `Walk the waterfront and take in the view.`, category: 'landmark', time: '09:30', duration: 80, interest: 'Beach' },
  { title: (c) => `${c} adventure start`, description: (c) => `An active morning out — book ahead for tours or hire gear.`, category: 'landmark', time: '09:30', duration: 120, interest: 'Adventure' },
  { title: (c) => `${c} market & shops`, description: (c) => `Browse ${c}'s best market streets and local shops.`, category: 'general', time: '09:30', duration: 90, interest: 'Shopping' },
];

const AFTERNOON_MAIN: ActivityTemplate[] = [
  { title: (c) => `${c} neighbourhood explore`, description: (c) => `Pick a neighbourhood and wander without a plan.`, category: 'culture', time: '14:30', duration: 100, interest: 'Culture' },
  { title: (c) => `${c} landmark visit`, description: (c) => `Tick off ${c}'s most famous sight — go late afternoon for shorter queues.`, category: 'landmark', time: '14:30', duration: 100, interest: 'History' },
  { title: (c) => `${c} viewpoint`, description: (c) => `Head up for the best view over ${c}.`, category: 'landmark', time: '14:30', duration: 80, interest: 'Nature' },
  { title: (c) => `${c} art space`, description: (c) => `Gallery hop through ${c}'s creative quarter.`, category: 'culture', time: '14:30', duration: 90, interest: 'Art' },
  { title: (c) => `${c} beach afternoon`, description: (c) => `Make the most of the beach and the water.`, category: 'general', time: '14:30', duration: 120, interest: 'Beach' },
  { title: (c) => `${c} activity time`, description: (c) => `An afternoon outdoors — hikes, bikes or water sports.`, category: 'landmark', time: '14:30', duration: 120, interest: 'Adventure' },
  { title: (c) => `${c} shopping district`, description: (c) => `Hit the main shopping streets and pick up gifts.`, category: 'general', time: '14:30', duration: 90, interest: 'Shopping' },
];

function pickTemplate(
  templates: ActivityTemplate[],
  interests: string[],
  dayIndex: number,
  fallbackIndex: number
): ActivityTemplate {
  const matched = templates.filter((t) => t.interest && interests.includes(t.interest));
  const pool = matched.length > 0 ? matched : [templates[fallbackIndex % templates.length]];
  return pool[dayIndex % pool.length];
}

function buildDayTasks(
  trip: Trip,
  dayId: string,
  dayIndex: number,
  interests: string[],
  pace: 'relaxed' | 'balanced' | 'packed',
  dailyBudget: number | null
): Omit<Task, 'id' | 'createdAt' | 'updatedAt'>[] {
  const city = trip.city || trip.destination;
  const currency = trip.budgetCurrency;
  const prefs: { title: string; description: string; category: TaskCategory; start: string; end: string; duration: number; cost: number | null }[] = [];

  // Breakfast
  prefs.push({
    title: `Breakfast near ${city} centre`,
    description: 'Start the day with a local breakfast spot.',
    category: 'food',
    start: '08:30',
    end: '09:15',
    duration: 45,
    cost: dailyBudget ? Math.round(dailyBudget * 0.08) : null,
  });

  // Morning main activity
  const morning = pickTemplate(MORNING_MAIN, interests, dayIndex, dayIndex);
  prefs.push({
    title: morning.title(city),
    description: morning.description(city),
    category: morning.category,
    start: morning.time,
    end: shiftTime(morning.time, morning.duration),
    duration: morning.duration,
    cost: null,
  });

  // Lunch
  prefs.push({
    title: `Lunch — local kitchen in ${city}`,
    description: 'Pick a spot with a good local menu. Keep it close to the morning activity.',
    category: 'food',
    start: '12:00',
    end: '13:00',
    duration: 60,
    cost: dailyBudget ? Math.round(dailyBudget * 0.15) : null,
  });

  // Afternoon activity
  const afternoon = pickTemplate(AFTERNOON_MAIN, interests, dayIndex + 1, dayIndex + 1);
  prefs.push({
    title: afternoon.title(city),
    description: afternoon.description(city),
    category: afternoon.category,
    start: afternoon.time,
    end: shiftTime(afternoon.time, afternoon.duration),
    duration: afternoon.duration,
    cost: null,
  });

  // Dinner
  prefs.push({
    title: `Dinner in ${city}`,
    description: 'Book ahead if it is somewhere popular.',
    category: 'food',
    start: '19:00',
    end: '20:15',
    duration: 75,
    cost: dailyBudget ? Math.round(dailyBudget * 0.2) : null,
  });

  if (pace !== 'relaxed') {
    prefs.push({
      title: `Evening stroll through ${city}`,
      description: 'Wind down with a walk and a nightcap.',
      category: 'general',
      start: '20:30',
      end: '21:15',
      duration: 45,
      cost: null,
    });
  }

  if (pace === 'packed') {
    prefs.push({
      title: `Extra stop in ${city}`,
      description: 'A bonus activity for a full day — swap it in if you have energy.',
      category: 'landmark',
      start: '15:45',
      end: '17:00',
      duration: 75,
      cost: null,
    });
  }

  return prefs.map((p, i) => ({
    dayId,
    tripId: trip.id,
    position: i,
    title: p.title,
    description: p.description,
    category: p.category,
    startTime: p.start,
    endTime: p.end,
    durationMinutes: p.duration,
    venueId: null,
    venue: null,
    isCompleted: false,
    completedAt: null,
    isCustom: false,
    travelTimeToNextMinutes: 15,
    transportMode: 'walk',
    estimatedCost: p.cost,
    actualCost: null,
    currency,
    tips: null,
  }));
}

function shiftTime(time: string, minutes: number): string {
  const [h, m] = time.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

// ─── Trips ───────────────────────────────────────────────────────────────────

export function localListTrips(): { data: Trip[]; total: number } {
  const userId = currentUserId();
  const db = readDb();
  const trips = db.trips
    .filter((t) => t.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { data: trips, total: trips.length };
}

export function localGetTrip(tripId: string): Trip {
  const db = readDb();
  const trip = db.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Trip not found');
  return trip;
}

export function localCreateTrip(payload: CreateTripPayload): Trip {
  const userId = currentUserId();
  if (!userId) throw new Error('Not signed in');

  const db = readDb();
  const { destination, city, countryCode } = parseDestination(payload.destination);
  if (!destination || !payload.startDate || !payload.endDate) {
    throw new Error('Destination and dates are required');
  }
  if (payload.endDate < payload.startDate) {
    throw new Error('The end date cannot be before the start date');
  }

  const now = nowIso();
  const durationDays = daysBetween(payload.startDate, payload.endDate);
  const travelPreferences: TravelPreferences = {
    dietary: payload.dietary ?? [],
    pace: payload.travelPace ?? 'balanced',
    interests: payload.interests ?? [],
    tripType: payload.tripType ?? 'solo',
  };

  const trip: Trip = {
    id: uid('trip'),
    userId,
    destination,
    countryCode,
    city,
    destinationLat: null,
    destinationLng: null,
    startDate: payload.startDate,
    endDate: payload.endDate,
    durationDays,
    timezone: 'UTC',
    budgetAmount: payload.budgetAmount && payload.budgetAmount > 0 ? payload.budgetAmount : null,
    budgetCurrency: payload.budgetCurrency || 'USD',
    tripType: travelPreferences.tripType,
    travelPreferences,
    aiModelUsed: null,
    generationPromptVersion: null,
    destinationConfidence: null,
    status: 'active',
    shareToken: null,
    isShared: false,
    coverPhotoUrl: null,
    createdAt: now,
    updatedAt: now,
  };

  db.trips.push(trip);
  syncUserStats(db, userId);
  writeDb(db);
  return trip;
}

export function localUpdateTrip(tripId: string, patch: Partial<Trip>): Trip {
  const db = readDb();
  const idx = db.trips.findIndex((t) => t.id === tripId);
  if (idx === -1) throw new Error('Trip not found');
  const merged = { ...db.trips[idx], ...patch, updatedAt: nowIso() };
  merged.durationDays = daysBetween(merged.startDate, merged.endDate);
  db.trips[idx] = merged;
  writeDb(db);
  return merged;
}

export function localDeleteTrip(tripId: string): void {
  const db = readDb();
  const dayIds = db.days.filter((d) => d.tripId === tripId).map((d) => d.id);
  db.trips = db.trips.filter((t) => t.id !== tripId);
  db.days = db.days.filter((d) => d.tripId !== tripId);
  db.tasks = db.tasks.filter((t) => t.tripId !== tripId && !dayIds.includes(t.dayId));
  db.expenses = db.expenses.filter((e) => e.tripId !== tripId);
  if (currentUserId()) syncUserStats(db, currentUserId() as string);
  writeDb(db);
}

// ─── Itinerary ───────────────────────────────────────────────────────────────

export function localGetDays(tripId: string): ItineraryDay[] {
  const db = readDb();
  return db.days
    .filter((d) => d.tripId === tripId)
    .sort((a, b) => a.dayNumber - b.dayNumber)
    .map((d) => ({
      ...d,
      tasks: db.tasks
        .filter((t) => t.dayId === d.id)
        .sort((a, b) => a.position - b.position),
    }));
}

function generateDaysForTrip(db: LocalDb, trip: Trip): void {
  // Replace any existing itinerary for the trip
  const oldDayIds = db.days.filter((d) => d.tripId === trip.id).map((d) => d.id);
  db.days = db.days.filter((d) => d.tripId !== trip.id);
  db.tasks = db.tasks.filter((t) => t.tripId !== trip.id && !oldDayIds.includes(t.dayId));

  const prefs = trip.travelPreferences;
  const interests = prefs?.interests ?? [];
  const pace = prefs?.pace ?? 'balanced';
  const dailyBudget = trip.budgetAmount ? trip.budgetAmount / trip.durationDays : null;

  for (let i = 0; i < trip.durationDays; i++) {
    const now = nowIso();
    const dayId = uid('day');
    const day: ItineraryDay = {
      id: dayId,
      tripId: trip.id,
      dayNumber: i + 1,
      date: addDays(trip.startDate, i),
      title: i === 0 ? `Arrival & first look at ${trip.city || trip.destination}` : `Day ${i + 1} in ${trip.city || trip.destination}`,
      summary: null,
      weatherSnapshot: null,
      tasks: [],
      createdAt: now,
      updatedAt: now,
    };
    db.days.push(day);

    const taskBodies = buildDayTasks(trip, dayId, i, interests, pace, dailyBudget);
    for (const body of taskBodies) {
      db.tasks.push({ ...body, id: uid('task'), createdAt: nowIso(), updatedAt: nowIso() });
    }
  }
}

export function localGenerateItinerary(tripId: string): Trip {
  const db = readDb();
  const trip = db.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Trip not found');
  generateDaysForTrip(db, trip);
  writeDb(db);
  return trip;
}

export function localAddDay(tripId: string): ItineraryDay {
  const db = readDb();
  const trip = db.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Trip not found');
  const existing = db.days.filter((d) => d.tripId === tripId);
  const dayNumber = existing.length + 1;
  const now = nowIso();
  const day: ItineraryDay = {
    id: uid('day'),
    tripId,
    dayNumber,
    date: addDays(trip.startDate, dayNumber - 1),
    title: `Day ${dayNumber} in ${trip.city || trip.destination}`,
    summary: null,
    weatherSnapshot: null,
    tasks: [],
    createdAt: now,
    updatedAt: now,
  };
  db.days.push(day);
  if (day.date > trip.endDate) {
    trip.endDate = day.date;
    trip.durationDays = daysBetween(trip.startDate, trip.endDate);
    trip.updatedAt = now;
  }
  writeDb(db);
  return day;
}

export function localDeleteDay(dayId: string): void {
  const db = readDb();
  const day = db.days.find((d) => d.id === dayId);
  if (!day) return;
  db.days = db.days.filter((d) => d.id !== dayId);
  db.tasks = db.tasks.filter((t) => t.dayId !== dayId);
  const trip = db.trips.find((t) => t.id === day.tripId);
  if (trip) {
    const remaining = db.days.filter((d) => d.tripId === trip.id).sort((a, b) => a.dayNumber - b.dayNumber);
    remaining.forEach((d, i) => { d.dayNumber = i + 1; });
    if (remaining.length > 0) {
      trip.endDate = remaining[remaining.length - 1].date;
      trip.durationDays = remaining.length;
      trip.updatedAt = nowIso();
    }
  }
  writeDb(db);
}

// ─── Tasks ───────────────────────────────────────────────────────────────────

export interface CreateTaskInput {
  dayId: string;
  title: string;
  description?: string;
  category?: TaskCategory;
  startTime?: string;
  endTime?: string;
  estimatedCost?: number;
}

export function localCreateTask(input: CreateTaskInput): Task {
  const db = readDb();
  const day = db.days.find((d) => d.id === input.dayId);
  if (!day) throw new Error('Day not found');
  const trip = db.trips.find((t) => t.id === day.tripId);
  const now = nowIso();
  const position = db.tasks.filter((t) => t.dayId === input.dayId).length;
  const task: Task = {
    id: uid('task'),
    dayId: input.dayId,
    tripId: day.tripId,
    position,
    title: input.title,
    description: input.description ?? null,
    category: input.category ?? 'general',
    startTime: input.startTime ?? null,
    endTime: input.endTime ?? null,
    durationMinutes: null,
    venueId: null,
    venue: null,
    isCompleted: false,
    completedAt: null,
    isCustom: true,
    travelTimeToNextMinutes: null,
    transportMode: null,
    estimatedCost: input.estimatedCost ?? null,
    actualCost: null,
    currency: trip?.budgetCurrency ?? 'USD',
    tips: null,
    createdAt: now,
    updatedAt: now,
  };
  db.tasks.push(task);
  writeDb(db);
  return task;
}

export function localUpdateTask(taskId: string, patch: Partial<Task>): Task {
  const db = readDb();
  const idx = db.tasks.findIndex((t) => t.id === taskId);
  if (idx === -1) throw new Error('Task not found');
  const updated = { ...db.tasks[idx], ...patch, updatedAt: nowIso() };
  db.tasks[idx] = updated;
  if (currentUserId()) syncUserStats(db, currentUserId() as string);
  writeDb(db);
  return updated;
}

export function localDeleteTask(taskId: string): void {
  const db = readDb();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task) return;
  db.tasks = db.tasks.filter((t) => t.id !== taskId);
  db.tasks
    .filter((t) => t.dayId === task.dayId)
    .sort((a, b) => a.position - b.position)
    .forEach((t, i) => { t.position = i; });
  writeDb(db);
}

export function localReorderTasks(dayId: string, orderedTaskIds: string[]): void {
  const db = readDb();
  orderedTaskIds.forEach((id, i) => {
    const t = db.tasks.find((x) => x.id === id && x.dayId === dayId);
    if (t) t.position = i;
  });
  writeDb(db);
}

// ─── Expenses & budget ───────────────────────────────────────────────────────

export interface CreateExpenseInput {
  tripId: string;
  amount: number;
  category: ExpenseCategory;
  description?: string;
  loggedAt?: string;
}

export function localListExpenses(tripId: string): Expense[] {
  const db = readDb();
  return db.expenses
    .filter((e) => e.tripId === tripId)
    .sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
}

export function localCreateExpense(input: CreateExpenseInput): Expense {
  const db = readDb();
  const trip = db.trips.find((t) => t.id === input.tripId);
  if (!trip) throw new Error('Trip not found');
  const now = nowIso();
  const expense: Expense = {
    id: uid('exp'),
    tripId: input.tripId,
    userId: currentUserId() ?? trip.userId,
    amount: input.amount,
    currency: trip.budgetCurrency,
    amountInBase: input.amount,
    exchangeRate: 1,
    category: input.category,
    description: input.description ?? null,
    venueId: null,
    taskId: null,
    loggedAt: input.loggedAt ?? now,
    createdAt: now,
  };
  db.expenses.push(expense);
  writeDb(db);
  return expense;
}

export function localDeleteExpense(expenseId: string): void {
  const db = readDb();
  db.expenses = db.expenses.filter((e) => e.id !== expenseId);
  writeDb(db);
}

export function localResetDb(): void {
  if (!hasWindow()) return;
  localStorage.removeItem(DB_KEY);
  localStorage.removeItem(SESSION_KEY);
}
