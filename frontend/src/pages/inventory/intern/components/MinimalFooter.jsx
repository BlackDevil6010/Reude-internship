import React from 'react';
import { ShieldCheck, ExternalLink } from 'lucide-react';

export default function MinimalFooter() {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-4 px-4 sm:px-6 lg:px-8 mt-auto transition-colors">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        
        {/* Left: Official Trademark & Copyright */}
        <div className="flex items-center gap-2 text-center sm:text-left">
          <ShieldCheck className="w-4 h-4 text-[#FF6A00] shrink-0" />
          <span>
            &copy; {currentYear}{' '}
            <strong className="text-slate-700 dark:text-slate-300 font-semibold">
              REUDE Technologies
            </strong>
            . All rights reserved. Professional Inventory &amp; Invoicing SaaS.
          </span>
        </div>

        {/* Right: Official Portal Link & Status */}
        <div className="flex items-center gap-4 text-[11px]">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Encrypted Local Storage Active</span>
          </span>
          <span>·</span>
          <a
            href="https://reude.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#FF6A00] hover:underline flex items-center gap-1 font-medium"
          >
            <span>reude.in</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>

      </div>
    </footer>
  );
}
