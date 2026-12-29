import type { ReactNode } from 'react';
import {useOutletContext} from 'react-router-dom';

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  const workspaceActions=useOutletContext<ReactNode>();
  const heading=(
    <div className="page-header">
      <div className="page-header-copy">
        <div className="min-w-0">
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
      </div>
      {action && <div className="page-header-action">{action}</div>}
    </div>
  );
  return workspaceActions?<div className="workspace-page-heading">
    <div className="workspace-page-actions">{workspaceActions}</div>
    {heading}
  </div>:heading;
}
