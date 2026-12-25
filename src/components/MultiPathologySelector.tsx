import React, { useMemo, useState } from 'react';
import { ChevronDown, Plus, Search, X } from 'lucide-react';
import { PATHOLOGY_CATEGORIES } from '../lib/clinicalReference';

interface MultiPathologySelectorProps {
  selected: string[];
  onChange: (next: string[]) => void;
  customDiagnosis: string;
  onCustomChange: (val: string) => void;
}

export const MultiPathologySelector: React.FC<MultiPathologySelectorProps> = ({
  selected,
  onChange,
  customDiagnosis,
  onCustomChange,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [freeText, setFreeText] = useState('');

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PATHOLOGY_CATEGORIES;
    return PATHOLOGY_CATEGORIES.map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (item) =>
          item.toLowerCase().includes(q) || cat.name.toLowerCase().includes(q)
      ),
    })).filter((cat) => cat.items.length > 0);
  }, [query]);

  const toggleItem = (item: string) => {
    if (selected.includes(item)) {
      onChange(selected.filter((x) => x !== item));
    } else {
      onChange([...selected, item]);
    }
  };

  const addCustomTag = () => {
    const cleaned = freeText.trim();
    if (!cleaned || selected.includes(cleaned)) return;
    onChange([...selected, cleaned]);
    setFreeText('');
  };

  return (
    <div className="space-y-3">
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm text-slate-800 hover:border-teal-600 transition-colors cursor-pointer"
        >
          <span className="truncate">
            {selected.length === 0
              ? 'Sélectionner une ou plusieurs pathologies (15 catégories)...'
              : `${selected.length} pathologie(s) sélectionnée(s)`}
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>

        {open && (
          <div className="absolute left-0 right-0 z-30 mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="border-b border-slate-100 p-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Rechercher parmi les 15 catégories cliniques..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:bg-white outline-none"
                />
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={freeText}
                  onChange={(e) => setFreeText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomTag();
                    }
                  }}
                  placeholder="Ajouter un diagnostic libre..."
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-teal-600 outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomTag}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#163A5D] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajouter
                </button>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto p-3 space-y-4">
              {filteredCategories.map((cat) => (
                <div key={cat.id}>
                  <p className="mb-1.5 text-xs font-semibold text-[#0F2942]">{cat.name}</p>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                    {cat.items.map((item) => {
                      const active = selected.includes(item);
                      return (
                        <button
                          key={item}
                          type="button"
                          onClick={() => toggleItem(item)}
                          className={`flex items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-teal-50 text-teal-900 font-semibold border border-teal-300'
                              : 'text-slate-700 hover:bg-slate-50 border border-transparent'
                          }`}
                        >
                          <span className="truncate">{item}</span>
                          {active && <span className="ml-2 text-teal-700">✓</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-end border-t border-slate-100 p-2.5">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200 cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Selected interactive pathology tags */}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selected.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => toggleItem(item)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-900 hover:bg-teal-100 cursor-pointer"
              title="Cliquer pour retirer"
            >
              <span>{item}</span>
              <X className="h-3 w-3 text-teal-700" />
            </button>
          ))}
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-slate-700 mb-1">
          Précision diagnostique libre (côté, stade, date opératoire...)
        </label>
        <input
          type="text"
          value={customDiagnosis}
          onChange={(e) => onCustomChange(e.target.value)}
          placeholder="Ex : Entorse externe cheville droite stade II — J14, appui partiel autorisé"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20 outline-none"
        />
      </div>
    </div>
  );
};
