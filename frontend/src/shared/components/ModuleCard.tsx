import React from 'react';

export interface ModuleItem {
  id: string;
  name: string;
  code: string;
  description: string;
  roleTarget: string;
  badge: string;
}

interface ModuleCardProps {
  module: ModuleItem;
}

export const ModuleCard: React.FC<ModuleCardProps> = ({ module }) => {
  return (
    <article className="rj-surface-card rj-stack-sm" data-testid={`module-${module.id}`}>
      <div className="rj-row-between">
        <span className="rj-badge rj-badge-brand">{module.code}</span>
        <span className="rj-badge rj-badge-neutral">{module.badge}</span>
      </div>
      <h3 className="rj-role-card-title">{module.name}</h3>
      <p className="rj-role-card-desc">{module.description}</p>
      <div className="rj-cand-meta">
        <span>Đối tượng:</span> {module.roleTarget}
      </div>
    </article>
  );
};
