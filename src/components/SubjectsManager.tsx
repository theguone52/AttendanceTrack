import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import type { ClassType, Subject } from '../types/database';
import { BookOpen, FlaskConical, Plus, Trash2, AlertCircle } from 'lucide-react';

export function SubjectsManager() {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [type, setType] = useState<ClassType>('theory');
  const [requiredPct, setRequiredPct] = useState('75');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchSubjects() {
    setError(null);
    const { data, error: fetchError } = await supabase
      .from('subjects')
      .select('*')
      .order('type', { ascending: true })
      .order('name', { ascending: true });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setSubjects((data as Subject[]) ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    fetchSubjects();
  }, []);

  async function handleAddSubject(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    const pct = Number(requiredPct);

    if (!trimmedName) {
      setError('Please enter a subject name.');
      return;
    }
    if (Number.isNaN(pct) || pct < 0 || pct > 100) {
      setError('Required percentage must be between 0 and 100.');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: insertError } = await supabase
        .from('subjects')
        .insert({
          name: trimmedName,
          type,
          required_percentage: pct,
        })
        .select()
        .single();

      if (insertError) {
        setError(insertError.message);
        return;
      }

      setSubjects((prev) =>
        [...prev, data as Subject].sort((a, b) =>
          a.type === b.type ? a.name.localeCompare(b.name) : a.type.localeCompare(b.type)
        )
      );
      setName('');
      setRequiredPct('75');
    } catch {
      setError('Network error while adding subject. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(subject: Subject) {
    const confirmed = window.confirm(
      `Delete "${subject.name}" (${subject.type})? This will also remove its timetable slots and attendance logs.`
    );
    if (!confirmed) return;

    setError(null);
    const { error: deleteError } = await supabase
      .from('subjects')
      .delete()
      .eq('id', subject.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setSubjects((prev) => prev.filter((item) => item.id !== subject.id));
  }

  const theorySubjects = subjects.filter((s) => s.type === 'theory');
  const labSubjects = subjects.filter((s) => s.type === 'lab');

  return (
    <div className="space-y-6">
      <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900 mb-4">Add Subject</h2>

        {error && (
          <div className="mb-4 flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleAddSubject} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-5">
            <label htmlFor="subject-name" className="block text-xs font-medium text-slate-600 mb-1">
              Subject Name
            </label>
            <input
              id="subject-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Data Structures"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>

          <div className="sm:col-span-3">
            <label htmlFor="subject-type" className="block text-xs font-medium text-slate-600 mb-1">
              Type
            </label>
            <select
              id="subject-type"
              value={type}
              onChange={(e) => setType(e.target.value as ClassType)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            >
              <option value="theory">Theory</option>
              <option value="lab">Lab</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="subject-pct" className="block text-xs font-medium text-slate-600 mb-1">
              Min %
            </label>
            <input
              id="subject-pct"
              type="number"
              min={0}
              max={100}
              step="1"
              required
              value={requiredPct}
              onChange={(e) => setRequiredPct(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 disabled:cursor-not-allowed transition"
            >
              <Plus className="w-4 h-4" />
              {submitting ? 'Adding...' : 'Add'}
            </button>
          </div>
        </form>
      </section>

      {loading ? (
        <div className="rounded-xl bg-white border border-slate-200 p-6 text-center text-sm text-slate-500">
          Loading subjects...
        </div>
      ) : subjects.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-8 text-center">
          <p className="text-sm text-slate-600">No subjects yet. Add your first theory or lab subject above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <SubjectGroup
            title="Theory Classes"
            icon={<BookOpen className="w-4 h-4 text-indigo-600" />}
            badgeClass="bg-indigo-50 text-indigo-700"
            items={theorySubjects}
            onDelete={handleDelete}
          />
          <SubjectGroup
            title="Lab Classes"
            icon={<FlaskConical className="w-4 h-4 text-emerald-600" />}
            badgeClass="bg-emerald-50 text-emerald-700"
            items={labSubjects}
            onDelete={handleDelete}
          />
        </div>
      )}
    </div>
  );
}

interface SubjectGroupProps {
  title: string;
  icon: React.ReactNode;
  badgeClass: string;
  items: Subject[];
  onDelete: (subject: Subject) => void;
}

function SubjectGroup({ title, icon, badgeClass, items, onDelete }: SubjectGroupProps) {
  return (
    <section className="rounded-xl bg-white border border-slate-200 p-5 shadow-xs">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          {icon}
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        </div>
        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${badgeClass}`}>
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <p className="text-xs text-slate-400 py-3">None added yet.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {items.map((subject) => (
            <li key={subject.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{subject.name}</p>
                <p className="text-xs text-slate-500">Min required: {subject.required_percentage}%</p>
              </div>
              <button
                type="button"
                onClick={() => onDelete(subject)}
                aria-label={`Delete ${subject.name}`}
                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}