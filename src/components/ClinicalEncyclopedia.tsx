import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, Search, ShieldAlert, CheckCircle2, AlertTriangle, Ban } from 'lucide-react';
import { CLINICAL_KNOWLEDGE_BASE } from '../lib/clinicalReference';

interface ClinicalEncyclopediaProps {
  initialCategory?: string;
}

export const ClinicalEncyclopedia: React.FC<ClinicalEncyclopediaProps> = ({
  initialCategory = 'Toutes',
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);

  useEffect(() => {
    setSelectedCategory(initialCategory || 'Toutes');
  }, [initialCategory]);

  const categories = useMemo(
    () => ['Toutes', ...CLINICAL_KNOWLEDGE_BASE.map((entry) => entry.category)],
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CLINICAL_KNOWLEDGE_BASE.filter((entry) => {
      const catMatch = selectedCategory === 'Toutes' || entry.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        entry.category.toLowerCase().includes(q) ||
        entry.name.toLowerCase().includes(q) ||
        entry.strategy.toLowerCase().includes(q) ||
        entry.avoidErrors.toLowerCase().includes(q) ||
        entry.redFlags.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCategory]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0F2942]">
            Encyclopédie Clinique & Sécurité
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Référentiel des 15 spécialités kinésithérapiques : stratégies, défis, contre-indications
            strictes et drapeaux rouges.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une pathologie ou alerte..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3.5 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
          />
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setSelectedCategory(cat)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === cat
                ? 'bg-[#0F2942] text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-3 text-sm font-medium text-slate-800">
            Aucune fiche clinique ne correspond à « {query} ».
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCategory('Toutes');
            }}
            className="mt-3 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
          >
            Réinitialiser les filtres
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((entry) => (
            <article
              key={entry.id}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-col gap-1 border-b border-slate-100 pb-4 sm:flex-row sm:items-baseline sm:justify-between">
                <h2 className="font-display text-lg font-bold text-[#0F2942]">
                  {entry.category}
                </h2>
                <span className="text-xs text-slate-500">{entry.name}</span>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                <div className="space-y-1.5">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                    Stratégie & Plan de Prise en Charge
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700">{entry.strategy}</p>
                </div>

                <div className="space-y-1.5">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                    <AlertTriangle className="h-4 w-4 text-teal-600 shrink-0" />
                    Défis Majeurs pour le Kinésithérapeute
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700">{entry.challenges}</p>
                </div>

                <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50/50 p-4">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                    <Ban className="h-4 w-4 text-amber-700 shrink-0" />
                    Erreurs à Éviter & Contre-indications Strictes
                  </h3>
                  <p className="text-sm leading-relaxed text-amber-950">{entry.avoidErrors}</p>
                </div>

                <div className="space-y-1.5 rounded-lg border border-red-200 bg-red-50/50 p-4">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-red-900">
                    <ShieldAlert className="h-4 w-4 text-red-600 shrink-0" />
                    Signaux d’Alarme / Drapeaux Rouges
                  </h3>
                  <p className="text-sm leading-relaxed text-red-950">{entry.redFlags}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
