import React from 'react';

interface CircularProgressProps {
  percentage: number;
  color: string;
  size?: number;
  strokeWidth?: number;
  label?: React.ReactNode;
  sublabel?: string;
}

const CircularProgress: React.FC<CircularProgressProps> = ({ 
  percentage, 
  color, 
  size = 120, 
  strokeWidth = 10,
  label,
  sublabel
}) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  // Limit percentage to max 100 for offset calculation
  const safePercentage = Math.min(Math.max(percentage, 0), 100);
  const offset = circumference - (safePercentage / 100) * circumference;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border-color)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            style={{ transition: 'stroke-dashoffset 0.5s ease', transform: 'rotate(-90deg)', transformOrigin: '50% 50%' }}
          />
        </svg>
      </div>
      {label && <div style={{ marginTop: '8px', fontWeight: 'bold', fontSize: '18px' }}>{label}</div>}
      {sublabel && <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{sublabel}</div>}
    </div>
  );
};

export default CircularProgress;
