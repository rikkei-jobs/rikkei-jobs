export type PortfolioSource = 'IOC' | 'PERSONAL';

export interface PortfolioMedia {
  readonly id: number;
  readonly type: 'IMAGE' | 'EVIDENCE';
  readonly url: string;
  readonly caption: string | null;
  readonly sortOrder: number;
}

export interface PortfolioProject {
  readonly id: number;
  readonly source: PortfolioSource;
  readonly internshipId: number | null;
  readonly name: string;
  readonly role: string | null;
  readonly description: string | null;
  readonly techStack: string | null;
  readonly repoUrl: string | null;
  readonly demoUrl: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly visible: boolean;
  readonly sortOrder: number;
  readonly verified: boolean;
  readonly editable: boolean;
  readonly deletable: boolean;
  readonly media: readonly PortfolioMedia[];
}

export interface PortfolioProjectPayload {
  readonly name: string;
  readonly role: string | null;
  readonly description: string | null;
  readonly techStack: string | null;
  readonly repoUrl: string | null;
  readonly demoUrl: string | null;
  readonly startDate: string | null;
  readonly endDate: string | null;
  readonly visible: boolean;
}
