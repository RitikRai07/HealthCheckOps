export function TerraformLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path d="M8.7 2L14.5 5.35V12.05L8.7 8.7V2Z" fill="#7B42BC" />
      <path d="M15.4 5.85L21.2 2.5V9.2L15.4 12.55V5.85Z" fill="#5C4EE5" />
      <path d="M8.7 9.6L14.5 12.95V19.65L8.7 16.3V9.6Z" fill="#7B42BC" />
      <path d="M2 5.75L7.8 9.1V15.8L2 12.45V5.75Z" fill="#7B42BC" />
    </svg>
  );
}

export function PuppetLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect x="4" y="3" width="6.5" height="6.5" rx="1" fill="#FFAE1A" />
      <rect x="13.5" y="7.5" width="6.5" height="6.5" rx="1" fill="#FFAE1A" />
      <rect x="4" y="14.5" width="6.5" height="6.5" rx="1" fill="#FFAE1A" />
      <path d="M10.5 7.5L13.5 9.8M10.5 16.5L13.5 13.8" stroke="#FFAE1A" strokeWidth="2" />
    </svg>
  );
}

export function NagiosLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="#10B981" strokeWidth="2" />
      <path d="M7.5 16V8L16.5 16V8" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function AnsibleLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#1A1918" stroke="#334155" strokeWidth="1.2" />
      <path d="M12 6.2L16.8 17.5L13.6 15L10.3 12.8L12 6.2Z" fill="#FFFFFF" />
      <path d="M12 6.2L7.3 17.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function DockerLogo({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <rect x="5" y="9" width="2.8" height="2.6" fill="#2496ED" />
      <rect x="8.5" y="9" width="2.8" height="2.6" fill="#2496ED" />
      <rect x="12" y="9" width="2.8" height="2.6" fill="#2496ED" />
      <rect x="8.5" y="5.8" width="2.8" height="2.6" fill="#2496ED" />
      <rect x="12" y="5.8" width="2.8" height="2.6" fill="#2496ED" />
      <path
        d="M2.5 12.8H18.5C19.2 12.8 20.5 12.2 21.3 11.1C21.8 12.1 21.7 13.7 20.8 14.8C19.3 16.9 16.4 18.5 12 18.5C6.2 18.5 3.1 16.2 2.5 12.8Z"
        fill="#2496ED"
      />
    </svg>
  );
}

export function TechLogo({ name, className = "h-5 w-5" }: { name: string; className?: string }) {
  const key = name.toLowerCase();
  if (key.includes("terraform")) return <TerraformLogo className={className} />;
  if (key.includes("puppet")) return <PuppetLogo className={className} />;
  if (key.includes("nagios")) return <NagiosLogo className={className} />;
  if (key.includes("ansible")) return <AnsibleLogo className={className} />;
  return <DockerLogo className={className} />;
}
