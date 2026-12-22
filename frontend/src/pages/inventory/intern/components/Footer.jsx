import React from 'react';
import ReudeLogo from './ReudeLogo.jsx';
import { ExternalLink, Globe, ShieldCheck, MapPin, Database } from 'lucide-react';

export default function Footer({ onNavigate }) {
  return (
    <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 transition-colors mt-auto text-slate-600 dark:text-slate-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        
        {/* Main Footer Content */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
          
          {/* Col 1: Brand & Official URL */}
          <div className="md:col-span-2 space-y-3">
            <ReudeLogo size="default" />
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
              REUDE Technologies — Real-Time Stock Management &amp; Hardware Inventory Operations across corporate and engineering facilities.
            </p>

            {/* Official Website Hyperlink */}
            <div className="pt-2">
              <a
                href="https://reude.in/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#FF6A00] hover:bg-[#e05d00] rounded-lg shadow-xs transition-all hover:scale-[1.02] cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Visit Official Website: https://reude.in/</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Persistence & Security Status */}
            <div className="flex items-center gap-2 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium pt-1">
              <Database className="w-3.5 h-3.5 text-emerald-500" />
              <span>Real-Time Client-Side Data Engine Active</span>
            </div>
          </div>

          {/* Col 2: System Navigation Pages */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              System Pages
            </h4>
            <ul className="space-y-1.5 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate?.('overview')}
                  className="hover:text-[#FF6A00] dark:hover:text-[#FF6A00] transition-colors cursor-pointer"
                >
                  Dashboard Overview
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate?.('items')}
                  className="hover:text-[#FF6A00] dark:hover:text-[#FF6A00] transition-colors cursor-pointer"
                >
                  Inventory Items &amp; Catalog
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate?.('stock-in')}
                  className="hover:text-[#FF6A00] dark:hover:text-[#FF6A00] transition-colors cursor-pointer"
                >
                  Stock Inward (Receiving)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate?.('stock-out')}
                  className="hover:text-[#FF6A00] dark:hover:text-[#FF6A00] transition-colors cursor-pointer"
                >
                  Stock Outward (Dispatch)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate?.('ledger')}
                  className="hover:text-[#FF6A00] dark:hover:text-[#FF6A00] transition-colors cursor-pointer"
                >
                  Movement Ledger &amp; Audit Trail
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate?.('alerts')}
                  className="hover:text-[#FF6A00] dark:hover:text-[#FF6A00] transition-colors cursor-pointer"
                >
                  Reorder &amp; Safety Alerts
                </button>
              </li>
            </ul>
          </div>

          {/* Col 3: Corporate Facilities */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-200">
              Corporate Facilities
            </h4>
            <ul className="space-y-2 text-xs">
              <li className="flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#FF6A00] mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Chennai Facility:</span>
                  <p className="text-[11px] text-slate-500">R&amp;D Testing &amp; Hardware Hub</p>
                </div>
              </li>
              <li className="flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#FF6A00] mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Singapore Hub:</span>
                  <p className="text-[11px] text-slate-500">Systems &amp; Inventory Center</p>
                </div>
              </li>
              <li className="flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#FF6A00] mt-0.5 shrink-0" />
                <div>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">Gurugram Center:</span>
                  <p className="text-[11px] text-slate-500">Operations &amp; Assembly</p>
                </div>
              </li>
            </ul>
          </div>

        </div>

        {/* Bottom Bar: Copyright & Confidentiality */}
        <div className="pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#FF6A00]" />
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Confidential Company Property. Real-time Local &amp; Frontend Persistent State.
            </span>
          </div>

          <div className="flex items-center gap-4 text-slate-500 dark:text-slate-400">
            <span>&copy; {new Date().getFullYear()} REUDE Technologies. All rights reserved.</span>
            <a
              href="https://reude.in/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#FF6A00] hover:underline flex items-center gap-0.5"
            >
              <span>reude.in</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

      </div>
    </footer>
  );
}
