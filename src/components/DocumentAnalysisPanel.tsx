import React, { useRef, useState } from 'react';
import {
  FileText,
  Loader2,
  ScanSearch,
  Trash2,
  Upload,
  AlertTriangle,
  ClipboardCheck,
} from 'lucide-react';
import { api } from '../lib/api';
import type { PatientRecord, UploadedMedicalDoc } from '../types/clinical';

interface DocumentAnalysisPanelProps {
  patient: PatientRecord;
  onUpdatePatient: (updated: PatientRecord) => Promise<void>;
}

const DOC_CATEGORIES: UploadedMedicalDoc['category'][] = [
  'Ordonnance de Kinésithérapie',
  'Ordonnance Médicamenteuse',
  'Examens Complémentaires (EMG, IRM, Scanner, Radio)',
  'Bilans Biologiques / Analyses',
];

export const DocumentAnalysisPanel: React.FC<DocumentAnalysisPanelProps> = ({
  patient,
  onUpdatePatient,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<UploadedMedicalDoc['category']>(
    DOC_CATEGORIES[0]
  );
  const [dragActive, setDragActive] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const readFileAsBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
      reader.readAsDataURL(file);
    });

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const validTypes = ['image/jpeg', 'image/png', 'application/pdf'];
    const added: UploadedMedicalDoc[] = [];

    for (const file of Array.from(files)) {
      if (!validTypes.includes(file.type)) {
        setError(`Format non pris en charge (${file.name}). Utilisez JPG, PNG ou PDF.`);
        continue;
      }
      if (file.size > 4 * 1024 * 1024) {
        setError(`Le fichier ${file.name} dépasse 4 Mo.`);
        continue;
      }
      const dataBase64 = await readFileAsBase64(file);
      added.push({
        id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        category: selectedCategory,
        fileName: file.name,
        mimeType: file.type,
        dataBase64,
        uploadedAt: new Date().toISOString(),
      });
    }

    if (added.length > 0) {
      await onUpdatePatient({
        ...patient,
        documents: [...added, ...(patient.documents || [])].slice(0, 6),
      });
    }
  };

  const handleRemoveDoc = async (docId: string) => {
    await onUpdatePatient({
      ...patient,
      documents: (patient.documents || []).filter((d) => d.id !== docId),
    });
  };

  const handleAnalyze = async () => {
    if (!patient.documents || patient.documents.length === 0) {
      setError('Veuillez importer au moins un document médical avant de lancer l’analyse.');
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const res = await api.analyzeDocuments({
        patientContext: `${patient.fullName}, ${patient.age} ans, pathologies : ${patient.pathologies.join(', ')}. Antécédents chroniques : ${patient.chronicConditions.join(', ')}.`,
        documents: patient.documents.map((d) => ({
          category: d.category,
          fileName: d.fileName,
          mimeType: d.mimeType,
          dataBase64: d.dataBase64,
        })),
      });
      await onUpdatePatient({
        ...patient,
        documentAnalysis: res.analysis,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’analyse IA.');
    } finally {
      setAnalyzing(false);
    }
  };

  const analysis = patient.documentAnalysis;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F2942]">
              Documents médicaux & Analyse multimodale (IA)
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Importez des JPG, PNG ou PDF (max 4 Mo par fichier) pour extraire automatiquement
              les prescriptions, restrictions, effets secondaires médicamenteux et résultats EMG/IRM.
            </p>
          </div>
          <div className="w-full sm:w-72">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Type de document à ajouter
            </label>
            <select
              value={selectedCategory}
              onChange={(e) =>
                setSelectedCategory(e.target.value as UploadedMedicalDoc['category'])
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-600 outline-none"
            >
              {DOC_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors cursor-pointer ${
            dragActive
              ? 'border-teal-500 bg-teal-50/70'
              : 'border-slate-300 bg-slate-50/50 hover:border-teal-500 hover:bg-teal-50/30'
          }`}
        >
          <Upload className="h-7 w-7 text-teal-600" />
          <p className="mt-2.5 text-sm font-semibold text-[#0F2942]">
            Glissez-déposez vos documents médicaux ici
          </p>
          <p className="mt-1 text-xs text-slate-500">
            ou cliquez pour parcourir (JPG, PNG, PDF — jusqu’à 6 documents)
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,application/pdf"
            className="hidden"
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
            {error}
          </div>
        )}

        {(patient.documents || []).length > 0 && (
          <div className="space-y-3">
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {patient.documents.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-teal-700" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800 text-xs sm:text-sm">
                        {d.fileName}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{d.category}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDoc(d.id)}
                    className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer shrink-0"
                    aria-label="Retirer le document"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#163A5D] disabled:opacity-60 transition-colors cursor-pointer"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ScanSearch className="h-4 w-4" />
                )}
                {analyzing
                  ? 'Analyse multimodale en cours...'
                  : 'Analyser les Documents avec l’IA'}
              </button>
            </div>
          </div>
        )}
      </div>

      {analysis && (
        <div className="rounded-xl border border-teal-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
            <h4 className="font-display text-base font-bold text-[#0F2942]">
              Synthèse documentaire & Aide au Bilan
            </h4>
            <span className="text-xs text-slate-500">
              Analysé le {new Date(analysis.analyzedAt).toLocaleDateString('fr-FR')}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-600">Résumé clinique global</p>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                {analysis.resumeGlobal || 'Non renseigné'}
              </p>
            </div>
            <div className="rounded-lg bg-teal-50/70 p-4">
              <p className="text-xs font-semibold text-teal-900">Séances prescrites détectées</p>
              <p className="mt-1.5 text-sm font-semibold text-[#0F2942]">
                {analysis.seancesPrescrites || 'Non précisé sur les documents'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="space-y-1.5">
              <h5 className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                <AlertTriangle className="h-3.5 w-3.5" />
                Restrictions médicales & Précautions
              </h5>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-700">
                {analysis.restrictionsMedicales?.length ? (
                  analysis.restrictionsMedicales.map((item, i) => <li key={i}>{item}</li>)
                ) : (
                  <li className="text-slate-400">Aucune restriction particulière relevée.</li>
                )}
              </ul>
            </div>

            <div className="space-y-1.5">
              <h5 className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5" />
                Effets secondaires médicamenteux
              </h5>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-700">
                {analysis.effetsSecondairesMedicaments?.length ? (
                  analysis.effetsSecondairesMedicaments.map((item, i) => (
                    <li key={i}>{item}</li>
                  ))
                ) : (
                  <li className="text-slate-400">Aucun effet secondaire majeur identifié.</li>
                )}
              </ul>
            </div>

            <div className="space-y-1.5">
              <h5 className="text-xs font-semibold text-[#0F2942]">
                Examens complémentaires (EMG / IRM / Radio)
              </h5>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-700">
                {analysis.resultatsImagerieEmg?.length ? (
                  analysis.resultatsImagerieEmg.map((item, i) => <li key={i}>{item}</li>)
                ) : (
                  <li className="text-slate-400">Aucun résultat d’imagerie relevé.</li>
                )}
              </ul>
            </div>

            <div className="space-y-1.5">
              <h5 className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                <ClipboardCheck className="h-3.5 w-3.5" />
                Guide « Aide au Bilan »
              </h5>
              <ul className="list-disc list-inside space-y-1 text-sm text-slate-700">
                {analysis.aideAuBilan?.length ? (
                  analysis.aideAuBilan.map((item, i) => <li key={i}>{item}</li>)
                ) : (
                  <li className="text-slate-400">Compléter le bilan standard en 10 étapes.</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
