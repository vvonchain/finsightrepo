import React from 'react';

export function BoldNumbers({ children, className = '' }: { children: string; className?: string }) {
  const numberPattern = /(\$?[\d,]+\.?\d*[KMB%]?)/g;
  
  const parts = children.split(numberPattern);
  
  return (
    <>
      {parts.map((part, index) => {
        if (part.match(numberPattern)) {
          return (
            <strong key={index} className={`font-bold text-gray-900 ${className}`}>
              {part}
            </strong>
          );
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

export function formatTextWithBoldNumbers(text: string): React.ReactNode[] {
  const numberPattern = /(\$?[\d,]+\.?\d*[KMB%]?)/g;
  const parts = text.split(numberPattern);
  
  return parts.map((part, index) => {
    if (part.match(numberPattern)) {
      return (
        <strong key={index} className="font-bold text-gray-900">
          {part}
        </strong>
      );
    }
    return <span key={index}>{part}</span>;
  });
}
