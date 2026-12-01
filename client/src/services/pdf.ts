import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { APP_CONFIG } from '../config/brand';
import type { Patient, Prescription } from '../types';

export function generatePrescriptionPDF(patient: Patient, prescriptions: Prescription[], vetName?: string) {
  const doc = new jsPDF();
  const dateStr = new Date().toLocaleDateString('es-CL', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  // Top Banner / Header (Verde Vet #059669)
  doc.setFillColor(5, 150, 105);
  doc.rect(0, 0, 210, 30, 'F');

  // Clinic Header
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text(APP_CONFIG.clinicName, 14, 15);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(`${APP_CONFIG.clinicAddress} | Tel: ${APP_CONFIG.clinicPhone} | ${APP_CONFIG.clinicEmail}`, 14, 23);

  // Document Title
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('RECETA MÉDICA VETERINARIA', 14, 42);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(`Fecha de emisión: ${dateStr}`, 14, 48);

  // Patient & Tutor Info Box
  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, 53, 182, 32, 2, 2, 'FD');

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('DATOS DEL PACIENTE Y TUTOR', 18, 60);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Paciente: ${patient.name} (${patient.species} - ${patient.breed || 'Mestizo'})`, 18, 67);
  doc.text(`Sexo: ${patient.sex}  |  Peso: ${patient.weight_kg} kg  |  Microchip: ${patient.chip_number || 'S/N'}`, 18, 73);
  doc.text(`Tutor: ${patient.tutor_name || 'N/A'}  |  Teléfono: ${patient.tutor_phone || 'N/A'}`, 18, 79);

  // Prescriptions Table
  const tableData = prescriptions.map((p, idx) => [
    `${idx + 1}`,
    p.medication_name + (p.is_retained ? ' [RECETA RETENIDA]' : ''),
    p.dose,
    `Cada ${p.frequency_hours} hrs`,
    `${p.duration_days} días`,
    p.instructions || 'Según indicación del médico.'
  ]);

  autoTable(doc, {
    startY: 92,
    head: [['#', 'Fármaco / Medicamento', 'Dosis', 'Frecuencia', 'Duración', 'Instrucciones']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 9,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59],
    },
    alternateRowStyles: {
      fillColor: [241, 245, 249],
    },
    margin: { left: 14, right: 14 },
  });

  // Footer / Doctor Signature Area
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const finalY = (doc as any).lastAutoTable?.finalY || 180;
  const signatureY = Math.max(finalY + 30, 220);

  doc.setDrawColor(148, 163, 184);
  doc.line(70, signatureY, 140, signatureY);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text(vetName || APP_CONFIG.defaultVetName, 105, signatureY + 6, { align: 'center' });

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(APP_CONFIG.defaultVetRegistration, 105, signatureY + 11, { align: 'center' });
  doc.text('Firma y Timbre Médico Veterinario', 105, signatureY + 16, { align: 'center' });

  // Save / Download PDF
  const cleanName = patient.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
  doc.save(`Receta_${cleanName}_${Date.now()}.pdf`);
}
