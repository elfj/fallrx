export interface VideoAnalysisConfig {
  viewAngles: ("lateral" | "frontal")[];
  walkingPattern: ("straight" | "tug")[];
  frames: string[]; // base64 encoded JPEG frames
}

export interface PatientData {
  name: string;
  age: number;
  sex: "male" | "female";
  bmi: number;
  bbs: number; // Berg Balance Scale 0-56
  tug: number; // Timed Up and Go (seconds)
  fesi: number; // Falls Efficacy Scale-International 16-64
  fallHistory: number; // falls in past 12 months
  comorbidities: string[];
  medications: string[];
  cognitiveStatus: "normal" | "mci" | "dementia";
  mobilityAid: "none" | "cane" | "walker" | "wheelchair";
  notes: string;
  video?: VideoAnalysisConfig;
}

export interface Prescription {
  riskLevel: "low" | "medium" | "high";
  riskScore: number;
  summary: string;
  assessment: string;
  gaitAnalysis?: string;
  trainingPlan: {
    phase: string;
    duration: string;
    motorTask: string;
    cognitiveTask: string;
    dosage: string;
    technology: string;
  }[];
  safetyAlerts: string[];
  medications: string[];
  references: string[];
  generatedAt: string;
}
