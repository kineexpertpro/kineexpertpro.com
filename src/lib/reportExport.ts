import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import type { GeneratedReport, PatientRecord } from '../types/clinical';
import { ABBREVIATION_LEGEND_TEXT, danielsToNumeric, stripMarkdownClean } from './reportUtils';

function sanitizeFileName(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 60) || 'rapport_kine'
  );
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatFrDate(iso?: string): string {
  if (!iso) return new Date().toLocaleDateString('fr-FR');
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('fr-FR');
}

function buildTextProgressBar(value: number, max: number, blocks = 12): string {
  const safeMax = max > 0 ? max : 10;
  const filled = Math.max(0, Math.min(blocks, Math.round((value / safeMax) * blocks)));
  return `${'█'.repeat(filled)}${'░'.repeat(blocks - filled)}`;
}

/**
 * Télécharge le rapport A4 exécutif en PDF (.pdf) avec :
 * - Aucun symbole Markdown (**, ###, *)
 * - Date du rapport personnalisable et nom complet du praticien
 * - Graphiques de progression visuels + tableaux comparatifs (EVA, RA/RP, MMT)
 * - Cadre formel "Cachet et Signature du Kinésithérapeute"
 * - Légende des abréviations cliniques
 */
export function downloadReportPdf(
  report: GeneratedReport,
  patient: PatientRecord,
  practitionerName: string,
  clinicCity?: string
): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const author = report.authorName || practitionerName;
  const reportDateLabel = formatFrDate(report.reportDate || report.createdAt);

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  // En-tête exécutif
  doc.setFillColor(11, 19, 43);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setFillColor(13, 148, 136);
  doc.rect(0, 27, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('KinéExpert Pro — Rapport Clinique Officiel', margin, 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Bilan réalisé par : ${author}${clinicCity ? ` · ${clinicCity}` : ''}`, margin, 18.2);
  doc.text(`Date du rapport : ${reportDateLabel}`, margin, 23.2);

  // Cartouche Patient
  let y = 35;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, 22, 2, 2, 'FD');

  doc.setTextColor(11, 19, 43);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(stripMarkdownClean(report.title), margin + 4, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(51, 65, 85);
  doc.text(
    `Patient : ${patient.fullName} · ${patient.age} ans · ${patient.sex} · Tél : ${patient.phone || '—'}`,
    margin + 4,
    y + 12.5
  );
  const subLine = [
    patient.prescribingDoctor ? `Prescripteur : ${patient.prescribingDoctor}` : '',
    report.evolutionStatus ? `Statut : ${report.evolutionStatus}` : '',
    report.sessionsThisMonth !== undefined ? `Séances période : ${report.sessionsThisMonth}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  doc.text(subLine || 'Dossier confidentiel de kinésithérapie', margin + 4, y + 18);

  y += 29;

  // Graphiques visuels de progression (EVA & Barthel si présents)
  const cmp = report.comparison;
  if (cmp) {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(11, 19, 43);
    doc.text('Synthèse visuelle de l’évolution', margin, y);
    y += 4;

    const barCardHeight = cmp.barthelCurrent !== undefined ? 26 : 18;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, contentWidth, barCardHeight, 2, 2, 'FD');

    const drawComparisonBar = (
      label: string,
      initVal: number,
      curVal: number,
      maxVal: number,
      rowY: number,
      initColor: [number, number, number],
      curColor: [number, number, number],
      unit: string
    ) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(30, 41, 59);
      doc.text(label, margin + 4, rowY + 3.5);

      const barX = margin + 42;
      const barW = contentWidth - 78;

      // Barre initiale
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(barX, rowY, barW, 2.8, 1, 1, 'F');
      doc.setFillColor(...initColor);
      doc.roundedRect(barX, rowY, Math.max(1.5, (Math.min(maxVal, initVal) / maxVal) * barW), 2.8, 1, 1, 'F');

      // Barre actuelle
      doc.setFillColor(226, 232, 240);
      doc.roundedRect(barX, rowY + 3.8, barW, 2.8, 1, 1, 'F');
      doc.setFillColor(...curColor);
      doc.roundedRect(barX, rowY + 3.8, Math.max(1.5, (Math.min(maxVal, curVal) / maxVal) * barW), 2.8, 1, 1, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Init: ${initVal}${unit}  Act: ${curVal}${unit}`, barX + barW + 3, rowY + 4.5);
    };

    drawComparisonBar('Douleur EVA', cmp.evaInitial, cmp.evaCurrent, 10, y + 4.5, [148, 163, 184], [13, 148, 136], '/10');
    if (cmp.barthelCurrent !== undefined) {
      drawComparisonBar(
        'Indice Barthel',
        cmp.barthelInitial ?? cmp.barthelCurrent,
        cmp.barthelCurrent,
        100,
        y + 14.5,
        [148, 163, 184],
        [5, 150, 105],
        '/100'
      );
    }
    y += barCardHeight + 6;
  }

  // Tableaux comparatifs structurés (Goniométrie & Testing Daniels)
  if (cmp && cmp.joints.length > 0) {
    ensureSpace(16 + cmp.joints.length * 5.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(11, 19, 43);
    doc.text('Tableau comparatif — Amplitudes articulaires (RA / RP)', margin, y);
    y += 3.5;

    doc.setFillColor(11, 19, 43);
    doc.rect(margin, y, contentWidth, 6, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.8);
    doc.text('Articulation / Mouvement', margin + 2, y + 4);
    doc.text('Norme', margin + 88, y + 4);
    doc.text('RA Init.', margin + 112, y + 4);
    doc.text('RA Act.', margin + 131, y + 4);
    doc.text('RP Init.', margin + 149, y + 4);
    doc.text('RP Act.', margin + 166, y + 4);
    y += 6;

    doc.setFont('helvetica', 'normal');
    for (let i = 0; i < cmp.joints.slice(0, 8).length; i++) {
      ensureSpace(6);
      const j = cmp.joints[i];
      if (i % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 5.6, 'F');
      }
      doc.setTextColor(30, 41, 59);
      doc.text(j.label.slice(0, 42), margin + 2, y + 3.8);
      doc.text(j.normal.slice(0, 12), margin + 88, y + 3.8);
      doc.text(j.initialRa, margin + 112, y + 3.8);
      doc.text(j.currentRa, margin + 131, y + 3.8);
      doc.text(j.initialRp, margin + 149, y + 3.8);
      doc.text(j.currentRp, margin + 166, y + 3.8);
      y += 5.6;
    }
    y += 5;
  }

  if (cmp && cmp.muscles.length > 0) {
    ensureSpace(16 + cmp.muscles.length * 5.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.setTextColor(11, 19, 43);
    doc.text('Tableau comparatif — Testing Musculaire Manuel (MMT Daniels)', margin, y);
    y += 3.5;

    doc.setFillColor(13, 148, 136);
    doc.rect(margin, y, contentWidth, 6, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.8);
    doc.text('Muscle', margin + 2, y + 4);
    doc.text('Racine', margin + 78, y + 4);
    doc.text('Initial', margin + 110, y + 4);
    doc.text('Actuel', margin + 135, y + 4);
    doc.text('Progression', margin + 155, y + 4);
    y += 6;

    doc.setFont('helvetica', 'normal');
    for (let i = 0; i < cmp.muscles.slice(0, 8).length; i++) {
      ensureSpace(6);
      const m = cmp.muscles[i];
      if (i % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 5.6, 'F');
      }
      doc.setTextColor(30, 41, 59);
      doc.text(m.label.slice(0, 38), margin + 2, y + 3.8);
      doc.text(m.root.slice(0, 12), margin + 78, y + 3.8);
      doc.text(m.initialGrade, margin + 110, y + 3.8);
      doc.text(m.currentGrade, margin + 135, y + 3.8);
      const numCur = danielsToNumeric(m.currentGrade);
      doc.setFillColor(226, 232, 240);
      doc.rect(margin + 155, y + 1.8, 22, 2.2, 'F');
      doc.setFillColor(13, 148, 136);
      doc.rect(margin + 155, y + 1.8, (Math.min(5, numCur) / 5) * 22, 2.2, 'F');
      y += 5.6;
    }
    y += 6;
  }

  // Corps narratif sans aucun symbole Markdown
  const cleanText = stripMarkdownClean(report.contentFr);
  const lines = cleanText.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      y += 2;
      continue;
    }
    const isHeading =
      (/^\d+[\.\)]\s+/.test(trimmed) && trimmed.length < 95) ||
      (trimmed.endsWith(':') && trimmed.length < 70);

    if (isHeading) {
      ensureSpace(10);
      y += 2.2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.2);
      doc.setTextColor(11, 19, 43);
    } else {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.4);
      doc.setTextColor(30, 41, 59);
    }
    const wrapped = doc.splitTextToSize(trimmed, contentWidth) as string[];
    for (const part of wrapped) {
      ensureSpace(5);
      doc.text(part, margin, y);
      y += 4.9;
    }
  }

  // Bloc formel Cachet et Signature (bas droite) + Légende des abréviations
  ensureSpace(44);
  y += 6;
  const boxW = 78;
  const boxH = 26;
  const boxX = pageWidth - margin - boxW;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(boxX, y, boxW, boxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(11, 19, 43);
  doc.text('Cachet et Signature du Kinésithérapeute', boxX + 4, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(71, 85, 105);
  doc.text(author, boxX + 4, y + 10.5);
  doc.text(`Date : ${reportDateLabel}`, boxX + 4, y + 22);

  y += boxH + 6;
  ensureSpace(12);
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 4;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  const legendLines = doc.splitTextToSize(ABBREVIATION_LEGEND_TEXT, contentWidth) as string[];
  for (const l of legendLines) {
    doc.text(l, margin, y);
    y += 3.3;
  }

  // Pied de page numéroté
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `KinéExpert Pro · Document médical confidentiel · Page ${i}/${totalPages}`,
      pageWidth / 2,
      pageHeight - 7,
      { align: 'center' }
    );
  }

  const fname = `${sanitizeFileName(report.title)}_${sanitizeFileName(patient.fullName)}.pdf`;
  doc.save(fname);
}

/**
 * Télécharge le rapport éditable Word (.docx) propre, avec tableaux comparatifs,
 * barres de progression visuelles, attribution du praticien, cadre Cachet & Signature,
 * légende des abréviations et support RTL pour la version arabe.
 */
export async function downloadReportDocx(
  report: GeneratedReport,
  patient: PatientRecord,
  practitionerName: string,
  clinicCity?: string,
  useArabic = false
): Promise<void> {
  const sourceText = stripMarkdownClean(useArabic && report.contentAr ? report.contentAr : report.contentFr);
  const author = report.authorName || practitionerName;
  const reportDateLabel = formatFrDate(report.reportDate || report.createdAt);

  const children: Array<Paragraph | Table> = [
    new Paragraph({
      bidirectional: useArabic,
      heading: HeadingLevel.TITLE,
      children: [
        new TextRun({
          text: useArabic ? report.title : 'KinéExpert Pro — Rapport Clinique Officiel',
          bold: true,
          size: 32,
          color: '0B132B',
          rightToLeft: useArabic,
        }),
      ],
      spacing: { after: 100 },
    }),
    new Paragraph({
      bidirectional: useArabic,
      children: [
        new TextRun({
          text: stripMarkdownClean(report.title),
          bold: true,
          size: 24,
          color: '0D9488',
          rightToLeft: useArabic,
        }),
      ],
      spacing: { after: 100 },
    }),
    new Paragraph({
      bidirectional: useArabic,
      children: [
        new TextRun({
          text: `Patient : ${patient.fullName} | ${patient.age} ans | Tél : ${patient.phone || '—'} | Date du rapport : ${reportDateLabel}`,
          size: 20,
          color: '334155',
          rightToLeft: useArabic,
        }),
      ],
      spacing: { after: 60 },
    }),
    new Paragraph({
      bidirectional: useArabic,
      children: [
        new TextRun({
          text: `Bilan réalisé par : ${author}${clinicCity ? ` (${clinicCity})` : ''}${report.evolutionStatus ? ` | Statut : ${report.evolutionStatus}` : ''}`,
          size: 20,
          bold: true,
          color: '0B132B',
          rightToLeft: useArabic,
        }),
      ],
      spacing: { after: 220 },
    }),
  ];

  // Tableau visuel d'évolution EVA / Barthel
  const cmp = report.comparison;
  if (!useArabic && cmp) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [new TextRun({ text: 'Indicateurs comparatifs & progression visuelle', bold: true, color: '0B132B' })],
        spacing: { before: 120, after: 80 },
      })
    );

    const kpiRows: TableRow[] = [
      new TableRow({
        children: ['Indicateur', 'Initial', 'Actuel / Final', 'Graphique'].map(
          (h) =>
            new TableCell({
              shading: { type: ShadingType.SOLID, color: '0B132B' },
              children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: 18 })] })],
            })
        ),
      }),
      new TableRow({
        children: [
          'Douleur EVA (/10)',
          `${cmp.evaInitial}/10`,
          `${cmp.evaCurrent}/10`,
          buildTextProgressBar(cmp.evaCurrent, 10),
        ].map(
          (cell) =>
            new TableCell({
              children: [new Paragraph({ children: [new TextRun({ text: cell, size: 18, color: '1E293B' })] })],
            })
        ),
      }),
    ];

    if (cmp.barthelCurrent !== undefined) {
      kpiRows.push(
        new TableRow({
          children: [
            'Indice de Barthel (/100)',
            `${cmp.barthelInitial ?? cmp.barthelCurrent}/100`,
            `${cmp.barthelCurrent}/100`,
            buildTextProgressBar(cmp.barthelCurrent, 100),
          ].map(
            (cell) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: cell, size: 18, color: '0D9488' })] })],
              })
          ),
        })
      );
    }

    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: kpiRows,
      })
    );

    if (cmp.joints.length > 0) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          children: [new TextRun({ text: 'Comparatif Articulaire (RA / RP)', bold: true, color: '0B132B' })],
          spacing: { before: 160, after: 60 },
        })
      );
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: ['Articulation / Mouvement', 'Norme', 'RA Init.', 'RA Act.', 'RP Init.', 'RP Act.'].map(
                (h) =>
                  new TableCell({
                    shading: { type: ShadingType.SOLID, color: '0D9488' },
                    children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: 18 })] })],
                  })
              ),
            }),
            ...cmp.joints.slice(0, 8).map(
              (j) =>
                new TableRow({
                  children: [j.label, j.normal, j.initialRa, j.currentRa, j.initialRp, j.currentRp].map(
                    (val) =>
                      new TableCell({
                        children: [new Paragraph({ children: [new TextRun({ text: val, size: 17 })] })],
                      })
                  ),
                })
            ),
          ],
        })
      );
    }

    if (cmp.muscles.length > 0) {
      children.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_3,
          children: [new TextRun({ text: 'Comparatif Musculaire (MMT Daniels)', bold: true, color: '0B132B' })],
          spacing: { before: 160, after: 60 },
        })
      );
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              children: ['Muscle', 'Racine', 'Initial', 'Actuel', 'Barre'].map(
                (h) =>
                  new TableCell({
                    shading: { type: ShadingType.SOLID, color: '0B132B' },
                    children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: 18 })] })],
                  })
              ),
            }),
            ...cmp.muscles.slice(0, 8).map(
              (m) =>
                new TableRow({
                  children: [
                    m.label,
                    m.root,
                    m.initialGrade,
                    m.currentGrade,
                    buildTextProgressBar(danielsToNumeric(m.currentGrade), 5, 10),
                  ].map(
                    (val) =>
                      new TableCell({
                        children: [new Paragraph({ children: [new TextRun({ text: val, size: 17 })] })],
                      })
                  ),
                })
            ),
          ],
        })
      );
    }
  }

  // Corps du rapport propre sans Markdown
  for (const rawLine of sourceText.split('\n')) {
    const cleaned = rawLine.trim();
    if (!cleaned) {
      children.push(new Paragraph({ text: '', spacing: { after: 60 } }));
      continue;
    }
    const isHeading =
      (/^\d+[\.\)]\s+/.test(cleaned) && cleaned.length < 95) ||
      (cleaned.endsWith(':') && cleaned.length < 70);

    children.push(
      new Paragraph({
        bidirectional: useArabic,
        heading: isHeading ? HeadingLevel.HEADING_2 : undefined,
        spacing: { before: isHeading ? 160 : 40, after: 60 },
        children: [
          new TextRun({
            text: cleaned,
            bold: isHeading,
            size: isHeading ? 23 : 20,
            color: isHeading ? '0B132B' : '1E293B',
            rightToLeft: useArabic,
          }),
        ],
      })
    );
  }

  // Cadre Cachet et Signature (bas droite)
  children.push(
    new Paragraph({ text: '', spacing: { before: 240 } }),
    new Table({
      width: { size: 46, type: WidthType.PERCENTAGE },
      alignment: AlignmentType.RIGHT,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              shading: { type: ShadingType.SOLID, color: 'F8FAFC' },
              borders: {
                top: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
                bottom: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
                left: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
                right: { style: BorderStyle.SINGLE, size: 6, color: '94A3B8' },
              },
              children: [
                new Paragraph({
                  children: [
                    new TextRun({
                      text: 'Cachet et Signature du Kinésithérapeute',
                      bold: true,
                      size: 18,
                      color: '0B132B',
                    }),
                  ],
                  spacing: { before: 60, after: 80 },
                }),
                new Paragraph({
                  children: [new TextRun({ text: author, size: 17, color: '334155' })],
                  spacing: { after: 320 },
                }),
                new Paragraph({
                  children: [
                    new TextRun({
                      text: `Date : ${reportDateLabel}`,
                      size: 16,
                      color: '64748B',
                    }),
                  ],
                  spacing: { after: 60 },
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  // Légende des abréviations en note de bas de document
  if (!useArabic) {
    children.push(
      new Paragraph({
        spacing: { before: 260 },
        children: [
          new TextRun({
            text: ABBREVIATION_LEGEND_TEXT,
            italics: true,
            size: 15,
            color: '64748B',
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [{ properties: {}, children }],
  });

  const blob = await Packer.toBlob(doc);
  const suffix = useArabic ? 'AR' : 'FR';
  const fname = `${sanitizeFileName(report.title)}_${sanitizeFileName(patient.fullName)}_${suffix}.docx`;
  triggerBlobDownload(blob, fname);
}

export function buildShareSummary(
  report: GeneratedReport,
  patient: PatientRecord,
  practitionerName: string,
  useArabic = false
): string {
  const body = stripMarkdownClean(useArabic && report.contentAr ? report.contentAr : report.contentFr).slice(0, 1400);
  const author = report.authorName || practitionerName;
  const dateLabel = formatFrDate(report.reportDate || report.createdAt);
  return `${stripMarkdownClean(report.title)}\nDate : ${dateLabel}\nPatient : ${patient.fullName} (${patient.age} ans)\nBilan réalisé par : ${author}\n\n${body}${body.length >= 1400 ? '\n…' : ''}`;
}

export function shareReportWhatsApp(text: string): void {
  const a = document.createElement('a');
  a.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function shareReportEmail(subject: string, text: string): void {
  const a = document.createElement('a');
  a.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
