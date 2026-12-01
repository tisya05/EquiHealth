// Conditions the app supports. Content lives elsewhere:
//   disease information  -> src/features/info/diseaseContent.js (from backend/data/diseases)
//   meal suggestions     -> src/features/meals/mealData.js
//   medicines            -> entered by the person (src/features/meds)
export const illnessData = {
  hypertension: { labels: { en: 'Hypertension', hi: 'उच्च रक्तचाप' } },
  diabetes: { labels: { en: 'Diabetes', hi: 'मधुमेह' } }
};

export const illnessOptions = ['hypertension', 'diabetes'];

// Drops conditions the app no longer supports (e.g. 'asthma' saved by older versions).
export const sanitizeIllnesses = (list) => (Array.isArray(list) ? list.filter((k) => illnessData[k]) : []);
