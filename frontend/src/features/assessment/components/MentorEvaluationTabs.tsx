import React, { useRef } from 'react';
import type { EvaluationContext } from '../types';

export interface MentorEvaluationTabsProps {
  readonly activeTab: EvaluationContext;
  readonly onChange: (context: EvaluationContext) => void;
  readonly panelId?: string;
}

const TAB_ITEMS: ReadonlyArray<{
  readonly context: EvaluationContext;
  readonly id: string;
  readonly label: string;
}> = [
  { context: 'INTERNSHIP', id: 'me-tab-internship', label: 'Thực tập' },
  { context: 'INTERVIEW', id: 'me-tab-interview', label: 'Phỏng vấn' },
];

export const MentorEvaluationTabs: React.FC<MentorEvaluationTabsProps> = ({
  activeTab,
  onChange,
  panelId = 'me-tabpanel',
}) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let targetIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      targetIndex = (currentIndex + 1) % TAB_ITEMS.length;
    } else if (event.key === 'ArrowLeft') {
      targetIndex = (currentIndex - 1 + TAB_ITEMS.length) % TAB_ITEMS.length;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = TAB_ITEMS.length - 1;
    }

    if (targetIndex === null) {
      return;
    }

    event.preventDefault();
    const targetTab = TAB_ITEMS[targetIndex];
    tabRefs.current[targetIndex]?.focus();
    if (targetTab && targetTab.context !== activeTab) {
      onChange(targetTab.context);
    }
  };

  return (
    <div
      className="rj-tabs rj-docked-tabs me-docked-tabs"
      role="tablist"
      aria-label="Loại đánh giá"
    >
      {TAB_ITEMS.map((item, index) => {
        const isSelected = activeTab === item.context;
        return (
          <button
            key={item.id}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            id={item.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-controls={panelId}
            tabIndex={isSelected ? 0 : -1}
            className={`rj-tab rj-docked-tab${isSelected ? ' is-active active' : ''}`}
            onClick={() => onChange(item.context)}
            onKeyDown={(event) => handleKeyDown(event, index)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
};
