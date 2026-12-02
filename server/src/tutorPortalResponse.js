export function projectTutorPatientSummary(patient) {
  const { id, name, species, breed } = patient;
  return { id, name, species, breed };
}

export function projectTutorPatientDetail({ patient, records, prescriptions, preventiveCare }) {
  const { id, name, species, breed, allergies } = patient;
  return {
    patient: { id, name, species, breed, allergies },
    records: records.map(({ id: recordId, date, reason, assessment, plan, vet_name }) => ({
      id: recordId,
      date,
      reason,
      assessment,
      plan,
      vet_name,
    })),
    prescriptions: prescriptions.map(({ id: prescriptionId, medication_name, dose, instructions }) => ({
      id: prescriptionId,
      medication_name,
      dose,
      instructions,
    })),
    preventiveCare: preventiveCare.map(({ id: careId, type, name, performed_date, next_due_date, due_status }) => ({
      id: careId,
      type,
      name,
      performed_date,
      next_due_date,
      due_status,
    })),
  };
}

export function projectTutorAppointment(appointment) {
  const { id, patient_id, datetime, reason, status, patient_name } = appointment;
  return { id, patient_id, datetime, reason, status, patient_name };
}
