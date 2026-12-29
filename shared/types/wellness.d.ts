export type WellnessAssessment =
  | { status: 'missing' | 'stale' | 'unclassified_ecg' | 'no_baseline' }
  | { status: 'available'; observed_at: string; samples: number; average_heart_rate: number; average_spo2: number; temperature_min: number; temperature_max: number;
      deductions: { heart_rate: number; spo2: number; temperature: number }; alert_cap: 60 | 80 | null };
