import React from 'react'
import { Button } from './ui/button';

const tabs = [
  { id: "videos", label: "Videos" },
  { id: "downloads", label: "Downloads" },
  { id: "about", label: "About" },
];

interface ChanneltabsProps {
  activeTab?: string;
  onTabChange?: (tabId: string) => void;
  isOwner?: boolean;
}

const Channeltabs = ({ activeTab = "videos", onTabChange, isOwner = false }: ChanneltabsProps) => {
  const displayedTabs = isOwner 
    ? tabs 
    : tabs.filter(t => t.id !== "downloads");

  return (
    <div className="border-b px-4">
      <div className="flex gap-8 overflow-x-auto">
        {displayedTabs.map((tab) => (
          <Button
            key={tab.id}
            variant="ghost"
            className={`px-0 py-4 border-b-2 rounded-none text-sm font-medium ${
              activeTab === tab.id
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
            onClick={() => onTabChange && onTabChange(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>
    </div>
  );
};

export default Channeltabs;
