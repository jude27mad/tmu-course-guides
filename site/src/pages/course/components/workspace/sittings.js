// Assessments that are sittings rather than submissions: quizzes, midterms, finals, PCS211's labs and tutorials,
// and CEN100's in-class design review, presentations and final exam. Once one has passed it "took place"; calling it past due
// reads like a missed deadline for something the student has already written.
export const isSitting = (courseId, row) =>
  courseId === 'cen100' ? row?.target?.kind === 'final' || /^(review|presentation-)/.test(row?.id || '') : ['quiz', 'midterm', 'final', 'lab', 'tutorial'].includes(row?.kind);

// "Took place" for a passed sitting, otherwise "Past due".
export const passedWord = (courseId, row) => (isSitting(courseId, row) ? 'Took place' : 'Past due');
