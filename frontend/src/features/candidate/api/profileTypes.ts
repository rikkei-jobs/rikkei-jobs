export interface CandidateProfile {
  readonly userId: number;
  readonly fullName: string | null;
  readonly dob: string | null;
  readonly gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly avatarUrl: string | null;
  readonly headline: string | null;
  readonly summary: string | null;
  readonly program: string | null;
  readonly classCode: string | null;
  readonly courseName: string | null;
  readonly publicProfile: boolean;
  readonly updatedAt: string | null;
}

export interface UpdateProfilePayload {
  readonly fullName: string;
  readonly dob: string | null;
  readonly gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  readonly phone: string | null;
  readonly email: string | null;
  readonly address: string | null;
  readonly avatarUrl: string | null;
  readonly headline: string | null;
  readonly summary: string | null;
  readonly publicProfile: boolean;
}

export interface Education {
  readonly id: number;
  readonly school: string;
  readonly major: string | null;
  readonly fromDate: string | null;
  readonly toDate: string | null;
  readonly gpa: number | null;
  readonly note: string | null;
}

export interface EducationPayload {
  readonly school: string;
  readonly major: string | null;
  readonly fromDate: string | null;
  readonly toDate: string | null;
  readonly gpa: number | null;
  readonly note: string | null;
}

export interface Certificate {
  readonly id: number;
  readonly name: string;
  readonly issuer: string | null;
  readonly issuedAt: string | null;
  readonly expiresAt: string | null;
  readonly fileUrl: string | null;
  readonly fileType: 'PDF' | 'JPG' | 'PNG' | null;
}

export interface CertificatePayload {
  readonly name: string;
  readonly issuer: string | null;
  readonly issuedAt: string | null;
  readonly expiresAt: string | null;
  readonly fileUrl: string | null;
  readonly fileType: 'PDF' | 'JPG' | 'PNG' | null;
}

export interface UploadedFile {
  readonly id: number;
  readonly url: string;
  readonly fileType: 'PDF' | 'JPG' | 'PNG';
}

export interface SelfSkillPayload {
  readonly skillId: number;
  readonly selfScore: number;
}
