import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './shared/styles/design-tokens.css';
import './index.css';
import './shared/styles/components.css';
import './features/identity/styles/identity.css';
import './shared/components/Select.css';
import './features/publicJobs/styles/publicJobs.css';
import './features/candidate/skillProfile.css';
import './features/candidate/gapAnalysis.css';
import './features/candidate/styles/candidateProfilePortfolio.css';
import './features/candidate/styles/jobRecommendations.css';
import './features/candidate/styles/candidateEvaluations.css';
import './features/internship/styles/candidateInternships.css';
import './features/company/styles/companyProfile.css';
import './features/recruitment/styles/recruitment.css';
import './features/candidate/styles/staffDataSync.css';
import './features/candidate/cv.css';
import './features/identity/pages/publicProfile.css';
import './features/assessment/styles/mentorEvaluations.css';
import './features/ai/admin/aiAdmin.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Root element not found in HTML document');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
