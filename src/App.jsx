import React, {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  memo,
  createContext,
  useContext,
} from 'react';
import { initializeApp } from 'firebase/app';
import { getAnalytics } from 'firebase/analytics';
import {
  getFirestore,
  doc,
  setDoc,
  onSnapshot,
  updateDoc,
  arrayUnion,
  arrayRemove,
  enableIndexedDbPersistence,
  collection,
  query,
  where,
  getDocs,
  getDoc,
} from 'firebase/firestore';
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  updateProfile,
  signInAnonymously,
} from 'firebase/auth';
import {
  Dumbbell,
  Utensils,
  Activity,
  CheckCircle,
  AlertTriangle,
  RefreshCw,
  Save,
  ChevronRight,
  Droplet,
  Plus,
  Minus,
  TrendingUp,
  Edit2,
  Trash2,
  X,
  Timer,
  Flame,
  Heart,
  Camera,
  Image as ImageIcon,
  LogOut,
  Syringe,
  Lock,
  Users,
  UserPlus,
  Eye,
  Search,
  UserCheck,
  User,
  Calendar as CalendarIcon,
  BarChart2,
  List,
  ChefHat,
  Info,
  Zap,
  Award,
  Sparkles,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';

// --- 1. FIREBASE SETUP ---
// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: 'AIzaSyByE4NhPWcw3L_7qG_mej81tU-bXtqvImo',
  authDomain: 'glucofit-app.firebaseapp.com',
  projectId: 'glucofit-app',
  storageBucket: 'glucofit-app.firebasestorage.app',
  messagingSenderId: '501438996536',
  appId: '1:501438996536:web:492391e6e49a0a948c86cd',
  measurementId: 'G-W5ZBCRD7EL',
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = 'glucofit-app';

enableIndexedDbPersistence(db).catch((err) => {
  if (err.code === 'failed-precondition')
    console.log('Persistenz fehlgeschlagen: Tabs offen.');
  else if (err.code === 'unimplemented')
    console.log('Keine Persistenz im Browser.');
});

// --- TOAST NOTIFICATION SYSTEM ---
const ToastContext = createContext(null);

const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'success', duration = 2500) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);

    // Haptic Feedback
    if (navigator.vibrate) {
      navigator.vibrate(type === 'success' ? 50 : [50, 50, 50]);
    }

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  return (
    <ToastContext.Provider value={addToast}>
      {children}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] space-y-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`
              px-4 py-3 rounded-2xl shadow-lg backdrop-blur-md
              animate-in slide-in-from-top-4 fade-in duration-300
              pointer-events-auto flex items-center gap-2
              ${toast.type === 'success' ? 'bg-emerald-500/95 text-white' : ''}
              ${toast.type === 'error' ? 'bg-red-500/95 text-white' : ''}
              ${toast.type === 'warning' ? 'bg-amber-500/95 text-white' : ''}
              ${toast.type === 'info' ? 'bg-blue-500/95 text-white' : ''}
            `}
          >
            {toast.type === 'success' && <CheckCircle size={18} />}
            {toast.type === 'error' && <X size={18} />}
            {toast.type === 'warning' && <AlertTriangle size={18} />}
            {toast.type === 'info' && <Info size={18} />}
            <span className="font-medium text-sm">{toast.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};

const useToast = () => useContext(ToastContext);

// --- WEEKLY SPLIT VISUALIZER ---
// Zeigt Mo-So Bubbles mit Trainings-Info für schnelle Split-Kontrolle
const WeeklySplitVisualizer = memo(({ userId, currentDayData }) => {
  const [weekData, setWeekData] = useState([]);
  const [loading, setLoading] = useState(true);

  // Workout-Typ zu Kurzform
  const getWorkoutShort = (workout) => {
    if (!workout) return null;
    const shorts = {
      push: 'P',
      pull: 'Z', // Ziehen
      legs: 'B', // Beine
      upper: 'O', // Oberkörper
      cardio: 'C',
    };
    return shorts[workout] || workout.charAt(0).toUpperCase();
  };

  const getWorkoutColor = (workout) => {
    const colors = {
      push: 'from-red-400 to-orange-500',
      pull: 'from-blue-400 to-indigo-500',
      legs: 'from-green-400 to-emerald-500',
      upper: 'from-purple-400 to-pink-500',
      cardio: 'from-yellow-400 to-amber-500',
    };
    return colors[workout] || 'from-slate-400 to-slate-500';
  };

  useEffect(() => {
    const fetchWeekData = async () => {
      if (!userId) return;

      const today = new Date();
      const dayOfWeek = today.getDay(); // 0=So, 1=Mo, ...
      const monday = new Date(today);
      monday.setDate(today.getDate() - ((dayOfWeek + 6) % 7)); // Gehe zu Montag

      const weekDays = [];
      const dayNames = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

      for (let i = 0; i < 7; i++) {
        const date = new Date(monday);
        date.setDate(monday.getDate() + i);
        const dateStr = date.toISOString().split('T')[0];
        const isToday = dateStr === today.toISOString().split('T')[0];

        weekDays.push({
          dayName: dayNames[i],
          dateStr,
          isToday,
          isPast: date < today && !isToday,
          data: null,
        });
      }

      // Fetch data für jeden Tag
      try {
        const promises = weekDays.map(async (day) => {
          // Wenn es heute ist, nutze currentDayData
          if (day.isToday && currentDayData) {
            return { ...day, data: currentDayData };
          }

          try {
            const docRef = doc(
              db,
              'artifacts',
              appId,
              'users',
              userId,
              'days',
              day.dateStr
            );
            const snap = await getDoc(docRef);
            return { ...day, data: snap.exists() ? snap.data() : null };
          } catch (e) {
            return { ...day, data: null };
          }
        });

        const results = await Promise.all(promises);
        setWeekData(results);
      } catch (e) {
        console.error('Week data fetch error:', e);
      }

      setLoading(false);
    };

    fetchWeekData();
  }, [userId, currentDayData?.workout]);

  // Berechne Streak (aufeinanderfolgende Trainingstage)
  const streak = useMemo(() => {
    let count = 0;
    for (let i = weekData.length - 1; i >= 0; i--) {
      const day = weekData[i];
      if (day.data?.type === 'training' && day.data?.workout) {
        count++;
      } else if (day.isPast || day.isToday) {
        break;
      }
    }
    return count;
  }, [weekData]);

  // Prüfe welche Splits diese Woche fehlen
  const missingSplits = useMemo(() => {
    const done = new Set();
    weekData.forEach((day) => {
      if (day.data?.workout) done.add(day.data.workout);
    });

    const typical = ['push', 'pull', 'legs'];
    return typical.filter((s) => !done.has(s));
  }, [weekData]);

  if (loading) {
    return (
      <Card className="p-4">
        <div className="flex justify-between gap-1">
          {[...Array(7)].map((_, i) => (
            <div key={i} className="flex-1 flex flex-col items-center gap-1">
              <div className="w-8 h-8 rounded-full bg-slate-100 animate-pulse" />
              <div className="w-6 h-2 bg-slate-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wide">
          Diese Woche
        </h3>
        {streak >= 2 && (
          <div className="flex items-center gap-1 px-2 py-1 bg-gradient-to-r from-orange-500 to-red-500 rounded-full">
            <Flame size={12} className="text-white" />
            <span className="text-[10px] font-bold text-white">
              {streak} Tage
            </span>
          </div>
        )}
      </div>

      {/* 7-Tage Bubbles */}
      <div className="flex justify-between gap-1 mb-3">
        {weekData.map((day, idx) => {
          const hasWorkout = day.data?.workout;
          const isRest =
            day.data?.type === 'rest' || (!hasWorkout && day.isPast);
          const workoutShort = getWorkoutShort(day.data?.workout);

          return (
            <div key={idx} className="flex-1 flex flex-col items-center gap-1">
              {/* Bubble */}
              <div
                className={`
                  w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold
                  transition-all duration-300
                  ${day.isToday ? 'ring-2 ring-offset-2 ring-blue-500' : ''}
                  ${
                    hasWorkout
                      ? `bg-gradient-to-br ${getWorkoutColor(
                          day.data.workout
                        )} text-white shadow-lg`
                      : isRest
                      ? 'bg-slate-200 text-slate-400'
                      : 'bg-slate-100 text-slate-300 border-2 border-dashed border-slate-200'
                  }
                `}
              >
                {hasWorkout ? workoutShort : isRest ? '–' : '?'}
              </div>

              {/* Tag Name */}
              <span
                className={`text-[10px] font-semibold ${
                  day.isToday ? 'text-blue-600' : 'text-slate-400'
                }`}
              >
                {day.dayName}
              </span>
            </div>
          );
        })}
      </div>

      {/* Missing Splits Warnung */}
      {missingSplits.length > 0 && (
        <div className="flex items-center gap-2 p-2 bg-amber-50 border border-amber-200 rounded-xl">
          <AlertTriangle size={14} className="text-amber-600 shrink-0" />
          <span className="text-xs text-amber-800 font-medium">
            Noch offen:{' '}
            {missingSplits
              .map((s) => {
                const names = { push: 'Push', pull: 'Pull', legs: 'Beine' };
                return names[s] || s;
              })
              .join(', ')}
          </span>
        </div>
      )}

      {/* Legende (kompakt) */}
      <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-slate-100">
        {[
          { key: 'push', label: 'Push', short: 'P' },
          { key: 'pull', label: 'Pull', short: 'Z' },
          { key: 'legs', label: 'Beine', short: 'B' },
        ].map((item) => (
          <div key={item.key} className="flex items-center gap-1">
            <div
              className={`w-4 h-4 rounded-full bg-gradient-to-br ${getWorkoutColor(
                item.key
              )}`}
            />
            <span className="text-[10px] text-slate-500">
              {item.short}={item.label}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
});

// --- QUICK WORKOUT SELECTOR ---
// Große Tap-Targets für schnelle Workout-Auswahl im Gym
const QuickWorkoutSelector = memo(
  ({ workouts, selectedWorkout, onSelect, todayType }) => {
    const workoutList = Object.entries(workouts);

    return (
      <div className="grid grid-cols-2 gap-3">
        {workoutList.map(([key, workout]) => {
          const isSelected = selectedWorkout === key;
          const colors = {
            push: { bg: 'from-red-500 to-orange-500', ring: 'ring-red-500' },
            pull: { bg: 'from-blue-500 to-indigo-500', ring: 'ring-blue-500' },
            legs: {
              bg: 'from-green-500 to-emerald-500',
              ring: 'ring-green-500',
            },
            upper: {
              bg: 'from-purple-500 to-pink-500',
              ring: 'ring-purple-500',
            },
            cardio: {
              bg: 'from-yellow-500 to-amber-500',
              ring: 'ring-yellow-500',
            },
          };
          const color = colors[key] || {
            bg: 'from-slate-500 to-slate-600',
            ring: 'ring-slate-500',
          };

          return (
            <button
              key={key}
              onClick={() => onSelect(key)}
              className={`
              relative p-4 rounded-2xl text-left transition-all duration-200
              ${
                isSelected
                  ? `bg-gradient-to-br ${color.bg} text-white shadow-lg ring-4 ${color.ring} ring-offset-2 scale-[1.02]`
                  : 'bg-white border-2 border-slate-200 hover:border-slate-300 hover:shadow-md'
              }
            `}
            >
              {/* Workout Icon */}
              <div
                className={`w-10 h-10 rounded-xl mb-2 flex items-center justify-center ${
                  isSelected ? 'bg-white/20' : 'bg-slate-100'
                }`}
              >
                <Dumbbell
                  size={20}
                  className={isSelected ? 'text-white' : 'text-slate-400'}
                />
              </div>

              {/* Workout Name */}
              <h4
                className={`font-bold text-sm ${
                  isSelected ? 'text-white' : 'text-slate-800'
                }`}
              >
                {workout.name.split('(')[0].trim()}
              </h4>

              {/* Exercise Count */}
              <p
                className={`text-xs mt-1 ${
                  isSelected ? 'text-white/80' : 'text-slate-400'
                }`}
              >
                {workout.exercises?.length || 0} Übungen
              </p>

              {/* Selected Checkmark */}
              {isSelected && (
                <div className="absolute top-2 right-2">
                  <CheckCircle size={20} className="text-white" />
                </div>
              )}
            </button>
          );
        })}
      </div>
    );
  }
);

// --- SESSION PROGRESS BAR ---
// Zeigt Fortschritt in der aktuellen Session (X von Y Übungen)
const SessionProgressBar = memo(({ exerciseLogs, totalExercises }) => {
  const completedExercises = useMemo(() => {
    return Object.values(exerciseLogs).filter((sets) =>
      sets.some((set) => set.weight && set.reps)
    ).length;
  }, [exerciseLogs]);

  const percentage =
    totalExercises > 0 ? (completedExercises / totalExercises) * 100 : 0;

  return (
    <div className="mb-4">
      <div className="flex justify-between items-center mb-2">
        <span className="text-xs font-semibold text-slate-500">
          Session Fortschritt
        </span>
        <span className="text-xs font-bold text-slate-700">
          {completedExercises}/{totalExercises} Übungen
        </span>
      </div>
      <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-emerald-400 to-green-500 rounded-full transition-all duration-500 ease-out"
          style={{ width: `${percentage}%` }}
        />
      </div>
      {percentage === 100 && (
        <div className="flex items-center gap-2 mt-2 text-emerald-600">
          <CheckCircle size={16} />
          <span className="text-xs font-bold">Session komplett! 💪</span>
        </div>
      )}
    </div>
  );
});

// --- 2. HELPER & CONSTANTS ---

const compressImage = (file) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 600;
        const scaleSize = MAX_WIDTH / img.width;
        canvas.width = MAX_WIDTH;
        canvas.height = img.height * scaleSize;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.6));
      };
    };
  });
};

const isSuppDue = (supp, dateStr, dayData = null) => {
  const schedule = supp.schedule || { type: 'daily' };
  const currentDate = new Date(dateStr);

  switch (schedule.type) {
    case 'daily':
      return true;

    case 'interval':
      const startDate = new Date(schedule.startDate || '2024-01-01');
      const diffTime = Math.abs(currentDate - startDate);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      return diffDays % (schedule.days || 1) === 0;

    case 'weekdays':
      const dayOfWeek = currentDate.getDay(); // 0=So, 1=Mo, ..., 6=Sa
      return (schedule.days || []).includes(dayOfWeek);

    case 'training_days':
      return dayData?.type === 'training';

    case 'rest_days':
      return dayData?.type === 'rest';

    case 'specific':
      const dateStrOnly = dateStr.split('T')[0];
      return (schedule.dates || []).includes(dateStrOnly);

    default:
      return true;
  }
};

const getScheduleText = (schedule) => {
  if (!schedule) return 'Täglich';

  switch (schedule.type) {
    case 'daily':
      return 'Täglich';
    case 'interval':
      return `Alle ${schedule.days || 1} Tage`;
    case 'weekdays':
      const dayNames = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
      const days = (schedule.days || []).map((d) => dayNames[d]).join(', ');
      return days || 'Bestimmte Wochentage';
    case 'training_days':
      return 'Nur Trainingstage';
    case 'rest_days':
      return 'Nur Ruhetage';
    case 'specific':
      return 'Bestimmte Tage';
    default:
      return 'Täglich';
  }
};

const DEFAULT_SUPPLEMENTS = [
  {
    id: 'nac_bor',
    name: 'NAC + Bor',
    times: ['Aufstehen'],
    info: 'Nierenschutz & Freies Testo',
    schedule: { type: 'daily' }, // daily, interval, weekdays, specific
    color: '#3B82F6',
  },
  {
    id: 'omega_d3',
    name: 'Omega 3 + D3/K2',
    times: ['Frühstück'],
    info: 'Entzündung senken',
    schedule: { type: 'daily' },
    color: '#F59E0B',
  },
  {
    id: 'zink',
    name: 'Zink',
    times: ['Mittag'],
    info: 'Wichtig für T-Produktion',
    schedule: { type: 'daily' },
    color: '#8B5CF6',
  },
  {
    id: 'booster',
    name: 'Citrullin/Arginin',
    times: ['Pre-Workout'],
    info: 'Pump & Nährstofftransport',
    schedule: { type: 'training_days' }, // Nur an Trainingstagen
    color: '#EF4444',
  },
  {
    id: 'whey_crea',
    name: 'Whey + Kreatin',
    times: ['Post-Workout'],
    info: 'Anaboles Fenster nutzen',
    schedule: { type: 'training_days' },
    color: '#10B981',
  },
  {
    id: 'mag_ashwa',
    name: 'Magnesium + Ashwa',
    times: ['Nacht'],
    info: 'Cortisol senken & Schlaf',
    schedule: { type: 'daily' },
    color: '#6366F1',
  },
];

// Schedule Types:
// - daily: Jeden Tag
// - interval: { type: "interval", days: 2, startDate: "2025-01-01" } = Alle 2 Tage
// - weekdays: { type: "weekdays", days: [1,3,5] } = Mo, Mi, Fr (0=So, 1=Mo, ...)
// - training_days: Nur wenn data.type === 'training'
// - rest_days: Nur wenn data.type === 'rest'
// - specific: { type: "specific", dates: ["2025-01-01", "2025-01-15"] } = Bestimmte Tage

const DEFAULT_WORKOUTS = {
  push: {
    name: 'Push A (Brust Reha)',
    warmup: [
      'Dead Hang (30s)',
      'Band Pull-Aparts (3x20)',
      'Rotatorenmanschette',
    ],
    exercises: [
      'DB Incline Press',
      'Floor Press',
      'Cable Flys (Low-High)',
      'Seitheben',
      'Trizeps Kabel',
    ],
    rehab: ['Türrahmen-Stretch (Brust)', 'Nerve Flossing (Rücken)'],
  },
  pull: {
    name: 'Pull A (Haltung)',
    warmup: ['Dead Hang (30s)', 'Band Pull-Aparts (3x20)'],
    exercises: [
      'Face Pulls',
      'Rudern gestützt',
      'Latzug',
      'Reverse Flys',
      'Bizeps Curls',
    ],
    rehab: ['Couch Stretch (Hüfte)', 'Brustwirbelsäule Rollen'],
  },
  legs: {
    name: 'Legs (Rücken freundlich)',
    warmup: ['Couch Stretch', 'Glute Bridges (2x15)'],
    exercises: ['Beinpresse', 'RDL (Kurzhantel)', 'Beinbeuger', 'Lunges'],
    rehab: ['Nerve Flossing Beine', 'Waden Dehnen'],
  },
  upper: {
    name: 'Upper Body (Pump)',
    warmup: ['Arm Kreisen', 'Liegestütze leicht'],
    exercises: ['Liegestütze', 'Brustpresse', 'Klimmzüge', 'Arm Super-Satz'],
    rehab: ['Unterarme Dehnen', 'Nacken Dehnen'],
  },
  cardio: {
    name: 'Cardio / Bike',
    warmup: ['Gelenke mobilisieren'],
    exercises: ['30min Bike (Nüchtern)'],
    rehab: ['Ausgiebiges Dehnen (15min)', 'Füße Igelball'],
  },
};

const DEFAULT_MEALS = {
  training: {
    breakfast: {
      name: "Porridge 'Italiano'",
      p: 35,
      c: 60,
      f: 15,
      info: 'Hafer, Whey, Nüsse',
    },
    lunch: {
      name: 'Pasta Fredda Pollo',
      p: 45,
      c: 70,
      f: 10,
      info: 'Vollkorn-Fusilli, Huhn',
    },
    snack: {
      name: 'Pre-Workout Carbs',
      p: 10,
      c: 40,
      f: 2,
      info: 'Reiswaffeln + Pute',
    },
    dinner: {
      name: 'Post-Workout Refeed',
      p: 55,
      c: 80,
      f: 15,
      info: 'Ciabatta, Steak/Fisch',
    },
  },
  rest: {
    breakfast: {
      name: 'Rührei & Cappuccino',
      p: 35,
      c: 10,
      f: 25,
      info: '3-4 Eier, Brot',
    },
    lunch: {
      name: 'Insalata Caprese Deluxe',
      p: 30,
      c: 5,
      f: 40,
      info: 'Mozzarella, Öl',
    },
    snack: { name: 'Nüsse & Espresso', p: 8, c: 5, f: 20, info: 'Walnüsse' },
    dinner: {
      name: 'Lachs/Steak mit Gemüse',
      p: 50,
      c: 10,
      f: 30,
      info: 'Fisch/Fleisch, Gemüse',
    },
  },
  saturday: {
    lunch: {
      name: 'PIZZA NAPOLETANA 🍕',
      p: 25,
      c: 120,
      f: 40,
      info: 'Gönnung!',
      warning: 'ALARM: Split-Bolus!',
    },
  },
};

// Erweiterte Meal-Datenbank für Smart Suggestions
const MEAL_ALTERNATIVES = {
  // High-Carb Lunches (Training Days)
  highCarbLunch: [
    {
      name: 'Pasta Fredda Pollo',
      p: 45,
      c: 70,
      f: 10,
      info: 'Vollkorn-Fusilli, Huhn',
      tags: ['pasta', 'italian'],
    },
    {
      name: 'Risotto con Pollo',
      p: 42,
      c: 75,
      f: 12,
      info: 'Reis, Huhn, Parmesan',
      tags: ['rice', 'italian'],
    },
    {
      name: 'Poke Bowl',
      p: 40,
      c: 72,
      f: 8,
      info: 'Reis, Lachs, Edamame',
      tags: ['rice', 'fish', 'asian'],
    },
    {
      name: 'Burrito Bowl',
      p: 48,
      c: 68,
      f: 11,
      info: 'Reis, Hähnchen, Bohnen',
      tags: ['mexican', 'rice'],
    },
    {
      name: 'Teriyaki Chicken & Rice',
      p: 43,
      c: 73,
      f: 9,
      info: 'Basmati, Hähnchen, Sauce',
      tags: ['asian', 'rice'],
    },
    {
      name: 'Pasta Bolognese',
      p: 46,
      c: 71,
      f: 13,
      info: 'Vollkorn, Rinderhack',
      tags: ['pasta', 'italian'],
    },
  ],

  // High-Carb Dinners (Post-Workout)
  highCarbDinner: [
    {
      name: 'Post-Workout Refeed',
      p: 55,
      c: 80,
      f: 15,
      info: 'Ciabatta, Steak/Fisch',
      tags: ['italian'],
    },
    {
      name: 'Steak & Süßkartoffel',
      p: 52,
      c: 78,
      f: 16,
      info: 'Rindersteak, Süßkartoffel',
      tags: ['steak'],
    },
    {
      name: 'Lachs & Basmati',
      p: 50,
      c: 82,
      f: 14,
      info: 'Wildlachs, Reis, Gemüse',
      tags: ['fish', 'rice'],
    },
    {
      name: 'Chicken & Kartoffel',
      p: 58,
      c: 76,
      f: 12,
      info: 'Hähnchen, Kartoffeln',
      tags: ['chicken'],
    },
    {
      name: 'Beef Stir-Fry & Reis',
      p: 53,
      c: 79,
      f: 15,
      info: 'Rindfleisch, Jasminreis',
      tags: ['asian', 'beef'],
    },
  ],

  // Low-Carb Lunches (Rest Days)
  lowCarbLunch: [
    {
      name: 'Insalata Caprese Deluxe',
      p: 30,
      c: 5,
      f: 40,
      info: 'Mozzarella, Öl',
      tags: ['salad', 'italian'],
    },
    {
      name: 'Caesar Salad mit Huhn',
      p: 35,
      c: 8,
      f: 38,
      info: 'Hähnchen, Parmesan, Ei',
      tags: ['salad', 'chicken'],
    },
    {
      name: 'Griechischer Salat',
      p: 28,
      c: 6,
      f: 42,
      info: 'Feta, Oliven, Gurken',
      tags: ['salad', 'greek'],
    },
    {
      name: 'Thunfisch-Salat',
      p: 32,
      c: 4,
      f: 39,
      info: 'Thunfisch, Avocado, Öl',
      tags: ['salad', 'fish'],
    },
    {
      name: 'Antipasti Platte',
      p: 29,
      c: 7,
      f: 41,
      info: 'Salami, Käse, Oliven',
      tags: ['italian'],
    },
  ],

  // Low-Carb Dinners (Rest Days)
  lowCarbDinner: [
    {
      name: 'Lachs/Steak mit Gemüse',
      p: 50,
      c: 10,
      f: 30,
      info: 'Fisch/Fleisch, Gemüse',
      tags: ['fish', 'steak'],
    },
    {
      name: 'Hähnchen mit Brokkoli',
      p: 52,
      c: 8,
      f: 28,
      info: 'Hähnchenbrust, Brokkoli',
      tags: ['chicken'],
    },
    {
      name: 'Rindersteak & Salat',
      p: 48,
      c: 6,
      f: 32,
      info: 'Ribeye, gemischter Salat',
      tags: ['steak'],
    },
    {
      name: 'Lachsfilet & Spargel',
      p: 51,
      c: 9,
      f: 29,
      info: 'Wildlachs, grüner Spargel',
      tags: ['fish'],
    },
    {
      name: 'Puten-Gemüse-Pfanne',
      p: 49,
      c: 11,
      f: 31,
      info: 'Pute, Zucchini, Paprika',
      tags: ['chicken'],
    },
  ],

  // Breakfast Options
  highCarbBreakfast: [
    {
      name: "Porridge 'Italiano'",
      p: 35,
      c: 60,
      f: 15,
      info: 'Hafer, Whey, Nüsse',
      tags: ['oatmeal'],
    },
    {
      name: 'Pancakes Protein',
      p: 38,
      c: 62,
      f: 14,
      info: 'Haferflocken, Whey, Banane',
      tags: ['pancakes'],
    },
    {
      name: 'French Toast',
      p: 32,
      c: 58,
      f: 16,
      info: 'Vollkornbrot, Ei, Ahornsirup',
      tags: ['bread'],
    },
    {
      name: 'Müsli Power Bowl',
      p: 36,
      c: 61,
      f: 15,
      info: 'Müsli, Joghurt, Früchte',
      tags: ['oatmeal'],
    },
  ],

  lowCarbBreakfast: [
    {
      name: 'Rührei & Cappuccino',
      p: 35,
      c: 10,
      f: 25,
      info: '3-4 Eier, Brot',
      tags: ['eggs'],
    },
    {
      name: 'Omelett mit Käse',
      p: 38,
      c: 8,
      f: 28,
      info: '3 Eier, Cheddar, Gemüse',
      tags: ['eggs'],
    },
    {
      name: 'Griechischer Joghurt',
      p: 32,
      c: 12,
      f: 24,
      info: 'Joghurt, Nüsse, Beeren',
      tags: ['yogurt'],
    },
    {
      name: 'Protein Pancakes Low-Carb',
      p: 36,
      c: 9,
      f: 26,
      info: 'Ei, Whey, Mandeln',
      tags: ['pancakes'],
    },
  ],
};

const PAIN_AREAS = [
  'Schulter',
  'Unterer Rücken',
  'Knie',
  'Ellbogen',
  'Handgelenk',
  'Nacken',
  'Hüfte',
];

// Quick-Add Templates für häufige Macros
const QUICK_ADD_TEMPLATES = [
  // Protein
  { name: 'Protein Shake', p: 25, c: 5, f: 3, icon: '🥤', category: 'protein' },
  {
    name: 'Hähnchenbrust 100g',
    p: 23,
    c: 0,
    f: 3,
    icon: '🍗',
    category: 'protein',
  },
  {
    name: 'Thunfisch Dose',
    p: 25,
    c: 0,
    f: 1,
    icon: '🐟',
    category: 'protein',
  },
  {
    name: 'Eier (2 Stück)',
    p: 12,
    c: 1,
    f: 10,
    icon: '🥚',
    category: 'protein',
  },
  {
    name: 'Griechischer Joghurt',
    p: 10,
    c: 5,
    f: 5,
    icon: '🥛',
    category: 'protein',
  },

  // Carbs
  { name: 'Banane', p: 1, c: 27, f: 0, icon: '🍌', category: 'carbs' },
  {
    name: 'Haferflocken 50g',
    p: 6,
    c: 30,
    f: 3,
    icon: '🌾',
    category: 'carbs',
  },
  { name: 'Reiswaffeln (3)', p: 2, c: 20, f: 1, icon: '🍘', category: 'carbs' },
  {
    name: 'Vollkornbrot (2 Scheiben)',
    p: 8,
    c: 40,
    f: 3,
    icon: '🍞',
    category: 'carbs',
  },
  {
    name: 'Süßkartoffel 150g',
    p: 2,
    c: 30,
    f: 0,
    icon: '🍠',
    category: 'carbs',
  },
  {
    name: 'Reis 100g (gekocht)',
    p: 3,
    c: 28,
    f: 0,
    icon: '🍚',
    category: 'carbs',
  },

  // Fats
  { name: 'Nüsse (Handvoll)', p: 6, c: 5, f: 18, icon: '🥜', category: 'fats' },
  { name: 'Avocado (halbe)', p: 2, c: 9, f: 15, icon: '🥑', category: 'fats' },
  { name: 'Olivenöl (1 EL)', p: 0, c: 0, f: 14, icon: '🫒', category: 'fats' },
  {
    name: 'Erdnussbutter (1 EL)',
    p: 4,
    c: 4,
    f: 8,
    icon: '🥜',
    category: 'fats',
  },
  {
    name: 'Dunkle Schokolade 20g',
    p: 2,
    c: 10,
    f: 8,
    icon: '🍫',
    category: 'fats',
  },

  // Snacks
  { name: 'Apfel', p: 0, c: 25, f: 0, icon: '🍎', category: 'snacks' },
  {
    name: 'Beeren (Handvoll)',
    p: 1,
    c: 15,
    f: 0,
    icon: '🫐',
    category: 'snacks',
  },
  { name: 'Protein Bar', p: 20, c: 20, f: 8, icon: '🍫', category: 'snacks' },
  { name: 'Quark 250g', p: 30, c: 10, f: 1, icon: '🥛', category: 'snacks' },
];

// --- 3. UI COMPONENTS ---

const Card = memo(({ children, className = '' }) => (
  <div
    className={`bg-white rounded-3xl border border-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.04)] p-5 ${className}`}
  >
    {children}
  </div>
));

const NavBtn = memo(({ icon: Icon, label, active, onClick, badge }) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center gap-0.5 transition-all duration-200 relative ${
      active
        ? 'text-slate-900 scale-105'
        : 'text-slate-400 opacity-70 hover:opacity-100'
    }`}
  >
    <div className="relative">
      <Icon size={22} strokeWidth={active ? 2.2 : 1.8} />
      {badge > 0 && (
        <span className="absolute -top-1.5 -right-1.5 w-4 h-4 bg-red-500 rounded-full text-[9px] text-white font-bold flex items-center justify-center animate-in zoom-in">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </div>
    <span className="text-[10px] font-medium">{label}</span>
  </button>
));

const MacroBar = memo(({ label, val, max, color }) => {
  const pct = Math.min(100, (val / max) * 100);
  const isOver = val > max;
  return (
    <div>
      <div className="flex justify-between text-xs mb-1.5">
        <span className="font-semibold text-slate-700">{label}</span>
        <span
          className={`font-medium ${
            isOver ? 'text-red-500' : 'text-slate-400'
          }`}
        >
          {Math.round(val)}/{max}g {isOver && '⚠️'}
        </span>
      </div>
      <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden">
        <div
          className={`h-full ${
            isOver ? 'bg-red-400' : color
          } rounded-full transition-all duration-700 ease-out`}
          style={{ width: `${pct}%` }}
        ></div>
      </div>
    </div>
  );
});

const RestTimer = memo(({ seconds, onCancel }) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-[0_18px_40px_rgba(15,23,42,0.18)] p-4 flex items-center justify-between animate-in slide-in-from-bottom-4">
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-full bg-[#E5F0FF] flex items-center justify-center">
        <Timer size={20} className="text-[#2563EB]" />
      </div>
      <div>
        <span className="font-mono font-semibold text-2xl text-slate-900">
          {seconds}s
        </span>
        <span className="text-xs text-slate-400 block">Pause läuft...</span>
      </div>
    </div>
    <button
      onClick={onCancel}
      className="p-2.5 bg-slate-100 rounded-full hover:bg-slate-200 transition-colors"
    >
      <X size={18} className="text-slate-500" />
    </button>
  </div>
));

const DailyFlowCard = ({ data, userData, updateDay, readOnly, onNavigate }) => {
  const [expandedStep, setExpandedStep] = useState(null);

  if (!data) return null;

  const flowState = data.flowCompleted || {
    modeSet: false,
    supplementsChecked: false,
    warmupDone: false,
    workoutStarted: false,
  };

  // Berechne Supplement-Fortschritt
  const supplements = userData?.customSupplements || DEFAULT_SUPPLEMENTS;
  const todaySupps = supplements.filter((s) => isSuppDue(s, data.date));
  const checkedSupps = todaySupps.filter(
    (s) => data.supplements?.[s.id]
  ).length;
  const totalSupps = todaySupps.length;

  // Glucose-basierte Warnung
  const glucoseValue = data.glucoseStart ? parseFloat(data.glucoseStart) : null;
  const hasLowGlucose = glucoseValue && glucoseValue < 90;

  // Step 1: Modus wählen
  const step1Complete = flowState.modeSet || data.type;
  const step1Icon = step1Complete ? CheckCircle : Activity;
  const step1Color = step1Complete ? 'text-[#34C759]' : 'text-slate-400';

  // Step 2: Supplemente
  const step2Complete = checkedSupps === totalSupps && totalSupps > 0;
  const step2Icon = step2Complete ? CheckCircle : Flame;
  const step2Color = step2Complete
    ? 'text-[#34C759]'
    : checkedSupps > 0
    ? 'text-[#FF9500]'
    : 'text-slate-400';

  // Step 3: Warm-Up (nur bei Training)
  const isTrainingDay = data.type === 'training';
  const warmupDoneCount = data.warmupDone
    ? Object.keys(data.warmupDone).length
    : 0;
  const step3Complete = !isTrainingDay || warmupDoneCount > 0;
  const step3Icon = step3Complete ? CheckCircle : Heart;
  const step3Color = step3Complete ? 'text-[#34C759]' : 'text-slate-400';

  // Step 4: Training starten
  const step4Complete =
    flowState.workoutStarted ||
    (data.workoutLogs && Object.keys(data.workoutLogs).length > 0);
  const step4Icon = step4Complete ? CheckCircle : Dumbbell;
  const step4Color = step4Complete ? 'text-[#34C759]' : 'text-slate-400';

  const toggleModeSet = async () => {
    if (readOnly) return;
    await updateDay('flowCompleted', { ...flowState, modeSet: true });
  };

  const toggleSupplementsChecked = async () => {
    if (readOnly) return;
    await updateDay('flowCompleted', {
      ...flowState,
      supplementsChecked: true,
    });
  };

  const toggleWarmupDone = async () => {
    if (readOnly) return;
    await updateDay('flowCompleted', { ...flowState, warmupDone: true });
  };

  const startWorkout = async () => {
    if (readOnly) return;
    await updateDay('flowCompleted', { ...flowState, workoutStarted: true });
    onNavigate('training');
  };

  return (
    <Card className="border-2 border-[#34C759]/20">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#34C759] to-[#30D158] flex items-center justify-center">
            <CalendarIcon size={18} className="text-white" strokeWidth={2.5} />
          </div>
          <div>
            <h3 className="font-bold text-base text-slate-900">
              Heute – Dein Plan
            </h3>
            <p className="text-xs text-slate-500">
              {new Date().toLocaleDateString('de-DE', { weekday: 'long' })}
            </p>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs font-semibold text-slate-400">
            Fortschritt
          </div>
          <div className="text-lg font-bold text-[#34C759]">
            {
              [
                step1Complete,
                step2Complete,
                step3Complete,
                step4Complete,
              ].filter(Boolean).length
            }
            /4
          </div>
        </div>
      </div>

      {/* Glucose-Warnung (falls zu niedrig) */}
      {hasLowGlucose && !step1Complete && (
        <div className="mb-4 p-3 bg-[#FDECEC] border border-red-200 rounded-xl flex items-start gap-2">
          <AlertTriangle
            size={16}
            className="text-[#DC2626] mt-0.5 flex-shrink-0"
          />
          <div className="text-xs">
            <p className="font-semibold text-[#DC2626]">
              BZ zu niedrig ({glucoseValue} mg/dL)
            </p>
            <p className="text-slate-600 mt-0.5">
              Erst 15g schnelle KH, dann Modus wählen
            </p>
          </div>
        </div>
      )}

      {/* Step 1: Modus wählen */}
      <div className="border-b border-slate-100 pb-3 mb-3">
        <button
          onClick={() => setExpandedStep(expandedStep === 1 ? null : 1)}
          className="w-full flex items-center justify-between group"
          disabled={readOnly}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-8 h-8 rounded-full ${
                step1Complete ? 'bg-[#E5F6EC]' : 'bg-slate-100'
              } flex items-center justify-center transition-colors`}
            >
              {React.createElement(step1Icon, {
                size: 16,
                className: step1Color,
                strokeWidth: 2.5,
              })}
            </div>
            <div className="text-left">
              <div className="font-semibold text-sm text-slate-900">
                1. Modus wählen
              </div>
              <div className="text-xs text-slate-500">
                {step1Complete
                  ? `Aktuell: ${
                      data.type === 'training' ? '💪 TRAIN' : '🛋️ REST'
                    }`
                  : 'Noch nicht gesetzt'}
              </div>
            </div>
          </div>
          <ChevronRight
            size={16}
            className={`text-slate-400 transition-transform ${
              expandedStep === 1 ? 'rotate-90' : ''
            }`}
          />
        </button>

        {expandedStep === 1 && !readOnly && (
          <div className="mt-3 pl-11 space-y-2">
            <button
              onClick={() => {
                updateDay('type', 'training');
                toggleModeSet();
              }}
              className={`w-full p-3 rounded-xl border-2 transition-all ${
                data.type === 'training'
                  ? 'border-[#34C759] bg-[#E5F6EC]'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Dumbbell
                  size={18}
                  className={
                    data.type === 'training'
                      ? 'text-[#34C759]'
                      : 'text-slate-400'
                  }
                />
                <span className="font-semibold text-sm">
                  💪 TRAIN – Heute wird trainiert
                </span>
              </div>
            </button>
            <button
              onClick={() => {
                updateDay('type', 'rest');
                toggleModeSet();
              }}
              className={`w-full p-3 rounded-xl border-2 transition-all ${
                data.type === 'rest'
                  ? 'border-[#34C759] bg-[#E5F6EC]'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Heart
                  size={18}
                  className={
                    data.type === 'rest' ? 'text-[#34C759]' : 'text-slate-400'
                  }
                />
                <span className="font-semibold text-sm">
                  🛋️ REST – Regeneration
                </span>
              </div>
            </button>
          </div>
        )}
      </div>

      {/* Step 2: Supplemente */}
      <div className="border-b border-slate-100 pb-3 mb-3">
        <button
          onClick={() => setExpandedStep(expandedStep === 2 ? null : 2)}
          className="w-full flex items-center justify-between group"
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-8 h-8 rounded-full ${
                step2Complete
                  ? 'bg-[#E5F6EC]'
                  : checkedSupps > 0
                  ? 'bg-[#FFF4E5]'
                  : 'bg-slate-100'
              } flex items-center justify-center transition-colors`}
            >
              {React.createElement(step2Icon, {
                size: 16,
                className: step2Color,
                strokeWidth: 2.5,
              })}
            </div>
            <div className="text-left">
              <div className="font-semibold text-sm text-slate-900">
                2. Supplemente
              </div>
              <div className="text-xs text-slate-500">
                {checkedSupps}/{totalSupps} erledigt
                {checkedSupps > 0 && !step2Complete && ' – weiter so! 🔥'}
              </div>
            </div>
          </div>
          <ChevronRight
            size={16}
            className={`text-slate-400 transition-transform ${
              expandedStep === 2 ? 'rotate-90' : ''
            }`}
          />
        </button>

        {expandedStep === 2 && (
          <div className="mt-3 pl-11 space-y-2">
            {todaySupps.length === 0 ? (
              <p className="text-xs text-slate-400 italic">
                Keine Supplemente für heute geplant
              </p>
            ) : (
              todaySupps.map((supp) => {
                const checked = data.supplements?.[supp.id];
                return (
                  <div
                    key={supp.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-slate-50"
                  >
                    <div className="flex items-center gap-2 flex-1">
                      <button
                        onClick={() => {
                          if (readOnly) return;
                          const newSupps = { ...data.supplements };
                          if (checked) delete newSupps[supp.id];
                          else newSupps[supp.id] = new Date().toISOString();
                          updateDay('supplements', newSupps);
                          if (checkedSupps + 1 === totalSupps)
                            toggleSupplementsChecked();
                        }}
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
                          checked
                            ? 'bg-[#34C759] border-[#34C759]'
                            : 'border-slate-300 bg-white'
                        }`}
                        disabled={readOnly}
                      >
                        {checked && (
                          <CheckCircle
                            size={14}
                            className="text-white"
                            strokeWidth={3}
                          />
                        )}
                      </button>
                      <div className="flex-1">
                        <div className="text-xs font-semibold text-slate-900">
                          {supp.name}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {supp.time} · {supp.info}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <button
              onClick={() => onNavigate('nutrition')}
              className="w-full mt-2 p-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 transition-colors text-xs font-medium text-slate-600"
            >
              Alle Supplemente verwalten →
            </button>
          </div>
        )}
      </div>

      {/* Step 3: Warm-Up (nur an Trainingstagen) */}
      {isTrainingDay && (
        <div className="border-b border-slate-100 pb-3 mb-3">
          <button
            onClick={() => setExpandedStep(expandedStep === 3 ? null : 3)}
            className="w-full flex items-center justify-between group"
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-8 h-8 rounded-full ${
                  step3Complete ? 'bg-[#E5F6EC]' : 'bg-slate-100'
                } flex items-center justify-center transition-colors`}
              >
                {React.createElement(step3Icon, {
                  size: 16,
                  className: step3Color,
                  strokeWidth: 2.5,
                })}
              </div>
              <div className="text-left">
                <div className="font-semibold text-sm text-slate-900">
                  3. Warm-Up & Mobility
                </div>
                <div className="text-xs text-slate-500">
                  {step3Complete
                    ? '✅ Bereit für Training'
                    : 'Verletzungsprävention'}
                </div>
              </div>
            </div>
            <ChevronRight
              size={16}
              className={`text-slate-400 transition-transform ${
                expandedStep === 3 ? 'rotate-90' : ''
              }`}
            />
          </button>

          {expandedStep === 3 && (
            <div className="mt-3 pl-11 space-y-2">
              <div className="p-3 rounded-xl bg-gradient-to-br from-[#FFF4E5] to-[#FFE5CC] border border-[#FF9500]/20">
                <div className="flex items-start gap-2 mb-2">
                  <Heart size={14} className="text-[#FF9500] mt-0.5" />
                  <div className="text-xs text-slate-700">
                    <p className="font-semibold">Kurz-Check (2 Min)</p>
                    <p className="text-slate-600 mt-1">
                      Reduziert Verletzungsrisiko um 40%
                    </p>
                  </div>
                </div>
                <div className="space-y-1.5 mt-2">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#FF9500]"></div>
                    Schulter-Rotation (10x pro Seite)
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <div className="w-1.5 h-1.5 rounded-full bg-[#FF9500]"></div>
                    Hüft-Mobilisation (Cat-Cow 10x)
                  </div>
                </div>
              </div>
              {!step3Complete && !readOnly && (
                <button
                  onClick={toggleWarmupDone}
                  className="w-full p-2.5 rounded-lg bg-[#34C759] hover:bg-[#30D158] transition-colors text-white font-semibold text-xs"
                >
                  ✅ Warm-Up erledigt
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Step 4: Training starten */}
      {isTrainingDay && (
        <div>
          <button
            onClick={() => setExpandedStep(expandedStep === 4 ? null : 4)}
            className="w-full flex items-center justify-between group"
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-8 h-8 rounded-full ${
                  step4Complete
                    ? 'bg-[#E5F6EC]'
                    : 'bg-gradient-to-br from-[#FF3B30] to-[#FF6961]'
                } flex items-center justify-center transition-colors`}
              >
                {React.createElement(step4Icon, {
                  size: 16,
                  className: step4Complete ? step4Color : 'text-white',
                  strokeWidth: 2.5,
                })}
              </div>
              <div className="text-left">
                <div className="font-semibold text-sm text-slate-900">
                  4. Training starten
                </div>
                <div className="text-xs text-slate-500">
                  {step4Complete
                    ? 'Training läuft/beendet'
                    : data.workout || 'Workout wählen'}
                </div>
              </div>
            </div>
            <ChevronRight
              size={16}
              className={`text-slate-400 transition-transform ${
                expandedStep === 4 ? 'rotate-90' : ''
              }`}
            />
          </button>

          {expandedStep === 4 && !step4Complete && (
            <div className="mt-3 pl-11">
              <div className="p-3 rounded-xl bg-gradient-to-br from-[#E5F0FF] to-[#CCE0FF] border border-[#2563EB]/20 mb-3">
                <div className="flex items-center gap-2 mb-2">
                  <Dumbbell size={14} className="text-[#2563EB]" />
                  <span className="text-xs font-semibold text-slate-900">
                    Heutiges Workout
                  </span>
                </div>
                <p className="text-xs text-slate-700">
                  {data.workout
                    ? DEFAULT_WORKOUTS[data.workout]?.name
                    : 'Noch kein Workout ausgewählt'}
                </p>
              </div>
              {!readOnly && (
                <button
                  onClick={startWorkout}
                  className="w-full p-3 rounded-xl bg-gradient-to-r from-[#FF3B30] to-[#FF6961] hover:from-[#FF453A] hover:to-[#FF7A73] transition-all text-white font-bold text-sm shadow-lg shadow-red-500/30"
                  disabled={!data.workout || hasLowGlucose}
                >
                  {hasLowGlucose
                    ? '⚠️ Erst BZ stabilisieren'
                    : '💪 Workout starten'}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};

const IOBGuard = ({ lastBolus, onUpdate, readOnly }) => {
  const getStatus = (timeStr) => {
    if (!timeStr) return null;
    const now = new Date();
    const [hours, minutes] = timeStr.split(':');
    const bolusDate = new Date();
    bolusDate.setHours(hours, minutes, 0);
    const diffMins = (now - bolusDate) / 60000;
    if (diffMins < 0) return null;
    if (diffMins < 90)
      return {
        color: 'bg-[#FDECEC]',
        textColor: 'text-[#DC2626]',
        border: 'border-red-200',
        text: '⚠️ Peak-Wirkung – Hypo-Gefahr hoch',
      };
    if (diffMins < 180)
      return {
        color: 'bg-[#FEF3C7]',
        textColor: 'text-[#D97706]',
        border: 'border-amber-200',
        text: 'Insulin noch aktiv (IOB)',
      };
    return {
      color: 'bg-[#E9FBEF]',
      textColor: 'text-[#15803D]',
      border: 'border-emerald-200',
      text: 'Insulin größtenteils abgebaut',
    };
  };
  const status = getStatus(lastBolus);
  return (
    <Card className={`border ${status ? status.border : 'border-slate-100'}`}>
      <div className="flex justify-between items-center mb-3">
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-1.5">
          <Syringe size={14} className="text-slate-400" /> Letzter Bolus
        </h3>
        {readOnly ? (
          <span className="font-semibold text-sm text-slate-700">
            {lastBolus || '--:--'}
          </span>
        ) : (
          <input
            type="time"
            value={lastBolus || ''}
            onChange={(e) => onUpdate('lastBolusTime', e.target.value)}
            className="text-sm font-semibold bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 outline-none focus:ring-2 focus:ring-[#2563EB]/40 transition-shadow"
          />
        )}
      </div>
      {status && (
        <div
          className={`text-xs font-medium p-3 rounded-2xl ${status.color} ${status.textColor}`}
        >
          {status.text}
        </div>
      )}
    </Card>
  );
};

const ProgressBadge = ({
  exercise,
  setIndex,
  currentWeight,
  currentReps,
  lastSessionLogs,
  exerciseHistory,
}) => {
  const lastSession = lastSessionLogs?.[exercise];

  if (!currentWeight || !currentReps) return null;

  // Kein Vergleich möglich
  if (!lastSession || !lastSession[setIndex]) {
    return (
      <div className="mt-2 px-3 py-2 rounded-lg bg-blue-50 border border-blue-200 flex items-center gap-2 animate-in slide-in-from-bottom-2">
        <span className="text-sm">✨</span>
        <span className="text-xs font-semibold text-blue-700">
          Erstes Mal geloggt!
        </span>
      </div>
    );
  }

  const lastSet = lastSession[setIndex];
  const lastWeight = parseFloat(lastSet.weight) || 0;
  const lastReps = parseInt(lastSet.reps) || 0;

  const currentVolume = currentWeight * currentReps;
  const lastVolume = lastWeight * lastReps;

  const weightDiff = currentWeight - lastWeight;
  const repsDiff = currentReps - lastReps;

  let badge = null;

  // Gewicht gestiegen
  if (weightDiff > 0) {
    badge = {
      icon: '💪',
      text: `+${weightDiff.toFixed(1)} kg vs. letzte Woche`,
      color: 'text-green-700',
      bgColor: 'bg-green-50',
      borderColor: 'border-green-200',
    };
  }
  // Gleiches Gewicht, aber mehr Reps
  else if (weightDiff === 0 && repsDiff > 0) {
    badge = {
      icon: '✅',
      text: `+${repsDiff} Rep${repsDiff > 1 ? 's' : ''} – starke Steigerung!`,
      color: 'text-emerald-700',
      bgColor: 'bg-emerald-50',
      borderColor: 'border-emerald-200',
    };
  }
  // Gleiches Gewicht, gleiche Reps
  else if (weightDiff === 0 && repsDiff === 0) {
    badge = {
      icon: '🔄',
      text: 'Gleich wie letztes Mal – solide',
      color: 'text-slate-600',
      bgColor: 'bg-slate-50',
      borderColor: 'border-slate-200',
    };
  }
  // Volume ähnlich (±5%)
  else if (
    currentVolume >= lastVolume * 0.95 &&
    currentVolume <= lastVolume * 1.05
  ) {
    badge = {
      icon: '📊',
      text: 'Ähnliches Volume – auf dem richtigen Weg',
      color: 'text-yellow-700',
      bgColor: 'bg-yellow-50',
      borderColor: 'border-yellow-200',
    };
  }
  // Deutlich weniger
  else if (currentVolume < lastVolume * 0.95) {
    const volumeDrop = (
      ((lastVolume - currentVolume) / lastVolume) *
      100
    ).toFixed(0);
    badge = {
      icon: '⚠️',
      text:
        weightDiff < 0
          ? `${Math.abs(weightDiff).toFixed(1)} kg weniger – Recovery Day?`
          : `${volumeDrop}% weniger Volume – alles OK?`,
      color: 'text-orange-700',
      bgColor: 'bg-orange-50',
      borderColor: 'border-orange-200',
    };
  }

  if (!badge) return null;

  return (
    <div
      className={`mt-2 px-3 py-2 rounded-lg ${badge.bgColor} border ${badge.borderColor} flex items-center gap-2 animate-in slide-in-from-bottom-2`}
    >
      <span className="text-sm">{badge.icon}</span>
      <span className={`text-xs font-semibold ${badge.color}`}>
        {badge.text}
      </span>
    </div>
  );
};

const BestSetIndicator = ({
  isCurrentBest,
  isAllTimePR,
  previousPR,
  currentVolume,
}) => {
  if (!isCurrentBest && !isAllTimePR) return null;

  if (isAllTimePR) {
    return (
      <div className="mt-2 px-3 py-2 rounded-lg bg-gradient-to-r from-amber-50 to-orange-50 border-2 border-amber-400 flex items-center gap-2 animate-in slide-in-from-bottom-2">
        <span className="text-base">🔥</span>
        <div>
          <div className="text-xs font-bold text-amber-900">
            NEUER PERSONAL RECORD!
          </div>
          {previousPR > 0 && (
            <div className="text-[10px] text-amber-700 mt-0.5">
              Vorheriger PR: {previousPR} kg Volume
            </div>
          )}
        </div>
      </div>
    );
  }

  if (isCurrentBest) {
    return (
      <div className="mt-2 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 flex items-center gap-2 animate-in slide-in-from-bottom-2">
        <span className="text-sm">🏆</span>
        <span className="text-xs font-semibold text-amber-900">
          BEST SET (Heute) – {currentVolume} kg Volume
        </span>
      </div>
    );
  }

  return null;
};

const GlucoseGuard = ({ start, end, onUpdate, readOnly }) => {
  const getAdvice = (val) => {
    if (!val) return null;
    const num = parseInt(val);
    if (num < 90)
      return {
        bgColor: 'bg-[#FDECEC]',
        textColor: 'text-[#DC2626]',
        borderColor: 'border-red-200',
        icon: AlertTriangle,
        text: 'Hypo-Bereich – 20g Carbs',
      };
    if (num > 250)
      return {
        bgColor: 'bg-[#FEF3C7]',
        textColor: 'text-[#D97706]',
        borderColor: 'border-amber-200',
        icon: AlertTriangle,
        text: 'Ketone prüfen, viel trinken',
      };
    if (num >= 120 && num <= 180)
      return {
        bgColor: 'bg-[#E9FBEF]',
        textColor: 'text-[#15803D]',
        borderColor: 'border-emerald-200',
        icon: CheckCircle,
        text: 'Perfekter anaboler Bereich',
      };
    return {
      bgColor: 'bg-[#E5F0FF]',
      textColor: 'text-[#2563EB]',
      borderColor: 'border-blue-200',
      icon: Info,
      text: 'Beobachten',
    };
  };
  const advice = getAdvice(start);
  const delta = start && end ? parseInt(end) - parseInt(start) : null;

  return (
    <Card
      className={`border transition-colors ${
        advice ? advice.borderColor : 'border-slate-100'
      }`}
    >
      <h4 className="font-semibold text-slate-800 mb-4 flex items-center gap-2 text-sm">
        <Activity size={18} className="text-[#34C759]" /> Blutzucker Training
      </h4>
      <div className="flex items-center gap-3 mb-4">
        <div className="flex-1">
          <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide block mb-1">
            Start
          </label>
          {readOnly ? (
            <div className="text-2xl font-semibold text-center text-slate-800">
              {start || '-'}
            </div>
          ) : (
            <input
              type="number"
              className="w-full font-semibold text-2xl text-center bg-slate-50 border border-slate-200 rounded-2xl py-2 outline-none focus:ring-2 focus:ring-[#2563EB]/40 transition-shadow"
              placeholder="---"
              value={start || ''}
              onChange={(e) => onUpdate('glucoseStart', e.target.value)}
            />
          )}
        </div>
        <div className="flex flex-col items-center pt-4">
          <ChevronRight size={20} className="text-slate-300" />
          {delta !== null && (
            <span
              className={`text-xs font-semibold mt-1 ${
                delta < 0 ? 'text-[#DC2626]' : 'text-[#15803D]'
              }`}
            >
              {delta > 0 ? '+' : ''}
              {delta}
            </span>
          )}
        </div>
        <div className="flex-1">
          <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide block mb-1">
            Ende
          </label>
          {readOnly ? (
            <div className="text-2xl font-semibold text-center text-slate-800">
              {end || '-'}
            </div>
          ) : (
            <input
              type="number"
              className="w-full font-semibold text-2xl text-center bg-slate-50 border border-slate-200 rounded-2xl py-2 outline-none focus:ring-2 focus:ring-[#2563EB]/40 transition-shadow"
              placeholder="---"
              value={end || ''}
              onChange={(e) => onUpdate('glucoseEnd', e.target.value)}
            />
          )}
        </div>
      </div>
      {advice && (
        <div
          className={`p-3 rounded-2xl flex gap-2 items-center text-xs font-medium ${advice.bgColor} ${advice.textColor}`}
        >
          <advice.icon size={16} /> {advice.text}
        </div>
      )}
    </Card>
  );
};

// --- 4. VIEW COMPONENTS ---

function AuthScreen() {
  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleAuth = async (e) => {
    e.preventDefault();
    setError('');
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const cred = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );
        await updateProfile(cred.user, { displayName: name });
        await setDoc(doc(db, 'artifacts', appId, 'users', cred.user.uid), {
          displayName: name,
          searchName: name.toLowerCase(),
          email: email,
          buddies: [],
          requests: [],
          customWorkouts: DEFAULT_WORKOUTS,
          customMeals: [],
          customSupplements: DEFAULT_SUPPLEMENTS,
          weightHistory: [],
          exerciseHistory: {},
        });
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleGuestLogin = async () => {
    try {
      await signInAnonymously(auth);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div
      className="min-h-screen bg-[#F5F5F7] flex flex-col justify-center p-6"
      style={{
        fontFamily: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
      }}
    >
      <div className="max-w-sm mx-auto w-full">
        <div className="mb-10 text-center">
          <div className="w-20 h-20 bg-white rounded-3xl shadow-[0_8px_30px_rgba(0,0,0,0.08)] flex items-center justify-center mx-auto mb-5">
            <Droplet className="text-[#34C759] fill-current w-10 h-10" />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 tracking-tight">
            GlucoFit
          </h1>
          <p className="text-slate-500 text-sm mt-1">Diabetes & Hypertrophie</p>
        </div>

        <form
          onSubmit={handleAuth}
          className="bg-white p-6 rounded-3xl border border-slate-100 shadow-[0_18px_40px_rgba(15,23,42,0.12)] space-y-4"
        >
          {error && (
            <div className="bg-[#FDECEC] text-[#DC2626] text-sm p-3 rounded-2xl font-medium">
              {error}
            </div>
          )}
          {!isLogin && (
            <div>
              <label className="text-xs font-semibold uppercase text-slate-400 tracking-wide block mb-1.5">
                Dein Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-slate-900 outline-none focus:ring-2 focus:ring-[#2563EB]/40 transition-shadow"
                required
              />
            </div>
          )}
          <div>
            <label className="text-xs font-semibold uppercase text-slate-400 tracking-wide block mb-1.5">
              E-Mail
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-slate-900 outline-none focus:ring-2 focus:ring-[#2563EB]/40 transition-shadow"
              required
            />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase text-slate-400 tracking-wide block mb-1.5">
              Passwort
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-slate-900 outline-none focus:ring-2 focus:ring-[#2563EB]/40 transition-shadow"
              required
            />
          </div>
          <button
            type="submit"
            className="w-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold py-4 rounded-2xl transition-colors mt-2"
          >
            {isLogin ? 'Einloggen' : 'Registrieren'}
          </button>
        </form>

        <div className="mt-8 flex flex-col items-center gap-4">
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-[#2563EB] text-sm font-medium hover:underline"
          >
            {isLogin
              ? 'Kein Account? Registrieren'
              : 'Account vorhanden? Login'}
          </button>
          <div className="flex items-center gap-3 w-full">
            <div className="h-px bg-slate-200 flex-1"></div>
            <span className="text-slate-400 text-xs font-medium">ODER</span>
            <div className="h-px bg-slate-200 flex-1"></div>
          </div>
          <button
            onClick={handleGuestLogin}
            className="flex items-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 px-6 py-3 rounded-2xl text-sm font-semibold text-slate-700 transition-colors shadow-sm"
          >
            <User size={18} className="text-slate-400" /> Als Gast testen
          </button>
        </div>
      </div>
    </div>
  );
}

function CommunityView({ currentUser, userData, onViewUser }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [loading, setLoading] = useState(false);

  const handleSearch = async () => {
    if (searchTerm.length < 3) return;
    setLoading(true);
    const usersRef = collection(db, 'artifacts', appId, 'users');
    const q = query(
      usersRef,
      where('searchName', '>=', searchTerm.toLowerCase()),
      where('searchName', '<=', searchTerm.toLowerCase() + '\uf8ff')
    );
    const snap = await getDocs(q);
    const results = snap.docs
      .map((d) => ({ uid: d.id, ...d.data() }))
      .filter((u) => u.uid !== currentUser.uid);
    setSearchResults(results);
    setLoading(false);
  };

  const sendRequest = async (targetUser) => {
    const targetRef = doc(db, 'artifacts', appId, 'users', targetUser.uid);
    await updateDoc(targetRef, {
      requests: arrayUnion({
        uid: currentUser.uid,
        name: currentUser.displayName || 'Unbekannt',
      }),
    });
    alert(`Anfrage an ${targetUser.displayName} gesendet!`);
  };

  const acceptRequest = async (req) => {
    const myRef = doc(db, 'artifacts', appId, 'users', currentUser.uid);
    const theirRef = doc(db, 'artifacts', appId, 'users', req.uid);
    await updateDoc(myRef, {
      buddies: arrayUnion({ uid: req.uid, name: req.name }),
      requests: arrayRemove(req),
    });
    await updateDoc(theirRef, {
      buddies: arrayUnion({
        uid: currentUser.uid,
        name: currentUser.displayName || 'Buddy',
      }),
    });
  };

  return (
    <div className="space-y-5 animate-in fade-in">
      <Card>
        <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <Search size={18} className="text-slate-400" /> Trainer & Buddies
          finden
        </h3>
        <div className="flex gap-2">
          <input
            className="flex-1 bg-slate-50 border border-slate-200 rounded-2xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/40 transition-shadow"
            placeholder="Name suchen..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <button
            onClick={handleSearch}
            className="bg-[#2563EB] hover:bg-[#1D4ED8] text-white px-5 rounded-2xl text-sm font-semibold transition-colors"
          >
            {loading ? '...' : 'Suchen'}
          </button>
        </div>
        <div className="mt-4 space-y-2">
          {searchResults.map((u) => (
            <div
              key={u.uid}
              className="flex justify-between items-center p-3 bg-slate-50 rounded-2xl border border-slate-100"
            >
              <span className="font-semibold text-sm text-slate-800">
                {u.displayName}
              </span>
              <button
                onClick={() => sendRequest(u)}
                className="text-xs bg-[#E5F0FF] text-[#2563EB] px-3 py-1.5 rounded-full flex items-center gap-1 font-semibold hover:bg-[#2563EB] hover:text-white transition-colors"
              >
                <UserPlus size={12} /> Hinzufügen
              </button>
            </div>
          ))}
        </div>
      </Card>

      {userData?.requests?.length > 0 && (
        <Card className="bg-[#FEF3C7]/50 border-amber-200">
          <h3 className="font-semibold text-amber-800 mb-3 text-sm">
            Offene Anfragen
          </h3>
          <div className="space-y-2">
            {userData.requests.map((req, i) => (
              <div
                key={i}
                className="flex justify-between items-center bg-white p-3 rounded-2xl border border-slate-100"
              >
                <span className="text-sm font-medium text-slate-700">
                  {req.name}
                </span>
                <div className="flex gap-2">
                  <button
                    onClick={() => acceptRequest(req)}
                    className="text-xs bg-[#E9FBEF] text-[#15803D] px-3 py-1.5 rounded-full font-semibold hover:bg-[#34C759] hover:text-white transition-colors"
                  >
                    Annehmen
                  </button>
                  <button className="text-xs bg-slate-100 text-slate-500 px-3 py-1.5 rounded-full font-medium hover:bg-slate-200 transition-colors">
                    Ablehnen
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <h3 className="font-semibold text-slate-800 mb-4 flex items-center gap-2">
          <Users size={18} className="text-slate-400" /> Dein Team
        </h3>
        <div className="space-y-2">
          {userData?.buddies?.length > 0 ? (
            userData.buddies.map((buddy) => (
              <div
                key={buddy.uid}
                onClick={() => onViewUser(buddy.uid, buddy.name)}
                className="flex justify-between items-center p-4 bg-white hover:bg-slate-50 rounded-2xl cursor-pointer transition-colors border border-slate-100"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-[#E5F0FF] rounded-full flex items-center justify-center text-[#2563EB]">
                    <UserCheck size={18} />
                  </div>
                  <span className="font-semibold text-sm text-slate-800">
                    {buddy.name}
                  </span>
                </div>
                <ChevronRight size={18} className="text-slate-300" />
              </div>
            ))
          ) : (
            <p className="text-sm text-slate-400 text-center py-4">
              Noch keine Buddies hinzugefügt.
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}

// Macro-Filler Database für Solver
const MACRO_FILLERS = [
  // Pure Protein (low carb, low fat)
  {
    name: 'Magerquark 100g',
    p: 13,
    c: 4,
    f: 0.2,
    icon: '🥛',
    tags: ['protein', 'lowcarb'],
  },
  {
    name: 'Putenbrust 100g',
    p: 24,
    c: 0,
    f: 1,
    icon: '🍗',
    tags: ['protein', 'noccarb'],
  },
  {
    name: 'Thunfisch Dose',
    p: 25,
    c: 0,
    f: 1,
    icon: '🐟',
    tags: ['protein', 'nocarb'],
  },
  {
    name: 'Whey Shake',
    p: 25,
    c: 2,
    f: 1,
    icon: '🥤',
    tags: ['protein', 'nocarb'],
  },
  {
    name: 'Eiweiß (3 Stück)',
    p: 12,
    c: 0,
    f: 0,
    icon: '🥚',
    tags: ['protein', 'nocarb'],
  },

  // Pure Carbs (low protein, low fat)
  {
    name: 'Reiswaffeln (2)',
    p: 1,
    c: 14,
    f: 0.5,
    icon: '🍘',
    tags: ['carbs', 'lowfat'],
  },
  { name: 'Banane', p: 1, c: 27, f: 0, icon: '🍌', tags: ['carbs', 'nofat'] },
  {
    name: 'Reis 100g gekocht',
    p: 3,
    c: 28,
    f: 0,
    icon: '🍚',
    tags: ['carbs', 'nofat'],
  },
  { name: 'Haferflocken 30g', p: 4, c: 18, f: 2, icon: '🌾', tags: ['carbs'] },

  // Pure Fats (low protein, low carb)
  {
    name: 'Mandeln 10 Stück',
    p: 2,
    c: 2,
    f: 6,
    icon: '🥜',
    tags: ['fats', 'lowcarb'],
  },
  {
    name: 'Olivenöl 1 EL',
    p: 0,
    c: 0,
    f: 14,
    icon: '🫒',
    tags: ['fats', 'nocarb'],
  },
  {
    name: 'Avocado 1/4',
    p: 1,
    c: 2,
    f: 8,
    icon: '🥑',
    tags: ['fats', 'lowcarb'],
  },
  {
    name: 'Erdnussbutter 1 TL',
    p: 2,
    c: 2,
    f: 4,
    icon: '🥜',
    tags: ['fats', 'lowcarb'],
  },

  // Balanced Options
  {
    name: 'Griechischer Joghurt 100g',
    p: 10,
    c: 4,
    f: 5,
    icon: '🥛',
    tags: ['balanced'],
  },
  { name: 'Käse 30g', p: 8, c: 0, f: 9, icon: '🧀', tags: ['protein', 'fats'] },
  {
    name: 'Ei gekocht',
    p: 6,
    c: 0.5,
    f: 5,
    icon: '🥚',
    tags: ['protein', 'fats'],
  },
];

function MacroTetrisSolver({
  totalP,
  totalC,
  totalF,
  goals,
  glucoseLevel,
  onAddSnack,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);

  // Berechne verbleibende Makros mit Defaults
  const remainingP = Math.max(0, (goals?.p || 220) - totalP);
  const remainingC = Math.max(0, (goals?.c || 150) - totalC);
  const remainingF = Math.max(0, (goals?.f || 80) - totalF);

  const totalRemaining = remainingP + remainingC + remainingF;

  // Zeige nur wenn signifikante Lücke (>10g total)
  const shouldShow = totalRemaining > 10;

  // Glucose-Aware Logic
  const allowCarbs = !glucoseLevel || glucoseLevel < 140;

  // Solver-Algorithmus
  const solveMacros = () => {
    const solutions = [];

    // Single-Item Solutions
    MACRO_FILLERS.forEach((food) => {
      // Skip carbs if glucose high
      if (!allowCarbs && food.c > 5) return;

      const pMatch = Math.abs(food.p - remainingP) / (remainingP || 1);
      const cMatch = Math.abs(food.c - remainingC) / (remainingC || 1);
      const fMatch = Math.abs(food.f - remainingF) / (remainingF || 1);

      const score = pMatch + cMatch + fMatch;

      if (score < 1.5) {
        // Good match
        solutions.push({
          items: [food],
          totalP: food.p,
          totalC: food.c,
          totalF: food.f,
          score,
        });
      }
    });

    // Two-Item Combos (nur wenn Single nicht perfekt)
    if (solutions.length < 3) {
      for (let i = 0; i < MACRO_FILLERS.length; i++) {
        for (let j = i + 1; j < MACRO_FILLERS.length; j++) {
          const food1 = MACRO_FILLERS[i];
          const food2 = MACRO_FILLERS[j];

          // Skip carbs if glucose high
          if (!allowCarbs && food1.c + food2.c > 5) continue;

          const totalP = food1.p + food2.p;
          const totalC = food1.c + food2.c;
          const totalF = food1.f + food2.f;

          const pMatch = Math.abs(totalP - remainingP) / (remainingP || 1);
          const cMatch = Math.abs(totalC - remainingC) / (remainingC || 1);
          const fMatch = Math.abs(totalF - remainingF) / (remainingF || 1);

          const score = pMatch + cMatch + fMatch;

          if (score < 1.0) {
            solutions.push({
              items: [food1, food2],
              totalP,
              totalC,
              totalF,
              score,
            });
          }
        }
      }
    }

    // Sortiere nach Score (beste zuerst)
    solutions.sort((a, b) => a.score - b.score);

    setSuggestions(solutions.slice(0, 3)); // Top 3
    setIsOpen(true);
  };

  if (!shouldShow) return null;

  return (
    <>
      <Card className="bg-gradient-to-br from-purple-50 to-pink-50 border-purple-200">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                <Activity size={20} className="text-white" strokeWidth={2.5} />
              </div>
              <div>
                <h3 className="font-bold text-slate-900">Macro-Tetris</h3>
                <p className="text-xs text-purple-700">
                  Fülle deine Lücken intelligent
                </p>
              </div>
            </div>

            <div className="flex gap-3 text-sm">
              {remainingP > 5 && (
                <div className="px-3 py-1.5 bg-blue-100 text-blue-900 rounded-full font-semibold text-xs">
                  +{Math.round(remainingP)}g Protein
                </div>
              )}
              {remainingC > 5 && allowCarbs && (
                <div className="px-3 py-1.5 bg-amber-100 text-amber-900 rounded-full font-semibold text-xs">
                  +{Math.round(remainingC)}g Carbs
                </div>
              )}
              {remainingF > 5 && (
                <div className="px-3 py-1.5 bg-green-100 text-green-900 rounded-full font-semibold text-xs">
                  +{Math.round(remainingF)}g Fett
                </div>
              )}
            </div>

            {!allowCarbs && remainingC > 5 && (
              <div className="mt-2 p-2 bg-orange-100 rounded-lg border border-orange-200">
                <p className="text-xs text-orange-800 font-medium">
                  ⚠️ Glucose {glucoseLevel} mg/dL – Keine Carb-Vorschläge
                </p>
              </div>
            )}
          </div>

          <button
            onClick={solveMacros}
            className="px-5 py-3 bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-bold rounded-xl transition-all shadow-lg shadow-purple-500/30"
          >
            🎯 Lösen
          </button>
        </div>
      </Card>

      {/* Solutions Modal */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-r from-purple-500 to-pink-500 p-5 text-white">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-bold text-lg">🎯 Perfekte Kombos</h3>
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1 hover:bg-white/20 rounded-full"
                >
                  <X size={22} />
                </button>
              </div>
              <p className="text-sm text-purple-100">
                {suggestions.length > 0
                  ? `${suggestions.length} Vorschläge gefunden`
                  : 'Keine passenden Combos gefunden'}
              </p>
            </div>

            <div className="p-5 space-y-3 max-h-96 overflow-y-auto">
              {suggestions.length === 0 ? (
                <div className="text-center py-8">
                  <div className="text-4xl mb-2">🤔</div>
                  <p className="text-slate-600 text-sm">
                    Keine perfekte Lösung gefunden.
                    <br />
                    Versuche manuelle Eingabe!
                  </p>
                </div>
              ) : (
                suggestions.map((solution, idx) => {
                  const diffP = solution.totalP - remainingP;
                  const diffC = solution.totalC - remainingC;
                  const diffF = solution.totalF - remainingF;

                  return (
                    <div
                      key={idx}
                      className="p-4 rounded-xl bg-gradient-to-br from-slate-50 to-slate-100 border-2 border-slate-200 hover:border-purple-400 transition-colors"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          {solution.items.map((item, i) => (
                            <div
                              key={i}
                              className="flex items-center gap-2 mb-1"
                            >
                              <span className="text-xl">{item.icon}</span>
                              <span className="font-semibold text-sm text-slate-900">
                                {item.name}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="text-xs bg-purple-100 text-purple-900 px-2.5 py-1 rounded-full font-bold">
                          #{idx + 1}
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mb-3">
                        <div className="text-center">
                          <div className="text-xs text-slate-500 mb-1">
                            Protein
                          </div>
                          <div className="font-bold text-slate-900">
                            {Math.round(solution.totalP)}g
                          </div>
                          <div
                            className={`text-xs font-semibold ${
                              Math.abs(diffP) < 3
                                ? 'text-green-600'
                                : 'text-orange-600'
                            }`}
                          >
                            {diffP > 0 ? '+' : ''}
                            {Math.round(diffP)}g
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="text-xs text-slate-500 mb-1">
                            Carbs
                          </div>
                          <div className="font-bold text-slate-900">
                            {Math.round(solution.totalC)}g
                          </div>
                          <div
                            className={`text-xs font-semibold ${
                              Math.abs(diffC) < 3
                                ? 'text-green-600'
                                : 'text-orange-600'
                            }`}
                          >
                            {diffC > 0 ? '+' : ''}
                            {Math.round(diffC)}g
                          </div>
                        </div>
                        <div className="text-center">
                          <div className="text-xs text-slate-500 mb-1">
                            Fett
                          </div>
                          <div className="font-bold text-slate-900">
                            {Math.round(solution.totalF)}g
                          </div>
                          <div
                            className={`text-xs font-semibold ${
                              Math.abs(diffF) < 3
                                ? 'text-green-600'
                                : 'text-orange-600'
                            }`}
                          >
                            {diffF > 0 ? '+' : ''}
                            {Math.round(diffF)}g
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          solution.items.forEach((item) => {
                            onAddSnack({
                              name: item.name,
                              p: item.p,
                              c: item.c,
                              f: item.f,
                              icon: item.icon,
                            });
                          });
                          setIsOpen(false);
                        }}
                        className="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-bold py-2.5 rounded-xl transition-all"
                      >
                        ✅ Hinzufügen
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function DashboardView({
  data,
  userData,
  updateDay,
  readOnly,
  onAddWeight,
  viewingUserId,
}) {
  const toast = useToast();
  if (!data)
    return (
      <div className="text-center text-slate-400 py-10">Lade Daten...</div>
    );

  const isSaturday = new Date().getDay() === 6;
  const planKey = isSaturday ? 'saturday' : data.type;
  const currentPlan = DEFAULT_MEALS[planKey] || DEFAULT_MEALS.rest;
  const supplements = userData?.customSupplements || DEFAULT_SUPPLEMENTS;

  // Macro Calculation
  let totalP = 0,
    totalC = 0,
    totalF = 0;
  ['breakfast', 'lunch', 'snack', 'dinner'].forEach((key) => {
    if (data.meals && data.meals[key]) {
      // Simplified logic for macro calculation from meals/swaps
      const meal = currentPlan[key];
      if (meal) {
        totalP += meal.p || 0;
        totalC += meal.c || 0;
        totalF += meal.f || 0;
      }
    }
  });
  // Snacks
  (data.snacks || []).forEach((snack) => {
    totalP += parseFloat(snack.p) || 0;
    totalC += parseFloat(snack.c) || 0;
    totalF += parseFloat(snack.f) || 0;
  });
  // Whey supp check
  const suppsDone = Object.values(data.supplements || {}).filter(
    Boolean
  ).length;
  if (data.supplements?.whey_crea) {
    totalP += 30;
    totalC += 3;
    totalF += 1;
  }

  const goals = { p: 220, c: data.type === 'training' ? 350 : 150, f: 80 };

  // Weight Logic
  const weightData = userData?.weightHistory || [];
  const chartData = weightData.slice(-7);
  const [weightInput, setWeightInput] = useState('');
  const [photoData, setPhotoData] = useState(null);
  const [showGallery, setShowGallery] = useState(false);
  const fileInputRef = useRef(null);

  const handlePhotoSelect = async (e) => {
    if (e.target.files && e.target.files[0]) {
      const compressed = await compressImage(e.target.files[0]);
      setPhotoData(compressed);
      toast?.('📸 Foto hinzugefügt', 'success');
    }
  };

  const handleSaveWeight = () => {
    if (!weightInput) return;
    onAddWeight(weightInput, photoData);
    toast?.(`💪 ${weightInput} kg gespeichert`, 'success');
    setWeightInput('');
    setPhotoData(null);
  };

  // Water update mit Toast
  const handleWaterChange = (delta) => {
    const newVal = Math.max(0, (data.water || 0) + delta);
    updateDay('water', newVal);
    if (delta > 0) toast?.(`💧 +${delta}L`, 'info');
  };

  return (
    <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4">
      {/* WEEKLY SPLIT VISUALIZER - Wochenübersicht für Split-Kontrolle */}
      <WeeklySplitVisualizer
        userId={userData?.id || viewingUserId}
        currentDayData={data}
      />

      {/* Daily Flow Navigator - NEUE KOMPONENTE */}
      <DailyFlowCard
        data={data}
        userData={userData}
        updateDay={updateDay}
        readOnly={readOnly}
        onNavigate={(tab) => {
          // Trigger custom event für Tab-Navigation
          const event = new CustomEvent('glucofit-navigate', {
            detail: { tab },
          });
          window.dispatchEvent(event);
        }}
      />

      <Card className="flex justify-between items-center">
        <div>
          <h2 className="font-semibold text-lg text-slate-800">Tagesmodus</h2>
          <p className="text-slate-500 text-xs mt-0.5">
            {data.type === 'training'
              ? 'High Carb / Insulin'
              : 'Low Carb / Fett-Fokus'}
          </p>
        </div>
        {!readOnly && (
          <div className="flex bg-slate-100 p-1 rounded-2xl">
            <button
              onClick={() => updateDay('type', 'training')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                data.type === 'training'
                  ? 'bg-[#34C759] text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Training
            </button>
            <button
              onClick={() => updateDay('type', 'rest')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                data.type === 'rest'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Ruhetag
            </button>
          </div>
        )}
      </Card>

      <IOBGuard
        lastBolus={data.lastBolusTime}
        onUpdate={updateDay}
        readOnly={readOnly}
      />

      {/* MACRO TETRIS SOLVER */}
      {!readOnly && (
        <MacroTetrisSolver
          totalP={totalP}
          totalC={totalC}
          totalF={totalF}
          goals={goals}
          glucoseLevel={data.glucoseEnd ? parseInt(data.glucoseEnd) : null}
          onAddSnack={(snack) => {
            const newSnacks = [...(data.snacks || []), snack];
            updateDay('snacks', newSnacks);
          }}
        />
      )}

      <Card>
        <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-4">
          Makronährstoffe
        </h3>
        <div className="space-y-4">
          <MacroBar
            label="Protein"
            val={totalP}
            max={goals.p}
            color="bg-[#2563EB]"
          />
          <MacroBar
            label="Kohlenhydrate"
            val={totalC}
            max={goals.c}
            color="bg-[#34C759]"
          />
          <MacroBar
            label="Fette"
            val={totalF}
            max={goals.f}
            color="bg-[#F59E0B]"
          />
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-4">
        <Card className="flex flex-col justify-between items-center bg-[#E5F0FF]/50 border-blue-100">
          <div className="text-xs font-semibold text-[#2563EB] uppercase tracking-wide mb-2">
            Wasser
          </div>
          <div className="text-3xl font-semibold text-[#2563EB] mb-3">
            {data.water || 0}
            <span className="text-sm text-[#2563EB]/60 ml-0.5">L</span>
          </div>
          {!readOnly && (
            <div className="flex gap-3">
              <button
                onClick={() => handleWaterChange(-0.5)}
                className="w-9 h-9 rounded-full bg-white text-[#2563EB] shadow-sm flex items-center justify-center hover:scale-105 transition-transform border border-slate-100"
              >
                <Minus size={16} />
              </button>
              <button
                onClick={() => handleWaterChange(0.5)}
                className="w-9 h-9 rounded-full bg-[#2563EB] text-white shadow-sm flex items-center justify-center hover:scale-105 transition-transform"
              >
                <Plus size={16} />
              </button>
            </div>
          )}
        </Card>

        <Card className="flex flex-col justify-between">
          <div className="flex justify-between items-center mb-2">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
              Gewicht
            </div>
            <button
              onClick={() => setShowGallery(true)}
              className="text-[10px] bg-slate-100 px-2.5 py-1 rounded-full text-slate-600 hover:bg-slate-200 font-medium transition-colors"
            >
              Galerie
            </button>
          </div>
          <div className="h-12 w-full mb-2 flex items-center justify-center text-[#15803D] font-semibold text-xl">
            {chartData.length > 0
              ? `${chartData[chartData.length - 1].kg} kg`
              : '– kg'}
          </div>
          {!readOnly && (
            <div className="flex gap-1.5 items-center">
              <input
                type="number"
                placeholder="kg"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-xs font-semibold text-center outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
              />
              <input
                type="file"
                accept="image/*"
                className="hidden"
                ref={fileInputRef}
                onChange={handlePhotoSelect}
              />
              <button
                onClick={() => fileInputRef.current.click()}
                className={`p-2 rounded-xl text-xs transition-colors ${
                  photoData
                    ? 'bg-[#E9FBEF] text-[#15803D]'
                    : 'bg-slate-100 text-slate-400 hover:bg-slate-200'
                }`}
              >
                <Camera size={16} />
              </button>
              <button
                onClick={handleSaveWeight}
                className="bg-[#2563EB] text-white p-2 rounded-xl text-xs font-semibold hover:bg-[#1D4ED8] transition-colors"
              >
                <Plus size={16} />
              </button>
            </div>
          )}
        </Card>
      </div>

      {/* GALLERY MODAL */}
      {showGallery && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-sm p-5 shadow-2xl h-[80vh] flex flex-col">
            <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-lg text-slate-800">
                Body Timeline
              </h3>
              <button
                onClick={() => setShowGallery(false)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={20} className="text-slate-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-4">
              {weightData
                .slice()
                .reverse()
                .map((entry, i) => (
                  <div
                    key={i}
                    className="flex gap-4 border-b border-slate-100 pb-4"
                  >
                    <div className="w-24 h-32 bg-slate-100 rounded-2xl overflow-hidden shrink-0 flex items-center justify-center">
                      {entry.photo ? (
                        <img
                          src={entry.photo}
                          className="w-full h-full object-cover"
                          alt="Progress"
                        />
                      ) : (
                        <ImageIcon className="text-slate-300" size={24} />
                      )}
                    </div>
                    <div className="py-2">
                      <div className="font-mono text-xs text-slate-400">
                        {entry.date}
                      </div>
                      <div className="font-semibold text-2xl text-slate-800 mt-1">
                        {entry.kg} kg
                      </div>
                      <div className="text-xs text-[#15803D] font-medium mt-2 bg-[#E9FBEF] px-2 py-1 rounded-full inline-block">
                        Lean Bulk
                      </div>
                    </div>
                  </div>
                ))}
              {weightData.length === 0 && (
                <p className="text-center text-slate-400 mt-10">
                  Noch keine Einträge.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SessionPerformanceCard({
  exerciseLogs,
  lastSessionLogs,
  exerciseHistory,
}) {
  // Berechne Session-Stats
  const stats = {
    totalExercises: 0,
    totalSets: 0,
    totalVolume: 0,
    prsAchieved: 0,
    improvements: 0,
    regressions: 0,
    percentageChange: 0,
  };

  let lastSessionVolume = 0;

  Object.entries(exerciseLogs).forEach(([exName, sets]) => {
    if (!sets || sets.length === 0) return;

    // Filter valid sets
    const validSets = sets.filter((s) => s.weight && s.reps);
    if (validSets.length === 0) return;

    stats.totalExercises++;
    stats.totalSets += validSets.length;

    // Calculate volume
    const exerciseVolume = validSets.reduce(
      (sum, s) => sum + parseFloat(s.weight) * parseInt(s.reps),
      0
    );
    stats.totalVolume += exerciseVolume;

    // Compare to last session
    const lastSets = lastSessionLogs?.[exName];
    if (lastSets && Array.isArray(lastSets)) {
      const lastVolume = lastSets.reduce(
        (sum, s) => sum + (parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0),
        0
      );
      lastSessionVolume += lastVolume;

      if (exerciseVolume > lastVolume * 1.05) stats.improvements++;
      else if (exerciseVolume < lastVolume * 0.95) stats.regressions++;
    }

    // Check for PRs
    const history = exerciseHistory?.[exName] || [];
    const allTimeBestVolume = history.reduce((max, session) => {
      const sessionMax = Math.max(
        ...(session.sets || []).map((s) => s.volume || 0),
        0
      );
      return Math.max(max, sessionMax);
    }, 0);

    const todayBestVolume = Math.max(
      ...validSets.map((s) => parseFloat(s.weight) * parseInt(s.reps))
    );

    if (todayBestVolume > allTimeBestVolume) {
      stats.prsAchieved++;
    }
  });

  // Calculate percentage change
  if (lastSessionVolume > 0) {
    stats.percentageChange =
      ((stats.totalVolume - lastSessionVolume) / lastSessionVolume) * 100;
  }

  // Determine performance level
  let performanceLevel = 'stable';
  let performanceIcon = '➡️';
  let performanceColor = 'slate';
  let performanceText = 'Solide Session';

  if (stats.percentageChange > 5) {
    performanceLevel = 'peak';
    performanceIcon = '🚀';
    performanceColor = 'green';
    performanceText = 'Peak Performance!';
  } else if (stats.percentageChange > 2) {
    performanceLevel = 'improved';
    performanceIcon = '📈';
    performanceColor = 'emerald';
    performanceText = 'Stärker als letzte Session';
  } else if (stats.percentageChange < -5) {
    performanceLevel = 'recovery';
    performanceIcon = '🔋';
    performanceColor = 'orange';
    performanceText = 'Recovery Day';
  } else if (stats.percentageChange < -2) {
    performanceLevel = 'lower';
    performanceIcon = '📉';
    performanceColor = 'amber';
    performanceText = 'Etwas schwächer';
  }

  // Don't show if no data
  if (stats.totalSets === 0) return null;

  return (
    <Card
      className={`border-2 ${
        performanceLevel === 'peak'
          ? 'bg-gradient-to-br from-green-50 to-emerald-50 border-green-300'
          : performanceLevel === 'improved'
          ? 'bg-gradient-to-br from-emerald-50 to-green-50 border-emerald-300'
          : performanceLevel === 'recovery'
          ? 'bg-gradient-to-br from-orange-50 to-amber-50 border-orange-300'
          : performanceLevel === 'lower'
          ? 'bg-gradient-to-br from-amber-50 to-yellow-50 border-amber-300'
          : 'bg-gradient-to-br from-slate-50 to-gray-50 border-slate-300'
      }`}
    >
      <div className="flex items-center gap-3 mb-4">
        <div
          className={`w-12 h-12 rounded-full bg-gradient-to-br ${
            performanceLevel === 'peak'
              ? 'from-green-500 to-emerald-600'
              : performanceLevel === 'improved'
              ? 'from-emerald-500 to-green-600'
              : performanceLevel === 'recovery'
              ? 'from-orange-500 to-amber-600'
              : performanceLevel === 'lower'
              ? 'from-amber-500 to-yellow-600'
              : 'from-slate-500 to-gray-600'
          } flex items-center justify-center text-2xl`}
        >
          {performanceIcon}
        </div>
        <div>
          <h3 className="font-bold text-lg text-slate-900">
            Session Performance
          </h3>
          <p
            className={`text-sm font-semibold ${
              performanceColor === 'green'
                ? 'text-green-700'
                : performanceColor === 'emerald'
                ? 'text-emerald-700'
                : performanceColor === 'orange'
                ? 'text-orange-700'
                : performanceColor === 'amber'
                ? 'text-amber-700'
                : 'text-slate-600'
            }`}
          >
            {performanceText}
          </p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 mb-4">
        <div className="p-3 bg-white rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 mb-1">Total Volume</div>
          <div className="text-2xl font-bold text-slate-900">
            {Math.round(stats.totalVolume)}
          </div>
          <div className="text-xs text-slate-400">kg</div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 mb-1">vs. Letzte Session</div>
          <div
            className={`text-2xl font-bold ${
              stats.percentageChange > 0
                ? 'text-green-600'
                : stats.percentageChange < 0
                ? 'text-orange-600'
                : 'text-slate-600'
            }`}
          >
            {stats.percentageChange > 0 ? '+' : ''}
            {stats.percentageChange.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-400">Change</div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 mb-1">Übungen</div>
          <div className="text-2xl font-bold text-slate-900">
            {stats.totalExercises}
          </div>
          <div className="text-xs text-slate-400">{stats.totalSets} Sets</div>
        </div>

        <div className="p-3 bg-white rounded-xl border border-slate-200">
          <div className="text-xs text-slate-500 mb-1">PRs</div>
          <div className="text-2xl font-bold text-amber-600">
            {stats.prsAchieved}
          </div>
          <div className="text-xs text-slate-400">Neue Records</div>
        </div>
      </div>

      {/* Performance Breakdown */}
      {(stats.improvements > 0 || stats.regressions > 0) && (
        <div className="flex gap-2">
          {stats.improvements > 0 && (
            <div className="flex-1 p-2 bg-green-100 rounded-lg border border-green-200">
              <div className="text-xs text-green-800 font-semibold">
                ↗️ {stats.improvements} Stärker
              </div>
            </div>
          )}
          {stats.regressions > 0 && (
            <div className="flex-1 p-2 bg-orange-100 rounded-lg border border-orange-200">
              <div className="text-xs text-orange-800 font-semibold">
                ↘️ {stats.regressions} Schwächer
              </div>
            </div>
          )}
        </div>
      )}

      {/* Peak Performance Message */}
      {performanceLevel === 'peak' && (
        <div className="mt-3 p-3 bg-green-100 rounded-xl border border-green-300">
          <p className="text-sm text-green-900 font-semibold">
            🎯{' '}
            <strong>
              Heute bist du {stats.percentageChange.toFixed(0)}% stärker als
              letzte Session!
            </strong>{' '}
            Weiter so! 💪
          </p>
        </div>
      )}
    </Card>
  );
}

function TrainingView({
  data,
  userData,
  updateDay,
  updateUserField,
  triggerTimer,
  readOnly,
}) {
  if (!data || !userData) return null;

  const workouts = userData.customWorkouts || DEFAULT_WORKOUTS;
  const lastSessionLogs = userData.lastSessionLogs || {};
  const [selectedWorkout, setSelectedWorkout] = useState(data.workout || null);
  const [exerciseLogs, setExerciseLogs] = useState(data.workoutLogs || {});

  // Edit & History States
  const [expandedEx, setExpandedEx] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [newExName, setNewExName] = useState('');
  const [newItemName, setNewItemName] = useState('');
  const [historyModal, setHistoryModal] = useState(null);
  const [painModalExercise, setPainModalExercise] = useState(null);

  // Init Logs
  useEffect(() => {
    if (
      selectedWorkout &&
      Object.keys(exerciseLogs).length === 0 &&
      !readOnly
    ) {
      const plan = workouts[selectedWorkout];
      const preFilledLogs = {};
      plan.exercises.forEach((exName) => {
        const lastLog = lastSessionLogs[exName];
        preFilledLogs[exName] =
          lastLog && Array.isArray(lastLog)
            ? lastLog.map((set) => ({ ...set, notes: '' }))
            : [{}, {}, {}];
      });
      setExerciseLogs(preFilledLogs);
    } else if (readOnly && data.workoutLogs) {
      setExerciseLogs(data.workoutLogs);
    }
  }, [selectedWorkout, readOnly]);

  const handleSetChange = (exName, setIndex, field, val) => {
    if (readOnly) return;
    const currentLogs = exerciseLogs[exName] || [{}, {}, {}];
    const newSets = [...currentLogs];
    newSets[setIndex] = { ...newSets[setIndex], [field]: val };
    setExerciseLogs({ ...exerciseLogs, [exName]: newSets });
  };

  // NEU: Set hinzufügen
  const addSet = (exName) => {
    if (readOnly) return;
    const currentSets = exerciseLogs[exName] || [{}, {}, {}];
    setExerciseLogs({
      ...exerciseLogs,
      [exName]: [...currentSets, {}],
    });
  };

  // NEU: Set entfernen
  const removeSet = (exName, setIndex) => {
    if (readOnly) return;
    const currentSets = exerciseLogs[exName] || [{}, {}, {}];
    if (currentSets.length <= 1) {
      alert('Mindestens 1 Set erforderlich!');
      return;
    }
    const newSets = currentSets.filter((_, idx) => idx !== setIndex);
    setExerciseLogs({
      ...exerciseLogs,
      [exName]: newSets,
    });
  };

  // NEU: Schmerz für spezifische Übung speichern
  const savePainForExercise = async (exName, level, area, notes) => {
    if (!data.exercisePain) {
      await updateDay('exercisePain', {});
    }

    const newPainData = {
      ...data.exercisePain,
      [exName]: {
        level,
        area,
        notes,
        timestamp: new Date().toISOString(),
      },
    };

    await updateDay('exercisePain', newPainData);
    setPainModalExercise(null);
  };

  const saveWorkout = async () => {
    await updateDay('workout', selectedWorkout);
    await updateDay('workoutLogs', exerciseLogs);

    const updatedLastLogs = { ...lastSessionLogs, ...exerciseLogs };
    await updateUserField('lastSessionLogs', updatedLastLogs);

    // Erweiterte Exercise History mit Volume & PR-Tracking
    const newHistory = { ...userData.exerciseHistory } || {};
    const todayStr = new Date().toISOString().split('T')[0];

    Object.entries(exerciseLogs).forEach(([exName, sets]) => {
      // Filter nur Sets mit Daten
      const validSets = sets.filter((s) => s.weight && s.reps);
      if (validSets.length === 0) return;

      // Berechne Volume für jedes Set
      const setsWithVolume = validSets.map((s, idx) => ({
        weight: parseFloat(s.weight),
        reps: parseInt(s.reps),
        volume: parseFloat(s.weight) * parseInt(s.reps),
        notes: s.notes || '',
      }));

      // Finde bestes Set (höchstes Volume)
      const bestSet = setsWithVolume.reduce(
        (max, curr, idx) =>
          curr.volume > max.volume ? { ...curr, index: idx } : max,
        { volume: 0, index: 0 }
      );

      const totalVolume = setsWithVolume.reduce((sum, s) => sum + s.volume, 0);

      // Prüfe gegen bisherige PRs
      const existingHistory = newHistory[exName] || [];
      const allTimeBestVolume = existingHistory.reduce((max, session) => {
        const sessionMax = Math.max(
          ...(session.sets || []).map((s) => s.volume || 0),
          0
        );
        return Math.max(max, sessionMax);
      }, 0);

      const hadPR = bestSet.volume > allTimeBestVolume;

      // Speichere Session
      const sessionData = {
        date: todayStr,
        sets: setsWithVolume,
        bestSet: {
          index: bestSet.index,
          volume: bestSet.volume,
          weight: bestSet.weight,
          reps: bestSet.reps,
        },
        hadPR,
        totalVolume,
        glucoseStart: data.glucoseStart || null, // Optional: BZ-Korrelation
        glucoseEnd: data.glucoseEnd || null,
      };

      if (!newHistory[exName]) newHistory[exName] = [];

      // Update existing entry oder füge neu hinzu
      const existingIndex = newHistory[exName].findIndex(
        (e) => e.date === todayStr
      );
      if (existingIndex >= 0) {
        newHistory[exName][existingIndex] = sessionData;
      } else {
        newHistory[exName].push(sessionData);
      }

      // Behalte nur letzte 30 Sessions pro Übung (Performance)
      newHistory[exName] = newHistory[exName]
        .sort((a, b) => new Date(b.date) - new Date(a.date))
        .slice(0, 30);
    });

    await updateUserField('exerciseHistory', newHistory);
  };

  // EDIT FUNCTIONS
  const addExercise = async () => {
    if (!newExName || !selectedWorkout) return;
    const newWorkouts = { ...workouts };
    newWorkouts[selectedWorkout].exercises.push(newExName);
    await updateUserField('customWorkouts', newWorkouts);
    setNewExName('');
  };
  const addItem = async (type) => {
    // warmup | rehab
    if (!newItemName || !selectedWorkout) return;
    const newWorkouts = { ...workouts };
    if (!newWorkouts[selectedWorkout][type])
      newWorkouts[selectedWorkout][type] = [];
    newWorkouts[selectedWorkout][type].push(newItemName);
    await updateUserField('customWorkouts', newWorkouts);
    setNewItemName('');
  };
  const removeExercise = async (exName) => {
    if (!confirm(`Löschen?`)) return;
    const newWorkouts = { ...workouts };
    newWorkouts[selectedWorkout].exercises = newWorkouts[
      selectedWorkout
    ].exercises.filter((e) => e !== exName);
    await updateUserField('customWorkouts', newWorkouts);
  };
  const removeItem = async (type, item) => {
    if (!confirm(`Löschen?`)) return;
    const newWorkouts = { ...workouts };
    newWorkouts[selectedWorkout][type] = newWorkouts[selectedWorkout][
      type
    ].filter((e) => e !== item);
    await updateUserField('customWorkouts', newWorkouts);
  };

  if (!selectedWorkout) {
    if (readOnly && !data.workout)
      return (
        <div className="text-center text-slate-400 mt-10">
          Kein Training heute.
        </div>
      );
    return (
      <div className="space-y-5">
        <Card className="bg-gradient-to-br from-blue-50 to-indigo-100 border-blue-200">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/30">
              <Dumbbell size={24} className="text-white" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-900">
                {readOnly ? 'Heutiges Training' : 'Workout auswählen'}
              </h3>
              <p className="text-xs text-blue-700">Tap für schnellen Start</p>
            </div>
          </div>
        </Card>

        {/* Quick Workout Selector - Große Touch-Targets */}
        <QuickWorkoutSelector
          workouts={workouts}
          selectedWorkout={null}
          onSelect={setSelectedWorkout}
          todayType={data.type}
        />
      </div>
    );
  }

  const plan = workouts[selectedWorkout];

  return (
    <div className="space-y-5 pb-24">
      {/* Header mit Session Progress */}
      <Card className="bg-gradient-to-br from-slate-800 to-slate-900 text-white p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center">
              <Dumbbell size={20} className="text-white" />
            </div>
            <div>
              <h3 className="font-bold text-lg truncate pr-2">
                {plan.name.split('(')[0].trim()}
              </h3>
              <p className="text-xs text-slate-400">
                {plan.exercises.length} Übungen
              </p>
            </div>
          </div>
          {!readOnly && (
            <div className="flex gap-2 items-center">
              <button
                onClick={() => setIsEditing(!isEditing)}
                className={`p-2 rounded-xl transition-colors ${
                  isEditing ? 'bg-white/20' : 'bg-white/10 hover:bg-white/20'
                }`}
              >
                {isEditing ? <X size={16} /> : <Edit2 size={16} />}
              </button>
              <button
                onClick={() => setSelectedWorkout(null)}
                className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg font-medium transition-colors"
              >
                Ändern
              </button>
            </div>
          )}
        </div>

        {/* Session Progress Bar */}
        <SessionProgressBar
          exerciseLogs={exerciseLogs}
          totalExercises={plan.exercises.length}
        />
      </Card>

      <GlucoseGuard
        start={data.glucoseStart}
        end={data.glucoseEnd}
        onUpdate={updateDay}
        readOnly={readOnly}
      />

      {/* PAIN TRACKER */}
      {!readOnly && (
        <Card className="border-amber-100 bg-[#FEF3C7]/30">
          <div className="flex justify-between items-center mb-3">
            <div className="flex items-center gap-2">
              <Activity className="text-[#D97706]" size={18} />
              <span className="font-semibold text-slate-800">
                Schmerz-Check
              </span>
            </div>
            <span className="text-xs font-semibold bg-white px-3 py-1 rounded-full border border-amber-200 text-[#D97706]">
              Level: {data.painLevel || 0}
            </span>
          </div>
          <input
            type="range"
            min="0"
            max="10"
            step="1"
            value={data.painLevel || 0}
            onChange={(e) => updateDay('painLevel', parseInt(e.target.value))}
            className="w-full accent-[#D97706] h-2 bg-amber-200 rounded-full appearance-none cursor-pointer mb-3"
          />
          {data.painLevel > 0 && (
            <select
              className="w-full bg-white border border-amber-200 rounded-2xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#D97706]/40"
              value={data.painArea || ''}
              onChange={(e) => updateDay('painArea', e.target.value)}
            >
              <option value="">Wo schmerzt es?</option>
              {PAIN_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          )}
        </Card>
      )}

      {/* WARM UP */}
      {plan.warmup && (
        <Card className="bg-[#FEF3C7]/30 border-amber-100">
          <h4 className="font-semibold text-[#92400E] mb-3 flex items-center gap-2 text-sm">
            <Flame size={16} className="text-[#F59E0B]" /> Warm Up
          </h4>
          <div className="space-y-2">
            {plan.warmup.map((item, idx) => (
              <div key={idx} className="flex justify-between items-center py-1">
                <label className="flex items-center gap-3 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={data.warmupDone?.[item] || false}
                    onChange={(e) => {
                      const newVal = {
                        ...data.warmupDone,
                        [item]: e.target.checked,
                      };
                      updateDay('warmupDone', newVal);
                    }}
                    className="w-5 h-5 rounded-lg text-[#F59E0B] focus:ring-[#F59E0B] border-slate-300"
                  />
                  {item}
                </label>
                {isEditing && !readOnly && (
                  <button
                    onClick={() => removeItem('warmup', item)}
                    className="text-[#DC2626] p-1 hover:bg-red-50 rounded-full"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
            {isEditing && !readOnly && (
              <div className="flex gap-2 mt-3 pt-3 border-t border-amber-200">
                <input
                  className="flex-1 text-sm p-2.5 rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-[#F59E0B]/40"
                  placeholder="Neue Übung..."
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                />
                <button
                  onClick={() => addItem('warmup')}
                  className="bg-[#F59E0B] text-white px-4 rounded-xl font-semibold hover:bg-[#D97706] transition-colors"
                >
                  +
                </button>
              </div>
            )}
          </div>
        </Card>
      )}

      <div className="space-y-4">
        {plan.exercises.map((exName, idx) => {
          const sets = exerciseLogs[exName] || [{}, {}, {}];
          const lastSessionData = lastSessionLogs[exName];
          const history = userData?.exerciseHistory?.[exName];
          const lastRecord =
            history && history.length > 0
              ? history[history.length - 1].weight
              : null;
          const isGhosted = lastSessionData && !data.workoutLogs?.[exName];

          return (
            <Card
              key={exName}
              className={`p-0 overflow-hidden relative ${
                isGhosted && !readOnly ? 'border-l-4 border-l-[#2563EB]' : ''
              }`}
            >
              <div
                onClick={() =>
                  !isEditing &&
                  setExpandedEx(expandedEx === exName ? null : exName)
                }
                className="p-4 bg-slate-50/50 border-b border-slate-100 flex justify-between items-center cursor-pointer"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-slate-800 block">
                      {idx + 1}. {exName}
                    </span>
                    {!isEditing && !readOnly && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setHistoryModal(exName);
                        }}
                        className="text-slate-300 hover:text-[#2563EB] transition-colors"
                      >
                        <BarChart2 size={16} />
                      </button>
                    )}
                  </div>
                  {!readOnly && isGhosted && (
                    <span className="text-[10px] text-[#2563EB] font-medium">
                      Vorausgefüllt
                    </span>
                  )}
                  {!readOnly && !isGhosted && lastRecord && (
                    <span className="text-[10px] text-[#15803D] font-medium">
                      PR: {lastRecord} kg
                    </span>
                  )}
                </div>
                {isEditing && !readOnly ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeExercise(exName);
                    }}
                    className="text-[#DC2626] p-2 hover:bg-red-50 rounded-full"
                  >
                    <Trash2 size={18} />
                  </button>
                ) : (
                  <ChevronRight size={18} className="text-slate-400" />
                )}
              </div>

              {(expandedEx === exName || !readOnly) && (
                <div className="p-4 space-y-3 bg-white">
                  {sets.map((set, sIdx) => {
                    const lastSet = lastSessionData?.[sIdx];
                    const ghostWeight = lastSet ? lastSet.weight : '0';
                    const ghostReps = lastSet ? lastSet.reps : '0';
                    const isBetter = lastSet && set.weight > lastSet.weight;

                    // Berechne Best Set Info für dieses Set
                    const currentVolume =
                      set.weight && set.reps
                        ? parseFloat(set.weight) * parseInt(set.reps)
                        : 0;

                    // Finde bestes Set der aktuellen Session
                    const allVolumes = sets.map((s, idx) => ({
                      index: idx,
                      volume:
                        s.weight && s.reps
                          ? parseFloat(s.weight) * parseInt(s.reps)
                          : 0,
                    }));
                    const bestTodayIndex = allVolumes.reduce(
                      (max, curr) => (curr.volume > max.volume ? curr : max),
                      { volume: 0, index: -1 }
                    ).index;

                    // Prüfe gegen All-Time PR
                    const exerciseHist =
                      userData?.exerciseHistory?.[exName] || [];
                    const allTimeBestVolume = exerciseHist.reduce(
                      (max, session) => {
                        const sessionMax = Math.max(
                          ...session.sets.map((s) => s.volume || 0),
                          0
                        );
                        return Math.max(max, sessionMax);
                      },
                      0
                    );

                    const isCurrentBest =
                      sIdx === bestTodayIndex && currentVolume > 0;
                    const isAllTimePR =
                      currentVolume > 0 && currentVolume > allTimeBestVolume;

                    return (
                      <div key={sIdx}>
                        <div className="grid grid-cols-6 gap-2 items-center relative">
                          <div className="col-span-1 text-xs font-semibold text-slate-400">
                            #{sIdx + 1}
                          </div>
                          <div className="col-span-2 relative">
                            {readOnly ? (
                              <div className="font-semibold text-center bg-slate-50 p-2.5 rounded-xl text-slate-700">
                                {set.weight || '-'}
                              </div>
                            ) : (
                              <>
                                <input
                                  type="number"
                                  placeholder={ghostWeight}
                                  value={set.weight || ''}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value);
                                    if (val < 0) return; // Block negative
                                    handleSetChange(
                                      exName,
                                      sIdx,
                                      'weight',
                                      e.target.value
                                    );
                                  }}
                                  onBlur={(e) => triggerTimer(90)}
                                  min="0"
                                  step="0.5"
                                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-sm text-center font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#2563EB]/40 outline-none transition-shadow"
                                />
                                {isBetter && (
                                  <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-[#34C759] rounded-full animate-ping" />
                                )}
                              </>
                            )}
                          </div>
                          <div className="col-span-2">
                            {readOnly ? (
                              <div className="font-semibold text-center bg-slate-50 p-2.5 rounded-xl text-slate-700">
                                {set.reps || '-'}
                              </div>
                            ) : (
                              <input
                                type="number"
                                placeholder={ghostReps}
                                value={set.reps || ''}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value);
                                  if (val < 0) return; // Block negative
                                  handleSetChange(
                                    exName,
                                    sIdx,
                                    'reps',
                                    e.target.value
                                  );
                                }}
                                min="0"
                                step="1"
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-sm text-center font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-[#2563EB]/40 outline-none transition-shadow"
                              />
                            )}
                          </div>
                          <div className="col-span-1 flex justify-center gap-1">
                            {set.weight && set.reps ? (
                              <CheckCircle
                                size={18}
                                className="text-[#34C759]"
                              />
                            ) : (
                              <div className="w-5 h-5 rounded-full border-2 border-slate-200"></div>
                            )}
                            {!readOnly && sets.length > 1 && (
                              <button
                                onClick={() => removeSet(exName, sIdx)}
                                className="ml-1 p-1 hover:bg-red-50 rounded-full transition-colors"
                                title="Set löschen"
                              >
                                <X
                                  size={14}
                                  className="text-slate-400 hover:text-red-600"
                                />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Progress Badge - NEU */}
                        {!readOnly && set.weight && set.reps && (
                          <ProgressBadge
                            exercise={exName}
                            setIndex={sIdx}
                            currentWeight={parseFloat(set.weight)}
                            currentReps={parseInt(set.reps)}
                            lastSessionLogs={lastSessionLogs}
                            exerciseHistory={userData?.exerciseHistory}
                          />
                        )}

                        {/* Best Set Indicator - NEU */}
                        {!readOnly && (
                          <BestSetIndicator
                            isCurrentBest={isCurrentBest}
                            isAllTimePR={isAllTimePR}
                            previousPR={allTimeBestVolume}
                            currentVolume={currentVolume}
                          />
                        )}
                      </div>
                    );
                  })}

                  {/* Action Buttons */}
                  {!readOnly && (
                    <div className="pt-3 flex gap-2 border-t border-slate-100">
                      <button
                        onClick={() => addSet(exName)}
                        className="flex-1 p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 transition-colors flex items-center justify-center gap-2 text-sm font-semibold text-slate-700"
                      >
                        <Plus size={16} />
                        Set hinzufügen
                      </button>

                      <button
                        onClick={() => setPainModalExercise(exName)}
                        className={`flex-1 p-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 text-sm font-semibold ${
                          data.exercisePain?.[exName]
                            ? 'bg-orange-100 text-orange-700 hover:bg-orange-200'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <Activity size={16} />
                        {data.exercisePain?.[exName]
                          ? `Schmerz: ${data.exercisePain[exName].level}/10`
                          : 'Schmerz-Check'}
                      </button>
                    </div>
                  )}

                  {!readOnly && (
                    <div className="pt-3">
                      <input
                        type="text"
                        placeholder="Notiz hinzufügen..."
                        value={sets[0].notes || ''}
                        onChange={(e) =>
                          handleSetChange(exName, 0, 'notes', e.target.value)
                        }
                        className="w-full bg-slate-50 border border-slate-100 text-sm p-2.5 rounded-xl text-slate-500 italic outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}

        {isEditing && !readOnly && (
          <Card className="flex gap-2 p-3 bg-[#E5F0FF]/50 border-[#2563EB]/30 border-dashed">
            <input
              className="flex-1 bg-transparent text-sm p-2 outline-none placeholder-[#2563EB]/60"
              placeholder="Neue Übung hinzufügen..."
              value={newExName}
              onChange={(e) => setNewExName(e.target.value)}
            />
            <button
              onClick={addExercise}
              className="bg-[#2563EB] text-white p-2.5 rounded-xl hover:bg-[#1D4ED8] transition-colors"
            >
              <Plus size={18} />
            </button>
          </Card>
        )}
      </div>

      {/* REHAB SECTION */}
      {plan.rehab && (
        <Card className="bg-[#E9FBEF]/50 border-emerald-100 mt-4">
          <h4 className="font-semibold text-[#15803D] mb-3 flex items-center gap-2 text-sm">
            <Heart size={16} className="text-[#34C759]" /> Reha & Cooldown
          </h4>
          <div className="space-y-2">
            {plan.rehab.map((item, idx) => (
              <div key={idx} className="flex justify-between items-center py-1">
                <label className="flex items-center gap-3 text-sm font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={data.rehabDone?.[item] || false}
                    onChange={(e) => {
                      const newVal = {
                        ...data.rehabDone,
                        [item]: e.target.checked,
                      };
                      updateDay('rehabDone', newVal);
                    }}
                    className="w-5 h-5 rounded-lg text-[#34C759] focus:ring-[#34C759] border-slate-300"
                  />
                  {item}
                </label>
                {isEditing && !readOnly && (
                  <button
                    onClick={() => removeItem('rehab', item)}
                    className="text-[#DC2626] p-1 hover:bg-red-50 rounded-full"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
            {isEditing && !readOnly && (
              <div className="flex gap-2 mt-3 pt-3 border-t border-emerald-200">
                <input
                  className="flex-1 text-sm p-2.5 rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-[#34C759]/40"
                  placeholder="Neue Übung..."
                  value={newItemName}
                  onChange={(e) => setNewItemName(e.target.value)}
                />
                <button
                  onClick={() => addItem('rehab')}
                  className="bg-[#34C759] text-white px-4 rounded-xl font-semibold hover:bg-[#22C55E] transition-colors"
                >
                  +
                </button>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* SESSION PERFORMANCE STATS */}
      {!readOnly && selectedWorkout && (
        <SessionPerformanceCard
          exerciseLogs={exerciseLogs}
          lastSessionLogs={lastSessionLogs}
          exerciseHistory={userData?.exerciseHistory}
        />
      )}

      {!readOnly && <SaveWorkoutButton saveWorkout={saveWorkout} />}

      {/* CHART MODAL */}
      {historyModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full p-5 shadow-2xl h-72">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-100">
              <h3 className="font-semibold text-slate-800">
                {historyModal} – Fortschritt
              </h3>
              <button
                onClick={() => setHistoryModal(null)}
                className="p-2 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X size={20} className="text-slate-400" />
              </button>
            </div>
            {userData?.exerciseHistory?.[historyModal] ? (
              <ResponsiveContainer width="100%" height="75%">
                <LineChart data={userData.exerciseHistory[historyModal]}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                  <XAxis dataKey="date" hide />
                  <YAxis
                    domain={['auto', 'auto']}
                    stroke="#94A3B8"
                    fontSize={12}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E5E7EB',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="weight"
                    stroke="#2563EB"
                    strokeWidth={3}
                    dot={{ fill: '#2563EB', strokeWidth: 0, r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-slate-400 text-sm mt-10">
                Noch keine Daten vorhanden.
              </p>
            )}
          </div>
        </div>
      )}

      {/* PAIN MODAL */}
      {painModalExercise && (
        <PainCheckModal
          exercise={painModalExercise}
          existingPain={data.exercisePain?.[painModalExercise]}
          onSave={(level, area, notes) =>
            savePainForExercise(painModalExercise, level, area, notes)
          }
          onClose={() => setPainModalExercise(null)}
        />
      )}
    </div>
  );
}

function PainCheckModal({ exercise, existingPain, onSave, onClose }) {
  const [painLevel, setPainLevel] = useState(existingPain?.level || 0);
  const [painArea, setPainArea] = useState(existingPain?.area || '');
  const [notes, setNotes] = useState(existingPain?.notes || '');

  const handleSave = () => {
    onSave(painLevel, painArea, notes);
  };

  const handleDelete = () => {
    onSave(0, '', ''); // Setzt Schmerz zurück
  };

  // SaveWorkoutButton mit Toast
  function SaveWorkoutButton({ saveWorkout }) {
    const toast = useToast();
    const [saving, setSaving] = useState(false);

    const handleSave = async () => {
      setSaving(true);
      try {
        await saveWorkout();
        toast?.('💪 Training gespeichert!', 'success');
      } catch (e) {
        toast?.('Fehler beim Speichern', 'error');
      } finally {
        setSaving(false);
      }
    };

    return (
      <button
        onClick={handleSave}
        disabled={saving}
        className="w-full bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white py-4 rounded-2xl font-semibold flex items-center justify-center gap-2 shadow-[0_8px_30px_rgba(37,99,235,0.3)] hover:scale-[1.02] transition-all"
      >
        {saving ? (
          <RefreshCw size={18} className="animate-spin" />
        ) : (
          <Save size={18} />
        )}
        {saving ? 'Speichere...' : 'Training speichern'}
      </button>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white rounded-3xl w-full max-w-md p-5 shadow-2xl">
        <div className="flex justify-between items-center mb-5 pb-3 border-b border-slate-100">
          <div>
            <h3 className="font-semibold text-lg text-slate-800 flex items-center gap-2">
              <Activity size={20} className="text-orange-600" />
              Schmerz-Check
            </h3>
            <p className="text-xs text-slate-500 mt-1">{exercise}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X size={22} className="text-slate-400" />
          </button>
        </div>

        {/* Pain Level Slider */}
        <div className="mb-5">
          <div className="flex justify-between items-center mb-3">
            <label className="text-sm font-semibold text-slate-700">
              Schmerzlevel
            </label>
            <span
              className={`text-2xl font-bold px-3 py-1 rounded-xl ${
                painLevel === 0
                  ? 'text-slate-400 bg-slate-100'
                  : painLevel <= 3
                  ? 'text-yellow-700 bg-yellow-100'
                  : painLevel <= 6
                  ? 'text-orange-700 bg-orange-100'
                  : 'text-red-700 bg-red-100'
              }`}
            >
              {painLevel}/10
            </span>
          </div>

          <input
            type="range"
            min="0"
            max="10"
            step="1"
            value={painLevel}
            onChange={(e) => setPainLevel(parseInt(e.target.value))}
            className={`w-full h-3 rounded-full appearance-none cursor-pointer transition-all ${
              painLevel === 0
                ? 'accent-slate-400 bg-slate-200'
                : painLevel <= 3
                ? 'accent-yellow-500 bg-yellow-200'
                : painLevel <= 6
                ? 'accent-orange-500 bg-orange-200'
                : 'accent-red-500 bg-red-200'
            }`}
          />

          <div className="flex justify-between text-xs text-slate-400 mt-2">
            <span>Kein Schmerz</span>
            <span>Unerträglich</span>
          </div>
        </div>

        {/* Pain Area */}
        {painLevel > 0 && (
          <>
            <div className="mb-4">
              <label className="text-sm font-semibold text-slate-700 block mb-2">
                Wo genau?
              </label>
              <select
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-orange-500/40"
                value={painArea}
                onChange={(e) => setPainArea(e.target.value)}
              >
                <option value="">Bereich wählen...</option>
                {PAIN_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>

            {/* Notes */}
            <div className="mb-5">
              <label className="text-sm font-semibold text-slate-700 block mb-2">
                Notizen (optional)
              </label>
              <textarea
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-orange-500/40 resize-none"
                rows="3"
                placeholder="z.B. Stechend beim Drücken, nur bei schwerem Gewicht..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </>
        )}

        {/* Action Buttons */}
        <div className="flex gap-3">
          {existingPain && (
            <button
              onClick={handleDelete}
              className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-3 rounded-xl transition-colors"
            >
              Löschen
            </button>
          )}
          <button
            onClick={handleSave}
            className="flex-1 bg-orange-500 hover:bg-orange-600 text-white font-semibold py-3 rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <Save size={18} />
            Speichern
          </button>
        </div>

        {painLevel > 6 && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-xl">
            <p className="text-xs text-red-700 font-medium">
              ⚠️ <strong>Wichtig:</strong> Bei starken Schmerzen (7+) solltest
              du die Übung pausieren und ggf. einen Arzt konsultieren.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function SupplementCalendar({ user, userData, onClose }) {
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHistory = async () => {
      const today = new Date();
      const history = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        try {
          const docRef = doc(
            db,
            'artifacts',
            appId,
            'users',
            user.uid,
            'days',
            dateStr
          );
          const snap = await getDoc(docRef);
          history.push({
            date: dateStr,
            data: snap.exists() ? snap.data() : null,
          });
        } catch (e) {
          history.push({ date: dateStr, data: null });
        }
      }
      setDays(history);
      setLoading(false);
    };
    fetchHistory();
  }, [user]);

  const supplements = userData?.customSupplements || DEFAULT_SUPPLEMENTS;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white rounded-3xl w-full max-w-lg p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6 pb-3 border-b border-slate-100">
          <h3 className="font-semibold text-lg text-slate-800 flex items-center gap-2">
            <CalendarIcon size={20} className="text-[#2563EB]" /> Supplement
            Kalender
          </h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-full transition-colors"
          >
            <X size={22} className="text-slate-400" />
          </button>
        </div>

        {loading ? (
          <div className="text-center py-10 text-slate-400">
            Lade Historie...
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex gap-1 mb-3">
              <div className="w-24 shrink-0"></div>
              {days.map((d) => (
                <div
                  key={d.date}
                  className="flex-1 text-center text-[10px] font-semibold text-slate-400"
                >
                  {d.date.slice(8)}.<br />
                  {new Date(d.date).toLocaleDateString('de-DE', {
                    weekday: 'short',
                  })}
                </div>
              ))}
            </div>
            {supplements.map((supp) => (
              <div
                key={supp.id}
                className="flex gap-1 items-center py-2.5 border-b border-slate-50"
              >
                <div className="w-24 shrink-0 text-xs font-semibold text-slate-700 truncate pr-2">
                  {supp.name}
                </div>
                {days.map((day) => {
                  const isDue = isSuppDue(supp, day.date);
                  const isTaken = day.data?.supplements?.[supp.id];
                  return (
                    <div key={day.date} className="flex-1 flex justify-center">
                      {!isDue ? (
                        <div className="w-2 h-2 rounded-full bg-slate-200"></div>
                      ) : isTaken ? (
                        <CheckCircle size={18} className="text-[#34C759]" />
                      ) : (
                        <X size={18} className="text-[#DC2626]/40" />
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ProgressView({ userData, user }) {
  const [subTab, setSubTab] = useState('stats'); // 'stats' oder 'pain'

  if (subTab === 'pain') {
    return (
      <div className="space-y-5">
        {/* Tab Switcher */}
        <div className="flex bg-slate-100 p-1 rounded-2xl">
          <button
            onClick={() => setSubTab('stats')}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all text-slate-500"
          >
            📊 Fortschritt
          </button>
          <button
            onClick={() => setSubTab('pain')}
            className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all bg-orange-500 text-white shadow-sm"
          >
            🩹 Schmerz-Check
          </button>
        </div>

        <PainDashboardView user={user} />
      </div>
    );
  }

  if (!userData?.exerciseHistory) {
    return (
      <div className="text-center py-20">
        <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <TrendingUp size={32} className="text-slate-300" />
        </div>
        <h3 className="font-semibold text-slate-800 mb-2">Noch keine Daten</h3>
        <p className="text-sm text-slate-500">
          Starte dein erstes Workout, um deinen Fortschritt zu tracken!
        </p>
      </div>
    );
  }

  // Berechne Progress-Statistiken (letzte 4 Wochen)
  const calculateProgressStats = (weeks = 4) => {
    const now = new Date();
    const cutoffDate = new Date(now - weeks * 7 * 24 * 60 * 60 * 1000);

    const exerciseProgress = {};

    Object.entries(userData.exerciseHistory).forEach(([exercise, sessions]) => {
      const recentSessions = sessions
        .filter((s) => new Date(s.date) > cutoffDate)
        .sort((a, b) => new Date(a.date) - new Date(b.date));

      if (recentSessions.length < 2) return;

      const firstSession = recentSessions[0];
      const lastSession = recentSessions[recentSessions.length - 1];

      const firstMaxWeight = firstSession.bestSet?.weight || 0;
      const lastMaxWeight = lastSession.bestSet?.weight || 0;

      const improvement = lastMaxWeight - firstMaxWeight;
      const prCount = recentSessions.filter((s) => s.hadPR).length;

      const totalVolumeChange =
        lastSession.totalVolume - firstSession.totalVolume;

      exerciseProgress[exercise] = {
        improvement,
        firstWeight: firstMaxWeight,
        lastWeight: lastMaxWeight,
        prCount,
        sessions: recentSessions.length,
        volumeChange: totalVolumeChange,
        trend: improvement > 0 ? 'up' : improvement < 0 ? 'down' : 'stable',
        lastSession: lastSession.date,
      };
    });

    const topPerformers = Object.entries(exerciseProgress)
      .filter(([_, stats]) => stats.improvement > 0)
      .sort((a, b) => b[1].improvement - a[1].improvement)
      .slice(0, 5);

    const needsAttention = Object.entries(exerciseProgress)
      .filter(([_, stats]) => stats.improvement < -2) // Nur bei >2kg Verlust
      .sort((a, b) => a[1].improvement - b[1].improvement)
      .slice(0, 3);

    return { topPerformers, needsAttention, exerciseProgress };
  };

  const stats = calculateProgressStats(4);

  // Gesamtstatistik der letzten Woche
  const weeklyStats = () => {
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    let totalVolume = 0;
    let sessionCount = 0;

    Object.values(userData.exerciseHistory).forEach((sessions) => {
      sessions.forEach((session) => {
        if (new Date(session.date) > oneWeekAgo) {
          totalVolume += session.totalVolume || 0;
          sessionCount++;
        }
      });
    });

    return {
      totalVolume: Math.round(totalVolume),
      avgPerSession:
        sessionCount > 0 ? Math.round(totalVolume / sessionCount) : 0,
      sessionCount,
    };
  };

  const weekly = weeklyStats();

  return (
    <div className="space-y-5 animate-in fade-in pb-20">
      {/* Tab Switcher */}
      <div className="flex bg-slate-100 p-1 rounded-2xl">
        <button
          onClick={() => setSubTab('stats')}
          className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all bg-[#2563EB] text-white shadow-sm"
        >
          📊 Fortschritt
        </button>
        <button
          onClick={() => setSubTab('pain')}
          className="flex-1 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all text-slate-500"
        >
          🩹 Schmerz-Check
        </button>
      </div>

      {/* Header */}
      <Card className="bg-gradient-to-br from-amber-50 to-orange-50 border-amber-200">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center">
            <TrendingUp size={24} className="text-white" strokeWidth={2.5} />
          </div>
          <div>
            <h2 className="font-bold text-xl text-slate-900">
              Dein Fortschritt
            </h2>
            <p className="text-xs text-amber-800">Letzte 4 Wochen</p>
          </div>
        </div>
      </Card>

      {/* Top Performers */}
      {stats.topPerformers.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-4">
            <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center">
              <TrendingUp
                size={16}
                className="text-green-600"
                strokeWidth={2.5}
              />
            </div>
            <h3 className="font-bold text-base text-slate-900">
              Top Performer 🔥
            </h3>
          </div>

          <div className="space-y-3">
            {stats.topPerformers.map(([exercise, data], index) => (
              <div
                key={exercise}
                className="p-3 rounded-xl bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3 flex-1">
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 text-white flex items-center justify-center font-bold text-sm shrink-0">
                      {index + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-sm text-slate-900 truncate">
                        {exercise}
                      </div>
                      <div className="text-xs text-green-700 font-medium mt-0.5">
                        📈 +{data.improvement.toFixed(1)} kg ({data.firstWeight}
                        →{data.lastWeight} kg)
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {data.sessions} Session{data.sessions > 1 ? 's' : ''} ·
                        Zuletzt:{' '}
                        {new Date(data.lastSession).toLocaleDateString(
                          'de-DE',
                          { day: 'numeric', month: 'short' }
                        )}
                      </div>
                    </div>
                  </div>
                  {data.prCount > 0 && (
                    <div className="text-xs bg-amber-100 text-amber-900 px-2.5 py-1 rounded-full font-bold shrink-0 ml-2">
                      🏆 {data.prCount} PR{data.prCount > 1 ? 's' : ''}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Needs Attention */}
      {stats.needsAttention.length > 0 && (
        <Card className="border-orange-200 bg-orange-50/30">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle size={18} className="text-orange-600" />
            <h3 className="font-bold text-sm text-slate-900">
              Aufmerksamkeit benötigt
            </h3>
          </div>

          <div className="space-y-2">
            {stats.needsAttention.map(([exercise, data]) => (
              <div
                key={exercise}
                className="p-3 rounded-xl bg-white border border-orange-200"
              >
                <div className="font-semibold text-sm text-slate-900">
                  {exercise}
                </div>
                <div className="text-xs text-orange-700 mt-1 font-medium">
                  📉 {data.improvement.toFixed(1)} kg in letzten {data.sessions}{' '}
                  Sessions
                </div>
                <div className="text-xs text-slate-600 mt-1.5 bg-slate-50 p-2 rounded-lg border border-slate-200">
                  💡 <span className="font-medium">Tipps:</span> Deload-Woche
                  einlegen oder Form-Check machen
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Gesamt-Statistik */}
      <Card className="bg-gradient-to-br from-slate-50 to-slate-100 border-slate-200">
        <div className="flex items-center gap-2 mb-4">
          <BarChart2 size={18} className="text-slate-600" />
          <h3 className="font-bold text-sm text-slate-900">Wochenstatistik</h3>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500 font-medium mb-1">
              Total Volume
            </div>
            <div className="text-2xl font-bold text-slate-900">
              {(weekly.totalVolume / 1000).toFixed(1)}k
              <span className="text-sm text-slate-400 ml-1">kg</span>
            </div>
          </div>

          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm">
            <div className="text-xs text-slate-500 font-medium mb-1">
              Ø pro Session
            </div>
            <div className="text-2xl font-bold text-slate-900">
              {(weekly.avgPerSession / 1000).toFixed(1)}k
              <span className="text-sm text-slate-400 ml-1">kg</span>
            </div>
          </div>

          <div className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm col-span-2">
            <div className="text-xs text-slate-500 font-medium mb-1">
              Trainingsfrequenz
            </div>
            <div className="text-2xl font-bold text-emerald-600">
              {weekly.sessionCount}
              <span className="text-sm text-slate-400 ml-1">
                Sessions diese Woche
              </span>
            </div>
          </div>
        </div>
      </Card>

      {/* Alle Übungen (kompakt) */}
      {Object.keys(stats.exerciseProgress).length >
        stats.topPerformers.length && (
        <Card>
          <h3 className="font-bold text-sm text-slate-900 mb-3">
            Alle Übungen
          </h3>
          <div className="space-y-2">
            {Object.entries(stats.exerciseProgress)
              .filter(
                ([ex]) => !stats.topPerformers.find(([topEx]) => topEx === ex)
              )
              .sort(
                (a, b) =>
                  new Date(b[1].lastSession) - new Date(a[1].lastSession)
              )
              .slice(0, 10)
              .map(([exercise, data]) => (
                <div
                  key={exercise}
                  className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-100"
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">
                      {exercise}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {data.trend === 'up'
                        ? '📈'
                        : data.trend === 'down'
                        ? '📉'
                        : '➡️'}
                      {data.improvement > 0 ? '+' : ''}
                      {data.improvement.toFixed(1)} kg · {data.sessions}{' '}
                      Sessions
                    </div>
                  </div>
                  <div className="text-xs font-bold text-slate-700">
                    {data.lastWeight} kg
                  </div>
                </div>
              ))}
          </div>
        </Card>
      )}

      {/* Empty State bei komplett neuen Usern */}
      {stats.topPerformers.length === 0 &&
        stats.needsAttention.length === 0 && (
          <Card className="text-center py-10">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Dumbbell size={28} className="text-slate-300" />
            </div>
            <h3 className="font-semibold text-slate-800 mb-2">
              Zu wenig Daten
            </h3>
            <p className="text-sm text-slate-500 max-w-xs mx-auto">
              Absolviere mindestens 2 Sessions mit derselben Übung, um
              Fortschritt zu sehen!
            </p>
          </Card>
        )}
    </div>
  );
}

function PainDashboardView({ user }) {
  const [painData, setPainData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState(14); // Default: letzte 14 Tage

  useEffect(() => {
    const fetchPainHistory = async () => {
      setLoading(true);
      const today = new Date();
      const history = [];

      for (let i = timeRange - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];

        try {
          const docRef = doc(
            db,
            'artifacts',
            appId,
            'users',
            user.uid,
            'days',
            dateStr
          );
          const snap = await getDoc(docRef);

          if (snap.exists()) {
            const data = snap.data();
            if (
              data.exercisePain &&
              Object.keys(data.exercisePain).length > 0
            ) {
              history.push({
                date: dateStr,
                exercisePain: data.exercisePain,
                workout: data.workout,
              });
            }
          }
        } catch (e) {
          console.error('Error fetching pain data:', e);
        }
      }

      setPainData(history);
      setLoading(false);
    };

    if (user) {
      fetchPainHistory();
    }
  }, [user, timeRange]);

  // Aggregiere Schmerzen pro Übung
  const aggregatePainByExercise = () => {
    const exercisePainMap = {};

    painData.forEach((day) => {
      Object.entries(day.exercisePain).forEach(([exercise, pain]) => {
        if (!exercisePainMap[exercise]) {
          exercisePainMap[exercise] = [];
        }
        exercisePainMap[exercise].push({
          date: day.date,
          level: pain.level,
          area: pain.area,
          notes: pain.notes,
        });
      });
    });

    return Object.entries(exercisePainMap)
      .map(([exercise, pains]) => ({
        exercise,
        pains,
        avgLevel: pains.reduce((sum, p) => sum + p.level, 0) / pains.length,
        maxLevel: Math.max(...pains.map((p) => p.level)),
        occurrences: pains.length,
      }))
      .sort((a, b) => b.avgLevel - a.avgLevel);
  };

  const exercisePainStats = aggregatePainByExercise();

  // Finde problematische Übungen (Ø Schmerz > 5)
  const problematicExercises = exercisePainStats.filter(
    (ex) => ex.avgLevel > 5
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-slate-400">Lade Schmerz-Historie...</div>
      </div>
    );
  }

  if (painData.length === 0) {
    return (
      <div className="space-y-5 animate-in fade-in pb-20">
        <Card className="bg-gradient-to-br from-emerald-50 to-green-50 border-emerald-200">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-full bg-emerald-500 flex items-center justify-center">
              <CheckCircle size={24} className="text-white" strokeWidth={2.5} />
            </div>
            <div>
              <h2 className="font-bold text-xl text-slate-900">
                Keine Schmerzen! 🎉
              </h2>
              <p className="text-xs text-emerald-800">
                Letzte {timeRange} Tage
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-600">
            Du hast in den letzten {timeRange} Tagen keine Schmerzen bei Übungen
            gemeldet. Weiter so!
          </p>
        </Card>

        <Card>
          <h3 className="font-semibold text-sm text-slate-700 mb-3">
            Zeitraum anpassen
          </h3>
          <div className="flex gap-2">
            <button
              onClick={() => setTimeRange(7)}
              className={`flex-1 py-2 px-3 rounded-xl text-sm font-semibold transition-colors ${
                timeRange === 7
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              7 Tage
            </button>
            <button
              onClick={() => setTimeRange(14)}
              className={`flex-1 py-2 px-3 rounded-xl text-sm font-semibold transition-colors ${
                timeRange === 14
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              14 Tage
            </button>
            <button
              onClick={() => setTimeRange(30)}
              className={`flex-1 py-2 px-3 rounded-xl text-sm font-semibold transition-colors ${
                timeRange === 30
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              30 Tage
            </button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in pb-20">
      {/* Header */}
      <Card className="bg-gradient-to-br from-orange-50 to-red-50 border-orange-200">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-orange-400 to-red-500 flex items-center justify-center">
            <Activity size={24} className="text-white" strokeWidth={2.5} />
          </div>
          <div>
            <h2 className="font-bold text-xl text-slate-900">
              Schmerz-Dashboard
            </h2>
            <p className="text-xs text-orange-800">
              Letzte {timeRange} Tage · {painData.length} Einträge
            </p>
          </div>
        </div>

        {/* Zeitraum Switcher */}
        <div className="flex gap-2 mt-4">
          <button
            onClick={() => setTimeRange(7)}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition-colors ${
              timeRange === 7
                ? 'bg-orange-500 text-white'
                : 'bg-white text-slate-600 hover:bg-orange-100'
            }`}
          >
            7 Tage
          </button>
          <button
            onClick={() => setTimeRange(14)}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition-colors ${
              timeRange === 14
                ? 'bg-orange-500 text-white'
                : 'bg-white text-slate-600 hover:bg-orange-100'
            }`}
          >
            14 Tage
          </button>
          <button
            onClick={() => setTimeRange(30)}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition-colors ${
              timeRange === 30
                ? 'bg-orange-500 text-white'
                : 'bg-white text-slate-600 hover:bg-orange-100'
            }`}
          >
            30 Tage
          </button>
        </div>
      </Card>

      {/* Problematische Übungen (Ø Schmerz > 5) */}
      {problematicExercises.length > 0 && (
        <Card className="border-red-200 bg-red-50/30">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle size={18} className="text-red-600" />
            <h3 className="font-bold text-sm text-slate-900">
              Hohe Schmerzen (Ø > 5/10)
            </h3>
          </div>

          <div className="space-y-3">
            {problematicExercises.map((ex) => (
              <div
                key={ex.exercise}
                className="p-3 rounded-xl bg-white border border-red-200"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="font-semibold text-sm text-slate-900">
                      {ex.exercise}
                    </div>
                    <div className="text-xs text-red-700 mt-1">
                      Ø Schmerz: {ex.avgLevel.toFixed(1)}/10 · Max:{' '}
                      {ex.maxLevel}/10
                    </div>
                  </div>
                  <div className="text-xs bg-red-100 text-red-900 px-2.5 py-1 rounded-full font-bold">
                    {ex.occurrences}× gemeldet
                  </div>
                </div>

                <div className="mt-2 p-2 bg-red-50 rounded-lg border border-red-200">
                  <p className="text-xs text-slate-700">
                    <strong className="text-red-700">💡 Empfehlung:</strong>{' '}
                    Pausiere diese Übung für 1-2 Wochen und ersetze sie durch
                    eine schmerzfreie Alternative.
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Alle Übungen mit Schmerzen */}
      <Card>
        <h3 className="font-bold text-sm text-slate-900 mb-4">
          Alle Übungen mit Schmerzen
        </h3>

        <div className="space-y-3">
          {exercisePainStats.map((ex) => (
            <div
              key={ex.exercise}
              className="p-3 rounded-xl bg-slate-50 border border-slate-200"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="font-semibold text-sm text-slate-900">
                  {ex.exercise}
                </div>
                <div className="flex items-center gap-2">
                  <div
                    className={`text-xs px-2 py-1 rounded-full font-semibold ${
                      ex.avgLevel <= 3
                        ? 'bg-yellow-100 text-yellow-800'
                        : ex.avgLevel <= 6
                        ? 'bg-orange-100 text-orange-800'
                        : 'bg-red-100 text-red-800'
                    }`}
                  >
                    Ø {ex.avgLevel.toFixed(1)}/10
                  </div>
                </div>
              </div>

              {/* Timeline der Schmerzen */}
              <div className="mt-2 space-y-1">
                {ex.pains
                  .slice(-3)
                  .reverse()
                  .map((pain, idx) => (
                    <div
                      key={idx}
                      className="text-xs text-slate-600 flex items-start gap-2"
                    >
                      <span className="text-slate-400 font-mono w-20">
                        {new Date(pain.date).toLocaleDateString('de-DE', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </span>
                      <span
                        className={`font-semibold w-12 ${
                          pain.level <= 3
                            ? 'text-yellow-700'
                            : pain.level <= 6
                            ? 'text-orange-700'
                            : 'text-red-700'
                        }`}
                      >
                        {pain.level}/10
                      </span>
                      <span className="flex-1">
                        {pain.area && `${pain.area}`}
                        {pain.notes &&
                          ` · ${pain.notes.slice(0, 40)}${
                            pain.notes.length > 40 ? '...' : ''
                          }`}
                      </span>
                    </div>
                  ))}
                {ex.pains.length > 3 && (
                  <div className="text-xs text-slate-400 italic mt-1">
                    + {ex.pains.length - 3} weitere Einträge
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Chronologische Timeline */}
      <Card>
        <h3 className="font-bold text-sm text-slate-900 mb-4">Chronologie</h3>

        <div className="space-y-3">
          {painData
            .slice()
            .reverse()
            .map((day) => (
              <div key={day.date} className="border-l-4 border-orange-300 pl-3">
                <div className="text-xs font-semibold text-slate-600 mb-1">
                  {new Date(day.date).toLocaleDateString('de-DE', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  })}
                  {day.workout && (
                    <span className="ml-2 text-slate-400">· {day.workout}</span>
                  )}
                </div>

                <div className="space-y-1">
                  {Object.entries(day.exercisePain).map(([exercise, pain]) => (
                    <div
                      key={exercise}
                      className="text-xs flex items-center gap-2"
                    >
                      <span
                        className={`font-bold w-10 ${
                          pain.level <= 3
                            ? 'text-yellow-700'
                            : pain.level <= 6
                            ? 'text-orange-700'
                            : 'text-red-700'
                        }`}
                      >
                        {pain.level}/10
                      </span>
                      <span className="font-medium text-slate-700">
                        {exercise}
                      </span>
                      {pain.area && (
                        <span className="text-slate-500">({pain.area})</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      </Card>
    </div>
  );
}

function NutritionView({
  data,
  updateDay,
  updateNested,
  userData,
  readOnly,
  updateUserField,
  onAddSnack,
}) {
  const toast = useToast();
  if (!data) return null;
  const isSaturday = new Date().getDay() === 6;
  const planKey = isSaturday ? 'saturday' : data.type;
  const currentPlan = DEFAULT_MEALS[planKey] || DEFAULT_MEALS.rest;
  const supplements = userData?.customSupplements || DEFAULT_SUPPLEMENTS;
  const customMeals = userData?.customMeals || [];

  const [showCalendar, setShowCalendar] = useState(false);
  const [isEditingSupps, setIsEditingSupps] = useState(false);
  const [newSupp, setNewSupp] = useState({
    name: '',
    times: [''],
    info: '',
    schedule: { type: 'daily' },
    color: '#3B82F6',
  });
  const [showSuppModal, setShowSuppModal] = useState(false);
  const [snackForm, setSnackForm] = useState({ name: '', p: '', c: '', f: '' });
  const [swapModalOpen, setSwapModalOpen] = useState(null);
  const [showAddMeal, setShowAddMeal] = useState(false);
  const [newMeal, setNewMeal] = useState({
    name: '',
    p: '',
    c: '',
    f: '',
    ingredients: '',
    recipe: '',
    type: 'lunch',
  });
  const [expandedMeal, setExpandedMeal] = useState(null);
  const [showQuickAdd, setShowQuickAdd] = useState(false);

  const handleSwap = (mealKey, alternativeName) => {
    const newSwaps = { ...data.swappedMeals, [mealKey]: alternativeName };
    updateDay('swappedMeals', newSwaps);
    setSwapModalOpen(null);
  };

  // Supplement Toggle mit Toast
  const toggleSupplement = (suppId, suppName) => {
    const wasChecked = data.supplements?.[suppId];
    const newData = { ...data.supplements, [suppId]: !wasChecked };
    updateDay('supplements', newData);
    if (!wasChecked) {
      toast?.(`✅ ${suppName}`, 'success');
    }
  };

  const handleAddSnack = () => {
    if (!snackForm.name) return;
    onAddSnack(snackForm);
    setSnackForm({ name: '', p: '', c: '', f: '' });
  };

  const saveNewMeal = async () => {
    if (!newMeal.name) return;
    const updatedMeals = [
      ...customMeals,
      {
        ...newMeal,
        p: parseFloat(newMeal.p),
        c: parseFloat(newMeal.c),
        f: parseFloat(newMeal.f),
      },
    ];
    await updateUserField('customMeals', updatedMeals);
    setShowAddMeal(false);
    setNewMeal({
      name: '',
      p: '',
      c: '',
      f: '',
      ingredients: '',
      recipe: '',
      type: 'lunch',
    });
  };

  const addSupplement = async () => {
    if (!newSupp.name) return;
    const id =
      newSupp.name.toLowerCase().replace(/\s/g, '_') + '_' + Date.now();

    const supplement = {
      id,
      name: newSupp.name,
      times: newSupp.times.filter((t) => t.trim() !== ''),
      info: newSupp.info || '',
      schedule: newSupp.schedule,
      color: newSupp.color || '#3B82F6',
    };

    const updatedSupps = [...supplements, supplement];
    await updateUserField('customSupplements', updatedSupps);

    // Reset form
    setNewSupp({
      name: '',
      times: [''],
      info: '',
      schedule: { type: 'daily' },
      color: '#3B82F6',
    });
    setShowSuppModal(false);
  };

  const removeSupplement = async (id) => {
    const updatedSupps = supplements.filter((s) => s.id !== id);
    await updateUserField('customSupplements', updatedSupps);
  };

  const todaysSupplements = supplements.filter((s) =>
    isSuppDue(s, data.date, data)
  );

  return (
    <div className="space-y-6">
      <section>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-2">
            <RefreshCw size={14} /> Supplemente
          </h3>
          <div className="flex gap-3">
            <button
              onClick={() => setShowCalendar(true)}
              className="text-xs bg-[#E5F0FF] text-[#2563EB] px-3 py-1.5 rounded-full hover:bg-[#2563EB] hover:text-white font-medium flex items-center gap-1 transition-colors"
            >
              <CalendarIcon size={12} /> Kalender
            </button>
            {!readOnly && (
              <button
                onClick={() => setIsEditingSupps(!isEditingSupps)}
                className="text-xs text-[#2563EB] font-medium hover:underline"
              >
                {isEditingSupps ? 'Fertig' : 'Bearbeiten'}
              </button>
            )}
          </div>
        </div>

        {isEditingSupps && !readOnly && (
          <div className="mb-4">
            <button
              onClick={() => setShowSuppModal(true)}
              className="w-full bg-gradient-to-r from-[#2563EB] to-[#3B82F6] text-white font-semibold py-3 rounded-xl hover:from-[#1D4ED8] hover:to-[#2563EB] transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2"
            >
              <Plus size={18} />
              Supplement hinzufügen
            </button>
          </div>
        )}

        <div className="bg-white rounded-3xl border border-slate-100 shadow-[0_8px_30px_rgba(0,0,0,0.04)] divide-y divide-slate-50 overflow-hidden">
          {todaysSupplements.length > 0 ? (
            todaysSupplements.map((supp) => {
              const timeDisplay = (supp.times || [supp.time])
                .filter(Boolean)
                .join(', ');
              const scheduleText = getScheduleText(supp.schedule);

              return (
                <div
                  key={supp.id}
                  className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
                  style={{ borderLeft: `4px solid ${supp.color || '#3B82F6'}` }}
                >
                  <div className="flex flex-col">
                    <span className="font-semibold text-sm text-slate-800">
                      {supp.name}
                    </span>
                    <span className="text-xs text-slate-400 mt-0.5">
                      {timeDisplay} • {scheduleText}
                    </span>
                    {supp.info && (
                      <span className="text-xs text-slate-500 mt-1">
                        {supp.info}
                      </span>
                    )}
                  </div>
                  {isEditingSupps && !readOnly ? (
                    <button
                      onClick={() => removeSupplement(supp.id)}
                      className="text-[#DC2626] p-2 hover:bg-red-50 rounded-full transition-colors"
                    >
                      <Trash2 size={18} />
                    </button>
                  ) : (
                    <button
                      disabled={readOnly}
                      onClick={() => toggleSupplement(supp.id, supp.name)}
                      className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                        data.supplements?.[supp.id]
                          ? 'bg-[#34C759] text-white'
                          : 'bg-slate-100 text-slate-300'
                      } ${
                        readOnly
                          ? 'opacity-50 cursor-not-allowed'
                          : 'hover:scale-105'
                      }`}
                    >
                      <CheckCircle size={20} />
                    </button>
                  )}
                </div>
              );
            })
          ) : (
            <div className="p-5 text-center text-sm text-slate-400">
              Heute keine Supplemente geplant.
            </div>
          )}

          {isEditingSupps &&
            !readOnly &&
            supplements
              .filter((s) => !isSuppDue(s, data.date, data))
              .map((supp) => {
                const scheduleText = getScheduleText(supp.schedule);
                return (
                  <div
                    key={supp.id}
                    className="p-4 flex items-center justify-between bg-slate-50/50 opacity-60"
                    style={{
                      borderLeft: `4px solid ${supp.color || '#3B82F6'}`,
                    }}
                  >
                    <div className="flex flex-col">
                      <span className="font-semibold text-sm text-slate-500">
                        {supp.name} (Heute Pause)
                      </span>
                      <span className="text-xs text-slate-400">
                        {scheduleText}
                      </span>
                    </div>
                    <button
                      onClick={() => removeSupplement(supp.id)}
                      className="text-[#DC2626] p-2 hover:bg-red-50 rounded-full"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                );
              })}
        </div>
      </section>

      {showCalendar && (
        <SupplementCalendar
          user={userData}
          userData={userData}
          onClose={() => setShowCalendar(false)}
          supplements={supplements}
        />
      )}

      {/* SUPPLEMENT ADD MODAL */}
      {showSuppModal && (
        <SupplementAddModal
          supplement={newSupp}
          onUpdate={setNewSupp}
          onSave={addSupplement}
          onClose={() => setShowSuppModal(false)}
        />
      )}

      <section>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide flex items-center gap-2">
            <Utensils size={14} /> Mahlzeiten
          </h3>
          {!readOnly && (
            <button
              onClick={() => setShowAddMeal(true)}
              className="text-xs bg-slate-100 px-3 py-1.5 rounded-full font-semibold hover:bg-slate-200 text-slate-600 transition-colors"
            >
              + Gericht
            </button>
          )}
        </div>

        {showAddMeal && !readOnly && (
          <Card className="mb-4 bg-slate-50 border-slate-200">
            <h4 className="font-semibold text-sm text-slate-800 mb-3">
              Neues Gericht erstellen
            </h4>
            <div className="space-y-3">
              <input
                className="w-full text-sm p-3 rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                placeholder="Name"
                value={newMeal.name}
                onChange={(e) =>
                  setNewMeal({ ...newMeal, name: e.target.value })
                }
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  className="p-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  placeholder="Protein"
                  value={newMeal.p}
                  onChange={(e) =>
                    setNewMeal({ ...newMeal, p: e.target.value })
                  }
                />
                <input
                  type="number"
                  className="p-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  placeholder="Carbs"
                  value={newMeal.c}
                  onChange={(e) =>
                    setNewMeal({ ...newMeal, c: e.target.value })
                  }
                />
                <input
                  type="number"
                  className="p-2.5 rounded-xl border border-slate-200 bg-white text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  placeholder="Fett"
                  value={newMeal.f}
                  onChange={(e) =>
                    setNewMeal({ ...newMeal, f: e.target.value })
                  }
                />
              </div>
              <textarea
                className="w-full text-sm p-3 rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                placeholder="Zutaten..."
                value={newMeal.ingredients}
                onChange={(e) =>
                  setNewMeal({ ...newMeal, ingredients: e.target.value })
                }
              />
              <textarea
                className="w-full text-sm p-3 rounded-xl border border-slate-200 bg-white outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                placeholder="Kurzanleitung..."
                value={newMeal.recipe}
                onChange={(e) =>
                  setNewMeal({ ...newMeal, recipe: e.target.value })
                }
              />
              <div className="flex gap-2">
                <button
                  onClick={saveNewMeal}
                  className="flex-1 bg-[#2563EB] text-white py-3 rounded-xl text-sm font-semibold hover:bg-[#1D4ED8] transition-colors"
                >
                  Speichern
                </button>
                <button
                  onClick={() => setShowAddMeal(false)}
                  className="px-4 text-slate-400 text-sm hover:text-slate-600"
                >
                  Abbrechen
                </button>
              </div>
            </div>
          </Card>
        )}

        <div className="space-y-3">
          {['breakfast', 'lunch', 'snack', 'dinner'].map((mealKey) => {
            const template = currentPlan[mealKey];
            if (!template) return null;
            const swappedName = data.swappedMeals?.[mealKey];
            let displayMeal = template;
            if (swappedName) {
              // Suche in MEAL_ALTERNATIVES
              const allMealAlts = Object.values(MEAL_ALTERNATIVES).flat();
              const fromAlts = allMealAlts.find((a) => a.name === swappedName);

              // Fallback zu customMeals oder DEFAULT_MEALS
              const fromCustom = customMeals.find(
                (a) => a.name === swappedName
              );
              const allDefaultMeals = [
                ...Object.values(DEFAULT_MEALS.rest),
                ...Object.values(DEFAULT_MEALS.training),
              ];
              const fromDefault = allDefaultMeals.find(
                (a) => a.name === swappedName
              );

              displayMeal = fromAlts ||
                fromCustom ||
                fromDefault || { name: swappedName };
            }
            const isDone = data.meals?.[mealKey];
            const isExpanded = expandedMeal === mealKey;
            const mealLabels = {
              breakfast: 'Frühstück',
              lunch: 'Mittagessen',
              snack: 'Snack',
              dinner: 'Abendessen',
            };

            return (
              <Card
                key={mealKey}
                className={`transition-opacity ${isDone ? 'opacity-50' : ''}`}
              >
                <div className="flex justify-between items-start mb-2">
                  <div
                    onClick={() => setExpandedMeal(isExpanded ? null : mealKey)}
                    className="cursor-pointer w-full"
                  >
                    <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide mb-1">
                      {mealLabels[mealKey]}
                    </div>
                    <h4 className="font-semibold text-slate-800 flex items-center gap-2">
                      {displayMeal.name}
                      <Info size={14} className="text-[#2563EB]" />
                    </h4>
                  </div>
                  <button
                    disabled={readOnly}
                    onClick={() => {
                      const newData = { ...data.meals, [mealKey]: !isDone };
                      updateDay('meals', newData);
                    }}
                    className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-all ${
                      isDone
                        ? 'bg-[#34C759] border-[#34C759] text-white'
                        : 'border-slate-200 hover:border-slate-300'
                    } ${readOnly ? 'opacity-50 cursor-not-allowed' : ''}`}
                  >
                    <CheckCircle size={16} />
                  </button>
                </div>

                {isExpanded && (
                  <div className="mb-3 text-sm bg-slate-50 p-4 rounded-2xl space-y-2 animate-in slide-in-from-top-2">
                    <div className="flex gap-4 text-slate-500 font-mono text-xs">
                      <span>P: {displayMeal.p}g</span>
                      <span>C: {displayMeal.c}g</span>
                      <span>F: {displayMeal.f}g</span>
                    </div>
                    {displayMeal.ingredients && (
                      <div>
                        <span className="font-semibold block mb-1 flex items-center gap-1 text-slate-600">
                          <List size={12} /> Zutaten:
                        </span>
                        <p className="text-slate-500">
                          {displayMeal.ingredients}
                        </p>
                      </div>
                    )}
                    {displayMeal.recipe && (
                      <div>
                        <span className="font-semibold block mb-1 flex items-center gap-1 text-slate-600">
                          <ChefHat size={12} /> Zubereitung:
                        </span>
                        <p className="text-slate-500">{displayMeal.recipe}</p>
                      </div>
                    )}
                  </div>
                )}

                <p className="text-xs text-slate-500 mb-3">
                  {displayMeal.info}
                </p>
                {(mealKey === 'lunch' || mealKey === 'dinner') &&
                  !isDone &&
                  !readOnly && (
                    <button
                      onClick={() => setSwapModalOpen(mealKey)}
                      className="text-xs text-[#2563EB] font-medium flex items-center gap-1 hover:underline"
                    >
                      <RefreshCw size={12} /> Alternative wählen
                    </button>
                  )}
              </Card>
            );
          })}
        </div>
      </section>

      {/* QUICK-ADD SECTION */}
      <section>
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
            Quick Macros
          </h3>
          <button
            onClick={() => setShowQuickAdd(!showQuickAdd)}
            className={`text-xs font-medium px-3 py-1.5 rounded-full transition-colors ${
              showQuickAdd
                ? 'bg-[#2563EB] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {showQuickAdd ? 'Fertig' : '+ Quick Add'}
          </button>
        </div>

        <Card className="space-y-3">
          {/* Existing Snacks */}
          {data.snacks && data.snacks.length > 0 && (
            <div className="space-y-2">
              {data.snacks.map((s, i) => (
                <div
                  key={i}
                  className="flex justify-between items-center text-sm text-slate-600 p-3 bg-slate-50 rounded-xl"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-lg">{s.icon || '🍽️'}</span>
                    <span className="font-semibold">{s.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-400 font-mono">
                      P:{s.p} C:{s.c} F:{s.f}
                    </span>
                    {!readOnly && (
                      <button
                        onClick={() => {
                          const newSnacks = data.snacks.filter(
                            (_, idx) => idx !== i
                          );
                          updateDay('snacks', newSnacks);
                        }}
                        className="p-1 hover:bg-red-50 rounded-full transition-colors"
                      >
                        <X
                          size={14}
                          className="text-slate-400 hover:text-red-600"
                        />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quick Add Interface */}
          {showQuickAdd && !readOnly && (
            <QuickAddInterface
              onAddSnack={onAddSnack}
              snackHistory={userData?.snackHistory || []}
              updateUserField={updateUserField}
            />
          )}

          {!showQuickAdd && (!data.snacks || data.snacks.length === 0) && (
            <div className="text-center py-6 text-slate-400 text-sm">
              Keine Snacks geloggt. Tap "+ Quick Add" um Makros einzutragen.
            </div>
          )}
        </Card>
      </section>

      {swapModalOpen && (
        <SmartMealSwapModal
          mealKey={swapModalOpen}
          currentMeal={currentPlan[swapModalOpen]}
          dayType={data.type}
          onSwap={handleSwap}
          onClose={() => setSwapModalOpen(null)}
          customMeals={customMeals}
        />
      )}
    </div>
  );
}

function QuickAddInterface({ onAddSnack, snackHistory, updateUserField }) {
  const [view, setView] = useState('templates'); // 'templates', 'history', 'custom'
  const [customForm, setCustomForm] = useState({
    name: '',
    p: '',
    c: '',
    f: '',
  });
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Template hinzufügen und zu History
  const handleTemplateAdd = async (template) => {
    // Füge Icon hinzu
    const snackWithIcon = { ...template };
    onAddSnack(snackWithIcon);

    // Update History (max 20 Einträge)
    const newHistory = [
      template,
      ...(snackHistory || []).filter((h) => h.name !== template.name),
    ].slice(0, 20);
    await updateUserField('snackHistory', newHistory);
  };

  // Custom hinzufügen
  const handleCustomAdd = async () => {
    if (!customForm.name || !customForm.p || !customForm.c || !customForm.f)
      return;

    const snack = {
      name: customForm.name,
      p: parseFloat(customForm.p),
      c: parseFloat(customForm.c),
      f: parseFloat(customForm.f),
      icon: '🍽️',
    };

    onAddSnack(snack);

    // Add to history
    const newHistory = [snack, ...(snackHistory || [])].slice(0, 20);
    await updateUserField('snackHistory', newHistory);

    // Reset form
    setCustomForm({ name: '', p: '', c: '', f: '' });
  };

  // Filter Templates
  const filteredTemplates =
    selectedCategory === 'all'
      ? QUICK_ADD_TEMPLATES
      : QUICK_ADD_TEMPLATES.filter((t) => t.category === selectedCategory);

  return (
    <div className="space-y-3 animate-in slide-in-from-top-2">
      {/* View Switcher */}
      <div className="flex bg-slate-100 p-1 rounded-xl">
        <button
          onClick={() => setView('templates')}
          className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold transition-all ${
            view === 'templates'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500'
          }`}
        >
          📚 Templates
        </button>
        <button
          onClick={() => setView('history')}
          className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold transition-all ${
            view === 'history'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500'
          }`}
        >
          ⏱️ History
        </button>
        <button
          onClick={() => setView('custom')}
          className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold transition-all ${
            view === 'custom'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-500'
          }`}
        >
          ✏️ Custom
        </button>
      </div>

      {/* Templates View */}
      {view === 'templates' && (
        <div className="space-y-3">
          {/* Category Filter */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            {[
              { key: 'all', label: 'Alle', icon: '🍽️' },
              { key: 'protein', label: 'Protein', icon: '💪' },
              { key: 'carbs', label: 'Carbs', icon: '🍞' },
              { key: 'fats', label: 'Fats', icon: '🥑' },
              { key: 'snacks', label: 'Snacks', icon: '🍎' },
            ].map((cat) => (
              <button
                key={cat.key}
                onClick={() => setSelectedCategory(cat.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedCategory === cat.key
                    ? 'bg-[#2563EB] text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat.icon} {cat.label}
              </button>
            ))}
          </div>

          {/* Template Grid */}
          <div className="grid grid-cols-2 gap-2">
            {filteredTemplates.map((template, idx) => (
              <button
                key={idx}
                onClick={() => handleTemplateAdd(template)}
                className="p-3 rounded-xl bg-white border border-slate-200 hover:border-[#2563EB] hover:bg-[#E5F0FF] transition-all text-left"
              >
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xl">{template.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-xs text-slate-900 truncate">
                      {template.name}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 text-[10px] font-mono text-slate-500">
                  <span>P:{template.p}</span>
                  <span>C:{template.c}</span>
                  <span>F:{template.f}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* History View */}
      {view === 'history' && (
        <div className="space-y-2">
          {snackHistory.length > 0 ? (
            snackHistory.map((item, idx) => (
              <button
                key={idx}
                onClick={() => onAddSnack(item)}
                className="w-full p-3 rounded-xl bg-white border border-slate-200 hover:border-[#2563EB] hover:bg-[#E5F0FF] transition-all text-left flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg">{item.icon || '🍽️'}</span>
                  <div>
                    <div className="font-semibold text-sm text-slate-900">
                      {item.name}
                    </div>
                    <div className="text-xs font-mono text-slate-500">
                      P:{item.p} C:{item.c} F:{item.f}
                    </div>
                  </div>
                </div>
                <Plus size={16} className="text-[#2563EB]" />
              </button>
            ))
          ) : (
            <div className="text-center py-8 text-slate-400 text-sm">
              <div className="text-3xl mb-2">📝</div>
              Noch keine History. Füge Items hinzu, um sie später schnell zu
              verwenden!
            </div>
          )}
        </div>
      )}

      {/* Custom View */}
      {view === 'custom' && (
        <div className="space-y-3">
          <input
            placeholder="Name (z.B. Protein Shake)"
            className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            value={customForm.name}
            onChange={(e) =>
              setCustomForm({ ...customForm, name: e.target.value })
            }
          />

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-xs text-slate-500 block mb-1 ml-1">
                Protein
              </label>
              <input
                type="number"
                placeholder="P"
                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm text-center outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                value={customForm.p}
                onChange={(e) =>
                  setCustomForm({ ...customForm, p: e.target.value })
                }
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1 ml-1">
                Carbs
              </label>
              <input
                type="number"
                placeholder="C"
                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm text-center outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                value={customForm.c}
                onChange={(e) =>
                  setCustomForm({ ...customForm, c: e.target.value })
                }
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1 ml-1">
                Fett
              </label>
              <input
                type="number"
                placeholder="F"
                className="w-full bg-white border border-slate-200 rounded-xl p-3 text-sm text-center outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                value={customForm.f}
                onChange={(e) =>
                  setCustomForm({ ...customForm, f: e.target.value })
                }
              />
            </div>
          </div>

          <button
            onClick={handleCustomAdd}
            className="w-full bg-gradient-to-r from-[#2563EB] to-[#3B82F6] text-white font-semibold py-3 rounded-xl hover:from-[#1D4ED8] hover:to-[#2563EB] transition-all shadow-lg shadow-blue-500/30"
          >
            ➕ Hinzufügen
          </button>
        </div>
      )}
    </div>
  );
}

function SmartMealSwapModal({
  mealKey,
  currentMeal,
  dayType,
  onSwap,
  onClose,
  customMeals,
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [view, setView] = useState('smart'); // 'smart' oder 'all'

  // Smart Suggestions basierend auf Makros
  const getSmartSuggestions = () => {
    if (!currentMeal) return [];

    // Bestimme die richtige Kategorie
    let category = '';
    const isHighCarb = currentMeal.c > 50;

    if (mealKey === 'breakfast') {
      category = isHighCarb ? 'highCarbBreakfast' : 'lowCarbBreakfast';
    } else if (mealKey === 'lunch') {
      category = isHighCarb ? 'highCarbLunch' : 'lowCarbLunch';
    } else if (mealKey === 'dinner') {
      category = isHighCarb ? 'highCarbDinner' : 'lowCarbDinner';
    }

    const alternatives = MEAL_ALTERNATIVES[category] || [];

    // Filtere das aktuelle Gericht raus
    const filtered = alternatives.filter(
      (alt) => alt.name !== currentMeal.name
    );

    // Sortiere nach Makro-Ähnlichkeit (±10% Toleranz)
    return filtered.sort((a, b) => {
      const scoreA =
        Math.abs(a.p - currentMeal.p) +
        Math.abs(a.c - currentMeal.c) +
        Math.abs(a.f - currentMeal.f);
      const scoreB =
        Math.abs(b.p - currentMeal.p) +
        Math.abs(b.c - currentMeal.c) +
        Math.abs(b.f - currentMeal.f);
      return scoreA - scoreB;
    });
  };

  const smartSuggestions = getSmartSuggestions();
  const allOptions = [
    ...smartSuggestions,
    ...customMeals.filter(
      (cm) => !smartSuggestions.find((s) => s.name === cm.name)
    ),
  ];

  const currentOption =
    view === 'smart'
      ? smartSuggestions[currentIndex]
      : allOptions[currentIndex];

  // Navigation
  const handleNext = () => {
    const maxIndex =
      (view === 'smart' ? smartSuggestions : allOptions).length - 1;
    setCurrentIndex((prev) => (prev < maxIndex ? prev + 1 : 0));
  };

  const handlePrev = () => {
    const maxIndex =
      (view === 'smart' ? smartSuggestions : allOptions).length - 1;
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : maxIndex));
  };

  // Makro-Vergleich
  const getMacroDiff = (macro, value) => {
    const diff = value - currentMeal[macro];
    if (Math.abs(diff) < 5) return { color: 'text-slate-400', text: '≈' };
    return diff > 0
      ? { color: 'text-green-600', text: `+${diff}` }
      : { color: 'text-orange-600', text: `${diff}` };
  };

  if (!currentOption) {
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-2xl">
          <div className="text-center">
            <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Utensils size={28} className="text-slate-300" />
            </div>
            <h3 className="font-semibold text-slate-800 mb-2">
              Keine Alternativen
            </h3>
            <p className="text-sm text-slate-500 mb-4">
              Erstelle eigene Gerichte unter "+ Gericht"
            </p>
            <button
              onClick={onClose}
              className="w-full bg-slate-100 text-slate-700 font-semibold py-3 rounded-xl hover:bg-slate-200 transition-colors"
            >
              Schließen
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#2563EB] to-[#3B82F6] p-5 text-white">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-bold text-lg">Gericht tauschen</h3>
            <button
              onClick={onClose}
              className="p-1 hover:bg-white/20 rounded-full transition-colors"
            >
              <X size={22} />
            </button>
          </div>
          <p className="text-sm text-blue-100">
            {view === 'smart' ? 'Perfekt zu deinen Makros' : 'Alle Optionen'}
          </p>
        </div>

        {/* View Switcher */}
        <div className="px-5 pt-4">
          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => {
                setView('smart');
                setCurrentIndex(0);
              }}
              className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold transition-all ${
                view === 'smart'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              🎯 Smart ({smartSuggestions.length})
            </button>
            <button
              onClick={() => {
                setView('all');
                setCurrentIndex(0);
              }}
              className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold transition-all ${
                view === 'all'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              📋 Alle ({allOptions.length})
            </button>
          </div>
        </div>

        {/* Current Selection Card */}
        <div className="p-5">
          <div className="bg-gradient-to-br from-slate-50 to-slate-100 rounded-2xl p-5 border-2 border-slate-200 animate-in slide-in-from-right-2">
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1">
                <h4 className="font-bold text-xl text-slate-900 mb-1">
                  {currentOption.name}
                </h4>
                <p className="text-sm text-slate-600">{currentOption.info}</p>
              </div>
              <div className="text-xs font-semibold bg-[#2563EB] text-white px-2.5 py-1 rounded-full">
                {currentIndex + 1}/
                {(view === 'smart' ? smartSuggestions : allOptions).length}
              </div>
            </div>

            {/* Makros mit Diff */}
            <div className="grid grid-cols-3 gap-3 mt-4">
              {['p', 'c', 'f'].map((macro) => {
                const labels = { p: 'Protein', c: 'Carbs', f: 'Fett' };
                const diff = getMacroDiff(macro, currentOption[macro]);
                return (
                  <div
                    key={macro}
                    className="bg-white rounded-xl p-3 border border-slate-200"
                  >
                    <div className="text-xs text-slate-500 mb-1">
                      {labels[macro]}
                    </div>
                    <div className="flex items-baseline gap-1">
                      <div className="text-2xl font-bold text-slate-900">
                        {currentOption[macro]}
                      </div>
                      <div className="text-xs font-medium text-slate-400">
                        g
                      </div>
                    </div>
                    <div className={`text-xs font-semibold mt-1 ${diff.color}`}>
                      {diff.text}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Tags */}
            {currentOption.tags && (
              <div className="flex flex-wrap gap-2 mt-3">
                {currentOption.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-xs bg-slate-200 text-slate-700 px-2 py-1 rounded-full"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Navigation Buttons */}
          <div className="flex gap-3 mt-4">
            <button
              onClick={handlePrev}
              className="w-12 h-12 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
              title="Vorheriges"
            >
              <ChevronRight size={20} className="text-slate-600 rotate-180" />
            </button>

            <button
              onClick={() => onSwap(mealKey, currentOption.name)}
              className="flex-1 bg-gradient-to-r from-[#34C759] to-[#30D158] hover:from-[#30D158] hover:to-[#34C759] text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-green-500/30 flex items-center justify-center gap-2"
            >
              <CheckCircle size={20} />
              Auswählen
            </button>

            <button
              onClick={handleNext}
              className="w-12 h-12 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
              title="Nächstes"
            >
              <ChevronRight size={20} className="text-slate-600" />
            </button>
          </div>

          {/* Reset Button */}
          <button
            onClick={() => onSwap(mealKey, null)}
            className="w-full mt-3 py-3 text-sm font-medium text-slate-500 hover:text-slate-700 transition-colors"
          >
            Zurück zum Original
          </button>
        </div>
      </div>
    </div>
  );
}

// --- 5. MAIN APP ---

export default function App() {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [activeTab, setActiveTab] = useState('dashboard');
  const [viewingUserId, setViewingUserId] = useState(null);
  const [viewingUserName, setViewingUserName] = useState(null);

  const [todayData, setTodayData] = useState(null);
  const [userData, setUserData] = useState(null);
  const [timerSeconds, setTimerSeconds] = useState(0);

  const todayStr = new Date().toISOString().split('T')[0];
  const isReadOnly = user && viewingUserId && user.uid !== viewingUserId;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (u) {
        setViewingUserId(u.uid);
        setViewingUserName(u.displayName || 'Ich');
      }
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!viewingUserId) return;

    const todayRef = doc(
      db,
      'artifacts',
      appId,
      'users',
      viewingUserId,
      'days',
      todayStr
    );
    const unsubToday = onSnapshot(todayRef, (docSnap) => {
      if (docSnap.exists()) {
        setTodayData(docSnap.data());
      } else {
        if (!isReadOnly) {
          const isSaturday = new Date().getDay() === 6;
          setDoc(todayRef, {
            date: todayStr,
            type: isSaturday ? 'rest' : 'training',
            water: 0,
            lastBolusTime: '',
            supplements: {},
            meals: {},
            swappedMeals: {},
            snacks: [],
            workout: null,
            workoutLogs: {},
            warmupDone: {},
            rehabDone: {},
            glucoseStart: '',
            glucoseEnd: '',
            exercisePain: {},
            flowCompleted: {
              modeSet: false,
              supplementsChecked: false,
              warmupDone: false,
              workoutStarted: false,
            },
          });
        } else {
          setTodayData(null);
        }
      }
    });

    const userRef = doc(db, 'artifacts', appId, 'users', viewingUserId);
    const unsubUser = onSnapshot(userRef, (docSnap) => {
      if (docSnap.exists()) {
        const d = docSnap.data();
        if (!isReadOnly && !d.customWorkouts)
          setDoc(
            userRef,
            { customWorkouts: DEFAULT_WORKOUTS },
            { merge: true }
          );
        setUserData(d);
      } else {
        if (!isReadOnly) {
          setDoc(userRef, {
            weightHistory: [],
            lastSessionLogs: {},
            customWorkouts: DEFAULT_WORKOUTS,
            buddies: [],
            requests: [],
            customMeals: [],
            customSupplements: DEFAULT_SUPPLEMENTS,
          });
        }
      }
    });

    return () => {
      unsubToday();
      unsubUser();
    };
  }, [viewingUserId, todayStr, isReadOnly]);

  useEffect(() => {
    let interval = null;
    if (timerSeconds > 0)
      interval = setInterval(() => setTimerSeconds((s) => s - 1), 1000);
    return () => clearInterval(interval);
  }, [timerSeconds]);

  // Event-Listener für Daily Flow Navigation
  useEffect(() => {
    const handleFlowNavigate = (e) => {
      if (e.detail && e.detail.tab) {
        setActiveTab(e.detail.tab);
      }
    };
    window.addEventListener('glucofit-navigate', handleFlowNavigate);
    return () =>
      window.removeEventListener('glucofit-navigate', handleFlowNavigate);
  }, []);

  const triggerTimer = (sec) => {
    if (!isReadOnly) setTimerSeconds(sec);
  };

  const updateDay = async (field, value) => {
    if (!user || isReadOnly) return;
    const docRef = doc(
      db,
      'artifacts',
      appId,
      'users',
      user.uid,
      'days',
      todayStr
    );
    setTodayData((prev) => ({ ...prev, [field]: value }));
    await setDoc(docRef, { [field]: value }, { merge: true });
  };

  const updateUserField = async (field, value) => {
    if (!user || isReadOnly) return;
    const userRef = doc(db, 'artifacts', appId, 'users', user.uid);
    await updateDoc(userRef, { [field]: value });
  };

  const handleSwitchUser = (uid, name) => {
    setViewingUserId(uid);
    setViewingUserName(name);
    setActiveTab('dashboard');
  };

  const addWeightLog = async (kg, photoBase64 = null) => {
    if (!user) return;
    const newEntry = { date: todayStr, kg: parseFloat(kg), photo: photoBase64 };
    const userRef = doc(db, 'artifacts', appId, 'users', user.uid);
    await updateDoc(userRef, { weightHistory: arrayUnion(newEntry) });
  };

  const addSnack = async (snack) => {
    if (!user) return;
    const currentSnacks = todayData.snacks || [];
    const newSnacks = [...currentSnacks, snack];
    await updateDay('snacks', newSnacks);
  };

  if (authLoading)
    return (
      <div
        className="flex h-screen items-center justify-center bg-[#F5F5F7]"
        style={{
          fontFamily:
            '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
        }}
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 bg-gradient-to-br from-[#34C759] to-[#30D158] rounded-2xl flex items-center justify-center animate-pulse shadow-lg shadow-emerald-500/30">
            <Droplet className="text-white w-8 h-8" fill="currentColor" />
          </div>
          <div className="text-slate-500 font-medium">Lade GlucoFit...</div>
        </div>
      </div>
    );

  if (!user) return <AuthScreen />;

  return (
    <ToastProvider>
      <div
        className="min-h-screen bg-[#F5F5F7] pb-28 text-slate-800"
        style={{
          fontFamily:
            '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
        }}
      >
        {isReadOnly && (
          <div className="bg-[#F59E0B] text-white px-4 py-2.5 text-xs font-semibold flex justify-between items-center sticky top-0 z-50">
            <div className="flex items-center gap-2">
              <Eye size={16} />
              <span>Zuschauer-Modus: {viewingUserName}</span>
            </div>
            <button
              onClick={() => handleSwitchUser(user.uid, 'Ich')}
              className="bg-white/20 px-3 py-1.5 rounded-full hover:bg-white/30 transition-colors"
            >
              Verlassen
            </button>
          </div>
        )}

        <header className="bg-white/90 backdrop-blur-md px-6 py-4 border-b border-slate-200 flex justify-between items-center sticky top-0 z-40">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 flex items-center gap-2">
              <Droplet className="text-[#34C759] fill-[#34C759]" size={22} />
              GlucoFit
            </h1>
            <p className="text-xs text-slate-500 font-medium uppercase tracking-wide mt-0.5">
              {new Date().toLocaleDateString('de-DE', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
            </p>
          </div>
          {!isReadOnly && (
            <button
              onClick={() => signOut(auth)}
              className="bg-slate-100 p-2.5 rounded-full text-slate-400 hover:text-[#DC2626] hover:bg-red-50 transition-colors"
            >
              <LogOut size={18} />
            </button>
          )}
        </header>

        <main className="p-4 max-w-md mx-auto space-y-5">
          {activeTab === 'dashboard' && (
            <DashboardView
              data={todayData}
              userData={userData}
              updateDay={updateDay}
              readOnly={isReadOnly}
              onAddWeight={addWeightLog}
              viewingUserId={viewingUserId}
            />
          )}
          {activeTab === 'nutrition' && (
            <NutritionView
              data={todayData}
              userData={userData}
              updateDay={updateDay}
              readOnly={isReadOnly}
              updateUserField={updateUserField}
              onAddSnack={addSnack}
            />
          )}
          {activeTab === 'training' && (
            <TrainingView
              data={todayData}
              userData={userData}
              updateDay={updateDay}
              updateUserField={updateUserField}
              triggerTimer={triggerTimer}
              readOnly={isReadOnly}
            />
          )}
          {activeTab === 'progress' && (
            <ProgressView userData={userData} user={user} />
          )}
          {activeTab === 'community' && (
            <CommunityView
              currentUser={user}
              userData={userData}
              onViewUser={handleSwitchUser}
            />
          )}
        </main>

        {timerSeconds > 0 && !isReadOnly && (
          <div className="fixed bottom-28 left-4 right-4 z-30 max-w-md mx-auto">
            <RestTimer
              seconds={timerSeconds}
              onCancel={() => setTimerSeconds(0)}
            />
          </div>
        )}

        <nav className="fixed bottom-4 left-1/2 -translate-x-1/2 max-w-md w-[calc(100%-2rem)] bg-white/90 backdrop-blur-xl border border-slate-200 rounded-3xl shadow-[0_18px_40px_rgba(15,23,42,0.12)] py-3 px-6 flex justify-between items-center z-20">
          <NavBtn
            icon={Activity}
            label="Dashboard"
            active={activeTab === 'dashboard'}
            onClick={() => setActiveTab('dashboard')}
          />
          <NavBtn
            icon={Utensils}
            label="Ernährung"
            active={activeTab === 'nutrition'}
            onClick={() => setActiveTab('nutrition')}
          />
          <NavBtn
            icon={Dumbbell}
            label="Training"
            active={activeTab === 'training'}
            onClick={() => setActiveTab('training')}
          />
          <NavBtn
            icon={TrendingUp}
            label="Progress"
            active={activeTab === 'progress'}
            onClick={() => setActiveTab('progress')}
          />
          <NavBtn
            icon={Users}
            label="Team"
            active={activeTab === 'community'}
            onClick={() => {
              if (isReadOnly) handleSwitchUser(user.uid, 'Ich');
              setActiveTab('community');
            }}
            badge={userData?.requests?.length || 0}
          />
        </nav>
      </div>
    </ToastProvider>
  );
}
